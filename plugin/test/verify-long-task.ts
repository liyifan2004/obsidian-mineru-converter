/**
 * verify-long-task.ts —— Wave 2 长任务体验与入口命令的守卫。
 *
 * 钉住主控裁定：
 *   1. Esc / 关闭 / 后台运行绝不静默中止；只有「取消」并确认后才中止。
 *   2. 失败态有「重试」与「查看日志」；与设置相关的失败有「打开设置」。
 *   3. 后台完成 / 失败 / 取消都弹带动作的通知，且可关闭。
 *   4. 进度显示当前阶段（准备 / 上传 / 解析 / 合并 / 写入）、已用时与可取消性；
 *      进度条只进不退（E9）。
 *   5. 命令面板有一条始终可用的文件选择器命令（F10）。
 *
 * Run: esbuild-bundle to ESM, then `node` it.
 */
import { TFile, Vault } from 'obsidian';
import {
	ConversionTask,
	classifyFailure,
	stageOfPhase,
} from '../src/conversion/ConversionTask';
import { ConversionError } from '../src/conversion/DocumentConverter';
import { MinerUError } from '../src/api/MinerUClient';
import { ConversionSession } from '../src/ui/ConversionSession';
import { ProgressModal } from '../src/ui/ProgressModal';
import { LogModal } from '../src/ui/LogModal';
import { FilePickerModal } from '../src/ui/FilePickerModal';
import { registerConvertFileCommand } from '../src/commands/convertFile';
import {
	COMMAND_ID_CONVERT_FILE,
	COMMAND_ID_CONVERT_FILE_PICKER,
} from '../src/utils/constants';
import type { ExtractedResult } from '../src/utils/zipExtractor';
import type { ProgressUpdate } from '../src/api/types';
import type MinerUConverterPlugin from '../src/main';
import { DEFAULT_SETTINGS } from '../src/settings';
import { t } from '../src/i18n/helpers';
import {
	Modal,
	Notice,
	TFile as MockTFile,
	__createdConfirmationModals,
	__createdModals,
	__createdNotices,
	__createdSuggestModals,
	__setLanguage,
	collectRecords,
	collectVisibleContent,
	createContainerEl,
} from './mocks/obsidian';

// Obsidian 的计时器与弹窗依赖 window；Node 环境把 window 指回 globalThis。
(globalThis as { window?: unknown }).window ??= globalThis;

__setLanguage('zh-cn');

let failures = 0;
function check(label: string, cond: boolean, extra = ''): void {
	if (cond) console.log(`  PASS  ${label}`);
	else {
		failures++;
		console.log(`  FAIL  ${label} ${extra}`);
	}
}

const flush = async (): Promise<void> => {
	await new Promise<void>((resolve) => setTimeout(resolve, 0));
};

type El = HTMLElement & {
	tagName?: string;
	textContent?: string;
	children?: El[];
	dispatch?: (type: string) => void;
};

function walk(root: El): El[] {
	const out: El[] = [root];
	for (const child of root.children ?? []) out.push(...walk(child));
	return out;
}

function buttons(root: unknown): El[] {
	return walk(root as El).filter((el) => el.tagName === 'button');
}

function buttonByText(root: unknown, text: string): El | undefined {
	return buttons(root).find((el) => el.textContent === text);
}

function visibleButton(root: unknown, text: string): El | undefined {
	const btn = buttonByText(root, text);
	return btn && !btn.hasClass('mineru-hidden') ? btn : undefined;
}

function noticeFragment(notice: Notice): El {
	return notice.message as unknown as El;
}

function noticeText(notice: Notice): string {
	return collectVisibleContent(noticeFragment(notice)).join(' ');
}

function noticeRecordText(notice: Notice): string {
	return JSON.stringify(collectRecords(noticeFragment(notice)));
}

function makeFile(path: string, ext = 'pdf'): TFile {
	const file = new MockTFile();
	file.path = path;
	file.name = path.split('/').pop() ?? path;
	file.basename = file.name.replace(/\.[^.]+$/, '');
	file.extension = ext;
	file.stat = { ctime: 0, mtime: 0, size: 1024 };
	return file as unknown as TFile;
}

