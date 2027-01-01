import { Menu, TAbstractFile, TFile } from 'obsidian';
import type MinerUConverterPlugin from '../main';
import {
	COMMAND_ID_CONVERT_FILE,
	COMMAND_ID_CONVERT_FILE_PICKER,
	MAX_FILE_SIZE,
} from '../utils/constants';
import { isSupportedFile } from '../utils/files';
import { siblingMdPath } from '../utils/paths';
import { baseName } from '../utils/format';
import { t } from '../i18n/helpers';
import { ConversionSession } from '../ui/ConversionSession';
import { FilePickerModal } from '../ui/FilePickerModal';
import { promptConflict } from '../ui/ConflictModal';
import { showNotice } from '../ui/notices';
import { Logger } from '../utils/logger';

const log = new Logger('convertFile');

export { isSupportedFile, siblingMdPath };

/**
 * Register the right-click menu item on supported files and the two command
 * palette entries:
 *   1. 「转换当前文件为 Markdown」— only shown when the active file is supported.
 *   2. 「转换文件为 Markdown…」— always available; opens a file picker so the
 *      plugin is reachable while writing a note, without a right-click target.
 */
export function registerConvertFileCommand(plugin: MinerUConverterPlugin): void {
	// 1. File menu (right-click in file explorer / tabs)
	plugin.registerEvent(
		plugin.app.workspace.on(
			'file-menu',
			(menu: Menu, file: TAbstractFile) => {
				if (!isSupportedFile(file)) return;
				menu.addItem((item) => {
					item
						.setTitle(t('menuConvertFile'))
						.setIcon('file-text')
						.onClick(async () => {
							await runConvert(plugin, file);
						});
				});
			},
		),
	);

	// 2. Command palette — current file (only when it is a supported file).
	plugin.addCommand({
		id: COMMAND_ID_CONVERT_FILE,
		name: t('cmdConvertFile'),
		checkCallback: (checking: boolean) => {
			const file = findActiveSupportedFile(plugin);
			if (!file) return false;
			if (!checking) {
				void runConvert(plugin, file);
			}
			return true;
		},
	});

	// 3. Command palette — always available file picker.
	plugin.addCommand({
		id: COMMAND_ID_CONVERT_FILE_PICKER,
		name: t('cmdConvertFilePicker'),
		callback: () => {
			openFilePicker(plugin);
		},
	});
}

/** Open the vault-wide file picker and convert whichever file is chosen. */
export function openFilePicker(plugin: MinerUConverterPlugin): void {
	const files = plugin.app.vault
		.getFiles()
		.filter(isSupportedFile)
		.sort((a, b) => a.path.localeCompare(b.path));
	new FilePickerModal(plugin.app, files, (file) => {
		void runConvert(plugin, file);
	}).open();
}

/**
 * Try to find the currently focused file. Walks all workspace leaves and
 * returns the first supported TFile. Returns null if nothing usable.
 */
function findActiveSupportedFile(
	plugin: MinerUConverterPlugin,
): TFile | null {
	// Most likely: active file in markdown view.
	const activeFile = plugin.app.workspace.getActiveFile();
	if (activeFile && isSupportedFile(activeFile)) return activeFile;

	// Fallback: most recently used leaf.
	const lastMruLeaf = plugin.app.workspace.getMostRecentLeaf();
	if (lastMruLeaf) {
		const view = lastMruLeaf.view;
		// MarkdownView and others expose `file` getter.
		const f = (view as unknown as { file?: TFile }).file;
		if (f && isSupportedFile(f)) return f;
	}
	return null;
}

/**
 * The actual conversion flow: token check -> optional conflict prompt ->
 * conversion session (progress modal + background notifications).
 */
export async function runConvert(
	plugin: MinerUConverterPlugin,
	file: TFile,
): Promise<void> {
	if (!plugin.settings.apiToken) {
		showNotice(t('noApiToken'), {
			tone: 'error',
			icon: 'circle-alert',
			timeout: 0,
			actions: [
				{
					label: t('openSettings'),
					cta: true,
					onClick: (notice) => {
						notice.hide();
						plugin.openSettings();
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

	// One conversion per file at a time: a second concurrent run would upload
	// twice, spend quota twice, and silently overwrite the first result.
	if (plugin.inFlight.has(file.path)) {
		showNotice(t('alreadyConverting')(file.name), {
			tone: 'error',
			icon: 'circle-alert',
			timeout: 4000,
		});
		return;
	}
	plugin.inFlight.add(file.path);
	let handedOff = false;
	try {
		// The file may have been deleted or moved between the menu click and here.
		if (!(plugin.app.vault.getAbstractFileByPath(file.path) instanceof TFile)) {
			showNotice(t('fileNotFound'), {
				tone: 'error',
				icon: 'circle-alert',
				timeout: 6000,
			});
			return;
		}

		// MinerU refuses anything over 200 MB. Say so locally instead of uploading
		// a huge file and getting a generic server error back.
		if (file.stat.size > MAX_FILE_SIZE) {
			showNotice(
				t('fileTooLarge')((file.stat.size / (1024 * 1024)).toFixed(1)),
				{
					tone: 'error',
					icon: 'circle-alert',
					timeout: 8000,
				},
			);
			return;
		}

		// Check sibling .md existence
		const mdPath = siblingMdPath(file);
		const adapter = plugin.app.vault.adapter;
		const exists = await adapter.exists(mdPath);

		if (exists) {
			const choice = await promptConflict(plugin.app, mdPath);
			if (choice === 'cancel') {
				log.debug('User cancelled due to conflict on', mdPath);
				return;
			}
			if (choice === 'skip') {
				showNotice(t('conflictSkipped')(mdPath), {
					tone: 'info',
					icon: 'info',
					timeout: 0,
					actions: [
						{
							label: t('noticeOpenFile')(baseName(mdPath)),
							cta: true,
							onClick: (notice) => {
								notice.hide();
								openExistingMd(plugin, mdPath);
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
			// choice === 'overwrite' → continue
		}

		// Start the conversion session; it owns the progress modal and releases
		// the inFlight lock on any terminal state.
		handedOff = true;
		new ConversionSession(plugin, file).start();
	} finally {
		if (!handedOff) plugin.inFlight.delete(file.path);
	}
}

function openExistingMd(plugin: MinerUConverterPlugin, mdPath: string): void {
	const file = plugin.app.vault.getAbstractFileByPath(mdPath);
	if (file instanceof TFile) {
		void plugin.app.workspace.getLeaf().openFile(file);
	}
}
