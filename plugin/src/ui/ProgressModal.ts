import { Modal, Notice, TFile } from 'obsidian';
import { MinerUClient, MinerUError, localizeApiError } from '../api/MinerUClient';
import { DocumentConverter } from '../conversion/DocumentConverter';
import { resolveModelVersion } from '../utils/constants';
import { safeImageKey } from '../utils/zipExtractor';
import { t } from '../i18n/helpers';
import type { MinerUConverterSettings } from '../settings';
import type { ProgressUpdate } from '../api/types';
import { Logger } from '../utils/logger';

const log = new Logger('ProgressModal');

type Mode = 'foreground' | 'background';

/**
 * Modal showing the live status of a single-file conversion. Uses simple DOM
 * nodes (no third-party UI library) and follows Obsidian's CSS variables so
 * it adapts to the user's theme.
 *
 * Lifecycle:
 *   1. User invokes "Convert to Markdown".
 *   2. runConversion() starts in the background of THIS modal.
 *   3a. If the modal is still open when the work finishes, it shows a
 *       "done" screen with [Open Markdown] [Close] buttons.
 *   3b. If the user clicks [Run in background], the modal closes immediately
 *       and the conversion continues; a sticky Notice with an [Open Markdown]
 *       button appears on completion (the file is NOT opened automatically —
 *       that would steal focus).
 *   3c. If the user clicks [Cancel] mid-flight, the work aborts and the modal
 *       closes immediately (no second confirmation screen).
 *   3d. If the user clicks [Open Markdown], the new file opens and the modal
 *       closes automatically.
 *
 * onClose() only aborts the underlying work when:
 *   - We haven't reached a terminal state yet, AND
 *   - We are NOT in background mode (i.e. user dismissed the modal
 *     without explicitly handing off to background).
 */
export class ProgressModal extends Modal {
	private readonly file: TFile;
	private readonly settings: MinerUConverterSettings;
	private readonly vault = this.app.vault;

	private terminal = false;
	private mode: Mode = 'foreground';
	private abortController: AbortController | null = null;
	/** Number of parts the source file was split into; 0 until we know. */
	private mergedParts = 0;
	/** Promise that resolves when the conversion reaches a terminal state. */
	private workDone: Promise<void> = Promise.resolve();

	// UI references (assigned in onOpen)
	private statusEl!: HTMLDivElement;
	private detailEl!: HTMLDivElement;
	private actionsEl!: HTMLDivElement;
	private progressEl!: HTMLDivElement;
	private progressBarEl!: HTMLDivElement;
	private closeBtn!: HTMLButtonElement;
	private openBtn!: HTMLButtonElement;
	private cancelBtn!: HTMLButtonElement;
	private backgroundBtn!: HTMLButtonElement;
	private hintEl!: HTMLDivElement;

	constructor(
		app: ConstructorParameters<typeof Modal>[0],
		file: TFile,
		settings: MinerUConverterSettings,
		/** Called once the conversion reaches a terminal state (done/failed/cancelled). */
		private readonly onTerminal: () => void = () => {},
	) {
		super(app);
		this.file = file;
		this.settings = settings;
	}

	onOpen(): void {
		const { contentEl, titleEl } = this;
		titleEl.setText(t('progressTitle'));

		// Status line — large, prominent. aria-live so screen readers hear
		// phase changes; polite because updates are periodic, not urgent.
		this.statusEl = contentEl.createDiv({
			cls: 'mineru-status',
			attr: { role: 'status', 'aria-live': 'polite' },
		});
		this.statusEl.setText(t('progressSubmitting'));

		// Detail line — smaller, secondary
		this.detailEl = contentEl.createDiv({ cls: 'mineru-detail' });
		this.detailEl.setText(this.file.path);

		// Progress bar — exposed as a semantic progressbar (indeterminate until
		// setProgress receives a ratio).
		this.progressEl = contentEl.createDiv({
			cls: 'mineru-progress',
			attr: {
				role: 'progressbar',
				'aria-valuemin': '0',
				'aria-valuemax': '100',
				'aria-label': t('progressTitle'),
			},
		});
		this.progressBarEl = this.progressEl.createDiv({ cls: 'mineru-progress-bar' });

		// Actions row
		this.actionsEl = contentEl.createDiv({ cls: 'mineru-actions' });

		// [Background] — left-aligned, secondary
		this.backgroundBtn = this.actionsEl.createEl('button', {
			text: t('progressBackground'),
		});
		this.backgroundBtn.addEventListener('click', () => this.handleBackground());

		// [Cancel] — primary negative action while in-flight
		this.cancelBtn = this.actionsEl.createEl('button', {
			text: t('progressCancel'),
			cls: 'mod-warning',
		});
		this.cancelBtn.addEventListener('click', () => this.handleCancel());

		// [Open Markdown] — hidden until done; primary CTA after success
		this.openBtn = this.actionsEl.createEl('button', {
			text: t('progressOpenResult'),
			cls: 'mod-cta',
		});
		this.openBtn.addClass('mineru-hidden');
		this.openBtn.addEventListener('click', () => this.handleOpenResult());

		// [Close] — hidden until terminal; appears for failed/cancelled
		this.closeBtn = this.actionsEl.createEl('button', {
			text: t('progressClose'),
		});
		this.closeBtn.addClass('mineru-hidden');
		this.closeBtn.addEventListener('click', () => this.close());

		// Hint
		this.hintEl = contentEl.createDiv({ cls: 'mineru-hint setting-item-description' });
		this.hintEl.setText(t('progressSingleHint'));

		// Kick off the work.
		this.workDone = this.runConversion();
	}