interface FakeVault {
	vault: Vault;
	writes: Array<{ path: string; data: unknown }>;
}

function makeVault(): FakeVault {
	const files = new Map<string, TFile>();
	const writes: Array<{ path: string; data: unknown }> = [];
	const vault = {
		adapter: {
			exists: async () => false,
			mkdir: async () => {
				/* noop */
			},
			writeBinary: async (path: string, data: ArrayBuffer) => {
				writes.push({ path, data });
			},
		},
		getAbstractFileByPath: (path: string) => files.get(path) ?? null,
		create: async (path: string, content: string) => {
			const file = makeFile(path, 'md');
			files.set(path, file);
			writes.push({ path, data: content });
			return file;
		},
		modify: async (file: TFile, content: string) => {
			writes.push({ path: file.path, data: content });
		},
		readBinary: async () => new ArrayBuffer(0),
		getFiles: () => [...files.values()],
	};
	return { vault: vault as unknown as Vault, writes };
}

interface PendingRun {
	signal: AbortSignal;
	onProgress: (update: ProgressUpdate) => void;
	resolve: (result: ExtractedResult) => void;
	reject: (err: unknown) => void;
}

function makeControlledConvert(): {
	convert: (
		file: TFile,
		settings: unknown,
		opts: { signal: AbortSignal; onProgress: (u: ProgressUpdate) => void },
	) => Promise<ExtractedResult>;
	runs: PendingRun[];
} {
	const runs: PendingRun[] = [];
	const convert = (
		_file: TFile,
		_settings: unknown,
		opts: { signal: AbortSignal; onProgress: (u: ProgressUpdate) => void },
	): Promise<ExtractedResult> =>
		new Promise<ExtractedResult>((resolve, reject) => {
			const run: PendingRun = {
				signal: opts.signal,
				onProgress: opts.onProgress,
				resolve,
				reject,
			};
			runs.push(run);
			opts.signal.addEventListener('abort', () => {
				reject(new DOMException('Aborted', 'AbortError'));
			});
		});
	return { convert, runs };
}

interface FakePlugin {
	settings: typeof DEFAULT_SETTINGS;
	inFlight: Set<string>;
	settingsOpened: number;
	openSettings: () => void;
	app: {
		vault: Vault;
		workspace: { getLeaf: () => { openFile: (f: TFile) => Promise<void> } };
	};
}

function makePlugin(opened: string[]): {
	plugin: FakePlugin;
	vault: Vault;
	writes: Array<{ path: string; data: unknown }>;
} {
	const { vault, writes } = makeVault();
	const plugin: FakePlugin = {
		settings: { ...DEFAULT_SETTINGS, apiToken: 'token' },
		inFlight: new Set<string>(['notes/demo.pdf']),
		settingsOpened: 0,
		openSettings() {
			this.settingsOpened++;
		},
		app: {
			vault,
			workspace: {
				getLeaf: () => ({
					openFile: async (f: TFile) => {
						opened.push(f.path);
					},
				}),
			},
		},
	};
	return { plugin, vault, writes };
}

function resetUi(): void {
	__createdNotices.length = 0;
	__createdModals.length = 0;
	__createdConfirmationModals.length = 0;
	__createdSuggestModals.length = 0;
}

function closeAllModals(): void {
	// Task 已终态时再 close 不会再弹通知；用来清理 mock 计时器。
	for (const modal of [...__createdModals]) {
		if (modal instanceof Modal) {
			try {
				modal.close();
			} catch {
				/* noop */
			}
		}
	}
}

function lastProgressModal(): ProgressModal | undefined {
	return __createdModals
		.filter((m): m is ProgressModal => m instanceof ProgressModal)
		.at(-1);
}

function lastLogModal(): LogModal | undefined {
	return __createdModals
		.filter((m): m is LogModal => m instanceof LogModal)
		.at(-1);
}

