import { App, Modal } from 'obsidian';
import {
	STAGE_KEYS,
	stageLabel,
	stageOfPhase,
	type ConversionTask,
	type StageKey,
	type TaskSnapshot,
} from '../conversion/ConversionTask';
import { t } from '../i18n/helpers';
import { formatElapsed } from '../utils/format';

/** 模态框把用户的意图交回会话；模态框本身不中止任何东西。 */
export interface ProgressModalActions {
	/** 模态框关闭（后台按钮 / Esc / 关闭按钮）；任务仍在跑时由会话转入后台。 */
	onClosed: () => void;
	/** 点了「取消」——会话先弹确认框，确认后才真正中止。 */
	onCancelRequest: () => void;
	onRetry: () => void;
	onOpenLog: () => void;
	onOpenSettings: () => void;
	onOpenResult: (mdPath: string) => void;
}

/**
 * 长任务进度弹窗 —— 只是 ConversionTask 快照的一个视图。
 *
 * 关键行为：
 * - 关闭（Esc / × / 后台运行）绝不中止任务：会话会把它转入后台并给出带动作的通知。
 * - 只有点「取消」并经确认后才会中止。
 * - 显示当前阶段轨道（准备 / 上传 / 解析 / 合并 / 写入）、已用时与可取消性。
 * - 失败态给「重试」「查看日志」，与设置相关的失败额外给「打开设置」。
 */
export class ProgressModal extends Modal {
	private unsubscribe: (() => void) | null = null;
	private ticker: number | null = null;

	private pathEl!: HTMLDivElement;
	private stagesEl!: HTMLOListElement;
	private stageEls = new Map<StageKey, HTMLLIElement>();
	private statusEl!: HTMLDivElement;
	private failureEl!: HTMLDivElement;
	private failureMessageEl!: HTMLDivElement;
	private failureNextEl!: HTMLDivElement;
	private metaEl!: HTMLDivElement;
	private detailEl!: HTMLDivElement;
	private progressEl!: HTMLDivElement;
	private progressBarEl!: HTMLDivElement;
	private actionsEl!: HTMLDivElement;
	private hintEl!: HTMLDivElement;

	private backgroundBtn!: HTMLButtonElement;
	private cancelBtn!: HTMLButtonElement;
	private retryBtn!: HTMLButtonElement;
	private settingsBtn!: HTMLButtonElement;
	private logBtn!: HTMLButtonElement;
	private openBtn!: HTMLButtonElement;
	private closeBtn!: HTMLButtonElement;

	constructor(
		app: App,
		private readonly task: ConversionTask,
		private readonly actions: ProgressModalActions,
	) {
		super(app);
	}

	onOpen(): void {
		this.buildDom();
		this.render(this.task.getSnapshot());
		this.unsubscribe = this.task.subscribe((snapshot) => this.render(snapshot));
		// 已用时每秒走一格（不必等下一次轮询更新）。
		this.ticker = window.setInterval(() => {
			const snapshot = this.task.getSnapshot();
			if (snapshot.status === 'running' || snapshot.status === 'idle') {
				this.metaEl.setText(this.metaText(snapshot));
			}
		}, 1000);
	}

	onClose(): void {
		this.unsubscribe?.();
		this.unsubscribe = null;
		if (this.ticker !== null) {
			window.clearInterval(this.ticker);
			this.ticker = null;
		}
		this.contentEl.empty();
		this.actions.onClosed();
	}

	// ---------- DOM ----------

