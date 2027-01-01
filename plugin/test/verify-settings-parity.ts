/**
 * verify-settings-parity.ts —— 设置页（声明式，1.13+ 唯一路径）的内容守卫。
 *
 * 设置页只用声明式 `getSettingDefinitions()`（minAppVersion 1.13.0）。
 * 这里直接渲染声明式定义，断言用户能感知、且 Wave 2 评审明确要求的内容：
 * 单分组无标题、使用说明是有序列表信息块、Token 行可点链接 / 内联校验 /
 * 可展开 / 复制 / 显示隐藏按钮的空值禁用态。中英文两份 locale 都跑一遍，
 * 防止只改中文漏英文。
 *
 * Run: esbuild-bundle to ESM, then `node` it.
 */
import { MinerUConverterSettingTab, DEFAULT_SETTINGS } from '../src/settings';
import {
	Setting,
	__createdControls,
	__createdNotices,
	__createdSettings,
	__setLanguage,
	collectRecords,
	collectVisibleContent,
	createContainerEl,
	type RecordedControl,
} from './mocks/obsidian';
import { MINERU_TOKEN_URL } from '../src/utils/constants';

let failures = 0;
function check(label: string, cond: boolean, extra = ''): void {
	if (cond) console.log(`  PASS  ${label}`);
	else {
		failures++;
		console.log(`  FAIL  ${label} ${extra}`);
	}
}

type FakePlugin = {
	settings: typeof DEFAULT_SETTINGS;
	saveCount: number;
	saveSettings: () => Promise<void>;
};

function makePlugin(): FakePlugin {
	const plugin: FakePlugin = {
		settings: { ...DEFAULT_SETTINGS },
		saveCount: 0,
		saveSettings: async () => {
			plugin.saveCount++;
		},
	};
	return plugin;
}

function makeTab(plugin: FakePlugin): MinerUConverterSettingTab {
	const tab = new MinerUConverterSettingTab(
		{} as unknown as ConstructorParameters<typeof MinerUConverterSettingTab>[0],
		plugin as unknown as ConstructorParameters<typeof MinerUConverterSettingTab>[1],
	);
	tab.containerEl = createContainerEl();
	return tab;
}

interface DefinitionItem {
	name?: string;
	desc?: string;
	control?: { key?: string; type?: string; options?: Record<string, string> };
	render?: (setting: Setting) => void;
}
interface DefinitionGroup {
	type?: string;
	heading?: string;
	items?: DefinitionItem[];
}

interface RenderedRow {
	name: string;
	desc: string;
	host: Setting;
	descVisible: string[];
}

function renderRows(plugin: FakePlugin): {
	headings: string[];
	rows: RenderedRow[];
} {
	__createdSettingsReset();
	__createdControls.length = 0;
	const tab = makeTab(plugin);
	const defs = tab.getSettingDefinitions() as unknown as DefinitionGroup[];
	const rows: RenderedRow[] = [];
	const headings: string[] = [];

	for (const group of defs) {
		if (group.heading) headings.push(group.heading);
		for (const item of group.items ?? []) {
			const host = new Setting(createContainerEl());
			if (item.name) host.setName(item.name);
			if (item.desc) host.setDesc(item.desc);
			if (item.render) item.render(host);
			if (item.control) host.renderDeclarativeControl(item.control);
			rows.push({
				name: item.name ?? '',
				desc: item.desc ?? '',
				host,
				descVisible: collectVisibleContent(host.descEl),
			});
		}
	}
	return { headings, rows };
}

// Setting 桩会把每一行推进 __createdSettings；这里不需要它，但保持数组短小。
function __createdSettingsReset(): void {
	__createdSettings.length = 0;
}

/** 在 mock 元素树里按 tag + 文本找元素。 */
function findElement(
	root: HTMLElement,
	tag: string,
	text?: string,
): HTMLElement | null {
	const node = root as unknown as {
		tagName?: string;
		textContent?: string;
		children?: HTMLElement[];
	};
	if (
		node.tagName === tag &&
		(text === undefined || node.textContent === text)
	) {
		return root;
	}
	for (const child of node.children ?? []) {
		const found = findElement(child, tag, text);
		if (found) return found;
	}
	return null;
}