const file = makeFile('notes/demo.pdf');
const OK_RESULT: ExtractedResult = { mdContent: '# hi', images: new Map() };

// =====================================================================
// 1. 关闭不中止 → 后台通知 → 取消需确认 → 重试 → 完成
// =====================================================================
{
	resetUi();
	const opened: string[] = [];
	const { plugin, vault, writes } = makePlugin(opened);
	const { convert, runs } = makeControlledConvert();
	const session = new ConversionSession(
		plugin as unknown as MinerUConverterPlugin,
		file,
		{ convert },
	);
	session.start();
	await flush();

	const modal1 = lastProgressModal();
	check('启动后打开进度弹窗', modal1 !== undefined);
	if (!modal1) process.exit(1);

	check(
		'进行中标题为「MinerU 转换中」',
		modal1.titleEl.textContent === t('progressTitle'),
		modal1.titleEl.textContent,
	);
	const stageRecords = collectRecords(modal1.contentEl)
		.filter((r) => r.tag === 'li')
		.map((r) => r.cls);
	check(
		'弹窗有 5 个阶段的进度轨道',
		stageRecords.length === 5 &&
			stageRecords.some((c) => c.includes('is-current')),
		JSON.stringify(stageRecords),
	);
	check(
		'进行中显示「后台运行」「取消」与关闭提示',
		visibleButton(modal1.contentEl, t('progressBackground')) !== undefined &&
			visibleButton(modal1.contentEl, t('progressCancel')) !== undefined &&
			collectVisibleContent(modal1.contentEl).some((v) =>
				v.includes(t('progressCloseHint')),
			),
	);

	// 模拟按 Esc / 点关闭按钮（Obsidian 调用 close()）。
	modal1.close();
	await flush();

	check(
		'Esc / 关闭窗口不会中止任务（signal 未 abort）',
		runs[0]?.signal.aborted === false,
	);
	check(
		'关闭后转入后台：出现常驻通知，不再是静默消失',
		__createdNotices.length === 1 && __createdNotices[0]?.timeout === 0,
		JSON.stringify(__createdNotices.map((n) => n.timeout)),
	);
	const bgNotice = __createdNotices[0]!;
	check(
		'后台通知文案说明正在后台转换',
		noticeText(bgNotice).includes('正在后台转换'),
		noticeText(bgNotice),
	);
	check(
		'后台通知带「查看进度」「取消转换」动作',
		buttonByText(noticeFragment(bgNotice), t('bgViewProgress')) !== undefined &&
			buttonByText(noticeFragment(bgNotice), t('bgCancel')) !== undefined,
	);
	check(
		'后台通知带提示图标（icon-clock）',
		noticeRecordText(bgNotice).includes('icon-clock'),
	);

	// 点「查看进度」重新打开进度弹窗。
	buttonByText(noticeFragment(bgNotice), t('bgViewProgress'))!.click();
	await flush();
	check('点「查看进度」重新打开进度弹窗', lastProgressModal() !== modal1);
	check('重新打开后后台通知被收起', bgNotice.hidden === true);
	const modal2 = lastProgressModal();
	if (!modal2) process.exit(1);

	// 点「取消」→ 先弹确认框，任务仍未中止。
	visibleButton(modal2.contentEl, t('progressCancel'))!.click();
	await flush();
	check(
		'点「取消」先弹确认框，不直接中止',
		runs[0]?.signal.aborted === false &&
			__createdConfirmationModals.length === 1,
		`aborted=${runs[0]?.signal.aborted} confirms=${__createdConfirmationModals.length}`,
	);
	const confirmModal = __createdConfirmationModals.at(-1)!;
	const confirmText = collectVisibleContent(confirmModal.contentEl).join(' ');
	check(
		'确认框写明具体后果（阶段 / 已用时 / 不会写入任何文件）',
		confirmText.includes('当前阶段') &&
			confirmText.includes('已用时') &&
			confirmText.includes('不会写入任何文件'),
		confirmText,
	);
	check(
		'确认框默认焦点在「继续转换」而不是破坏性按钮',
		confirmModal.buttons.some((b) => b.cancel && b.initialFocus),
		JSON.stringify(confirmModal.buttons),
	);

	// 确认中止。
	const destructive = confirmModal.buttons.find((b) => b.destructive);
	check('确认框有破坏性「中止转换」按钮', destructive !== undefined);
	destructive?.click?.();
	await flush();
	check('确认后 signal 才被 abort', runs[0]?.signal.aborted === true);
	check(
		'取消态标题改为「已取消」',
		modal2.titleEl.textContent === t('progressTitleCancelled'),
		modal2.titleEl.textContent,
	);
	check(
		'取消态在弹窗内显示「没有写入任何文件」（标题已是「已取消」，不重复）',
		collectVisibleContent(modal2.contentEl).some((v) =>
			v.includes(t('progressCancelledDetail')),
		) &&
			!collectVisibleContent(modal2.contentEl).some((v) =>
				v.includes(t('progressCancelledDetail').slice(0, 3) + '，'),
			),
		collectVisibleContent(modal2.contentEl).join(' | '),
	);
	check(
		'取消态给出「重试」与「关闭」',
		visibleButton(modal2.contentEl, t('progressRetry')) !== undefined &&
			visibleButton(modal2.contentEl, t('progressClose')) !== undefined,
	);
	check('取消后没有写入任何文件', writes.length === 0);

	// 重试：重新发起转换并重新占用并发锁。
	visibleButton(modal2.contentEl, t('progressRetry'))!.click();
	await flush();
	check('重试重新发起转换', runs.length === 2, `runs=${runs.length}`);
	check(
		'重试重新占用并发锁',
		plugin.inFlight.has(file.path),
		JSON.stringify([...plugin.inFlight]),
	);
	check(
		'重试后回到进行中（取消按钮可见）',
		visibleButton(modal2.contentEl, t('progressCancel')) !== undefined,
	);

	runs[1]!.resolve(OK_RESULT);
	await flush();
	check('完成后状态为 done 且写入 .md', session.task.getSnapshot().status === 'done' && writes.some((w) => w.path === 'notes/demo.md'));
	check(
		'完成态标题改为「转换完成」',
		modal2.titleEl.textContent === t('progressTitleDone'),
		modal2.titleEl.textContent,
	);
	check('完成后释放并发锁', !plugin.inFlight.has(file.path));
	check(
		'完成态显示「打开 Markdown」（强调）与「关闭」',
		visibleButton(modal2.contentEl, t('progressOpenResult'))?.hasClass('mod-cta') === true &&
			visibleButton(modal2.contentEl, t('progressClose')) !== undefined,
	);
	check('后台通知文案不再使用 emoji 字符', !noticeText(bgNotice).includes('✅'));
	closeAllModals();
}

