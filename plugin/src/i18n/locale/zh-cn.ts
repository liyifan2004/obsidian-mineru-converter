// 简体中文（zh-cn）

export default {
	// 文件菜单 / 命令面板
	menuConvertFile: '通过 MinerU 转换为 Markdown',
	cmdConvertFile: '转换当前文件为 Markdown',
	cmdConvertFilePicker: '转换文件为 Markdown…',
	pickerPlaceholder: '选择要转换的文件…',
	pickerEmpty:
		'Vault 中没有可转换的文件（支持 PDF、Word、PPT、Excel、图片与 HTML）。',

	// 错误 / 提示
	noApiToken: 'MinerU：尚未填写 API Token。',
	openSettings: '打开设置',
	tokenRequired: '请先填入 API Token。',
	alreadyConverting: (fileName: string) => `MinerU：${fileName} 正在转换中。`,
	fileNotFound: 'MinerU：文件未找到，可能已被删除。',
	fileTooLarge: (sizeMB: string) =>
		`MinerU：文件 ${sizeMB} MB，超出 200 MB 上限。`,
	noticeOpenFile: (fileName: string) => `打开 ${fileName}`,
	noticeDismiss: '关闭',

	// 超页数（MinerU 硬限制 200 页）相关提示
	pdfPageLimitUnsplittable:
		'该 PDF 超过 MinerU 的 200 页上限，且插件无法在本地拆分它（文件可能已加密、带权限保护或结构异常）。请先解密或手动拆分后再转换。',
	pdfPageLimitAutoSplitOff:
		'该 PDF 超过 MinerU 的 200 页上限。请到 设置 → 第三方插件 → MinerU Converter 打开「自动拆分超大 PDF」，或先手动拆分。',
	pdfPageLimitMismatch:
		'插件统计的页数在 200 页以内，但 MinerU 仍判定超限。请手动拆分后再转换。',
	nonPdfPageLimit:
		'该文件（Word / PPT / Excel 等）转换后超过 MinerU 的 200 页上限。插件只能自动拆分 PDF，请先将其转为 PDF 再转换。',
	partFailed: (partIndex: number, partTotal: number, msg: string) =>
		partIndex > 1
			? `第 ${partIndex}/${partTotal} 部分解析失败，已中止（前 ${partIndex - 1} 部分已解析成功，但不会写入任何文件）：${msg}`
			: `第 1/${partTotal} 部分解析失败，已中止（未生成不完整的 Markdown）：${msg}`,

	// 冲突弹窗
	conflictTitle: 'Markdown 文件已存在',
	conflictDesc:
		'覆盖会同时替换已有的 Markdown 文件以及 images/ 文件夹中的同名图片，且无法撤销。请选择处理方式：',
	conflictTargetLabel: '将被覆盖的文件',
	conflictOverwrite: '覆盖现有文件',
	conflictSkip: '跳过，不转换',
	conflictCancel: '取消',
	conflictSkipped: (mdPath: string) => `MinerU：已跳过，${mdPath} 已存在。`,

	// 进度弹窗
	progressStagesLabel: '转换阶段',
	progressTitle: 'MinerU 转换中',
	progressTitleDone: '转换完成',
	progressTitleFailed: '转换失败',
	progressTitleCancelled: '已取消',
	progressPreparing: '正在准备转换…',
	progressInspecting: '正在检查 PDF 页数…',
	progressSplitting: (done: number, total: number) =>
		`正在拆分 PDF — ${done}/${total} 部分…`,
	progressSplitDetail: (pages: number, parts: number) =>
		`原文件共 ${pages} 页，将拆成 ${parts} 部分分别解析，最后合并为一个文件`,
	progressSubmitting: '正在提交任务到 MinerU…',
	progressUploading: (fileName: string) => `正在上传 ${fileName}…`,
	progressPolling: (current: number, total: number) =>
		`MinerU 解析中 — ${current}/${total} 完成`,
	progressPollingChunk: (
		current: number,
		total: number,
		chunkIndex: number,
		chunkTotal: number,
	) =>
		`MinerU 解析中 — 第 ${chunkIndex}/${chunkTotal} 部分 ${current}/${total} 完成`,
	progressDownloading: '正在下载结果…',
	progressExtracting: '正在解压 Markdown 与图片…',
	progressMerging: '正在合并各部分结果…',
	progressPartOf: (index: number, total: number) => `第 ${index}/${total} 部分`,
	progressPartDone: (index: number, total: number) =>
		`第 ${index}/${total} 部分完成，继续下一部分…`,
	progressSaving: '正在保存到知识库…',
	progressDone: (mdPath: string) => `已保存为 ${mdPath}`,
	progressDoneMerged: (mdPath: string, parts: number) =>
		`已把 ${parts} 部分合并并保存为 ${mdPath}`,
	progressFailedTitle: '转换失败',
	progressCancelledDetail: '没有写入任何文件。',
	progressCancel: '取消',
	progressCancelling: '正在取消…',
	progressCancelConfirmTitle: '中止转换？',
	progressCancelConfirmDesc: (
		filePath: string,
		stage: string,
		elapsed: string,
	) =>
		`将中止对 ${filePath} 的转换（当前阶段：${stage}，已用时 ${elapsed}）。已上传和已解析的内容会被丢弃，不会写入任何文件。`,
	progressCancelConfirmAction: '中止转换',
	progressCancelKeep: '继续转换',
	progressRetry: '重试',
	progressViewLog: '查看日志',
	progressClose: '关闭',
	progressOpenResult: '打开 Markdown',
	progressBackground: '后台运行',
	progressBackgroundHint: '完成后会在右上角通知你。',
	progressCloseHint:
		'按 Esc 或关闭窗口会转入后台继续转换；点「取消」才会中止。',

	// 阶段名（进度轨道与取消确认共用）
	progressStagePrepare: '准备',
	progressStageUpload: '上传',
	progressStageParse: '解析',
	progressStageMerge: '合并',
	progressStageSave: '写入',

	// 进度元信息：已用时与可取消性
	progressElapsed: (elapsed: string) => `已用时 ${elapsed}`,
	progressCancelReady: '可随时取消',
	progressCancelAfterRequest: '取消会在当前网络请求结束后生效',
	progressCancelSaving: '正在写入文件，无法取消',

	// 后台模式通知
	bgRunningNotice: (filePath: string) => `MinerU：正在后台转换 ${filePath}…`,
	bgViewProgress: '查看进度',
	bgCancel: '取消转换',
	bgDoneNotice: (mdPath: string) => `MinerU 转换完成：${mdPath}`,
	bgFailedNotice: (message: string) => `MinerU 转换失败：${message}`,
	bgCancelledNotice: 'MinerU：已取消转换，没有写入任何文件。',
	bgViewDetails: '查看详情',

	// 失败详情（查看日志）
	logTitle: '转换失败详情',
	logNextStepLabel: '下一步',
	logDetailsLabel: '详情',
	logFileLabel: '文件',
	logStageLabel: '失败阶段',
	logCodeLabel: '错误代码',
	logElapsedLabel: '已用时',
	logLogLabel: '日志',
	logCopy: '复制日志',
	logCopied: '已复制日志。',
	copyFailed: '复制失败，请手动选中内容复制。',
	logStarted: (filePath: string) => `开始转换 ${filePath}`,
	logStageLine: (stage: string) => `阶段：${stage}`,
	logParseProgress: (current: number, total: number) =>
		`解析进度：${current}/${total}`,
	logErrorLine: (message: string) => `错误：${message}`,
	failureNextToken: '打开设置检查 API Token，保存后点击「重试」。',
	failureNextAutoSplit:
		'在设置中打开「自动拆分超大 PDF」后点击「重试」。',
	failureNextQuota: '今日配额已用完，请明天再试。',
	failureNextTooLarge: '文件超过大小上限，请压缩或拆分后再试。',
	failureNextWait: '请稍等几分钟后点击「重试」。',
	failureNextRetry: '点击「重试」再试一次；若反复失败，请查看下方日志。',
	failureNextFollowHint: '按上面的提示处理后，再点击「重试」。',

	// 设置
	// 分组标题**不能含插件名**（官方规则 no-problematic-settings-headings）。
	settingsSection: '文档转换',
	settingsTokenName: 'API Token',
	settingsTokenDescPrefix: '在 ',
	settingsTokenDescSuffix: ' 申请；Token 明文保存在本 Vault 的 data.json。',
	settingsTokenSecurityNote: '请勿把这个 Vault 同步到你不信任的位置。',
	settingsTokenPlaceholder: '粘贴 mineru.net 的 API Token',
	settingsCopyToken: '复制 Token',
	settingsTokenCopied: '已复制 Token。',
	settingsModelName: '模型版本',
	settingsModelDesc:
		'vlm = 推荐（精度最高）；pipeline = 默认（旧版）；MinerU-HTML = 仅用于解析 HTML 文件。',
	settingsLanguageName: '文档语言',
	settingsLanguageDesc: 'OCR 语言提示。ch = 中英文混排（最常用）。',
	settingsFormulaName: '识别公式',
	settingsFormulaDesc:
		'开启数学公式识别（输出 LaTeX 风格）。vlm 模型下仅影响行内公式。',
	settingsTableName: '识别表格',
	settingsTableDesc: '开启表格结构识别，输出 Markdown 表格。',
	settingsAutoSplitName: '自动拆分超大 PDF（超过 200 页）',
	settingsAutoSplitDesc:
		'超过 200 页的 PDF 自动拆分、逐部分解析，再合并回一个 Markdown 文件（图片统一放进 images/ 目录）。关闭后，超过 200 页的 PDF 会直接报错。',
	settingsTestConnection: '测试连接',
	settingsTesting: '正在测试…',
	settingsShowToken: '显示 Token',
	settingsHideToken: '隐藏 Token',
	settingsTestOk: 'Token 看起来有效。',
	settingsHintTitle: '使用说明',
	howtoStep1: '填入 Token 并点击「测试连接」。',
	howtoFillToken: '去填 Token',
	howtoStep2:
		'右键任意支持的文件（PDF / Word / PPT / Excel / 图片），或在命令面板运行「转换文件为 Markdown…」。',
	howtoStep3: '选择「通过 MinerU 转换为 Markdown」，等待转换完成。',
	howtoStep4:
		'新生成的 .md 文件出现在原文件旁（图片统一放进同目录的 images/ 文件夹）；完成后点「打开 Markdown」打开它。',

	// 模型选项
	modelVlm: 'vlm（推荐）',
	modelPipeline: 'pipeline（默认）',
	modelHtml: 'MinerU-HTML（仅 HTML 文件）',
	htmlModelForced:
		'HTML 文件将使用唯一支持 HTML 输入的 MinerU-HTML 模型解析（本次转换忽略你的模型设置）。',

	// 语言选项
	langCh: 'ch — 中英文混排',
	langEn: 'en — 英文',
	langChServer: 'ch_server — 含日文',
	langJapan: 'japan — 日文',
	langKorean: 'korean — 韩文',
	langLatin: 'latin — 欧洲语言',
	langChineseCht: 'chinese_cht — 繁体中文',

	// API 错误码友好提示
	apiErrA0202: 'Token 无效，请重新检查你的 API Token。',
	apiErrA0211: 'Token 已过期，请到 mineru.net 重新生成。',
	apiErr60005: '文件超过 200 MB 大小上限。',
	apiErr60006:
		'文件超过 MinerU 的 200 页上限。若为 PDF，请开启「自动拆分超大 PDF」或手动拆分后再试。',
	apiErr60007: 'MinerU 模型服务暂时不可用，请稍后重试。',
	apiErr60009: 'MinerU 任务队列已满，请稍候再试。',
	apiErr60018: '已达每日配额上限（1000 页），请明天再试。',
	apiErrRateLimit: '触发速率限制（HTTP 429）次数过多，请稍等几分钟后再试。',
	apiErrRequestTimeout: '服务器长时间没有响应，请检查网络连接后重试。',
	apiErrPollEmpty: '服务器没有返回任务状态，这个任务可能已经不存在，请重新尝试。',
	apiErrPollTimeout: '解析耗时过长，已中止。请重试，或手动拆分文档。',
	apiErrGeneric: (code: string | number, msg: string) =>
		`MinerU 接口错误 [${code}]：${msg}`,
};
