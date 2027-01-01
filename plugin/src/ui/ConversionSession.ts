import { Notice, TFile } from 'obsidian';
import type MinerUConverterPlugin from '../main';
import {
	ConversionTask,
	stageLabel,
	stageOfPhase,
	type ConversionTaskDeps,
	type TaskSnapshot,
} from '../conversion/ConversionTask';
import { ProgressModal, type ProgressModalActions } from './ProgressModal';
import { LogModal } from './LogModal';
import { confirmAction } from './ConfirmModal';
import { showNotice } from './notices';
import { resolveModelVersion } from '../utils/constants';
import { t } from '../i18n/helpers';
import { formatElapsed, truncateLine } from '../utils/format';

/**
 * 一次转换会话的控制器：把不依赖 DOM 的 {@link ConversionTask} 绑定到
 * 前景进度弹窗、后台通知与失败详情弹窗上。
 *
 * 状态规则：
 * - 前景弹窗被关闭（Esc / × / 后台运行）→ 进入后台，弹一条带「查看进度 / 取消转换」的通知，绝不中止。
 * - 取消必须经确认框确认（写明当前阶段、已用时、不会写入任何文件）后才调用 `task.cancel()`。
 * - 后台到达终态 → 弹带动作的通知：成功「打开 Markdown」；失败「重试 / 查看详情 / 关闭」；取消一句提示。
 * - 重试会重新占用 inFlight 并发锁；终态时释放。
 */
export class ConversionSession {
	readonly task: ConversionTask;
	private modal: ProgressModal | null = null;
	private bgRunningNotice: Notice | null = null;
	private terminalHandled = false;
	private readonly actions: ProgressModalActions;

	constructor(
		private readonly plugin: MinerUConverterPlugin,
		private readonly file: TFile,
		deps: ConversionTaskDeps = {},
	) {
		this.task = new ConversionTask(
			plugin.app.vault,
			file,
			plugin.settings,
			deps,
		);
		this.actions = {
			onClosed: () => this.handleModalClosed(),
			onCancelRequest: () => void this.requestCancel(),
			onRetry: () => this.retry(),
			onOpenLog: () => this.openLog(),
			onOpenSettings: () => this.openSettings(),
			onOpenResult: (mdPath) => this.openResult(mdPath),
		};
		this.task.subscribe((snapshot) => this.handleUpdate(snapshot));
	}

	start(): void {
		// HTML 文件强制走 MinerU-HTML 模型：在任务开跑前说一声。
		const resolved = resolveModelVersion(
			this.plugin.settings.modelVersion,
			this.file.name,
		);
		if (resolved !== this.plugin.settings.modelVersion) {
			showNotice(t('htmlModelForced'), {
				tone: 'info',
				icon: 'info',
				timeout: 6000,
			});
		}
		this.openModal();
		this.task.start();
	}

	// ---------- task updates ----------

	private handleUpdate(snapshot: TaskSnapshot): void {
		if (snapshot.status === 'running' || snapshot.status === 'idle') {
			this.terminalHandled = false;
			return;
		}
		if (this.terminalHandled) return;
		this.terminalHandled = true;
		this.plugin.inFlight.delete(this.file.path);
		this.hideBgRunningNotice();
		if (!this.modal) this.notifyBackgroundTerminal(snapshot);
	}

	// ---------- modal lifecycle ----------

	private openModal(): void {
		if (this.modal) return;
		this.hideBgRunningNotice();
		const modal = new ProgressModal(this.plugin.app, this.task, this.actions);
		this.modal = modal;
		modal.open();
	}

	private handleModalClosed(): void {
		this.modal = null;
		// 非终态关闭 = 转入后台（绝不静默中止）。
		if (!this.task.isTerminal()) this.enterBackground();
	}

	private enterBackground(): void {
		if (this.task.isTerminal()) return;
		if (this.bgRunningNotice) return;
		this.bgRunningNotice = showNotice(t('bgRunningNotice')(this.file.path), {
			tone: 'info',
			icon: 'clock',
			timeout: 0,
			actions: [
				{
					label: t('bgViewProgress'),
					cta: true,
					onClick: (notice) => {
						notice.hide();
						this.bgRunningNotice = null;
						this.openModal();
					},
				},
				{
					label: t('bgCancel'),
					onClick: () => {
						void this.requestCancel();
					},
				},
				{
					label: t('noticeDismiss'),
					onClick: (notice) => {
						notice.hide();
						this.bgRunningNotice = null;
					},
				},
			],
		});
	}