// =====================================================================
// 2. 失败态：Token 失效 → 打开设置 + 重试 + 查看日志
// =====================================================================
{
	resetUi();
	const opened: string[] = [];
	const { plugin, vault } = makePlugin(opened);
	const { convert, runs } = makeControlledConvert();
	const session = new ConversionSession(
		plugin as unknown as MinerUConverterPlugin,
		file,
		{ convert },
	);
	session.start();
	await flush();
	runs[0]!.reject(new MinerUError('token invalid', 'A0202', 401));
	await flush();

	const snap = session.task.getSnapshot();
	check('A0202 判为失败且与设置相关', snap.status === 'failed' && snap.failure?.settingsRelated === true);
	check('A0202 提示用户检查 Token', snap.failure?.message === t('apiErrA0202'));
	check(
		'A0202 下一步指向「打开设置」',
		snap.failure?.nextStep === t('failureNextToken'),
		snap.failure?.nextStep,
	);
	const modal = lastProgressModal()!;
	const failedStage = collectRecords(modal.contentEl).filter(
		(r) => r.tag === 'li' && r.cls.includes('is-failed'),
	);
	check(
		'失败态标题改为「转换失败」而不是「MinerU 转换中」',
		modal.titleEl.textContent === t('progressTitleFailed'),
		modal.titleEl.textContent,
	);
	check(
		'「转换失败」不在标题与状态横幅重复出现（Y2）',
		!collectVisibleContent(modal.contentEl).some(
			(v) => v === `div|${t('progressTitleFailed')}`,
		),
		collectVisibleContent(modal.contentEl).join(' | '),
	);
	check(
		'失败态在步骤条上标出失败位（is-failed）',
		failedStage.length === 1,
		JSON.stringify(collectRecords(modal.contentEl).filter((r) => r.tag === 'li').map((r) => r.cls)),
	);
	check(
		'失败态显示人话 + 下一步',
		collectVisibleContent(modal.contentEl).some((v) => v.includes(t('apiErrA0202'))) &&
			collectVisibleContent(modal.contentEl).some((v) =>
				v.includes(t('failureNextToken')),
			),
		collectVisibleContent(modal.contentEl).join(' | '),
	);
	const settingsBtn = visibleButton(modal.contentEl, t('openSettings'));
	const retryBtn = visibleButton(modal.contentEl, t('progressRetry'));
	check(
		'失败态有「打开设置」（强调）与「重试」',
		settingsBtn?.hasClass('mod-cta') === true &&
			retryBtn !== undefined &&
			retryBtn.hasClass('mod-cta') === false,
		JSON.stringify({
			settingsCta: settingsBtn?.hasClass('mod-cta'),
			retryCta: retryBtn?.hasClass('mod-cta'),
		}),
	);
	const logEntryBtn = visibleButton(modal.contentEl, t('progressViewLog'));
	check(
		'失败态有「查看日志」入口，且与同排按钮一样是实体按钮（不再是无下划线文本）',
		logEntryBtn !== undefined &&
			logEntryBtn.hasClass('mineru-link-button') === false &&
			logEntryBtn.hasClass('mod-warning') === false,
		logEntryBtn ? JSON.stringify([...((logEntryBtn as unknown as { classes: Set<string> }).classes)]) : 'missing',
	);

	// 查看日志 → 详情弹窗有错误码、日志、重试 / 复制 / 关闭。
	visibleButton(modal.contentEl, t('progressViewLog'))!.click();
	await flush();
	const logModal = lastLogModal();
	check('点「查看日志」打开详情弹窗', logModal !== undefined);
	const logVisible = collectVisibleContent(logModal!.contentEl).join(' ');
	check(
		'日志弹窗含错误码 A0202 与技术详情',
		logVisible.includes('A0202') && logVisible.includes(t('logLogLabel')),
		logVisible,
	);
	check(
		'日志弹窗有「复制日志」与「重试」',
		visibleButton(logModal!.contentEl, t('logCopy')) !== undefined &&
			visibleButton(logModal!.contentEl, t('progressRetry')) !== undefined,
	);
	logModal!.close();
	await flush();

	// 打开设置：关闭进度弹窗并调用 plugin.openSettings。
	visibleButton(modal.contentEl, t('openSettings'))!.click();
	await flush();
	check('点「打开设置」调用插件设置入口', plugin.settingsOpened === 1);
	check(
		'点「打开设置」保留失败态弹窗（改完设置可直接重试）',
		collectVisibleContent(modal.contentEl).some((v) =>
			v.includes(t('apiErrA0202')),
		),
	);
	closeAllModals();
}

