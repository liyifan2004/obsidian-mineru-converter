import { TFile } from 'obsidian';

/**
 * Returns the sibling .md path for a given TFile, e.g. "notes/foo.pdf" -> "notes/foo.md".
 */
export function siblingMdPath(file: TFile): string {
	return file.path.replace(/\.[^./\\]+$/, '') + '.md';
}
