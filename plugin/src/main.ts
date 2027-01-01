import { Plugin } from 'obsidian';
import {
	DEFAULT_SETTINGS,
	MinerUConverterSettingTab,
	type MinerUConverterSettings,
} from './settings';
import { registerConvertFileCommand } from './commands/convertFile';
import { PLUGIN_ID } from './utils/constants';

/**
 * `app.setting` 是 Obsidian 的内部设置管理器（公开类型里没有声明）。
 * 只用到两个方法：打开设置窗口、切到指定插件页。
 */
interface AppWithSettingManager {
	setting?: {
		open(): void;
		openTabById(id: string): void;
	};
}

export default class MinerUConverterPlugin extends Plugin {
	settings!: MinerUConverterSettings;
	/**
	 * Vault paths of conversions currently in flight. Guards against a second
	 * right-click on the same file running a parallel conversion and silently
	 * overwriting the first result.
	 */
	readonly inFlight = new Set<string>();

	private settingTab: MinerUConverterSettingTab | null = null;

	async onload(): Promise<void> {
		await this.loadSettings();

		// Settings tab
		this.settingTab = new MinerUConverterSettingTab(this.app, this);
		this.addSettingTab(this.settingTab);

		// Right-click menu + command palette
		registerConvertFileCommand(this);
	}

	onunload(): void {
		// Obsidian auto-cleans up registered events, intervals, and DOM
		// listeners — nothing else to do here.
	}

	/** Open this plugin's settings tab and put focus on the Token field. */
	openSettings(): void {
		const setting = (this.app as unknown as AppWithSettingManager).setting;
		if (!setting) return;
		setting.open();
		setting.openTabById(PLUGIN_ID);
		// 设置页渲染是异步的：下一帧后再把焦点落到 Token 输入框。
		window.setTimeout(() => this.settingTab?.focusTokenInput(), 100);
	}

	async loadSettings(): Promise<void> {
		this.settings = Object.assign(
			{},
			DEFAULT_SETTINGS,
			(await this.loadData()) as Partial<MinerUConverterSettings>,
		);
	}

	async saveSettings(): Promise<void> {
		await this.saveData(this.settings);
	}
}