	onClose(): void {
		// Only abort if user dismissed the modal without handing off to
		// background AND we haven't already finished.
		if (this.mode !== 'background' && !this.terminal) {
			this.abortController?.abort();
		}
		this.contentEl.empty();
	}

	// ---------- logic ----------

	private async runConversion(): Promise<void> {
		this.abortController = new AbortController();

		// HTML input is accepted only by the MinerU-HTML model. Switch per file
		// (and say so) instead of letting the request fail server-side with an
		// error that does not point at the real cause.
		const modelVersion = resolveModelVersion(
			this.settings.modelVersion,
			this.file.name,
		);
		if (modelVersion !== this.settings.modelVersion) {
			new Notice(t('htmlModelForced'), 6000);
		}

		const client = new MinerUClient(
			{
				token: this.settings.apiToken,
				modelVersion,
				language: this.settings.language,
				enableFormula: this.settings.enableFormula,
				enableTable: this.settings.enableTable,
			},
			this.vault,
		);

		// DocumentConverter owns the "split -> parse each part -> merge"
		// pipeline for PDFs that exceed MinerU's 200-page limit.
		const converter = new DocumentConverter(client, this.vault, {
			autoSplit: this.settings.autoSplitLargePdf,
		});

		try {
			const { mdContent, images } = await converter.convert(this.file, {
				onProgress: (u) => this.renderProgress(u),
				signal: this.abortController.signal,
			});

			if (this.abortController.signal.aborted) {
				this.handleCancelled();
				return;
			}

			// Write the .md file (create or overwrite) and its images/ folder.
			const mdPath = this.computeSiblingMdPath(this.file);
			await this.writeResult(mdPath, mdContent, images);

			this.handleDone(mdPath);
		} catch (err) {
			if (this.abortController.signal.aborted) {
				this.handleCancelled();
				return;
			}
			const msg =
				err instanceof MinerUError
					? localizeApiError(err)
					: err instanceof Error
						? err.message
						: String(err);
			this.handleFailed(msg);
		}
	}

	/**
	 * Write the images/ folder and `foo.md` next to the source file. If
	 * `foo.md` already exists it is overwritten (the conflict modal upstream
	 * already asked the user).
	 *
	 * Order matters: images first, the .md last. Image names are content
	 * hashes, so re-writing one is byte-identical and harmless, whereas a .md
	 * referencing images that were never written is user-visible damage. The
	 * .md is therefore the "commit marker" of the conversion.
	 */
	private async writeResult(
		mdPath: string,
		mdContent: string,
		images: Map<string, ArrayBuffer>,
	): Promise<void> {
		// Cancel wins over writing — check at the last possible moment.
		if (this.abortController?.signal.aborted) {
			throw new DOMException('Aborted', 'AbortError');
		}

		if (images.size > 0) {
			const dirOfMd = mdPath.includes('/')
				? mdPath.slice(0, mdPath.lastIndexOf('/'))
				: '';
			const imagesDir = dirOfMd ? `${dirOfMd}/images` : 'images';

			// vault.adapter.mkdir is idempotent on Obsidian 1.5+
			const adapter = this.vault.adapter;
			if (!(await adapter.exists(imagesDir))) {
				await adapter.mkdir(imagesDir);
			}

			for (const [relPath, buf] of images) {
				// Defense in depth: `safeImageKey` already ran in the
				// extractor, but this is the last gate before a path reaches
				// `adapter.writeBinary`. A traversal key here would write
				// outside the `images/` folder, so re-validate rather than
				// trust the caller.
				const safeRel = safeImageKey(relPath);
				if (safeRel === null) {
					log.warn('Refusing to write unsafe image path:', relPath);
					continue;
				}
				const targetPath = `${imagesDir}/${safeRel}`;
				// Ensure nested subdirs like `images/sub/foo.jpg` are created.
				const targetDir = targetPath.includes('/')
					? targetPath.slice(0, targetPath.lastIndexOf('/'))
					: '';
				if (targetDir && targetDir !== imagesDir && !(await adapter.exists(targetDir))) {
					await adapter.mkdir(targetDir);
				}
				await adapter.writeBinary(targetPath, buf);
			}
		}

		const existing = this.vault.getAbstractFileByPath(mdPath);
		if (existing instanceof TFile) {
			await this.vault.modify(existing, mdContent);
		} else {
			await this.vault.create(mdPath, mdContent);
		}
	}

