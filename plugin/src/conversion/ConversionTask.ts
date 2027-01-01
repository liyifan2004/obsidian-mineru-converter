import { TFile, Vault } from 'obsidian';
import {
	MinerUClient,
	MinerUError,
	localizeApiError,
} from '../api/MinerUClient';
import type {
	ProgressCallback,
	ProgressPhase,
	ProgressUpdate,
} from '../api/types';
import type { ModelVersion } from '../api/types';
import { ConversionError, DocumentConverter } from './DocumentConverter';
import { resolveModelVersion } from '../utils/constants';
import { safeImageKey, type ExtractedResult } from '../utils/zipExtractor';
import { siblingMdPath } from '../utils/paths';
import { t } from '../i18n/helpers';
import type { MinerUConverterSettings } from '../settings';
import { Logger } from '../utils/logger';

const log = new Logger('ConversionTask');

/** 进度轨道上的 5 个阶段：准备 → 上传 → 解析 → 合并 → 写入。 */
export type StageKey = 'prepare' | 'upload' | 'parse' | 'merge' | 'save';

export const STAGE_KEYS: readonly StageKey[] = [
	'prepare',
	'upload',
	'parse',
	'merge',
	'save',
];

/** 把细粒度 phase 归并到进度轨道的阶段。 */
export function stageOfPhase(phase: ProgressPhase): StageKey {
	switch (phase) {
		case 'preparing':
		case 'inspecting':
		case 'splitting':
		case 'submitting':
			return 'prepare';
		case 'uploading':
			return 'upload';
		case 'parsing':
			return 'parse';
		case 'downloading':
		case 'extracting':
		case 'merging':
			return 'merge';
		case 'saving':
			return 'save';
		// done / failed / cancelled 是终态，不是进度阶段；调用方不会拿它们来映射。
		default:
			return 'prepare';
	}
}

/** 阶段名的本地化文案。 */
export function stageLabel(stage: StageKey): string {
	switch (stage) {
		case 'prepare':
			return t('progressStagePrepare');
		case 'upload':
			return t('progressStageUpload');
		case 'parse':
			return t('progressStageParse');
		case 'merge':
			return t('progressStageMerge');
		case 'save':
			return t('progressStageSave');
	}
}

export type TaskStatus = 'idle' | 'running' | 'done' | 'failed' | 'cancelled';

/** 失败态的完整描述：人话 + 下一步 + 机器可读的错误码（只进日志）。 */
export interface ConversionFailure {
	/** 给用户看的错误主文案（人话）。 */
	message: string;
	/** 下一步该做什么（始终一句话）。 */
	nextStep: string;
	/** API / 转换层错误码。 */
	code?: string | number;
	/** 给日志弹窗用的技术详情（原始错误）。 */
	technical: string;
	retryable: boolean;
	settingsRelated: boolean;
	phase: ProgressPhase;
	elapsedMs: number;
	log: readonly string[];
}

/** 任一时刻的任务快照。UI 只读快照，不直接读任务内部字段。 */
export interface TaskSnapshot {
	/** 源文件的 Vault 路径与文件名（UI 展示 / 日志用）。 */
	filePath: string;
	fileName: string;
	status: TaskStatus;
	phase: ProgressPhase;
	ratio: number | null;
	current?: number;
	total?: number;
	pages?: number;
	chunk?: { index: number; total: number };
	message?: string;
	mergedParts: number;
	mdPath?: string;
	failure?: ConversionFailure;
	cancelling: boolean;
	startedAt: number;
	endedAt: number | null;
	elapsedMs: number;
	log: readonly string[];
}

export type TaskListener = (snapshot: TaskSnapshot) => void;

export interface ConversionTaskDeps {
	/**
	 * 测试注入点：替换真正的网络转换。默认实现走 MinerUClient + DocumentConverter。
	 */
	convert?: (
		file: TFile,
		settings: MinerUConverterSettings,
		opts: { signal: AbortSignal; onProgress: ProgressCallback },
	) => Promise<ExtractedResult>;
}

/**
 * 一次转换任务的状态机（不含 DOM）。
 *
 * 生命周期：idle → running → done | failed | cancelled；终态后可 `retry()` 重置并重跑。
 * 关键约定：
 * - `cancel()` 才会中止底层请求；UI 关闭窗口不得调用它（关闭=转后台继续）。
 * - 进度比率只增不回退：下载 / 解压等无精确进度的相位沿用上一次比率。
 * - 每次状态变化都广播不可变快照，模态框与后台通知只是不同视图。
 */
