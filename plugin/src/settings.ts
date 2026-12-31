import {
	App,
	Notice,
	PluginSettingTab,
	Setting,
	type SettingDefinitionItem,
} from 'obsidian';
import type MinerUConverterPlugin from './main';
import { t } from './i18n/helpers';
import { MinerUClient } from './api/MinerUClient';
import type { LanguageCode, ModelVersion } from './api/types';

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
 */
export class MinerUConverterSettingTab extends PluginSettingTab {
	/**
	 * Token 输入框的元素。
	 *
	 * 「显示 / 隐藏」按钮需要改它的 `type` —— Obsidian 的 `TextComponent`
	 * 没有提供这个开关，只能自己记住这个元素。
	 */
	private tokenInputEl: HTMLInputElement | undefined;

	constructor(app: App, private readonly plugin: MinerUConverterPlugin) {
		super(app, plugin);
	}

	getSettingDefinitions(): SettingDefinitionItem[] {
		return [
			{
				type: 'group',
				// 分组标题不能含插件名 —— 详见 i18n 里 settingsSection 的注释。
				heading: t('settingsSection'),
				items: [
					{
						name: t('settingsHintTitle'),
						desc: t('settingsHintBody'),
						searchable: false,
						// 说明是 4 条编号步骤，每条要占一行 —— Obsidian 的描述区
						// 默认 `white-space: normal`，换行会被折掉。
						// `mineru-howto` 类把它改成 `pre-line`。
						render: (setting: Setting) => {
							setting.descEl.addClass('mineru-howto');
						},
					},
					{
						name: t('settingsTokenName'),
						desc: t('settingsTokenDesc'),
						render: (setting: Setting) => this.addTokenControls(setting),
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

	/** Token input + show/hide button + "Test connection" button. */
	private addTokenControls(setting: Setting): void {
		setting
			.addText((text) => {
				text
					.setPlaceholder(t('settingsTokenPlaceholder'))
					.setValue(this.plugin.settings.apiToken)
					.onChange(async (value) => {
						this.plugin.settings.apiToken = value.trim();
						await this.plugin.saveSettings();
					});
				// Mask by default; show toggle via input type.
				text.inputEl.type = 'password';
				text.inputEl.autocomplete = 'off';
				text.inputEl.spellcheck = false;
				// 记住输入框，后面「显示 / 隐藏」按钮要改它的 type。
				this.tokenInputEl = text.inputEl;
			})
			// 显示 / 隐藏 Token。
			//
			// Token 是 51 个字符的密钥，默认全部显示成圆点。用户唯一能确认
			//「我粘贴对了没有」的办法是数星星 —— 而粘贴时多一个空格、
			//少一个字符都会导致 401，而错误信息只说「Token 无效」，
			//不会说「你多粘了一个空格」。
			//
			// 所以给它一个眼睛按钮：点一下看清原文，再点一下藏回去。
			.addButton((button) => {
				button.buttonEl.setAttribute('aria-pressed', 'false');
				button
					.setIcon('eye')
					.setTooltip(t('settingsShowToken'))
					.onClick(() => {
						const input = this.tokenInputEl;
						if (!input) return;
						const reveal = input.type === 'password';
						input.type = reveal ? 'text' : 'password';
						button.setIcon(reveal ? 'eye-off' : 'eye');
						button.buttonEl.setAttribute('aria-pressed', String(reveal));
						button.setTooltip(
							reveal ? t('settingsHideToken') : t('settingsShowToken'),
						);
					});
			})
			.addButton((button) =>
				button
					.setButtonText(t('settingsTestConnection'))
					.onClick(async () => {
						if (!this.plugin.settings.apiToken) {
							new Notice(t('tokenRequired'));
							this.tokenInputEl?.focus();
							return;
						}
						button.setDisabled(true);
						button.setButtonText('…');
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
						new Notice(message, ok ? 4000 : 8000);
					}),
			);
	}
}
