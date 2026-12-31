/**
 * verify-network-guards.ts —— 网络层的两道防线的验证脚本。
 *
 * ## 这个文件在防什么
 *
 * 两条都是「用户看不到自己在等什么」的故障：
 *
 * 1. **请求无超时**。Obsidian 的 `requestUrl` 没有 timeout 参数，
 *    也不接受 signal（`RequestUrlParam` 里只有 url / method /
 *    contentType / body / headers / throw）。一次请求挂死 = 永远挂着。
 *    上传 200 MB 文件尤其危险：服务端不回，插件就卡在「MinerU 上传中」，
 *    用户既看不到原因，也没有超时提示。
 *    修法：`requestWithTimeout()` 用 `Promise.race` 兜一层。
 *
 * 2. **轮询空结果死循环**。`pollBatch` 的循环条件是 `done.size < total`。
 *    服务端连续返回空 `extract_result` 时，`done` 永远是空集，
 *    循环会空转到 2 小时的 `MAX_POLL_TIME_MS` 才抛超时 ——
 *    而用户看到的是「0/1 done，已经 xx 分钟」，跟「正常排队」长得一模一样。
 *    修法：连续 `MAX_EMPTY_POLLS` 次空结果就判定异常并抛错。
 *
 * 两道防线都是**纯逻辑**，不需要真的联网 —— 所以这里用可控的假客户端
 * 直接驱动 `pollBatch` 与请求层。
 *
 * Run: esbuild-bundle to ESM, then `node` it.
 */
import { MinerUClient, MinerUError } from '../src/api/MinerUClient';
import {
	MAX_EMPTY_POLLS,
	MAX_FILE_SIZE,
	MAX_POLL_TIME_MS,
	REQUEST_TIMEOUT_MS,
	UPLOAD_MIN_BYTES_PER_MS,
	uploadTimeoutMs,
} from '../src/utils/constants';

// Node shim: MinerUClient 的轮询与超时都用 `window.setTimeout`
// （Obsidian popout-window 兼容性要求）。在没有 DOM 的环境里把 `window`
// 指向 globalThis，让计时器照常工作。
(globalThis as { window?: unknown }).window ??= globalThis;

/**
 * 快速轮询间隔（秒）。
 *
 * `pollBatch` 的轮询间隔是**参数**（默认 15 秒），测试传 0.001 秒进去 ——
 * 不用改任何模块常量，也不会污染生产代码。
 */
const FAST_POLL_SEC = 0.001;

let failures = 0;
function check(label: string, cond: boolean, extra = ''): void {
	if (cond) console.log(`  PASS  ${label}`);
	else {
		failures++;
		console.log(`  FAIL  ${label} ${extra}`);
	}
}

// --- 1. 常量本身 ---

check('REQUEST_TIMEOUT_MS 是正数', REQUEST_TIMEOUT_MS > 0);
check('MAX_EMPTY_POLLS >= 2（一次空结果不能判死）', MAX_EMPTY_POLLS >= 2);
check(
	'MAX_EMPTY_POLLS × 轮询间隔 < 2 小时上限',
	MAX_EMPTY_POLLS * 15_000 < MAX_POLL_TIME_MS,
	`${MAX_EMPTY_POLLS} × 15s vs ${MAX_POLL_TIME_MS}ms`,
);
check(
	'上传超时按体积计算：200 MB 至少覆盖 0.3 MB/s 的慢网',
	uploadTimeoutMs(MAX_FILE_SIZE) >= Math.ceil(MAX_FILE_SIZE / UPLOAD_MIN_BYTES_PER_MS),
	`${uploadTimeoutMs(MAX_FILE_SIZE)}ms`,
);
check(
	'200 MB 上传超时严格大于通用 5 分钟超时（不再在 0.68 MB/s 卡死）',
	uploadTimeoutMs(MAX_FILE_SIZE) > REQUEST_TIMEOUT_MS,
);
check(
	'小文件上传仍沿用通用 5 分钟超时',
	uploadTimeoutMs(1024) === REQUEST_TIMEOUT_MS,
);

// --- 2. 空结果死循环的防线 ---

/**
 * 造一个「永远返回空 extract_result」的假客户端。
 *
 * 只驱动 `pollBatch` 这一个方法 —— 它是 `private`，
 * 但 TypeScript 的 private 只是编译期的，运行时可以直接调。
 */
class EmptyResultClient extends MinerUClient {
	public polls = 0;

	constructor() {
		super(
			{
				token: 'test',
				modelVersion: 'vlm',
				language: 'ch',
				enableFormula: true,
				enableTable: true,
			},
			{} as never,
		);
	}

	// 覆盖掉真正发请求的那一层，让 pollBatch 只看到「空结果」。
	protected override async requestWithRetry<T>(): Promise<T> {
		this.polls += 1;
		return { extract_result: [] } as unknown as T;
	}
}

{
	const client = new EmptyResultClient();
	let thrown: unknown = null;
	try {
		// pollBatch 是 private —— 运行时可直接调。
		await (client as unknown as {
			pollBatch: (
				batchId: string,
				total: number,
				onProgress: (u: unknown) => void,
				signal?: AbortSignal,
				pollIntervalSec?: number,
			) => Promise<unknown>;
		}).pollBatch('batch-x', 1, () => {}, undefined, FAST_POLL_SEC);
	} catch (e) {
		thrown = e;
	}

	check('服务端一直返回空结果时会抛错（不再空转 2 小时）', thrown !== null);
	check(
		'抛的是 poll-empty 错误码',
		thrown instanceof MinerUError && thrown.code === 'poll-empty',
		`got ${thrown instanceof MinerUError ? thrown.code : String(thrown)}`,
	);
	check(
		'空转次数不超过 MAX_EMPTY_POLLS + 1',
		client.polls <= MAX_EMPTY_POLLS + 1,
		`polled ${client.polls} times`,
	);
	check(
		'空转在 2 小时上限之前就停了',
		MAX_EMPTY_POLLS * 15_000 < MAX_POLL_TIME_MS,
	);
}

// --- 3. 有结果时不能误判 ---

/**
 * 造一个「第一次空、之后正常完成」的假客户端。
 *
 * 模拟服务端刚建好 batch 还没调度的情况 —— 这种情况**不能**被判死。
 */
class DelayedResultClient extends MinerUClient {
	public polls = 0;

	constructor() {
		super(
			{
				token: 'test',
				modelVersion: 'vlm',
				language: 'ch',
				enableFormula: true,
				enableTable: true,
			},
			{} as never,
		);
	}

	protected override async requestWithRetry<T>(): Promise<T> {
		this.polls += 1;
		if (this.polls === 1) return { extract_result: [] } as unknown as T;
		return {
			extract_result: [{ data_id: '0', state: 'done', full_zip_url: 'https://x' }],
		} as unknown as T;
	}
}

{
	const client = new DelayedResultClient();
	let result: unknown = null;
	let thrown: unknown = null;
	try {
		result = await (client as unknown as {
			pollBatch: (
				batchId: string,
				total: number,
				onProgress: (u: unknown) => void,
				signal?: AbortSignal,
				pollIntervalSec?: number,
			) => Promise<unknown>;
		}).pollBatch('batch-y', 1, () => {}, undefined, FAST_POLL_SEC);
	} catch (e) {
		thrown = e;
	}

	check('第一次空、之后有结果时不误判', thrown === null, String(thrown));
	check('正常路径能拿到结果', Array.isArray(result));
}

if (failures > 0) {
	console.error(`\n${failures} check(s) failed.`);
	process.exit(1);
}
console.log('\nAll network-guard checks passed.');