// =====================================================================
// 3. 失败分类与进度条只进不退（E8 / E9 / E10）
// =====================================================================
{
	__setLanguage('zh-cn');
	const rate = classifyFailure(new MinerUError('too many', 'rate-limit'), 'parsing', 1000);
	check('429 判为可重试', rate.retryable === true && rate.nextStep === t('failureNextWait'));
	const queue = classifyFailure(new MinerUError('full', -60009), 'submitting', 1000);
	check('队列满（-60009）判为可重试', queue.retryable === true);
	const quota = classifyFailure(new MinerUError('quota', -60018), 'submitting', 1000);
	check('配额用尽判为不可重试并说明下一步', quota.retryable === false && quota.nextStep === t('failureNextQuota'));
	const tooBig = classifyFailure(new MinerUError('big', 60005), 'submitting', 1000);
	check('文件过大判为不可重试并说明下一步', tooBig.retryable === false && tooBig.nextStep === t('failureNextTooLarge'));
	const pageLimit = classifyFailure(
		new ConversionError('too many pages', 'page-limit', true),
		'inspecting',
		1000,
	);
	check('自动拆分关闭导致的超页数指向设置', pageLimit.settingsRelated === true && pageLimit.retryable === false);

	const partMsg3 = t('partFailed')(3, 3, 'boom');
	check(
		'partFailed 告知前 2 部分已解析成功（E8）',
		partMsg3.includes('前 2 部分') && partMsg3.includes('3/3'),
		partMsg3,
	);
	const partMsg1 = t('partFailed')(1, 2, 'boom');
	check('partFailed 第 1 部分失败不出现「前 0 部分」', !partMsg1.includes('前 0 部分'), partMsg1);

	check('阶段映射：上传 / 解析 / 合并 / 写入', stageOfPhase('uploading') === 'upload' &&
		stageOfPhase('parsing') === 'parse' &&
		stageOfPhase('downloading') === 'merge' &&
		stageOfPhase('merging') === 'merge' &&
		stageOfPhase('saving') === 'save');

	const { vault } = makeVault();
	const { convert, runs } = makeControlledConvert();
	const task = new ConversionTask(
		vault,
		file,
		{ ...DEFAULT_SETTINGS, apiToken: 'token' },
		{ convert },
	);
	const seen: Array<number | null> = [];
	task.subscribe((s) => seen.push(s.ratio));
	task.start();
	runs[0]!.onProgress({ phase: 'inspecting' });
	runs[0]!.onProgress({ phase: 'parsing', current: 1, total: 2 });
	runs[0]!.onProgress({ phase: 'parsing', current: 2, total: 2 });
	runs[0]!.onProgress({ phase: 'downloading' });
	const afterDownload = task.getSnapshot();
	runs[0]!.onProgress({ phase: 'extracting' });
	const afterExtract = task.getSnapshot();
	runs[0]!.onProgress({ phase: 'saving' });
	const afterSave = task.getSnapshot();
	check(
		'下载 / 解压沿用上一次解析进度，不再回到不定态（E9）',
		afterDownload.ratio === 1 &&
			afterExtract.ratio === 1 &&
			afterDownload.ratio !== null,
		JSON.stringify({ d: afterDownload.ratio, e: afterExtract.ratio }),
	);
	check(
		'写入阶段比率为 1 且所有相位都带 elapsedMs（E10）',
		afterSave.ratio === 1 &&
			typeof afterDownload.elapsedMs === 'number' &&
			typeof afterSave.elapsedMs === 'number',
	);
	check(
		'任务日志记录了阶段与解析进度',
		afterSave.log.some((l) => l.includes('阶段')) &&
			afterSave.log.some((l) => l.includes('解析进度')),
		afterSave.log.join(' / '),
	);
	task.cancel();
	await flush();
	check('task.cancel 后进入 cancelled', task.getSnapshot().status === 'cancelled');
	check('订阅者收到进度快照', seen.length >= 4, `got ${seen.length}`);
	closeAllModals();
}

