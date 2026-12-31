// English (en) — base language. All keys defined here; other locales only override values.

export default {
	// File menu / command palette
	menuConvertFile: 'Convert to Markdown via MinerU',
	cmdConvertFile: 'Convert to Markdown via MinerU',

	// Errors / notices
	noApiToken:
		'MinerU: API token is not set. Open Settings → Community plugins → MinerU Converter to add your token.',
	tokenRequired: 'Paste your API token above first.',
	alreadyConverting: (fileName: string) =>
		`MinerU: ${fileName} is already being converted.`,
	fileNotFound: 'MinerU: file not found — has it been deleted?',
	fileTooLarge: (sizeMB: string) =>
		`MinerU: file is ${sizeMB} MB, which exceeds the 200 MB limit.`,

	// Page-limit (MinerU's hard 200-page cap) messages
	pdfPageLimitUnsplittable:
		'This PDF exceeds MinerU\'s 200-page limit and the plugin could not split it locally (the file may be encrypted, permission-protected, or malformed). Please decrypt or split it manually, then try again.',
	pdfPageLimitAutoSplitOff:
		'This PDF exceeds MinerU\'s 200-page limit. Turn on "auto-split oversized PDFs" under Settings → MinerU Converter, or split the file manually.',
	pdfPageLimitMismatch:
		'The plugin counted fewer than 200 pages, but MinerU still rejected the file as too long. Please split it manually and try again.',
	nonPdfPageLimit:
		'This file (Word / PPT / Excel) exceeds MinerU\'s 200-page limit once converted. The plugin can only split PDFs — please convert it to PDF first.',
	partFailed: (partIndex: number, partTotal: number, msg: string) =>
		`Part ${partIndex}/${partTotal} failed, so the conversion was aborted (no incomplete Markdown was written): ${msg}`,

	// Conflict modal
	conflictTitle: 'Markdown file already exists',
	conflictDesc:
		'Overwriting replaces the existing Markdown file and any same-named images in the images/ folder. This cannot be undone. What do you want to do?',
	conflictOverwrite: 'Overwrite existing',
	conflictSkip: 'Skip',
	conflictCancel: 'Cancel',
	conflictSkipped: (mdPath: string) =>
		`MinerU: skipped — ${mdPath} already exists.`,

	// Progress modal
	progressTitle: 'Converting via MinerU',
	progressInspecting: 'Checking the PDF page count…',
	progressSplitting: (done: number, total: number) =>
		`Splitting the PDF — part ${done}/${total}…`,
	progressSplitDetail: (pages: number, parts: number) =>
		`${pages} pages in total — parsing ${parts} parts and merging them into one file`,
	progressSubmitting: 'Submitting task to MinerU…',
	progressUploading: (fileName: string) => `Uploading ${fileName}…`,
	progressPolling: (current: number, total: number, elapsed: string) =>
		`MinerU is parsing — ${current}/${total} done (${elapsed} elapsed)`,
	progressPollingChunk: (
		current: number,
		total: number,
		elapsed: string,
		chunkIndex: number,
		chunkTotal: number,
	) =>
		`MinerU is parsing — part ${chunkIndex}/${chunkTotal}, ${current}/${total} done (${elapsed} elapsed)`,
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
	progressFailed: (errMsg: string) => `Failed: ${errMsg}`,
	progressCancelled: 'Cancelled',
	progressCancel: 'Cancel',
	progressClose: 'Close',
	progressOpenResult: 'Open Markdown',
	progressBackground: 'Run in background',
	progressBackgroundRunning: 'Running in background',
	progressBackgroundHint: 'A notification will appear when it finishes.',
	progressSingleHint:
		'Tip: for many files, use a Python script (see README) — the right-click flow is for one-off conversions.',

	// Background-mode Notices
	bgDoneNotice: (mdPath: string) => `✅ MinerU conversion done: ${mdPath}`,
	bgFailedNotice: (errMsg: string) => `❌ MinerU conversion failed: ${errMsg}`,

	// Settings
	// 分组标题**不能含插件名** —— 官方规则
	// settings-tab/no-problematic-settings-headings 禁止标题里出现插件名 /
	// settings / options / general（error 级）。
	// 同 fleet 的 obsidian-media-speed-enhancer 1.0.42 就是因此被商店审查打回、
	// 插件从目录列表下架。所以这里用功能分类名，而不是插件名。
	settingsSection: 'Conversion',
	settingsTokenName: 'API token',
	settingsTokenDesc:
		"Get your token at https://mineru.net/apiManage/apiManage. Saved in plain text in this vault's plugin data file (data.json). Do not sync this vault to a location you do not trust.",
	settingsTokenPlaceholder: 'eyJ0eXAiOiJKV1Qi...',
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
		'When on: a PDF longer than 200 pages is split into 200-page parts, each part is parsed by MinerU, and the results are merged back into one Markdown file (all images share a single images/ folder). The merged file looks exactly like a non-split conversion. When off, an oversized PDF fails with an error.',
	settingsTestConnection: 'Test connection',
	settingsShowToken: 'Show token',
	settingsHideToken: 'Hide token',
	settingsTestOk: 'Token looks valid.',
	settingsHintTitle: 'How to use',
	settingsHintBody:
		'1. Paste your token above and click "Test connection".\n2. Right-click any supported file (PDF / Word / PPT / Excel / image) in the file explorer.\n3. Choose "Convert to Markdown via MinerU".\n4. The new .md file appears next to the original. When the conversion finishes, click "Open Markdown" to open it.',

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