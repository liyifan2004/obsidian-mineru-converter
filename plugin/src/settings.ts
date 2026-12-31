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
 * Settings tab with two renderers over one schema:
 *
 *   - {@link getSettingDefinitions} — declarative API used by Obsidian 1.13+.
 *     Renders the settings and indexes them in the settings search. Values are
 *     bound to `plugin.settings` through getControlValue/setControlValue.
 *   - {@link display} — imperative fallback for Obsidian 1.5–1.12 (this
 *     plugin's minAppVersion), where the declarative API doesn't exist.
 *
 * On 1.13+ Obsidian bypasses display() entirely once getSettingDefinitions()
 * is present, so both can coexist without double rendering.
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
						// 命令式路径也要加同一个类，两边观感才一致。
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

	display(): void {
		const { containerEl } = this;
		containerEl.empty();

		// Heading
		new Setting(containerEl)
			.setName(t('settingsSection'))
			.setHeading();

		// How-to hint
		//
		// 说明是 4 条编号步骤，每条要占一行 —— Obsidian 的描述区默认
		// `white-space: normal`，换行会被折掉。`mineru-howto` 类把它
		// 改成 `pre-line`。两条路径都要加，否则两边观感不一致。
		const hintSetting = new Setting(containerEl)
			.setName(t('settingsHintTitle'))
			.setDesc(t('settingsHintBody'));
		hintSetting.descEl.addClass('mineru-howto');

		// API Token
		this.addTokenControls(
			new Setting(containerEl)
				.setName(t('settingsTokenName'))
				.setDesc(t('settingsTokenDesc')),
		);

		// Model version
		new Setting(containerEl)
			.setName(t('settingsModelName'))
			.setDesc(t('settingsModelDesc'))
			.addDropdown((dd) =>
				dd
					.addOption('vlm', t('modelVlm'))
					.addOption('pipeline', t('modelPipeline'))
					.addOption('MinerU-HTML', t('modelHtml'))
					.setValue(this.plugin.settings.modelVersion)
					.onChange(async (value) => {
						this.plugin.settings.modelVersion = value as ModelVersion;
						await this.plugin.saveSettings();
					}),
			);

		// Language
		new Setting(containerEl)
			.setName(t('settingsLanguageName'))
			.setDesc(t('settingsLanguageDesc'))
			.addDropdown((dd) => {
				dd.addOption('ch', t('langCh'))
					.addOption('en', t('langEn'))
					.addOption('ch_server', t('langChServer'))
					.addOption('japan', t('langJapan'))
					.addOption('korean', t('langKorean'))
					.addOption('latin', t('langLatin'))
					.addOption('chinese_cht', t('langChineseCht'))
					.setValue(this.plugin.settings.language)
					.onChange(async (value) => {
						this.plugin.settings.language = value;
						await this.plugin.saveSettings();
					});
			});

		// Formula
		new Setting(containerEl)
			.setName(t('settingsFormulaName'))
			.setDesc(t('settingsFormulaDesc'))
			.addToggle((tg) =>
				tg
					.setValue(this.plugin.settings.enableFormula)
					.onChange(async (value) => {
						this.plugin.settings.enableFormula = value;
						await this.plugin.saveSettings();
					}),
			);

		// Table
		new Setting(containerEl)
			.setName(t('settingsTableName'))
			.setDesc(t('settingsTableDesc'))
			.addToggle((tg) =>
				tg
					.setValue(this.plugin.settings.enableTable)
					.onChange(async (value) => {
						this.plugin.settings.enableTable = value;
						await this.plugin.saveSettings();
					}),
			);

		// Auto-split oversized PDFs
		new Setting(containerEl)
			.setName(t('settingsAutoSplitName'))
			.setDesc(t('settingsAutoSplitDesc'))
			.addToggle((tg) =>
				tg
					.setValue(this.plugin.settings.autoSplitLargePdf)
					.onChange(async (value) => {
						this.plugin.settings.autoSplitLargePdf = value;
						await this.plugin.saveSettings();
					}),
			);
	}

	/** Token input + "Test connection" button. Shared by both render paths. */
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
			.addButton((button) =>
				button
					.setIcon('eye')
					.setTooltip(t('settingsShowToken'))
					.onClick(() => {
						const input = this.tokenInputEl;
						if (!input) return;
						const reveal = input.type === 'password';
						input.type = reveal ? 'text' : 'password';
						button.setIcon(reveal ? 'eye-off' : 'eye');
						button.setTooltip(
							reveal ? t('settingsHideToken') : t('settingsShowToken'),
						);
					}),
			)
			.addButton((button) =>
				button
					.setButtonText(t('settingsTestConnection'))
					.onClick(async () => {
						if (!this.plugin.settings.apiToken) {
							new Notice(t('noApiToken'));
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
