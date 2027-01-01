import { App, ConfirmationModal } from 'obsidian';

export interface ConfirmOptions {
	title: string;
	/** 必须写清具体后果（会中止什么、不会写入什么），不要泛泛问"确定吗"。 */
	description: string;
	confirmLabel: string;
	cancelLabel: string;
	destructive?: boolean;
	/** 可选：在描述上方放一个 lucide 警示 / 提示图标。 */
	icon?: string;
}

/**
 * 通用确认框（Obsidian 1.13 官方 ConfirmationModal）。
 * 默认焦点放在取消按钮上，误按回车不会执行危险动作；Esc / 关闭视为取消。
 */
export function confirmAction(app: App, options: ConfirmOptions): Promise<boolean> {
	return new Promise<boolean>((resolve) => {
		new ActionConfirmModal(app, options, resolve).open();
	});
}

class ActionConfirmModal extends ConfirmationModal {
	private settled = false;

	constructor(
		app: App,
		private readonly options: ConfirmOptions,
		private readonly settle: (confirmed: boolean) => void,
	) {
		super(app);
		if (options.destructive) this.addClass('mineru-destructive-modal');
	}

	override async onOpen(): Promise<void> {
		await super.onOpen();
		const { contentEl, titleEl } = this;
		titleEl.setText(this.options.title);
		contentEl.createEl('p', { text: this.options.description });

		// 取消在左（默认焦点），确认 / 危险动作放最右。
		this.addButton((btn) => {
			btn
				.setCancel()
				.setInitialFocus()
				.setButtonText(this.options.cancelLabel)
				.onClick(() => {
					this.resolve(false);
				});
		});

		this.addButton((btn) => {
			// 先图标后文案，与 ConflictModal 保持一致（避免图标调用覆盖文案）。
			if (this.options.destructive) btn.setDestructive();
			if (this.options.icon) btn.setIcon(this.options.icon);
			btn.setButtonText(this.options.confirmLabel).onClick(() => {
				this.resolve(true);
			});
		});
	}

	onClose(): void {
		super.onClose();
		// Esc / 关闭按钮视为取消。
		this.resolve(false);
	}

	private resolve(confirmed: boolean): void {
		if (this.settled) return;
		this.settled = true;
		this.settle(confirmed);
	}
}
