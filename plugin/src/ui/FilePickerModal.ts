import { App, SuggestModal, TFile } from 'obsidian';
import { t } from '../i18n/helpers';

/**
 * 从 Vault 里挑一个受支持的文件再转换。
 *
 * 命令面板的「转换当前文件」用 checkCallback —— 当前不是受支持文件时命令
 * 直接消失（在笔记里搜 MinerU 会得到「未找到命令」）。这条选择器入口是
 * 常驻命令：任何时刻都在，不依赖当前活动文件，分类筛选使用原生 SuggestModal。
 */
export class FilePickerModal extends SuggestModal<TFile> {
	constructor(
		app: App,
		private readonly files: readonly TFile[],
		private readonly onChoose: (file: TFile) => void,
	) {
		super(app);
		this.setPlaceholder(t('pickerPlaceholder'));
		this.emptyStateText = t('pickerEmpty');
		this.limit = 200;
	}

	getSuggestions(query: string): TFile[] {
		const terms = query
			.trim()
			.toLowerCase()
			.split(/\s+/)
			.filter((term) => term.length > 0);
		if (terms.length === 0) return [...this.files];
		return this.files.filter((file) => {
			const path = file.path.toLowerCase();
			return terms.every((term) => path.includes(term));
		});
	}

	renderSuggestion(file: TFile, el: HTMLElement): void {
		el.createDiv({ cls: 'mineru-picker-name', text: file.name });
		if (file.path !== file.name) {
			el.createDiv({ cls: 'mineru-picker-path', text: file.path });
		}
	}

	onChooseSuggestion(file: TFile): void {
		this.onChoose(file);
	}
}