const EXPECTED = {
	'zh-cn': {
		heading: '文档转换',
		names: [
			'使用说明',
			'API Token',
			'模型版本',
			'文档语言',
			'识别公式',
			'识别表格',
			'自动拆分超大 PDF（超过 200 页）',
		],
		showToken: '显示 Token',
		hideToken: '隐藏 Token',
		testConnection: '测试连接',
		fillToken: '去填 Token',
		copyToken: '复制 Token',
		tokenPlaceholder: '粘贴 mineru.net 的 API Token',
		tokenRequired: '请先填入 API Token。',
		hintMarker: '打开 Markdown',
		howtoCommandMarker: '转换文件为 Markdown…',
		tokenDescMarker: '明文',
		securityNote: '同步到你不信任的位置',
	},
	en: {
		heading: 'Conversion',
		names: [
			'How to use',
			'API token',
			'Model version',
			'Document language',
			'Recognize formulas',
			'Recognize tables',
			'Auto-split oversized PDFs (over 200 pages)',
		],
		showToken: 'Show token',
		hideToken: 'Hide token',
		testConnection: 'Test connection',
		fillToken: 'Fill in token',
		copyToken: 'Copy token',
		tokenPlaceholder: 'Paste your API token from mineru.net',
		tokenRequired: 'Paste your API token first.',
		hintMarker: 'open Markdown',
		howtoCommandMarker: 'convert a file to Markdown…',
		tokenDescMarker: 'plain text',
		securityNote: 'Do not sync this vault',
	},
} as const;

