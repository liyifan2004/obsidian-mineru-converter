import { ConfirmationModal, setIcon } from 'obsidian';
import { t } from '../i18n/helpers';

export type ConflictChoice = 'overwrite' | 'skip' | 'cancel';

/**
 * Asks the user what to do when a sibling `.md` already exists. Returns a
 * Promise resolving to the user's choice.
 *
 * Built on Obsidian's official ConfirmationModal (1.13+). Focus starts on
 * Cancel so a stray Enter cannot overwrite the user's existing note.
 */
export function promptConflict(
	app: ConstructorParameters<typeof ConfirmationModal>[0],
	mdPath: string,
): Promise<ConflictChoice> {
	return new Promise<ConflictChoice>((resolve) => {
		const modal = new ConflictModal(app, mdPath, resolve);
		modal.open();
	});
}

class ConflictModal extends ConfirmationModal {
	private settled = false;

	constructor(
		app: ConstructorParameters<typeof ConfirmationModal>[0],
		private readonly mdPath: string,
		private readonly settle: (choice: ConflictChoice) => void,
	) {
		super(app);
	}

	override async onOpen(): Promise<void> {
		await super.onOpen();
		this.addClass('mineru-destructive-modal');
		const { contentEl, titleEl } = this;
		titleEl.setText(t('conflictTitle'));

		// 图标 + 颜色是"危险"的第二通道（深色主题下按钮填充与背景对比很弱）。
		const warningRow = contentEl.createDiv({ cls: 'mineru-conflict-warning' });
		const iconEl = warningRow.createSpan({
			cls: 'mineru-conflict-warning-icon',
			attr: { 'aria-hidden': 'true' },
		});
		setIcon(iconEl, 'triangle-alert');
		warningRow.createEl('p', { text: t('conflictDesc') });

		// 只读的字面量用标签 + 行内 code，不做成输入框的样子（S11）。
		const target = contentEl.createDiv({ cls: 'mineru-conflict-target' });
		target.createSpan({
			cls: 'mineru-conflict-target-label',
			text: t('conflictTargetLabel'),
		});
		const code = target.createEl('code', { cls: 'mineru-conflict-path' });
		code.setText(this.mdPath);

		// 按钮顺序：取消 / 跳过，不转换 / 覆盖现有文件（危险动作放最右），
		// 默认焦点落在取消上（误按回车不会覆盖）。
		this.addButton((btn) => {
			btn
				.setCancel()
				.setInitialFocus()
				.setButtonText(t('conflictCancel'))
				.onClick(() => {
					this.resolve('cancel');
				});
		});

		this.addButton((btn) => {
			btn.setButtonText(t('conflictSkip')).onClick(() => {
				this.resolve('skip');
			});
		});

		this.addButton((btn) => {
			// 先 setIcon 再 setButtonText：与 Obsidian 1.13 的按钮组件行为一致。
			btn
				.setDestructive()
				.setIcon('triangle-alert')
				.setButtonText(t('conflictOverwrite'))
				.onClick(() => {
					this.resolve('overwrite');
				});
		});
	}

	onClose(): void {
		super.onClose();
		// Dismissal via Esc or the close button resolves as cancel.
		this.resolve('cancel');
	}

	/** Resolve the pending promise exactly once. */
	private resolve(choice: ConflictChoice): void {
		if (this.settled) return;
		this.settled = true;
		this.settle(choice);
	}
}