	private hideBgRunningNotice(): void {
		this.bgRunningNotice?.hide();
		this.bgRunningNotice = null;
	}

	// ---------- user actions ----------

	private async requestCancel(): Promise<void> {
		if (this.task.isTerminal()) return;
		const snapshot = this.task.getSnapshot();
		if (snapshot.cancelling) return;
		const confirmed = await confirmAction(this.plugin.app, {
			title: t('progressCancelConfirmTitle'),
			description: t('progressCancelConfirmDesc')(
				this.file.path,
				stageLabel(stageOfPhase(snapshot.phase)),
				formatElapsed(snapshot.elapsedMs),
			),
			confirmLabel: t('progressCancelConfirmAction'),
			cancelLabel: t('progressCancelKeep'),
			destructive: true,
		});
		if (!confirmed) return;
		if (this.task.isTerminal()) return;
		this.task.cancel();
	}

	private retry(): void {
		if (!this.task.isTerminal()) return;
		if (this.plugin.inFlight.has(this.file.path)) {
			showNotice(t('alreadyConverting')(this.file.name), {
				tone: 'error',
				icon: 'circle-alert',
				timeout: 4000,
			});
			return;
		}
		this.plugin.inFlight.add(this.file.path);
		this.terminalHandled = false;
		this.hideBgRunningNotice();
		// 后台失败后重试：重新打开进度弹窗；前景失败后重试沿用已开着的弹窗。
		if (!this.modal) this.openModal();
		this.task.retry();
	}

	private openLog(): void {
		const snapshot = this.task.getSnapshot();
		if (!snapshot.failure) return;
		const settingsRelated = snapshot.failure.settingsRelated;
		new LogModal(this.plugin.app, snapshot, {
			onRetry: () => this.retry(),
			onOpenSettings: settingsRelated
				? () => this.openSettings()
				: undefined,
		}).open();
	}

	private openSettings(): void {
		// 不关闭进度弹窗：用户在设置里改好 Token / 自动拆分后，回到失败态直接点「重试」。
		this.plugin.openSettings();
	}

	private openResult(mdPath: string): void {
		const file = this.plugin.app.vault.getAbstractFileByPath(mdPath);
		if (file instanceof TFile) {
			void this.plugin.app.workspace.getLeaf().openFile(file);
		}
	}

	// ---------- background notifications ----------

	private notifyBackgroundTerminal(snapshot: TaskSnapshot): void {
		if (snapshot.status === 'done' && snapshot.mdPath) {
			const mdPath = snapshot.mdPath;
			showNotice(t('bgDoneNotice')(mdPath), {
				tone: 'success',
				icon: 'circle-check',
				timeout: 0,
				actions: [
					{
						label: t('progressOpenResult'),
						cta: true,
						onClick: (notice) => {
							notice.hide();
							this.openResult(mdPath);
						},
					},
					{
						label: t('noticeDismiss'),
						onClick: (notice) => notice.hide(),
					},
				],
			});
			return;
		}
		if (snapshot.status === 'failed' && snapshot.failure) {
			const message = truncateLine(snapshot.failure.message, 120);
			showNotice(t('bgFailedNotice')(message), {
				tone: 'error',
				icon: 'circle-alert',
				timeout: 0,
				actions: [
					{
						label: t('progressRetry'),
						cta: true,
						onClick: (notice) => {
							notice.hide();
							this.retry();
						},
					},
					{
						label: t('bgViewDetails'),
						onClick: (notice) => {
							notice.hide();
							this.openLog();
						},
					},
					{
						label: t('noticeDismiss'),
						onClick: (notice) => notice.hide(),
					},
				],
			});
			return;
		}
		if (snapshot.status === 'cancelled') {
			showNotice(t('bgCancelledNotice'), {
				tone: 'info',
				icon: 'circle-x',
				timeout: 4000,
			});
		}
	}
}