	private renderProgress(u: ProgressUpdate): void {
		// Remember how many parts the source file was split into, so the
		// completion line can mention the merge.
		if (u.chunk) this.mergedParts = u.chunk.total;

		switch (u.phase) {
			case 'inspecting':
				this.statusEl.setText(t('progressInspecting'));
				this.detailEl.setText(this.file.path);
				this.setProgress(null);
				break;
			case 'splitting': {
				const done = u.current ?? 0;
				const total = u.total ?? 1;
				this.statusEl.setText(t('progressSplitting')(done, total));
				this.detailEl.setText(
					u.pages ? t('progressSplitDetail')(u.pages, total) : this.file.path,
				);
				this.setProgress(total > 0 ? done / total : null);
				break;
			}
			case 'submitting':
				this.statusEl.setText(t('progressSubmitting'));
				this.detailEl.setText(this.detailText(u));
				this.setProgress(null);
				break;
			case 'uploading':
				this.statusEl.setText(t('progressUploading')(u.message ?? this.file.name));
				this.detailEl.setText(this.detailText(u));
				this.setProgress(null);
				break;
			case 'parsing': {
				const cur = u.current ?? 0;
				const tot = u.total ?? 1;
				const elapsed = formatElapsed(u.elapsedMs ?? 0);
				if (u.chunk) {
					this.statusEl.setText(
						t('progressPollingChunk')(cur, tot, elapsed, u.chunk.index, u.chunk.total),
					);
					// Overall progress across all parts, so a split conversion
					// does not look like it restarts from zero each time.
					this.setProgress(((u.chunk.index - 1) + cur / tot) / u.chunk.total);
				} else {
					this.statusEl.setText(t('progressPolling')(cur, tot, elapsed));
					this.setProgress(cur / tot);
				}
				this.detailEl.setText(this.file.path);
				break;
			}
			case 'downloading':
				this.statusEl.setText(t('progressDownloading'));
				this.detailEl.setText(this.detailText(u));
				this.setProgress(null);
				break;
			case 'extracting':
				this.statusEl.setText(t('progressExtracting'));
				this.detailEl.setText(this.detailText(u));
				this.setProgress(null);
				break;
			case 'merging':
				this.statusEl.setText(t('progressMerging'));
				this.detailEl.setText(this.detailText(u));
				this.setProgress(1);
				break;
			case 'saving':
				// In a split run this fires once per part; only the last one is
				// really "saving to the vault", and the bar must not hit 100%
				// until the whole document is done.
				this.statusEl.setText(
					u.chunk && u.chunk.index < u.chunk.total
						? t('progressPartDone')(u.chunk.index, u.chunk.total)
						: t('progressSaving'),
				);
				this.detailEl.setText(this.detailText(u));
				this.setProgress(u.chunk ? u.chunk.index / u.chunk.total : 1);
				break;
			// done / failed / cancelled handled by their own methods
		}
	}

	/** Detail line: prefixes the part number when the file was split. */
	private detailText(u: ProgressUpdate): string {
		const c = u.chunk;
		return c
			? `${t('progressPartOf')(c.index, c.total)} · ${this.file.path}`
			: this.file.path;
	}

	// ---------- terminal-state handlers ----------

	private handleDone(mdPath: string): void {
		this.terminal = true;
		this.onTerminal();

		// Background mode: modal already closed. Notify instead of showing UI.
		if (this.mode === 'background') {
			void this.notifyBackgroundComplete(mdPath, null);
			return;
		}

		this.statusEl.setText(
			this.mergedParts > 1
				? t('progressDoneMerged')(mdPath, this.mergedParts)
				: t('progressDone')(mdPath),
		);
		this.detailEl.setText(mdPath);
		this.setProgress(1);
		this.statusEl.addClass('is-success');
		this.cancelBtn.addClass('mineru-hidden');
		this.backgroundBtn.addClass('mineru-hidden');
		// Terminal actions: [Open Markdown] (primary, closes on click) and
		// [Close] for "I don't want to open it".
		this.openBtn.removeClass('mineru-hidden');
		this.closeBtn.removeClass('mineru-hidden');
		this.openBtn.dataset.mdPath = mdPath;
	}

