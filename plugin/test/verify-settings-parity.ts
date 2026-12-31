/**
 * verify-settings-parity.ts —— 设置页（声明式，1.13+ 唯一路径）的内容守卫。
 *
 * 设置页只用声明式 `getSettingDefinitions()`（minAppVersion 1.13.0）。
 * 旧的命令式 display() 路径已删除，所以这里直接渲染声明式定义，并断言
 * 用户能感知的内容（行名、行描述、控件、按钮图标与 aria 状态），中文与
 * 英文两份 locale 都跑一遍，防止只改中文漏英文。
 *
 * Run: esbuild-bundle to ESM, then `node` it.
 */
import { MinerUConverterSettingTab, DEFAULT_SETTINGS } from '../src/settings';
import {
	Setting,
	__createdControls,
	__createdSettings,
	__setLanguage,
	collectControls,
	collectVisibleContent,
	createContainerEl,
	type RecordedControl,
} from './mocks/obsidian';

let failures = 0;
function check(label: string, cond: boolean, extra = ''): void {
	if (cond) console.log(`  PASS  ${label}`);
	else {
		failures++;
		console.log(`  FAIL  ${label} ${extra}`);
	}
}

type CountingPlugin = {
	settings: typeof DEFAULT_SETTINGS;
	saveSettings: () => Promise<void>;
	saveCount: number;
};

function makePlugin(): CountingPlugin {
	const plugin = {
		settings: { ...DEFAULT_SETTINGS },
		saveCount: 0,
		saveSettings: async () => {
			plugin.saveCount++;
		},
	};
	return plugin as unknown as CountingPlugin;
}

function makeTab(): MinerUConverterSettingTab {
	const tab = new MinerUConverterSettingTab(
		{} as unknown as ConstructorParameters<typeof MinerUConverterSettingTab>[0],
		makePlugin() as unknown as ConstructorParameters<typeof MinerUConverterSettingTab>[1],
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
	content: string[];
	controls: string[];
	host: Setting;
}

function renderRows(): { headings: string[]; rows: RenderedRow[] } {
	__createdSettings.length = 0;
	__createdControls.length = 0;
	const tab = makeTab();
	const defs = tab.getSettingDefinitions() as unknown as DefinitionGroup[];
	const rows: RenderedRow[] = [];

	for (const group of defs) {
		for (const item of group.items ?? []) {
			const host = new Setting(createContainerEl());
			if (item.name) host.setName(item.name);
			if (item.desc) host.setDesc(item.desc);
			if (item.render) item.render(host);
			if (item.control) host.renderDeclarativeControl(item.control);
			rows.push({
				name: item.name ?? '',
				desc: item.desc ?? '',
				content: [
					...collectVisibleContent(host.infoEl),
					...collectVisibleContent(host.controlEl),
				],
				controls: collectControls(host.controlEl),
				host,
			});
		}
	}
	const headings = defs.map((d) => d.heading ?? '').filter((h) => h !== '');
	return { headings, rows };
}

function controlsOfLanguage(lang: 'zh-cn' | 'en'): {
	rows: RenderedRow[];
	controls: RecordedControl[];
	headings: string[];
	tokenRow: RenderedRow;
} {
	__setLanguage(lang);
	__createdControls.length = 0;
	const { headings, rows } = renderRows();
	const controls = [...__createdControls];
	const tokenRow = rows[1]!;
	return { rows, controls, headings, tokenRow };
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
		hintMarker: '打开 Markdown',
		tokenDescMarker: '明文',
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
		hintMarker: 'Open Markdown',
		tokenDescMarker: 'plain text',
	},
} as const;