export class ConversionTask {
	private readonly file: TFile;
	private readonly settings: MinerUConverterSettings;
	private readonly vault: Vault;
	private readonly deps: ConversionTaskDeps;
	private readonly listeners = new Set<TaskListener>();

	private status: TaskStatus = 'idle';
	private phase: ProgressPhase = 'preparing';
	private ratio: number | null = null;
	/** 上一次确定比率；不定态相位沿用它在 E9 修复里的"只进不退"。 */
	private lastRatio: number | null = null;
	private current: number | undefined;
	private total: number | undefined;
	private pages: number | undefined;
	private chunk: { index: number; total: number } | undefined;
	private message: string | undefined;
	private mergedParts = 0;
	private mdPath: string | undefined;
	private failure: ConversionFailure | undefined;
	private cancelling = false;
	private startedAt = Date.now();
	private endedAt: number | null = null;
	private abortController: AbortController | null = null;
	private logEntries: string[] = [];
	private lastLoggedStage: StageKey | null = null;
	private lastLoggedCurrent: number | null = null;

	constructor(
		vault: Vault,
		file: TFile,
		settings: MinerUConverterSettings,
		deps: ConversionTaskDeps = {},
	) {
		this.vault = vault;
		this.file = file;
		this.settings = settings;
		this.deps = deps;
	}

	subscribe(listener: TaskListener): () => void {
		this.listeners.add(listener);
		return () => {
			this.listeners.delete(listener);
		};
	}

	isTerminal(): boolean {
		return (
			this.status === 'done' ||
			this.status === 'failed' ||
			this.status === 'cancelled'
		);
	}

	getSnapshot(): TaskSnapshot {
		const elapsedMs = Math.max(
			0,
			(this.endedAt ?? Date.now()) - this.startedAt,
		);
		return {
			filePath: this.file.path,
			fileName: this.file.name,
			status: this.status,
			phase: this.phase,
			ratio: this.ratio,
			current: this.current,
			total: this.total,
			pages: this.pages,
			chunk: this.chunk,
			message: this.message,
			mergedParts: this.mergedParts,
			mdPath: this.mdPath,
			failure: this.failure,
			cancelling: this.cancelling,
			startedAt: this.startedAt,
			endedAt: this.endedAt,
			elapsedMs,
			log: [...this.logEntries],
		};
	}

	/** 开始第一次运行；终态后请用 {@link retry}。 */
	start(): void {
		if (this.status === 'running') return;
		this.resetForRun();
		this.status = 'running';
		this.abortController = new AbortController();
		this.pushLog(t('logStarted')(this.file.path));
		this.emit();
		void this.run();
	}

	/** 失败 / 取消后从头重跑（重新上传与解析）。 */
	retry(): void {
		if (!this.isTerminal()) return;
		this.start();
	}

	/**
	 * 中止底层转换。
	 *
	 * 调用方必须先取得用户确认；中止在当前网络请求结束后生效（`requestUrl`
	 * 不可中断），期间 `snapshot.cancelling` 为 true。
	 */
	cancel(): void {
		if (this.status !== 'running' || this.cancelling) return;
		this.cancelling = true;
		this.emit();
		this.abortController?.abort();
	}

	// ---------- internals ----------

	private resetForRun(): void {
		this.phase = 'preparing';
		this.ratio = null;
		this.lastRatio = null;
		this.current = undefined;
		this.total = undefined;
		this.pages = undefined;
		this.chunk = undefined;
		this.message = undefined;
		this.mergedParts = 0;
		this.mdPath = undefined;
		this.failure = undefined;
		this.cancelling = false;
		this.startedAt = Date.now();
		this.endedAt = null;
		this.status = 'idle';
		this.abortController = null;
		this.logEntries = [];
		this.lastLoggedStage = null;
		this.lastLoggedCurrent = null;
	}

	private async run(): Promise<void> {
		const controller = this.abortController;
		if (!controller) return;
		const signal = controller.signal;
		const modelVersion = resolveModelVersion(
			this.settings.modelVersion,
			this.file.name,
		);
		try {
			const { mdContent, images } = await this.runConvert(modelVersion, signal);
			if (signal.aborted) {
				this.finishCancelled();
				return;
			}
			const mdPath = siblingMdPath(this.file);
			await this.writeResult(mdPath, mdContent, images, signal);
			this.finishDone(mdPath);
		} catch (err) {
			if (signal.aborted) {
				this.finishCancelled();
				return;
			}
			this.finishFailed(err);
		}
	}