for (const lang of ['zh-cn', 'en'] as const) {
	const expected = EXPECTED[lang];
	__setLanguage(lang);
	const plugin = makePlugin();
	const { headings, rows } = renderRows(plugin);
	const controls = [...__createdControls];

	// --- 分组与行 ---
	check(
		`${lang}: 单分组带标题（Y6：不再是裸页面）`,
		headings.length === 1 && headings[0] === expected.heading,
		`got ${JSON.stringify(headings)}`,
	);
	check(`${lang}: 7 行设置齐全`, rows.length === 7, `got ${rows.length}`);
	check(
		`${lang}: 行名与 locale 一致`,
		JSON.stringify(rows.map((r) => r.name)) === JSON.stringify(expected.names),
		`got ${JSON.stringify(rows.map((r) => r.name))}`,
	);
	check(
		`${lang}: 除使用说明外每行都有描述文字`,
		rows.slice(1).every((r) => r.desc.trim().length > 0),
		JSON.stringify(rows.slice(1).map((r) => r.desc)),
	);

	// --- 使用说明：信息块 + 语义化 <ol>，4 步，含图片落点与命令面板入口 ---
	const hintRow = rows[0]!;
	const hintRecords = collectRecords(hintRow.host.descEl);
	const liCount = hintRecords.filter((r) => r.tag === 'li').length;
	check(`${lang}: 使用说明是 4 步的有序列表`, liCount === 4, `got ${liCount}`);
	check(
		`${lang}: 使用说明包在信息块里`,
		hintRow.host.descEl.hasClass('mineru-howto'),
	);
	const hintText = hintRow.descVisible.join(' ');
	check(
		`${lang}: 使用说明提到图片落点 images/（S2）`,
		hintText.includes('images/'),
		hintText,
	);
	check(
		`${lang}: 使用说明提到打开结果按钮`,
		hintText.includes(expected.hintMarker),
		hintText,
	);
	check(
		`${lang}: 使用说明提到命令面板文件选择入口`,
		hintText.includes(expected.howtoCommandMarker),
		hintText,
	);
	check(`${lang}: 使用说明不再承诺「会询问是否打开」`, !hintText.includes('询问'));
	const fillBtn = findElement(hintRow.host.descEl, 'button', expected.fillToken);
	check(`${lang}: 使用说明第 1 步有「去填 Token」按钮`, fillBtn !== null);

	// --- Token 行 ---
	const tokenRow = rows[1]!;
	const input = controls.find((c) => c.kind === 'text')?.input;
	check(`${lang}: Token 行有输入框`, input !== undefined);
	check(
		`${lang}: Token 输入框默认是 password 且等宽类已挂上`,
		input?.type === 'password' &&
			input?.hasClass('mineru-token-input') === true,
		`type=${input?.type}`,
	);
	check(
		`${lang}: 占位符是说明文字而非假 JWT（S8）`,
		input?.placeholder === expected.tokenPlaceholder,
		`got ${JSON.stringify(input?.placeholder)}`,
	);
	check(
		`${lang}: Token 描述说明明文存储位置`,
		tokenRow.desc.includes(expected.tokenDescMarker),
		tokenRow.desc,
	);

	// 描述里的申请地址是可点链接，且地址已核对为 MINERU_TOKEN_URL。
	const descRecords = collectRecords(tokenRow.host.descEl);
	const link = descRecords.find((r) => r.tag === 'a');
	check(
		`${lang}: Token 描述包含可点链接`,
		link !== undefined &&
			link.text === MINERU_TOKEN_URL &&
			link.attrs?.href === MINERU_TOKEN_URL &&
			link.cls.includes('external-link'),
		JSON.stringify(link),
	);
	check(
		`${lang}: 申请地址不是重复的 apiManage/apiManage`,
		!MINERU_TOKEN_URL.includes('/apiManage/apiManage') &&
			!tokenRow.desc.includes('/apiManage/apiManage'),
		MINERU_TOKEN_URL,
	);
	const tokenDescText = collectVisibleContent(tokenRow.host.descEl).join(' ');
	check(
		`${lang}: Token 描述文字完整`,
		tokenDescText.includes(MINERU_TOKEN_URL) &&
			tokenDescText.includes(expected.tokenDescMarker),
		tokenDescText,
	);
	check(
		`${lang}: 明文存储安全提示挪到输入框下方小字（F2）`,
		collectVisibleContent(tokenRow.host.controlEl).some((v) =>
			v.includes(expected.securityNote),
		),
		JSON.stringify(collectVisibleContent(tokenRow.host.controlEl)),
	);

	// 按钮：眼睛 + 复制是原生 extra（clickable-icon）按钮，测试连接是强调按钮。
	const eye = controls.find(
		(c) => c.kind === 'extra' && c.icon === 'eye',
	);
	const copy = controls.find((c) => c.kind === 'extra' && c.icon === 'copy');
	const testBtn = controls.find(
		(c) =>
			c.kind === 'button' &&
			c.text === expected.testConnection &&
			c.cta === true,
	);
	check(`${lang}: 有 Token 显示 / 隐藏按钮（extra）`, eye !== undefined);
	check(`${lang}: 有 Token 复制按钮（extra）`, copy !== undefined);
	check(`${lang}: 测试连接按钮是强调按钮`, testBtn !== undefined);

	// 空 Token：眼睛 / 复制禁用（S7）；点测试连接 → 内联校验错误（F6）。
	check(
		`${lang}: 空 Token 时显示 / 隐藏按钮禁用`,
		eye?.disabled === true,
		`got ${JSON.stringify(eye?.disabled)}`,
	);
	check(
		`${lang}: 空 Token 时复制按钮禁用`,
		copy?.disabled === true,
		`got ${JSON.stringify(copy?.disabled)}`,
	);
	const tokenErrorText = (): string => {
		const rec = collectRecords(tokenRow.host.controlEl).find((r) =>
			r.cls.includes('mineru-token-error'),
		);
		return rec?.text ?? '';
	};
	__createdNotices.length = 0;
	await testBtn?.click?.();
	check(
		`${lang}: 空 Token 点测试连接 → 自定义字段级错误落在输入框下方（F6 / Y3）`,
		tokenErrorText() === expected.tokenRequired,
		`got ${JSON.stringify(tokenErrorText())}`,
	);
	check(
		`${lang}: 内联错误不带「MinerU：」前缀（Y4）`,
		!tokenErrorText().startsWith('MinerU'),
		tokenErrorText(),
	);
	check(
		`${lang}: 不再使用原生右对齐 error 行（host.errorMessage 保持 null）`,
		tokenRow.host.errorMessage === null,
		`got ${JSON.stringify(tokenRow.host.errorMessage)}`,
	);
	const controlsAfterError = collectRecords(tokenRow.host.controlEl);
	const inputIdx = controlsAfterError.findIndex((r) => r.tag === 'input');
	const errorIdx = controlsAfterError.findIndex((r) =>
		r.cls.includes('mineru-token-error'),
	);
	const firstButtonIdx = controlsAfterError.findIndex(
		(r) => r.tag === 'button',
	);
	check(
		`${lang}: 错误节点紧跟输入框、在按钮之前（Y3）`,
		inputIdx >= 0 && errorIdx > inputIdx && errorIdx < firstButtonIdx,
		JSON.stringify({ inputIdx, errorIdx, firstButtonIdx }),
	);
	check(
		`${lang}: 校验失败时输入框带 is-invalid 并被聚焦`,
		input?.hasClass('is-invalid') === true && input?.__focusCalled === true,
	);
	check(
		`${lang}: 字段级校验不再飘到右上角 Notice`,
		__createdNotices.length === 0,
		`got ${__createdNotices.length}`,
	);
	check(
		`${lang}: Token 行固定为整行布局类（mineru-token-setting / mineru-token-row）`,
		tokenRow.host.settingEl.hasClass('mineru-token-setting') &&
			tokenRow.host.controlEl.hasClass('mineru-token-row'),
	);
	check(
		`${lang}: 校验聚焦不改变 Token 行布局类（无 is-expanded 跳变）`,
		tokenRow.host.settingEl.hasClass('is-expanded') === false &&
			tokenRow.host.controlEl.hasClass('is-expanded') === false,
	);

	// 记录掩码态布局类快照：明文 / 掩码两态必须完全相同（同一行高，不跳动）。
	const layoutClasses = (): string => {
		const probe = (el: HTMLElement): string =>
			[...(el as unknown as { classes: Set<string> }).classes]
				.sort()
				.join(' ');
		return `${probe(tokenRow.host.settingEl)} | ${probe(tokenRow.host.controlEl)}`;
	};
	const layoutBeforeReveal = layoutClasses();

	// 输入 Token：错误清除、按钮启用；点击眼睛切明文。
	if (input) input.value = '  token-123  ';
	await input?.__change?.('  token-123  ');
	check(
		`${lang}: 输入变化后清除内联错误`,
		tokenErrorText() === '' && input?.hasClass('is-invalid') === false,
	);
	check(
		`${lang}: 有 Token 后显示 / 隐藏与复制按钮启用`,
		eye?.disabled === false && copy?.disabled === false,
		`eye=${eye?.disabled} copy=${copy?.disabled}`,
	);
	check(
		`${lang}: Token 保存时 trim`,
		plugin.settings.apiToken === 'token-123',
		JSON.stringify(plugin.settings.apiToken),
	);
	check(
		`${lang}: 眼睛按钮初始 aria-pressed=false 且 tooltip 是显示`,
		eye?.attrs?.['aria-pressed'] === 'false' &&
			eye?.tooltip === expected.showToken &&
			eye?.attrs?.['data-tooltip-position'] === 'top',
		JSON.stringify({ attrs: eye?.attrs, tooltip: eye?.tooltip }),
	);

	// 真实 DOM 里点按钮会把焦点从输入框移走（先触发 blur），mock 手动补上。
	input?.dispatch('blur');
	eye?.click?.();
	check(`${lang}: 点眼睛后输入框变为 text`, input?.type === 'text');
	check(
		`${lang}: 明文态挂 is-revealed（左侧警示色条，S4）`,
		input?.hasClass('is-revealed') === true,
	);
	check(
		`${lang}: 明文态把光标移到末尾（F3）`,
		input?.dataset.selection === '13,13',
		JSON.stringify({ selection: input?.dataset.selection }),
	);
	check(
		`${lang}: 明文态与掩码态布局类完全一致（控件不换行、下方不位移）`,
		layoutClasses() === layoutBeforeReveal &&
			tokenRow.host.settingEl.hasClass('is-expanded') === false,
		`${layoutBeforeReveal} => ${layoutClasses()}`,
	);
	check(
		`${lang}: 点眼睛后 aria-pressed=true、图标 eye-off、tooltip 变隐藏`,
		eye?.attrs?.['aria-pressed'] === 'true' &&
			eye?.icon === 'eye-off' &&
			eye?.tooltip === expected.hideToken,
		JSON.stringify({ attrs: eye?.attrs, icon: eye?.icon }),
	);

	input?.dispatch('blur');
	eye?.click?.();
	check(
		`${lang}: 再点一次恢复 password、aria-pressed=false、图标 eye、布局仍不变`,
		input?.type === 'password' &&
			eye?.attrs?.['aria-pressed'] === 'false' &&
			eye?.icon === 'eye' &&
			input?.hasClass('is-revealed') === false &&
			layoutClasses() === layoutBeforeReveal,
	);

	// 「去填 Token」按钮聚焦输入框。
	input!.__focusCalled = false;
	fillBtn?.click?.();
	check(
		`${lang}: 「去填 Token」按钮把焦点放到输入框`,
		Boolean(input?.__focusCalled),
	);

	// --- 下拉框与开关 ---
	const dropdowns = controls.filter((c) => c.kind === 'dropdown');
	check(`${lang}: 两个下拉框`, dropdowns.length === 2, `got ${dropdowns.length}`);
	check(
		`${lang}: 模型下拉框 3 个选项`,
		dropdowns.some((c) => c.options.length === 3),
		`got ${JSON.stringify(dropdowns.map((c) => c.options))}`,
	);
	check(
		`${lang}: 语言下拉框 7 个选项`,
		dropdowns.some((c) => c.options.length === 7),
		`got ${JSON.stringify(dropdowns.map((c) => c.options))}`,
	);
	const toggles = controls.filter((c) => c.kind === 'toggle');
	check(`${lang}: 三个开关`, toggles.length === 3, `got ${toggles.length}`);

	// 自动拆分的描述已压短（F2 / 不出现大块空洞）。
	const autoSplitRow = rows[6]!;
	check(
		`${lang}: 自动拆分描述保留 images/ 落点且不超过两句`,
		autoSplitRow.desc.includes('images/') &&
			autoSplitRow.desc.split(/[.。]/).filter((s) => s.trim()).length <= 2,
		autoSplitRow.desc,
	);
}

// 恢复默认语言，避免影响后续（无状态，但保持整洁）。
__setLanguage('zh-cn');

if (failures > 0) {
	console.error(`\n${failures} check(s) failed.`);
	process.exit(1);
}
console.log('\nAll settings-parity checks passed.');
