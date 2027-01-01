import { TAbstractFile, TFile } from 'obsidian';
import { SUPPORTED_EXTENSIONS } from './constants';

/**
 * True if this file's extension is in the MinerU supported set. Case-insensitive.
 */
export function isSupportedFile(file: TAbstractFile): file is TFile {
	if (!(file instanceof TFile)) return false;
	const ext = file.extension.toLowerCase();
	return SUPPORTED_EXTENSIONS.has(ext);
}