	private handleFailed(errMsg: string): void {
		this.terminal = true;
		this.onTerminal();

		if (this.mode === 'background') {
			void this.notifyBackgroundComplete(null, errMsg);
			return;
		}

		this.statusEl.setText(t('progressFailed')(errMsg));
		this.detailEl.setText('');
		this.setProgress(null);
		this.statusEl.addClass('is-error');
		this.cancelBtn.addClass('mineru-hidden');
		this.backgroundBtn.addClass('mineru-hidden');
		this.openBtn.addClass('mineru-hidden');
		this.closeBtn.removeClass('mineru-hidden');
	}

	private handleCancelled(): void {
		this.terminal = true;
		this.onTerminal();

		if (this.mode === 'background') {
			// Nothing to notify — user already moved on.
			return;
		}

		this.statusEl.setText(t('progressCancelled'));
		this.detailEl.setText('');
		this.setProgress(null);
		this.statusEl.addClass('is-warning');
		this.cancelBtn.addClass('mineru-hidden');
		this.backgroundBtn.addClass('mineru-hidden');
		this.openBtn.addClass('mineru-hidden');
		this.closeBtn.removeClass('mineru-hidden');
	}

	private async notifyBackgroundComplete(
		mdPath: string | null,
		errMsg: string | null,
	): Promise<void> {
		// Wait one tick so any in-flight Notices don't pile on top of each other.
		await Promise.resolve();

		if (errMsg) {
			const n = new Notice(t('bgFailedNotice')(errMsg), 0); // sticky
			// No interactive action — error details are in the modal (if it
			// were still open) or in the developer console.
			void n;
			return;
		}

		if (mdPath) {
			// A Notice has no built-in action API, but it accepts a
			// DocumentFragment, so the "Open" button is built into the fragment.
			// This works on every supported Obsidian version (`messageEl` only
			// exists since 1.8.7) and, unlike auto-opening the file, it never
			// steals focus from whatever the user is doing.
			const fragment = createFragment();
			fragment.createSpan({ text: t('bgDoneNotice')(mdPath) });
			const openBtn = fragment.createEl('button', {
				text: t('progressOpenResult'),
				cls: 'mod-cta',
			});
			const notice = new Notice(fragment, 0); // sticky — the button needs time
			openBtn.addEventListener('click', () => {
				notice.hide();
				const file = this.vault.getAbstractFileByPath(mdPath);
				if (file instanceof TFile) {
					void this.app.workspace.getLeaf().openFile(file);
				}
			});
		}
	}

	// ---------- button handlers ----------

	private handleCancel(): void {
		this.abortController?.abort();
		// Immediately close — no second confirmation page.
		this.close();
	}

	private handleBackground(): void {
		this.mode = 'background';
		this.statusEl.setText(t('progressBackgroundRunning'));
		this.detailEl.setText(t('progressBackgroundHint'));
		// Close the modal now; the work continues. onClose() will skip
		// aborting because this.mode === 'background'.
		this.close();
	}

	private handleOpenResult(): void {
		const mdPath = this.openBtn.dataset.mdPath;
		if (!mdPath) return;
		const file = this.vault.getAbstractFileByPath(mdPath);
		if (file instanceof TFile) {
			const leaf = this.app.workspace.getLeaf();
			void leaf.openFile(file);
		}
		// Auto-close so user lands directly on the new file.
		this.close();
	}

	/** Returns the sibling .md path for a given TFile (e.g. foo.pdf -> foo.md). */
	private computeSiblingMdPath(file: TFile): string {
		const noExt = file.path.replace(/\.[^./\\]+$/, '');
		return `${noExt}.md`;
	}

	private setProgress(ratio: number | null): void {
		if (ratio == null) {
			this.progressEl.addClass('is-indeterminate');
			this.progressEl.removeAttribute('aria-valuenow');
			// Clear the inline width so the stylesheet's
			// `.mineru-progress.is-indeterminate .mineru-progress-bar` rule owns
			// it — no `!important` needed to beat an inline declaration.
			this.progressBarEl.setCssProps({ width: '' });
			this.progressBarEl.classList.add('is-animating');
			return;
		}
		this.progressEl.removeClass('is-indeterminate');
		this.progressBarEl.classList.remove('is-animating');
		const pct = Math.max(0, Math.min(100, Math.round(ratio * 100)));
		this.progressEl.setAttribute('aria-valuenow', String(pct));
		this.progressBarEl.setCssProps({ width: `${pct}%` });
	}
}

function formatElapsed(ms: number): string {
	const s = Math.round(ms / 1000);
	if (s < 60) return `${s}s`;
	const m = Math.floor(s / 60);
	const rs = s % 60;
	if (m < 60) return `${m}m${rs.toString().padStart(2, '0')}s`;
	const h = Math.floor(m / 60);
	const rm = m % 60;
	return `${h}h${rm.toString().padStart(2, '0')}m`;
}