// =====================================================================
// 4. 后台失败 / 完成通知带动作（阻断 #3）
// =====================================================================
{
	resetUi();
	const opened: string[] = [];
	const { plugin } = makePlugin(opened);
	const { convert, runs } = makeControlledConvert();
	const session = new ConversionSession(
		plugin as unknown as MinerUConverterPlugin,
		file,
		{ convert },
	);
	session.start();
	await flush();
	lastProgressModal()!.close();
	await flush();
	check('后台运行通知已出现', __createdNotices.length === 1);

	// 后台失败通知：可关闭、带重试 / 查看详情。
	runs[0]!.reject(new MinerUError('queue is full', -60009));
	await flush();
	const failNotice = __createdNotices.at(-1)!;
	check(
		'后台失败通知是常驻（sticky）而不是 4 秒消失',
		failNotice.timeout === 0,
		`timeout=${failNotice.timeout}`,
	);
	check(
		'后台失败通知带「重试」「查看详情」「关闭」',
		buttonByText(noticeFragment(failNotice), t('progressRetry')) !== undefined &&
			buttonByText(noticeFragment(failNotice), t('bgViewDetails')) !== undefined &&
			buttonByText(noticeFragment(failNotice), t('noticeDismiss')) !== undefined,
		JSON.stringify(buttons(noticeFragment(failNotice)).map((b) => b.textContent)),
	);
	check(
		'后台失败通知使用 lucide 图标而非 emoji',
		noticeRecordText(failNotice).includes('icon-circle-alert') &&
			!noticeText(failNotice).includes('❌'),
	);
	buttonByText(noticeFragment(failNotice), t('bgViewDetails'))!.click();
	await flush();
	check('「查看详情」打开日志弹窗并收起通知', lastLogModal() !== undefined && failNotice.hidden === true);
	const logModal = lastLogModal()!;
	visibleButton(logModal.contentEl, t('progressRetry'))!.click();
	await flush();
	check(
		'从日志弹窗点「重试」重新开跑并重新打开进度弹窗',
		runs.length === 2 && lastProgressModal() !== undefined,
		`runs=${runs.length}`,
	);

	// 后台完成通知：打开结果 / 关闭。
	runs[1]!.resolve(OK_RESULT);
	await flush();
	// 此时进度弹窗是打开的（从日志重试重新打开），会显示完成态而不是通知；关掉验证后台路径。
	lastProgressModal()!.close();
	await flush();

	// 重新走一遍纯后台完成路径。
	resetUi();
	const plugin2 = makePlugin(opened);
	const controlled2 = makeControlledConvert();
	const session2 = new ConversionSession(
		plugin2.plugin as unknown as MinerUConverterPlugin,
		file,
		{ convert: controlled2.convert },
	);
	session2.start();
	await flush();
	lastProgressModal()!.close();
	await flush();
	controlled2.runs[0]!.resolve(OK_RESULT);
	await flush();
	const doneNotice = __createdNotices.at(-1)!;
	check(
		'后台完成通知带「打开 Markdown」与「关闭」',
		buttonByText(noticeFragment(doneNotice), t('progressOpenResult'))?.hasClass('mod-cta') === true &&
			buttonByText(noticeFragment(doneNotice), t('noticeDismiss')) !== undefined,
		JSON.stringify(buttons(noticeFragment(doneNotice)).map((b) => b.textContent)),
	);
	check(
		'后台完成通知使用成功图标（icon-circle-check）',
		noticeRecordText(doneNotice).includes('icon-circle-check'),
	);
	const beforeOpen = opened.length;
	buttonByText(noticeFragment(doneNotice), t('progressOpenResult'))!.click();
	await flush();
	check(
		'点「打开 Markdown」打开结果文件并收起通知',
		opened.length === beforeOpen + 1 &&
			opened.at(-1) === 'notes/demo.md' &&
			doneNotice.hidden === true,
		JSON.stringify(opened),
	);

	// 后台取消通知。
	resetUi();
	const plugin3 = makePlugin(opened);
	const controlled3 = makeControlledConvert();
	const session3 = new ConversionSession(
		plugin3.plugin as unknown as MinerUConverterPlugin,
		file,
		{ convert: controlled3.convert },
	);
	session3.start();
	await flush();
	lastProgressModal()!.close();
	await flush();
	buttonByText(noticeFragment(__createdNotices.at(-1)!), t('bgCancel'))!.click();
	await flush();
	const confirm3 = __createdConfirmationModals.at(-1);
	confirm3?.buttons.find((b) => b.destructive)?.click?.();
	await flush();
	const cancelNotice = __createdNotices.at(-1)!;
	check(
		'后台取消后弹出「已取消，不会写入」通知',
		noticeText(cancelNotice).includes('没有写入任何文件'),
		noticeText(cancelNotice),
	);
	closeAllModals();
}

