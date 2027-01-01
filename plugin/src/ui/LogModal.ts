import { App, Modal, setIcon } from 'obsidian';
import {
	stageLabel,
	stageOfPhase,
	type ConversionFailure,
	type TaskSnapshot,
} from '../conversion/ConversionTask';
import { t } from '../i18n/helpers';
import { formatElapsed } from '../utils/format';
import { copyToClipboard } from '../utils/clipboard';

export interface LogModalActions {
	/** 失败后重试（关闭本弹窗后由会话重新开跑）。 */
	onRetry?: () => void;
	/** 仅当失败与设置相关（Token / 自动拆分）时提供。 */
	onOpenSettings?: () => void;
}

/**
 * 失败详情 / 日志弹窗。
 *
 * 失败态在进度弹窗与后台通知里都只给"人话 + 下一步"；技术细节
 * （错误码、原始报错、阶段时间线）收进这里，并提供「复制日志」。
 */
export class LogModal extends Modal {
	constructor(
		app: App,
		private readonly snapshot: TaskSnapshot,
		private readonly actions: LogModalActions = {},
	) {
		super(app);
	}

	onOpen(): void {
		const failure = this.snapshot.failure;
		if (!failure) return;
		const { contentEl, titleEl } = this;
		titleEl.setText(t('logTitle'));

		const msgRow = contentEl.createDiv({ cls: 'mineru-log-message' });
		const iconEl = msgRow.createSpan({ cls: 'mineru-log-message-icon' });
		setIcon(iconEl, 'circle-alert');
		msgRow.createSpan({ cls: 'mineru-log-message-text', text: failure.message });

		const next = contentEl.createDiv({ cls: 'mineru-log-next' });
		next.createDiv({ cls: 'mineru-log-label', text: t('logNextStepLabel') });
		next.createDiv({ cls: 'mineru-log-next-text', text: failure.nextStep });

		const details = contentEl.createDiv({ cls: 'mineru-log-details' });
		details.createDiv({
			cls: 'mineru-log-label',
			text: t('logDetailsLabel'),
		});
		const list = details.createEl('dl', { cls: 'mineru-log-dl' });
		this.addDetail(list, t('logFileLabel'), this.snapshot.filePath);
		this.addDetail(
			list,
			t('logStageLabel'),
			stageLabel(stageOfPhase(failure.phase)),
		);
		this.addDetail(
			list,
			t('logCodeLabel'),
			failure.code !== undefined ? String(failure.code) : '—',
		);
		this.addDetail(
			list,
			t('logElapsedLabel'),
			formatElapsed(failure.elapsedMs),
		);

		const logBlock = contentEl.createDiv({ cls: 'mineru-log-log' });
		logBlock.createDiv({ cls: 'mineru-log-label', text: t('logLogLabel') });
		const pre = logBlock.createEl('pre', { cls: 'mineru-log-pre' });
		pre.setText(failure.log.join('\n'));

		const actionsEl = contentEl.createDiv({ cls: 'mineru-actions' });
		const settingsRelated = failure.settingsRelated;

		if (this.actions.onOpenSettings && settingsRelated) {
			const settingsBtn = actionsEl.createEl('button', {
				text: t('openSettings'),
				cls: 'mod-cta',
			});
			settingsBtn.addEventListener('click', () => {
				this.close();
				this.actions.onOpenSettings?.();
			});
		}

		if (this.actions.onRetry) {
			const retryBtn = actionsEl.createEl('button', {
				text: t('progressRetry'),
				cls: settingsRelated ? undefined : 'mod-cta',
			});
			retryBtn.addEventListener('click', () => {
				this.close();
				this.actions.onRetry?.();
			});
		}

		const copyBtn = actionsEl.createEl('button', {
			text: t('logCopy'),
		});
		copyBtn.addEventListener('click', () => {
			void copyToClipboard(this.buildCopyText(failure), t('logCopied'));
		});

		const closeBtn = actionsEl.createEl('button', {
			text: t('progressClose'),
		});
		closeBtn.addEventListener('click', () => this.close());
	}

	private addDetail(parent: HTMLElement, label: string, value: string): void {
		parent.createEl('dt', { text: label });
		parent.createEl('dd', { text: value });
	}

	private buildCopyText(failure: ConversionFailure): string {
		const lines = [
			`${t('logFileLabel')}: ${this.snapshot.filePath}`,
			`${t('logStageLabel')}: ${stageLabel(stageOfPhase(failure.phase))}`,
			`${t('logCodeLabel')}: ${
				failure.code !== undefined ? String(failure.code) : '—'
			}`,
			`${t('logElapsedLabel')}: ${formatElapsed(failure.elapsedMs)}`,
			`${t('logNextStepLabel')}: ${failure.nextStep}`,
			'',
			failure.message,
			'',
			`${t('logLogLabel')}:`,
			failure.log.join('\n'),
		];
		return lines.join('\n');
	}
}