	private buildDom(): void {
		const { contentEl } = this;

		this.pathEl = contentEl.createDiv({ cls: 'mineru-path' });

		this.stagesEl = contentEl.createEl('ol', {
			cls: 'mineru-stages',
			attr: { 'aria-label': t('progressStagesLabel') },
		});
		for (const key of STAGE_KEYS) {
			const li = this.stagesEl.createEl('li', {
				cls: 'mineru-stage',
				attr: { 'data-stage': key },
			});
			li.createSpan({
				cls: 'mineru-stage-marker',
				attr: { 'aria-hidden': 'true' },
			});
			li.createSpan({ cls: 'mineru-stage-label', text: stageLabel(key) });
			this.stageEls.set(key, li);
		}

		this.progressEl = contentEl.createDiv({
			cls: 'mineru-progress',
			attr: {
				role: 'progressbar',
				'aria-valuemin': '0',
				'aria-valuemax': '100',
				'aria-label': t('progressTitle'),
			},
		});
		this.progressBarEl = this.progressEl.createDiv({
			cls: 'mineru-progress-bar',
		});

		this.statusEl = contentEl.createDiv({
			cls: 'mineru-status',
			attr: { role: 'status', 'aria-live': 'polite' },
		});

		this.failureEl = contentEl.createDiv({
			cls: 'mineru-failure',
			attr: { role: 'status', 'aria-live': 'polite' },
		});
		this.failureMessageEl = this.failureEl.createDiv({
			cls: 'mineru-failure-message',
		});
		this.failureNextEl = this.failureEl.createDiv({
			cls: 'mineru-failure-next',
		});

		this.metaEl = contentEl.createDiv({ cls: 'mineru-meta' });
		this.detailEl = contentEl.createDiv({ cls: 'mineru-detail' });

		this.actionsEl = contentEl.createDiv({ cls: 'mineru-actions' });

		this.backgroundBtn = this.actionsEl.createEl('button', {
			text: t('progressBackground'),
			cls: 'mineru-action-left',
		});
		this.backgroundBtn.addEventListener('click', () => this.close());

		this.cancelBtn = this.actionsEl.createEl('button', {
			text: t('progressCancel'),
			cls: 'mod-warning',
		});
		this.cancelBtn.addEventListener('click', () => this.actions.onCancelRequest());

		this.retryBtn = this.actionsEl.createEl('button', {
			text: t('progressRetry'),
		});
		this.retryBtn.addEventListener('click', () => this.actions.onRetry());

		this.settingsBtn = this.actionsEl.createEl('button', {
			text: t('openSettings'),
			cls: 'mod-cta',
		});
		this.settingsBtn.addEventListener('click', () =>
			this.actions.onOpenSettings(),
		);

		this.logBtn = this.actionsEl.createEl('button', {
			text: t('progressViewLog'),
		});
		this.logBtn.addEventListener('click', () => this.actions.onOpenLog());

		this.openBtn = this.actionsEl.createEl('button', {
			text: t('progressOpenResult'),
			cls: 'mod-cta',
		});
		this.openBtn.addEventListener('click', () => this.handleOpenResult());

		this.closeBtn = this.actionsEl.createEl('button', {
			text: t('progressClose'),
		});
		this.closeBtn.addEventListener('click', () => this.close());

		this.hintEl = contentEl.createDiv({ cls: 'mineru-hint' });
		this.hintEl.setText(t('progressCloseHint'));
	}

	private handleOpenResult(): void {
		const mdPath = this.openBtn.dataset.mdPath;
		if (mdPath) this.actions.onOpenResult(mdPath);
		this.close();
	}

	// ---------- rendering ----------

	private render(s: TaskSnapshot): void {
		const running = s.status === 'running' || s.status === 'idle';
		const failed = s.status === 'failed';
		const cancelled = s.status === 'cancelled';
		const done = s.status === 'done';
		const terminal = failed || cancelled || done;

		// 标题跟随状态：不再在失败态还写着「MinerU 转换中」。
		this.titleEl.setText(this.titleFor(s));
		this.pathEl.setText(s.filePath);
		this.renderStages(s);

		this.statusEl.removeClass('is-success', 'is-error', 'is-warning');
		if (done) {
			this.statusEl.addClass('is-success');
			const mdPath = s.mdPath ?? '';
			this.statusEl.setText(
				s.mergedParts > 1
					? t('progressDoneMerged')(mdPath, s.mergedParts)
					: t('progressDone')(mdPath),
			);
		} else if (cancelled) {
			this.statusEl.addClass('is-warning');
			this.statusEl.setText(t('progressCancelledDetail'));
		} else if (!failed) {
			this.statusEl.setText(this.describeRunning(s));
		}
		// 失败态标题已是「转换失败」，隐藏重复的状态横幅；failureEl 以
		// role=status 播报失败原因与下一步。
		setShown(this.statusEl, !failed);
		if (failed) this.statusEl.setText('');

		const failure = failed ? s.failure : undefined;
		setShown(this.failureEl, failure !== undefined);
		if (failure) {
			this.failureMessageEl.setText(failure.message);
			this.failureNextEl.setText(failure.nextStep);
		} else {
			this.failureMessageEl.setText('');
			this.failureNextEl.setText('');
		}

		setShown(this.metaEl, running);
		if (running) this.metaEl.setText(this.metaText(s));

		setShown(this.detailEl, running || done);
		if (running) this.detailEl.setText(this.detailText(s));
		else if (done) this.detailEl.setText(s.mdPath ?? '');

		if (running) this.setProgress(s.ratio);
		else if (done) this.setProgress(1);
		else this.setProgress(s.ratio ?? 0);

		// Running controls
		setShown(this.backgroundBtn, running);
		setShown(this.cancelBtn, running);
		if (running) {
			const cancelling = s.cancelling;
			const saving = s.phase === 'saving';
			this.cancelBtn.disabled = cancelling || saving;
			this.cancelBtn.setText(
				cancelling ? t('progressCancelling') : t('progressCancel'),
			);
		}

		// Terminal controls
		const settingsRelated = failure?.settingsRelated === true;
		setShown(this.retryBtn, failed || cancelled);
		this.retryBtn.toggleClass('mod-cta', !(failed && settingsRelated));

		setShown(this.settingsBtn, failed && settingsRelated);
		setShown(this.logBtn, failed && failure !== undefined);
		setShown(this.openBtn, done && Boolean(s.mdPath));
		if (done && s.mdPath) this.openBtn.dataset.mdPath = s.mdPath;
		setShown(this.closeBtn, terminal);

		setShown(this.hintEl, running);
	}

