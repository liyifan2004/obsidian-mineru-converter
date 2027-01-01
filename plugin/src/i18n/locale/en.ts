// English (en) — base language. All keys defined here; other locales only override values.

export default {
	// File menu / command palette
	menuConvertFile: 'Convert to Markdown via MinerU',
	cmdConvertFile: 'Convert current file to Markdown',
	cmdConvertFilePicker: 'Convert a file to Markdown…',
	pickerPlaceholder: 'Choose a file to convert…',
	pickerEmpty:
		'No convertible files in this vault (PDF, Word, PPT, Excel, images, HTML).',

	// Errors / notices
	noApiToken: 'MinerU: API token is not set.',
	openSettings: 'Open settings',
	tokenRequired: 'MinerU: paste your API token first.',
	alreadyConverting: (fileName: string) =>
		`MinerU: ${fileName} is already being converted.`,
	fileNotFound: 'MinerU: file not found — has it been deleted?',
	fileTooLarge: (sizeMB: string) =>
		`MinerU: file is ${sizeMB} MB, which exceeds the 200 MB limit.`,
	noticeOpenFile: (fileName: string) => `Open ${fileName}`,
	noticeDismiss: 'Close',

	// Page-limit (MinerU's hard 200-page cap) messages
	pdfPageLimitUnsplittable:
		'This PDF exceeds MinerU\'s 200-page limit and the plugin could not split it locally (the file may be encrypted, permission-protected, or malformed). Please decrypt or split it manually, then try again.',
	pdfPageLimitAutoSplitOff:
		'This PDF exceeds MinerU\'s 200-page limit. Open Settings → Community plugins → MinerU Converter and turn on "auto-split oversized PDFs (over 200 pages)", or split the file manually.',
	pdfPageLimitMismatch:
		'The plugin counted fewer than 200 pages, but MinerU still rejected the file as too long. Please split it manually and try again.',
	nonPdfPageLimit:
		'This file (Word / PPT / Excel) exceeds MinerU\'s 200-page limit once converted. The plugin can only split PDFs — please convert it to PDF first.',
	partFailed: (partIndex: number, partTotal: number, msg: string) =>
		partIndex > 1
			? `Part ${partIndex}/${partTotal} failed, so the conversion was aborted (${partIndex - 1} earlier part(s) parsed successfully, but no files are written): ${msg}`
			: `Part 1/${partTotal} failed, so the conversion was aborted (no incomplete Markdown was written): ${msg}`,

	// Conflict modal
	conflictTitle: 'Markdown file already exists',
	conflictDesc:
		'Overwriting replaces the existing Markdown file and any same-named images in the images/ folder. This cannot be undone. What do you want to do?',
	conflictTargetLabel: 'File to be overwritten',
	conflictOverwrite: 'Overwrite existing',
	conflictSkip: 'Skip, don\'t convert',
	conflictCancel: 'Cancel',
	conflictSkipped: (mdPath: string) =>
		`MinerU: skipped — ${mdPath} already exists.`,

	// Progress modal
	progressStagesLabel: 'Conversion stages',
	progressTitle: 'Converting via MinerU',
	progressTitleDone: 'Conversion complete',
	progressTitleFailed: 'Conversion failed',
	progressTitleCancelled: 'Cancelled',
	progressPreparing: 'Preparing conversion…',
	progressInspecting: 'Checking the PDF page count…',
	progressSplitting: (done: number, total: number) =>
		`Splitting the PDF — part ${done}/${total}…`,
	progressSplitDetail: (pages: number, parts: number) =>
		`${pages} pages in total — parsing ${parts} parts and merging them into one file`,
	progressSubmitting: 'Submitting task to MinerU…',
	progressUploading: (fileName: string) => `Uploading ${fileName}…`,
	progressPolling: (current: number, total: number) =>
		`MinerU is parsing — ${current}/${total} done`,
	progressPollingChunk: (
		current: number,
		total: number,
		chunkIndex: number,
		chunkTotal: number,
	) =>
		`MinerU is parsing — part ${chunkIndex}/${chunkTotal}, ${current}/${total} done`,
	progressDownloading: 'Downloading result…',
	progressExtracting: 'Extracting Markdown and images from archive…',
	progressMerging: 'Merging the parts…',
	progressPartOf: (index: number, total: number) => `Part ${index}/${total}`,
	progressPartDone: (index: number, total: number) =>
		`Part ${index}/${total} done, continuing…`,
	progressSaving: 'Saving Markdown to vault…',
	progressDone: (mdPath: string) => `Done! Saved as ${mdPath}`,
	progressDoneMerged: (mdPath: string, parts: number) =>
		`Done! Merged ${parts} parts and saved as ${mdPath}`,
	progressFailedTitle: 'Conversion failed',
	progressCancelled: 'Cancelled — no files were written.',
	progressCancel: 'Cancel',
	progressCancelling: 'Cancelling…',
	progressCancelConfirmTitle: 'Abort conversion?',
	progressCancelConfirmDesc: (
		filePath: string,
		stage: string,
		elapsed: string,
	) =>
		`This aborts the conversion of ${filePath} (current stage: ${stage}, ${elapsed} elapsed). Uploaded and parsed content is discarded, and no files are written.`,
	progressCancelConfirmAction: 'Abort conversion',
	progressCancelKeep: 'Keep converting',
	progressRetry: 'Retry',
	progressViewLog: 'View log',
	progressClose: 'Close',
	progressOpenResult: 'Open Markdown',
	progressBackground: 'Run in background',
	progressBackgroundHint: 'You will get a notification when it finishes.',
	progressCloseHint:
		'Pressing Esc or closing this window keeps the conversion running in the background; only the cancel button aborts it.',

	// Stage names (progress track and cancel confirmation)
	progressStagePrepare: 'Prepare',
	progressStageUpload: 'Upload',
	progressStageParse: 'Parse',
	progressStageMerge: 'Merge',
	progressStageSave: 'Save',

	// Progress meta: elapsed time and cancellability
	progressElapsed: (elapsed: string) => `${elapsed} elapsed`,
	progressCancelReady: 'Can be cancelled anytime',
	progressCancelAfterRequest:
		'Cancel takes effect after the current request finishes',
	progressCancelSaving: 'Saving to disk — cannot cancel now',

	// Background-mode Notices
	bgRunningNotice: (filePath: string) =>
		`MinerU: converting ${filePath} in the background…`,
	bgViewProgress: 'View progress',
	bgCancel: 'Cancel conversion',
	bgDoneNotice: (mdPath: string) => `MinerU conversion done: ${mdPath}`,
	bgFailedNotice: (message: string) => `MinerU conversion failed: ${message}`,
	bgCancelledNotice: 'MinerU: conversion cancelled — no files were written.',
	bgViewDetails: 'View details',

	// Failure details (View log)
	logTitle: 'Conversion failure details',
	logNextStepLabel: 'Next step',
	logDetailsLabel: 'Details',
	logFileLabel: 'File',
	logStageLabel: 'Failed stage',
	logCodeLabel: 'Error code',
	logElapsedLabel: 'Elapsed',
	logLogLabel: 'Log',
	logCopy: 'Copy log',
	logCopied: 'Log copied.',
	copyFailed: 'Copy failed — select the content and copy it manually.',
	logStarted: (filePath: string) => `Started converting ${filePath}`,
	logStageLine: (stage: string) => `Stage: ${stage}`,
	logParseProgress: (current: number, total: number) =>
		`Parsing progress: ${current}/${total}`,
	logErrorLine: (message: string) => `Error: ${message}`,
	failureNextToken:
		'Open settings, check your API token, then click retry.',
	failureNextAutoSplit:
		'Turn on "auto-split oversized PDFs (over 200 pages)" in settings, then click retry.',
	failureNextQuota: 'Daily quota is used up — try again tomorrow.',
	failureNextTooLarge:
		'The file exceeds the size limit — compress or split it, then try again.',
	failureNextWait: 'Wait a few minutes, then click retry.',
	failureNextRetry:
		'Click retry to try again; if it keeps failing, check the log below.',
	failureNextFollowHint: 'Follow the hint above, then click retry.',

	// Settings
	settingsTokenName: 'API token',
	settingsTokenDescPrefix: 'Get your token at ',
	settingsTokenDescSuffix:
		' — saved in plain text in this vault\'s plugin data file (data.json).',
	settingsTokenSecurityNote:
		'Do not sync this vault to a location you do not trust.',
	settingsTokenPlaceholder: 'Paste your API token from mineru.net',
	settingsCopyToken: 'Copy token',
	settingsTokenCopied: 'Token copied.',
	settingsModelName: 'Model version',
	settingsModelDesc:
		'Recommended: vlm (highest accuracy). Legacy default: pipeline. Required for HTML files: MinerU-HTML.',
	settingsLanguageName: 'Document language',
	settingsLanguageDesc:
		'Language hint for OCR. Chinese + English is the most common choice (ch).',
	settingsFormulaName: 'Recognize formulas',
	settingsFormulaDesc:
		'Enable math-formula recognition (LaTeX-style output). For vlm, this only affects inline formulas.',
	settingsTableName: 'Recognize tables',
	settingsTableDesc: 'Enable table structure recognition (Markdown tables).',
	settingsAutoSplitName: 'Auto-split oversized PDFs (over 200 pages)',
	settingsAutoSplitDesc:
		'PDFs over 200 pages are split into parts, parsed, and merged back into one Markdown file (images share one images/ folder). When off, oversized PDFs fail with an error.',
	settingsTestConnection: 'Test connection',
	settingsTesting: 'Testing…',
	settingsShowToken: 'Show token',
	settingsHideToken: 'Hide token',
	settingsTestOk: 'Token looks valid.',
	settingsHintTitle: 'How to use',
	howtoStep1: 'Paste your token above and click "test connection".',
	howtoFillToken: 'Fill in token',
	howtoStep2:
		'Right-click any supported file (PDF / Word / PPT / Excel / image), or run "convert a file to Markdown…" from the command palette.',
	howtoStep3:
		'Choose "convert to Markdown via MinerU" and wait for the conversion to finish.',
	howtoStep4:
		'The new .md file appears next to the original (images go into an images/ folder beside it). When it finishes, click "open Markdown" to open it.',

	// Model options
	modelVlm: 'vlm (recommended)',
	modelPipeline: 'pipeline (default)',
	modelHtml: 'MinerU-HTML (HTML files only)',
	htmlModelForced:
		'HTML files are parsed with the MinerU-HTML model (the only model that accepts HTML), overriding your model setting for this conversion.',

	// Language options
	langCh: 'ch — Chinese + English',
	langEn: 'en — English',
	langChServer: 'ch_server — incl. Japanese',
	langJapan: 'japan — Japanese',
	langKorean: 'korean — Korean',
	langLatin: 'latin — European languages',
	langChineseCht: 'chinese_cht — Traditional Chinese',

	// API error code messages (best-effort mapping for common ones)
	apiErrA0202: 'Token is invalid. Please re-check your API token.',
	apiErrA0211: 'Token expired. Please generate a new one at mineru.net.',
	apiErr60005: 'File exceeds the 200 MB size limit.',
	apiErr60006:
		'File exceeds MinerU\'s 200-page limit. For a PDF, turn on "auto-split oversized PDFs" or split the file manually.',
	apiErr60007: 'MinerU model service is temporarily unavailable. Please retry.',
	apiErr60009: 'MinerU task queue is full. Please wait a moment and retry.',
	apiErr60018: 'Daily quota exceeded (1000 pages). Try again tomorrow.',
	apiErrRateLimit:
		'Rate limited (HTTP 429) too many times. Please wait a few minutes and try again.',
	apiErrRequestTimeout:
		'The server did not respond in time. Check your network connection and try again.',
	apiErrPollEmpty:
		'The server returned no task status. The task may no longer exist — please try again.',
	apiErrPollTimeout:
		'Parsing took too long and was cancelled. Try again, or split the document manually.',
	apiErrGeneric: (code: string | number, msg: string) =>
		`MinerU API error [${code}]: ${msg}`,
};
