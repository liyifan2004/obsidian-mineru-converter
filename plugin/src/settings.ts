import {
	App,
	PluginSettingTab,
	Setting,
	type ExtraButtonComponent,
	type SettingDefinitionItem,
} from 'obsidian';
import type MinerUConverterPlugin from './main';
import { t } from './i18n/helpers';
import { MinerUClient } from './api/MinerUClient';
import type { LanguageCode, ModelVersion } from './api/types';
import { MINERU_TOKEN_URL } from './utils/constants';
import { copyToClipboard } from './utils/clipboard';
import { showNotice } from './ui/notices';

export interface MinerUConverterSettings {
	apiToken: string;
	modelVersion: ModelVersion;
	language: LanguageCode;
	enableFormula: boolean;
	enableTable: boolean;
	/**
	 * Split PDFs longer than {@link MAX_PAGES_PER_PDF} into parts, convert each
	 * part, and merge the Markdown back into one file.
	 */
	autoSplitLargePdf: boolean;
}

export const DEFAULT_SETTINGS: MinerUConverterSettings = {
	apiToken: '',
	modelVersion: 'vlm',
	language: 'ch',
	enableFormula: true,
	enableTable: true,
	autoSplitLargePdf: true,
};

/**
 * Settings tab rendered through the declarative API ({@link getSettingDefinitions}),
 * available on Obsidian 1.13+ (this plugin's minAppVersion). Obsidian renders
 * the rows and indexes them in settings search; values are bound to
 * `plugin.settings` through getControlValue/setControlValue. Custom rows use
 * the `render` hook.
 *
 * 单分组（文档转换）且按官方规则不加分组标题。
 */
export class MinerUConverterSettingTab extends PluginSettingTab {
	/** Token 输入框 —— 显示 / 隐藏、复制、聚焦都要改它。 */
	private tokenInputEl: HTMLInputElement | undefined;
	/** Token 行本身 —— 在它下面显示原生内联校验错误。 */
	private tokenSetting: Setting | undefined;
	private tokenSettingEl: HTMLElement | undefined;
	private tokenContainerEl: HTMLElement | undefined;
	private eyeButton: ExtraButtonComponent | undefined;
	private copyButton: ExtraButtonComponent | undefined;
	private tokenRevealed = false;
	private tokenInputFocused = false;