// =====================================================================
// 5. 入口命令与文件选择器（F10 / S16）
// =====================================================================
{
	resetUi();
	check('当前文件命令以动词开头（S16）', t('cmdConvertFile').startsWith('转换'), t('cmdConvertFile'));
	check('文件选择器命令带省略号', t('cmdConvertFilePicker').endsWith('…'));

	const pdf = makeFile('papers/2024 report.pdf', 'pdf');
	const img = makeFile('assets/chart.PNG', 'png');
	const note = makeFile('notes/inbox.md', 'md');

	const chosen: TFile[] = [];
	const picker = new FilePickerModal({} as never, [pdf, img], (f) =>
		chosen.push(f),
	);
	check(
		'选择器占位符已设置',
		(picker as unknown as { placeholder: string }).placeholder ===
			t('pickerPlaceholder'),
	);
	check('选择器空状态有解释文案', picker.emptyStateText === t('pickerEmpty'));
	check(
		'空查询列出全部候选文件',
		picker.getSuggestions('').length === 2,
		`got ${picker.getSuggestions('').length}`,
	);
	check(
		'多词查询按路径匹配',
		picker.getSuggestions('papers 2024').length === 1 &&
			picker.getSuggestions('papers 2024')[0] === pdf,
	);
	const labelEl = createContainerEl();
	picker.renderSuggestion(pdf, labelEl);
	check(
		'候选项显示文件名与路径',
		collectVisibleContent(labelEl).includes(`div|${pdf.name}`) &&
			collectVisibleContent(labelEl).includes(`div|${pdf.path}`),
		JSON.stringify(collectVisibleContent(labelEl)),
	);
	picker.onChooseSuggestion(pdf);
	check('选中候选文件触发回调', chosen.length === 1 && chosen[0] === pdf);

	// 命令注册：两条命令；选择器命令是 callback（始终可用），不是 checkCallback。
	const commands: Array<Record<string, unknown>> = [];
	const { vault } = makeVault();
	const fakePlugin = {
		app: {
			vault: {
				...vault,
				getFiles: () => [pdf, img, note],
			},
			workspace: {
				on: () => ({}),
			},
		},
		addCommand(cmd: Record<string, unknown>) {
			commands.push(cmd);
		},
		registerEvent() {
			/* noop */
		},
	};
	registerConvertFileCommand(
		fakePlugin as unknown as MinerUConverterPlugin,
	);
	check('注册了两条命令', commands.length === 2, `got ${commands.length}`);
	const pickerCmd = commands.find(
		(c) => c.id === COMMAND_ID_CONVERT_FILE_PICKER,
	);
	const currentCmd = commands.find((c) => c.id === COMMAND_ID_CONVERT_FILE);
	check(
		'文件选择器命令是始终可用的 callback 命令（不依赖活动文件）',
		typeof pickerCmd?.callback === 'function' &&
			pickerCmd?.checkCallback === undefined,
	);
	check(
		'当前文件命令保留 checkCallback（仅在受支持文件上出现）',
		typeof currentCmd?.checkCallback === 'function',
	);
	(pickerCmd?.callback as unknown as (() => void) | undefined)?.();
	const suggestModal = __createdSuggestModals.at(-1);
	check('选择器命令打开 SuggestModal', suggestModal instanceof FilePickerModal);
	if (suggestModal instanceof FilePickerModal) {
		const picks = suggestModal.getSuggestions('') as TFile[];
		check(
			'选择器只列出受支持的文件（过滤掉 md 笔记）',
			picks.length === 2,
			`got ${picks.length}`,
		);
		(suggestModal as unknown as { close(): void }).close();
	}
	closeAllModals();
}

if (failures > 0) {
	console.error(`\n${failures} check(s) failed.`);
	process.exit(1);
}
console.log('\nAll long-task checks passed.');