	private runConvert(
		modelVersion: ModelVersion,
		signal: AbortSignal,
	): Promise<ExtractedResult> {
		const onProgress: ProgressCallback = (update) =>
			this.handleProgress(update);
		if (this.deps.convert) {
			return this.deps.convert(this.file, this.settings, {
				signal,
				onProgress,
			});
		}
		const client = new MinerUClient(
			{
				token: this.settings.apiToken,
				modelVersion,
				language: this.settings.language,
				enableFormula: this.settings.enableFormula,
				enableTable: this.settings.enableTable,
			},
			this.vault,
		);
		const converter = new DocumentConverter(client, this.vault, {
			autoSplit: this.settings.autoSplitLargePdf,
		});
		return converter.convert(this.file, { signal, onProgress });
	}

	private handleProgress(u: ProgressUpdate): void {
		if (u.chunk) this.mergedParts = u.chunk.total;

		let nextRatio: number | null;
		switch (u.phase) {
			case 'inspecting':
				this.lastRatio = null;
				nextRatio = null;
				break;
			case 'splitting': {
				const done = u.current ?? 0;
				const total = u.total ?? 1;
				nextRatio = total > 0 ? done / total : null;
				break;
			}
			case 'parsing': {
				const cur = u.current ?? 0;
				const tot = u.total ?? 1;
				nextRatio = u.chunk
					? (u.chunk.index - 1 + cur / tot) / u.chunk.total
					: cur / tot;
				break;
			}
			case 'saving':
				// 拆分跑里 saving 每段触发一次；整体进度 = 已完成的段数。
				nextRatio = u.chunk ? u.chunk.index / u.chunk.total : 1;
				break;
			case 'downloading':
			case 'extracting':
			case 'merging':
			case 'submitting':
			case 'uploading':
				// 没有精确进度的相位沿用上一次的值：进度条只进不退（E9）。
				nextRatio = this.lastRatio;
				break;
			default:
				nextRatio = this.lastRatio;
				break;
		}

		if (u.phase === 'saving' || u.phase === 'parsing' || u.phase === 'splitting') {
			this.lastRatio = nextRatio;
		}
		this.phase = u.phase;
		this.ratio = nextRatio;
		this.current = u.current;
		this.total = u.total;
		this.pages = u.pages;
		this.chunk = u.chunk;
		this.message = u.message;

		this.logProgress(u);
		this.emit();
	}

	/** 日志只记阶段切换与解析进度的变化，不把每次轮询都写进去。 */
	private logProgress(u: ProgressUpdate): void {
		const stage = stageOfPhase(u.phase);
		if (stage !== this.lastLoggedStage) {
			this.lastLoggedStage = stage;
			this.lastLoggedCurrent = null;
			this.pushLog(t('logStageLine')(stageLabel(stage)));
		}
		if (u.phase === 'parsing') {
			const cur = u.current ?? 0;
			if (cur !== this.lastLoggedCurrent) {
				this.lastLoggedCurrent = cur;
				this.pushLog(t('logParseProgress')(cur, u.total ?? 1));
			}
		}
	}

	private finishDone(mdPath: string): void {
		this.mdPath = mdPath;
		this.phase = 'saving';
		this.ratio = 1;
		this.lastRatio = 1;
		this.status = 'done';
		this.endedAt = Date.now();
		this.cancelling = false;
		this.abortController = null;
		this.emit();
	}

	private finishCancelled(): void {
		this.status = 'cancelled';
		this.endedAt = Date.now();
		this.cancelling = false;
		this.abortController = null;
		this.emit();
	}

	private finishFailed(err: unknown): void {
		const endedAt = Date.now();
		const failureBase = classifyFailure(err, this.phase, endedAt - this.startedAt);
		this.pushLog(t('logErrorLine')(failureBase.message));
		this.failure = { ...failureBase, log: [...this.logEntries] };
		this.status = 'failed';
		this.endedAt = endedAt;
		this.cancelling = false;
		this.abortController = null;
		this.emit();
	}