	constructor(app: App, private readonly plugin: MinerUConverterPlugin) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: 'group',
				items: [
					{
						name: t('settingsHintTitle'),
						searchable: false,
						render: (setting: Setting) => this.buildHowtoBlock(setting),
					},
					{
						name: t('settingsTokenName'),
						// 纯文本版本供设置搜索索引；render 里会重建成带可点链接的 DOM。
						desc: `${t('settingsTokenDescPrefix')}${MINERU_TOKEN_URL}${t(
							'settingsTokenDescSuffix',
						)}`,
						render: (setting: Setting) => {
							this.buildTokenDesc(setting);
							this.addTokenControls(setting);
						},
					},
					{
						name: t('settingsModelName'),
						desc: t('settingsModelDesc'),
						control: {
							key: 'modelVersion',
							type: 'dropdown',
							options: {
								vlm: t('modelVlm'),
								pipeline: t('modelPipeline'),
								'MinerU-HTML': t('modelHtml'),
							},
						},
					},
					{
						name: t('settingsLanguageName'),
						desc: t('settingsLanguageDesc'),
						control: {
							key: 'language',
							type: 'dropdown',
							options: {
								ch: t('langCh'),
								en: t('langEn'),
								ch_server: t('langChServer'),
								japan: t('langJapan'),
								korean: t('langKorean'),
								latin: t('langLatin'),
								chinese_cht: t('langChineseCht'),
							},
						},
					},
					{
						name: t('settingsFormulaName'),
						desc: t('settingsFormulaDesc'),
						control: { key: 'enableFormula', type: 'toggle' },
					},
					{
						name: t('settingsTableName'),
						desc: t('settingsTableDesc'),
						control: { key: 'enableTable', type: 'toggle' },
					},
					{
						name: t('settingsAutoSplitName'),
						desc: t('settingsAutoSplitDesc'),
						control: { key: 'autoSplitLargePdf', type: 'toggle' },
					},
				],
			},
		];
	}

	/** Storage binding for declarative controls: read from `plugin.settings`. */
	override getControlValue(key: string): unknown {
		return (this.plugin.settings as unknown as Record<string, unknown>)[key];
	}

	/** Storage binding for declarative controls: write + persist. */
	override async setControlValue(key: string, value: unknown): Promise<void> {
		(this.plugin.settings as unknown as Record<string, unknown>)[key] = value;
		await this.plugin.saveSettings();
	}

	/** 把焦点放到 Token 输入框（设置页「去填 Token」与「打开设置」动作共用）。 */
	focusTokenInput(): void {
		this.tokenInputEl?.focus();
	}

	// ---------- how-to block ----------

	/** 使用说明：带底色的信息块 + 语义化有序列表（窄窗续行自动悬挂缩进）。 */
	private buildHowtoBlock(setting: Setting): void {
		setting.descEl.empty();
		setting.descEl.addClass('mineru-howto');
		const block = setting.descEl.createDiv({ cls: 'mineru-howto-block' });
		const list = block.createEl('ol', { cls: 'mineru-howto-steps' });

		const steps: Array<{ text: string; fillTokenAction?: boolean }> = [
			{ text: t('howtoStep1'), fillTokenAction: true },
			{ text: t('howtoStep2') },
			{ text: t('howtoStep3') },
			{ text: t('howtoStep4') },
		];
		for (const step of steps) {
			const li = list.createEl('li');
			li.createSpan({ text: step.text });
			if (step.fillTokenAction) {
				const btn = li.createEl('button', {
					cls: 'mineru-link-button',
					text: t('howtoFillToken'),
					attr: { type: 'button' },
				});
				btn.addEventListener('click', () => this.focusTokenInput());
			}
		}
	}

	// ---------- token row ----------

	/** Token 描述：短描述 + 可点击的申请地址（已核对：mineru.net/apiManage/token）。 */
	private buildTokenDesc(setting: Setting): void {
		setting.descEl.empty();
		setting.descEl.addClass('mineru-token-desc');
		setting.descEl.createSpan({ text: t('settingsTokenDescPrefix') });
		const link = setting.descEl.createEl('a', {
			cls: 'external-link mineru-token-link',
			text: MINERU_TOKEN_URL,
			attr: {
				href: MINERU_TOKEN_URL,
				target: '_blank',
				rel: 'noopener noreferrer',
			},
		});
		link.addEventListener('click', (event) => {
			event.preventDefault();
			window.open(MINERU_TOKEN_URL, '_blank', 'noopener');
		});
		setting.descEl.createSpan({ text: t('settingsTokenDescSuffix') });
	}

	/** Token input + reveal + copy + "Test connection" button. */
	private addTokenControls(setting: Setting): void {
		this.tokenSetting = setting;
		this.tokenRevealed = false;
		this.tokenInputFocused = false;

		setting.settingEl.addClass('mineru-token-setting');
		this.tokenSettingEl = setting.settingEl;
		setting.controlEl.addClass('mineru-token-row');
		this.tokenContainerEl = setting.controlEl;

		setting.addText((text) => {
			text
				.setPlaceholder(t('settingsTokenPlaceholder'))
				.setValue(this.plugin.settings.apiToken)
				.onChange(async (value) => {
					this.plugin.settings.apiToken = value.trim();
					await this.plugin.saveSettings();
					// 输入变化即清掉旧的内联校验错误。
					this.showTokenError(null);
					if (!this.plugin.settings.apiToken && this.tokenRevealed) {
						this.setRevealState(false);
					}
					this.updateTokenButtons();
				});
			const input = text.inputEl;
			// Mask by default; show toggle via input type.
			input.type = 'password';
			input.autocomplete = 'off';
			input.spellcheck = false;
			input.addClass('mineru-token-input');
			input.setAttribute('aria-label', t('settingsTokenName'));
			input.setAttribute('aria-invalid', 'false');
			// 只有用户主动点击输入框 / 切换明文时才展开到整行，让 59 字符的
			// Token 能看全（控制器裁定 #3）。校验失败时的程序化 focus 不展开，
			// 避免有值 / 无值两态的布局跳变。
			input.addEventListener('focus', () => {
				this.tokenInputFocused = true;
			});
			input.addEventListener('blur', () => {
				this.tokenInputFocused = false;
				if (!this.tokenRevealed) this.setExpanded(false);
			});
			input.addEventListener('click', () => {
				this.setExpanded(true);
			});
			this.tokenInputEl = input;
		});

		// 显示 / 隐藏 Token（原生 clickable-icon 次要按钮）。
		setting.addExtraButton((button) => {
			button
				.setIcon('eye')
				.setTooltip(t('settingsShowToken'))
				.onClick(() => this.toggleTokenReveal());
			const el = button.extraSettingsEl;
			el.setAttribute('aria-pressed', 'false');
			el.setAttribute('aria-label', t('settingsShowToken'));
			el.setAttribute('data-tooltip-position', 'top');
			el.addClass('mineru-icon-button', 'mineru-reveal-button');
			this.eyeButton = button;
		});

		// 复制 Token（只读动作，不需要确认）。
		setting.addExtraButton((button) => {
			button
				.setIcon('copy')
				.setTooltip(t('settingsCopyToken'))
				.onClick(() => {
					if (!this.plugin.settings.apiToken) return;
					void copyToClipboard(
						this.plugin.settings.apiToken,
						t('settingsTokenCopied'),
					);
				});
			const el = button.extraSettingsEl;
			el.setAttribute('aria-label', t('settingsCopyToken'));
			el.setAttribute('data-tooltip-position', 'top');
			el.addClass('mineru-icon-button', 'mineru-copy-button');
			this.copyButton = button;
		});

		setting.addButton((button) =>
			button
				.setButtonText(t('settingsTestConnection'))
				.setCta()
				.onClick(async () => {
					if (!this.plugin.settings.apiToken) {
						// 字段级校验内联在输入框下方；不再把错误飘到窗口右上角。
						this.showTokenError(t('tokenRequired'));
						this.tokenInputEl?.focus();
						return;
					}
					this.showTokenError(null);
					button.setDisabled(true);
					button.setButtonText(t('settingsTesting'));
					const client = new MinerUClient(
						{
							token: this.plugin.settings.apiToken,
							modelVersion: this.plugin.settings.modelVersion,
							language: this.plugin.settings.language,
							enableFormula: this.plugin.settings.enableFormula,
							enableTable: this.plugin.settings.enableTable,
						},
						this.app.vault,
					);
					const { ok, message } = await client.testConnection();
					button.setDisabled(false);
					button.setButtonText(t('settingsTestConnection'));
					showNotice(message, {
						tone: ok ? 'success' : 'error',
						icon: ok ? 'circle-check' : 'circle-alert',
						timeout: ok ? 4000 : 8000,
					});
				}),
		);

		// F2：长安全提示挪到输入框下方的一行小字。
		setting.controlEl.createDiv({
			cls: 'setting-item-description mineru-token-note',
			text: t('settingsTokenSecurityNote'),
		});

		this.updateTokenButtons();
	}

	private toggleTokenReveal(): void {
		const input = this.tokenInputEl;
		if (!input || !this.plugin.settings.apiToken) return;
		const reveal = input.type === 'password';
		input.type = reveal ? 'text' : 'password';
		this.setRevealState(reveal);
		if (reveal) {
			// 光标移到末尾，长 Token 的结尾（最容易粘错的字符）也能看到。
			const len = input.value.length;
			input.setSelectionRange(len, len);
			this.setExpanded(true);
		} else if (!this.tokenInputFocused) {
			this.setExpanded(false);
		}
	}

	/** 展开 / 收起 Token 行：整行折到说明下方，输入框占满卡片宽度（59 字符可见）。 */
	private setExpanded(expanded: boolean): void {
		for (const el of [this.tokenSettingEl, this.tokenContainerEl]) {
			if (!el) continue;
			if (expanded) el.addClass('is-expanded');
			else el.removeClass('is-expanded');
		}
	}

	private setRevealState(reveal: boolean): void {
		this.tokenRevealed = reveal;
		const input = this.tokenInputEl;
		if (input) {
			if (reveal) input.addClass('is-revealed');
			else {
				input.removeClass('is-revealed');
				this.showTokenError(null);
			}
		}
		this.eyeButton?.setIcon(reveal ? 'eye-off' : 'eye');
		this.eyeButton?.setTooltip(
			reveal ? t('settingsHideToken') : t('settingsShowToken'),
		);
		const el = this.eyeButton?.extraSettingsEl;
		el?.setAttribute('aria-pressed', String(reveal));
		el?.setAttribute(
			'aria-label',
			reveal ? t('settingsHideToken') : t('settingsShowToken'),
		);
	}

	/** 空 Token 时禁用展示 / 复制按钮（不让点了没反应）。 */
	private updateTokenButtons(): void {
		const hasToken = this.plugin.settings.apiToken.length > 0;
		this.eyeButton?.setDisabled(!hasToken);
		this.copyButton?.setDisabled(!hasToken);
	}

	/** 内联校验错误：原生 `Setting.setErrorMessage` + 输入框 is-invalid 状态。 */
	private showTokenError(message: string | null): void {
		const input = this.tokenInputEl;
		this.tokenSetting?.setErrorMessage(message);
		if (message) {
			input?.addClass('is-invalid');
			input?.setAttribute('aria-invalid', 'true');
		} else {
			input?.removeClass('is-invalid');
			input?.setAttribute('aria-invalid', 'false');
		}
	}
}
