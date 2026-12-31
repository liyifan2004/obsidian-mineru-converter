import { Plugin } from 'obsidian';
import {
	DEFAULT_SETTINGS,
	MinerUConverterSettingTab,
	type MinerUConverterSettings,
} from './settings';
import { registerConvertFileCommand } from './commands/convertFile';

export default class MinerUConverterPlugin extends Plugin {
	settings!: MinerUConverterSettings;
	/**
	 * Vault paths of conversions currently in flight. Guards against a second
	 * right-click on the same file running a parallel conversion and silently
	 * overwriting the first result.
	 */
	readonly inFlight = new Set<string>();

	async onload(): Promise<void> {
		await this.loadSettings();

		// Settings tab
		this.addSettingTab(new MinerUConverterSettingTab(this.app, this));

		// Right-click menu + command palette
		registerConvertFileCommand(this);
	}

	onunload(): void {
		// Obsidian auto-cleans up registered events, intervals, and DOM
		// listeners — nothing else to do here.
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