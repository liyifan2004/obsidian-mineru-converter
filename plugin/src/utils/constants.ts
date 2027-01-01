import type { ModelVersion } from '../api/types';

/**
 * Supported file extensions for MinerU conversion.
 * Compared case-insensitively (use ext.toLowerCase()).
 */
export const SUPPORTED_EXTENSIONS: ReadonlySet<string> = new Set([
	'pdf',
	'doc',
	'docx',
	'ppt',
	'pptx',
	'xls',
	'xlsx',
	'png',
	'jpg',
	'jpeg',
	'jp2',
	'webp',
	'gif',
	'bmp',
	'html',
	'htm',
]);

/** Extensions that require the MinerU-HTML model. */
export const HTML_EXTENSIONS: ReadonlySet<string> = new Set(['html', 'htm']);

/**
 * The model actually used for a given file.
 *
 * MinerU accepts HTML input ONLY on the `MinerU-HTML` model
 * (docs/01-API文档理解.md — "HTML 文件必须使用 MinerU-HTML 模型"), so an HTML
 * file converted with the user's configured `vlm` / `pipeline` model would be
 * rejected server-side with an unrelated-looking error. We switch per file and
 * tell the user, instead of failing.
 */
export function resolveModelVersion(
	configured: ModelVersion,
	fileName: string,
): ModelVersion {
	const dot = fileName.lastIndexOf('.');
	const ext = dot >= 0 ? fileName.slice(dot + 1).toLowerCase() : '';
	return HTML_EXTENSIONS.has(ext) ? 'MinerU-HTML' : configured;
}

/** MinerU API base URL. */
export const MINERU_BASE_URL = 'https://mineru.net';

/**
 * 申请 / 查看 API Token 的页面。
 *
 * 实测 2026-12-31：`/apiManage/apiManage` 是 Next.js 的 404 路由；
 * `/apiManage/token` 预加载了真实的 `apiManage/token/page` 构建块，是 Token 页。
 * 旧的重复路径曾出现在设置页描述里。
 */
export const MINERU_TOKEN_URL = 'https://mineru.net/apiManage/token';

/** 设置页 / 命令面板里指向本插件 id（manifest.id）的稳定常量。 */
export const PLUGIN_ID = 'mineru-converter';

/** Maximum allowed file size in bytes (MinerU hard limit). */
export const MAX_FILE_SIZE = 200 * 1024 * 1024; // 200 MB

/**
 * Maximum pages per PDF (MinerU hard limit, enforced during extraction).
 *
 * DocumentConverter splits anything longer into parts of at most this many
 * pages and merges the results, so a PDF above this limit is no longer a
 * dead end for the user.
 */
export const MAX_PAGES_PER_PDF = 200;

/** Recommended poll interval (seconds). */
export const DEFAULT_POLL_INTERVAL_SEC = 15;

/** Maximum total poll time per file (ms). 2 hours. */
export const MAX_POLL_TIME_MS = 2 * 60 * 60 * 1000;

/** Retry HTTP 429 with this delay (ms). */
export const HTTP_429_RETRY_MS = 65_000;

/**
 * Give up after this many 429 retries (~5 × 65 s). Retrying forever would keep
 * the task alive with no user feedback; failing with a clear message is better.
 */
export const HTTP_429_MAX_RETRIES = 5;

/**
 * Per-request timeout (ms).
 *
 * Obsidian 的 `requestUrl` **没有** timeout 参数（`RequestUrlParam` 里只有
 * url / method / contentType / body / headers / throw），也没有 signal。
 * 所以一次请求挂死时，插件会永远停在那个相位 —— 用户看到的是
 * 「MinerU 解析中」转圈，实际上什么都没发生。
 *
 * 上传 200 MB 文件尤其危险：服务端不回，插件就永远挂着。
 *
 * 这里用 `Promise.race` 兜一层：超时后抛 `MinerUError('request-timeout')`，
 * 走的是和其它错误一样的通路（进度模态框会显示失败原因）。
 */
export const REQUEST_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Minimum upload throughput (bytes per millisecond) the upload timeout budget
 * assumes.
 *
 * 0.3 MB/s = 0.3 * 1024 * 1024 / 1000 ≈ 314 B/ms. It is deliberately slow:
 * a 200 MB upload at this speed needs ~11 minutes. The fixed 5-minute request
 * timeout would cut every upload above ~0.68 MB/s off mid-transfer — turning
 * "slow but succeeds" into "always fails".
 */
export const UPLOAD_MIN_BYTES_PER_MS = (0.3 * 1024 * 1024) / 1000;

/** Extra fixed allowance for connection setup and server-side finalisation. */
export const UPLOAD_TIMEOUT_OVERHEAD_MS = 60 * 1000;

/**
 * Timeout budget for one upload of `sizeBytes`.
 *
 * Uploads are bounded by bytes, not by a fixed wall-clock window: a fixed
 * 5-minute budget silently fails on slow connections. Never shorter than
 * {@link REQUEST_TIMEOUT_MS}, so fast small uploads keep the normal guard.
 */
export function uploadTimeoutMs(sizeBytes: number): number {
	const transferMs = Math.ceil(sizeBytes / UPLOAD_MIN_BYTES_PER_MS);
	return Math.max(REQUEST_TIMEOUT_MS, transferMs + UPLOAD_TIMEOUT_OVERHEAD_MS);
}

/**
 * 连续多少次轮询拿到空结果就判定异常。
 *
 * 服务端刚建好 batch 时可能还没调度，返回的 `extract_result` 是空数组 ——
 * 这是**正常**的。但如果连续很多次都是空的，说明这个 batch 根本不存在
 * （token 权限不对、batch id 失效、服务端异常）。
 *
 * 没有这个保护，循环会一直空转到 `MAX_POLL_TIME_MS`（2 小时）才抛超时 ——
 * 用户看到的是「0/1 done，已经过了 xx 分钟」，跟「正常排队」长得一模一样，
 * 分不出到底该不该继续等。
 */
export const MAX_EMPTY_POLLS = 8;

/** Plugin command IDs (kept stable, never rename after release). */
export const COMMAND_ID_CONVERT_FILE = 'mineru-convert-file';
/** 始终可用的入口：从 Vault 里挑一个受支持的文件再转换。 */
export const COMMAND_ID_CONVERT_FILE_PICKER = 'mineru-convert-file-picker';

/** `data_id` prefix used in single-file flow to identify our batch. */
export const SINGLE_FILE_DATA_ID = '0';