for (const lang of ['zh-cn', 'en'] as const) {
	const expected = EXPECTED[lang];
	const { rows, controls, headings, tokenRow } = controlsOfLanguage(lang);

	check(`${lang}: 只有一个分组标题`, headings.length === 1, `got ${JSON.stringify(headings)}`);
	check(`${lang}: 分组标题正确`, headings[0] === expected.heading, `got ${headings[0]}`);
	check(
		`${lang}: 7 行设置齐全`,
		rows.length === 7,
		`got ${rows.length}`,
	);
	check(
		`${lang}: 行名与 locale 一致`,
		JSON.stringify(rows.map((r) => r.name)) === JSON.stringify(expected.names),
		`got ${JSON.stringify(rows.map((r) => r.name))}`,
	);
	check(
		`${lang}: 每行都有描述`,
		rows.every((r) => r.desc.trim().length > 0),
	);

	// --- 使用说明：换行类 + 文案与实现一致 ---
	const hintRow = rows[0]!;
	check(
		`${lang}: 使用说明加了 mineru-howto 类（保留换行）`,
		hintRow.host.descEl.hasClass('mineru-howto'),
	);
	check(
		`${lang}: 使用说明含 4 条编号步骤`,
		hintRow.desc.split('\n').length === 4,
		`got ${hintRow.desc.split('\n').length}`,
	);
	check(
		`${lang}: 使用说明提到打开结果按钮`,
		hintRow.desc.includes(expected.hintMarker),
		hintRow.desc,
	);
	check(
		`${lang}: 使用说明不再承诺「会询问是否打开」`,
		!hintRow.desc.includes(lang === 'en' ? 'asked' : '询问'),
		hintRow.desc,
	);

	// --- Token 行：输入框 + 眼睛按钮 + 测试连接按钮 ---
	check(
		`${lang}: Token 行有输入框`,
		tokenRow.controls.some((c) => c.startsWith('input|')),
		`got ${JSON.stringify(tokenRow.controls)}`,
	);
	check(
		`${lang}: Token 行有「测试连接」按钮`,
		tokenRow.controls.some((c) => c.startsWith('button|') && c.includes(expected.testConnection)),
		`got ${JSON.stringify(tokenRow.controls)}`,
	);
	check(
		`${lang}: Token 描述说明明文存储位置`,
		tokenRow.desc.includes(expected.tokenDescMarker),
		tokenRow.desc,
	);

	const eye = controls.find((c) => c.kind === 'button' && c.icon === 'eye');
	check(`${lang}: 有 Token 显示 / 隐藏按钮`, eye !== undefined);
	if (eye) {
		const input = controls.find((c) => c.kind === 'text')?.input;
		check(`${lang}: Token 输入框默认是 password`, input?.type === 'password');
		check(
			`${lang}: 眼睛按钮初始 aria-pressed=false`,
			eye.attrs?.['aria-pressed'] === 'false',
			`got ${JSON.stringify(eye.attrs)}`,
		);
		check(`${lang}: 眼睛按钮初始 tooltip 是显示`, eye.tooltip === expected.showToken);

		// 点一次：明文 + aria-pressed=true + 图标/文案切换
		eye.click?.();
		check(`${lang}: 点眼睛后输入框变为 text`, input?.type === 'text');
		check(
			`${lang}: 点眼睛后 aria-pressed=true`,
			eye.attrs?.['aria-pressed'] === 'true',
			`got ${JSON.stringify(eye.attrs)}`,
		);
		check(`${lang}: 点眼睛后图标变 eye-off`, eye.icon === 'eye-off');
		check(`${lang}: 点眼睛后 tooltip 变隐藏`, eye.tooltip === expected.hideToken);

		// 再点一次：恢复隐藏
		eye.click?.();
		check(`${lang}: 再点一次恢复 password`, input?.type === 'password');
		check(
			`${lang}: 再点一次 aria-pressed=false`,
			eye.attrs?.['aria-pressed'] === 'false',
			`got ${JSON.stringify(eye.attrs)}`,
		);
		check(`${lang}: 再点一次图标变回 eye`, eye.icon === 'eye');
	}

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
}

// 恢复默认语言，避免影响后续（无状态，但保持整洁）。
__setLanguage('zh-cn');

if (failures > 0) {
	console.error(`\n${failures} check(s) failed.`);
	process.exit(1);
}
console.log('\nAll settings-parity checks passed.');