	/**
	 * Write the images/ folder and `foo.md` next to the source file. If
	 * `foo.md` already exists it is overwritten (the conflict modal upstream
	 * already asked the user).
	 *
	 * Order matters: images first, the .md last. Image names are content
	 * hashes, so re-writing one is byte-identical and harmless, whereas a .md
	 * referencing images that were never written is user-visible damage. The
	 * .md is therefore the "commit marker" of the conversion.
	 */
	private async writeResult(
		mdPath: string,
		mdContent: string,
		images: Map<string, ArrayBuffer>,
		signal: AbortSignal,
	): Promise<void> {
		// Cancel wins over writing — check at the last possible moment.
		if (signal.aborted) {
			throw new DOMException('Aborted', 'AbortError');
		}

		if (images.size > 0) {
			const dirOfMd = mdPath.includes('/')
				? mdPath.slice(0, mdPath.lastIndexOf('/'))
				: '';
			const imagesDir = dirOfMd ? `${dirOfMd}/images` : 'images';

			// vault.adapter.mkdir is idempotent on Obsidian 1.5+
			const adapter = this.vault.adapter;
			if (!(await adapter.exists(imagesDir))) {
				await adapter.mkdir(imagesDir);
			}

			for (const [relPath, buf] of images) {
				// Defense in depth: `safeImageKey` already ran in the
				// extractor, but this is the last gate before a path reaches
				// `adapter.writeBinary`. A traversal key here would write
				// outside the `images/` folder, so re-validate rather than
				// trust the caller.
				const safeRel = safeImageKey(relPath);
				if (safeRel === null) {
					log.warn('Refusing to write unsafe image path:', relPath);
					continue;
				}
				const targetPath = `${imagesDir}/${safeRel}`;
				// Ensure nested subdirs like `images/sub/foo.jpg` are created.
				const targetDir = targetPath.includes('/')
					? targetPath.slice(0, targetPath.lastIndexOf('/'))
					: '';
				if (
					targetDir &&
					targetDir !== imagesDir &&
					!(await adapter.exists(targetDir))
				) {
					await adapter.mkdir(targetDir);
				}
				await adapter.writeBinary(targetPath, buf);
			}
		}

		const existing = this.vault.getAbstractFileByPath(mdPath);
		if (existing instanceof TFile) {
			await this.vault.modify(existing, mdContent);
		} else {
			await this.vault.create(mdPath, mdContent);
		}
	}

	private pushLog(entry: string): void {
		this.logEntries.push(`[${clockNow()}] ${entry}`);
		// 上限保护：再长的转换也不会把日志撑爆内存。
		if (this.logEntries.length > 200) this.logEntries.shift();
	}

	private emit(): void {
		const snapshot = this.getSnapshot();
		for (const listener of [...this.listeners]) listener(snapshot);
	}
}

function clockNow(): string {
	const now = new Date();
	const pad = (n: number): string => n.toString().padStart(2, '0');
	return `${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}`;
}

function isCode(code: string | number, digits: string): boolean {
	return String(code) === digits || code === -Number(digits);
}

/**
 * 把错误映射为"人话 + 下一步 + 是否可重试 / 是否需要去设置"。
 *
 * 分类依据评审建议：429 / 队列满 / 服务不可用 / 超时 / poll-empty 可重试；
 * Token 失效与超页数（自动拆分）指向设置；配额与文件过大不可重试。
 */
export function classifyFailure(
	err: unknown,
	phase: ProgressPhase,
	elapsedMs: number,
): Omit<ConversionFailure, 'log'> {
	if (err instanceof ConversionError) {
		return {
			message: err.message,
			nextStep: err.settingsRelated
				? t('failureNextAutoSplit')
				: t('failureNextFollowHint'),
			code: err.code,
			technical: `${err.code}: ${err.message}`,
			retryable: err.code === 'part-failed',
			settingsRelated: err.settingsRelated,
			phase,
			elapsedMs,
		};
	}
	if (err instanceof MinerUError) {
		const code = err.code;
		const base = {
			message: localizeApiError(err),
			code,
			technical: `${String(code)}${
				err.httpStatus !== undefined ? ` (HTTP ${err.httpStatus})` : ''
			}: ${err.message}`,
			phase,
			elapsedMs,
		};
		if (code === 'A0202' || code === 'A0211') {
			return {
				...base,
				retryable: false,
				settingsRelated: true,
				nextStep: t('failureNextToken'),
			};
		}
		if (code === 'page-limit') {
			return {
				...base,
				retryable: false,
				settingsRelated: true,
				nextStep: t('failureNextAutoSplit'),
			};
		}
		if (code === 'rate-limit') {
			return {
				...base,
				retryable: true,
				settingsRelated: false,
				nextStep: t('failureNextWait'),
			};
		}
		if (isCode(code, '60018')) {
			return {
				...base,
				retryable: false,
				settingsRelated: false,
				nextStep: t('failureNextQuota'),
			};
		}
		if (isCode(code, '60005')) {
			return {
				...base,
				retryable: false,
				settingsRelated: false,
				nextStep: t('failureNextTooLarge'),
			};
		}
		return {
			...base,
			retryable: true,
			settingsRelated: false,
			nextStep: t('failureNextRetry'),
		};
	}
	const message = err instanceof Error ? err.message : String(err);
	return {
		message,
		nextStep: t('failureNextRetry'),
		technical: message,
		retryable: true,
		settingsRelated: false,
		phase,
		elapsedMs,
	};
}