	private titleFor(s: TaskSnapshot): string {
		switch (s.status) {
			case 'done':
				return t('progressTitleDone');
			case 'failed':
				return t('progressTitleFailed');
			case 'cancelled':
				return t('progressTitleCancelled');
			default:
				return t('progressTitle');
		}
	}

	private renderStages(s: TaskSnapshot): void {
		const current = stageOfPhase(s.phase);
		const currentIndex = STAGE_KEYS.indexOf(current);
		const done = s.status === 'done';
		const failed = s.status === 'failed';
		for (const [key, li] of this.stageEls) {
			const index = STAGE_KEYS.indexOf(key);
			const isDone = done || index < currentIndex;
			const isCurrent = !done && index === currentIndex;
			li.toggleClass('is-done', isDone);
			li.toggleClass('is-current', isCurrent);
			// 失败态在步骤条上标出失败位（不只是标题变红）。
			li.toggleClass('is-failed', failed && isCurrent);
			if (isCurrent) li.setAttribute('aria-current', 'step');
			else li.removeAttribute('aria-current');
		}
	}

	private describeRunning(s: TaskSnapshot): string {
		switch (s.phase) {
			case 'preparing':
				return t('progressPreparing');
			case 'inspecting':
				return t('progressInspecting');
			case 'splitting':
				return t('progressSplitting')(s.current ?? 0, s.total ?? 1);
			case 'submitting':
				return t('progressSubmitting');
			case 'uploading':
				return t('progressUploading')(s.message ?? s.fileName);
			case 'parsing': {
				const cur = s.current ?? 0;
				const tot = s.total ?? 1;
				if (s.chunk) {
					return t('progressPollingChunk')(
						cur,
						tot,
						s.chunk.index,
						s.chunk.total,
					);
				}
				return t('progressPolling')(cur, tot);
			}
			case 'downloading':
				return t('progressDownloading');
			case 'extracting':
				return t('progressExtracting');
			case 'merging':
				return t('progressMerging');
			case 'saving':
				if (s.chunk && s.chunk.index < s.chunk.total) {
					return t('progressPartDone')(s.chunk.index, s.chunk.total);
				}
				return t('progressSaving');
			default:
				return t('progressPreparing');
		}
	}

	private metaText(s: TaskSnapshot): string {
		return `${t('progressElapsed')(formatElapsed(s.elapsedMs))} · ${this.cancelHint(s)}`;
	}

	private cancelHint(s: TaskSnapshot): string {
		if (s.cancelling) return t('progressCancelling');
		if (s.phase === 'saving') return t('progressCancelSaving');
		if (
			s.phase === 'submitting' ||
			s.phase === 'uploading' ||
			s.phase === 'downloading'
		) {
			return t('progressCancelAfterRequest');
		}
		return t('progressCancelReady');
	}

	private detailText(s: TaskSnapshot): string {
		if (s.phase === 'splitting' && s.pages) {
			return t('progressSplitDetail')(s.pages, s.total ?? 1);
		}
		if (s.chunk) {
			return `${t('progressPartOf')(s.chunk.index, s.chunk.total)} · ${s.filePath}`;
		}
		return s.filePath;
	}

	private setProgress(ratio: number | null): void {
		if (ratio == null) {
			this.progressEl.addClass('is-indeterminate');
			this.progressEl.removeAttribute('aria-valuenow');
			this.progressBarEl.setCssProps({ width: '' });
			this.progressBarEl.addClass('is-animating');
			return;
		}
		this.progressEl.removeClass('is-indeterminate');
		this.progressBarEl.removeClass('is-animating');
		const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
		this.progressEl.setAttribute('aria-valuenow', String(pct));
		this.progressBarEl.setCssProps({ width: `${pct}%` });
	}
}

function setShown(el: HTMLElement, shown: boolean): void {
	el.toggleClass('mineru-hidden', !shown);
}
