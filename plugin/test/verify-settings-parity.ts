/**
 * verify-settings-parity.ts —— 两条渲染路径的**内容**对等守卫。
 *
 * ## 这个文件在防什么
 *
 * mineru 的设置页有两条渲染路径：
 *   - 声明式（Obsidian 1.13+）：`getSettingDefinitions()` + 每项的 `render` 回调；
 *   - 命令式（1.5–1.12，插件的 minAppVersion）：`display()` 里手写的 `new Setting(...)`。
 *
 * Obsidian 1.13+ 一旦发现 `getSettingDefinitions()` 返回非空数组，
 * 就**完全不再调用 `display()`** —— 1.13+ 的用户看到的只有声明式那一份。
 *
 * 两条路径表达同一组设置，但代码是两处。它们漂移过，而且漂移的是**内容**：
 *
 * 反证（2026-11-20 实测）：把 `src/settings.ts` 声明式路径里
 * `render: (setting) => this.addTokenControls(setting)` 整段删掉 ——
 * Token 行就没有「测试连接」按钮了 —— mineru 原来的 4 个验证脚本
 * **全部通过**。因为「按钮在不在」这件事对当时的断言是隐形的。
 *
 * 同 fleet 的 JEV / folio / adaptive-workspace / media-speed-enhancer
 * 都因此出过一次真实缺陷（声明式路径缺控件、缺说明段落、分组标题被清掉）。
 * mineru 目前两条路径是**对齐**的（2026-11-20 在真实 Obsidian 1.15.1 里
 * 逐项比对过：8 行、名称 / 描述 / 控件类型全同）—— 但**没有守卫**，
 * 下一次改设置项时就会漂移。
 *
 * ## 断言的对象
 *
 * 必须是**用户能感知的东西**（行名、描述、控件），不是「某个中间结构的记录」。
 * 所以这里用 mock 的 `collectVisibleContent()` / `collectVisibleContentWithClass()`
 * 跨容器边界收集文字与控件，而不是读 `Setting` 桩的字段。
 *
 * Run: esbuild-bundle to ESM, then `node` it.
 */
import { MinerUConverterSettingTab, DEFAULT_SETTINGS } from '../src/settings';
import {
	Setting,
	__createdControls,
	__createdSettings,
	__setApiVersion,
	collectControls,
	collectVisibleContent,
	collectVisibleContentWithClass,
	createContainerEl,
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

function makeTab(plugin: CountingPlugin = makePlugin()): MinerUConverterSettingTab {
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
	render?: (setting: unknown) => void;
}
interface DefinitionGroup {
	type?: string;
	heading?: string;
	items?: DefinitionItem[];
}

interface Row {
	name: string;
	desc: string;
	content: string[];
	controls: string[];
}

/**
 * 声明式路径：跑每一项的 render，把它们产出的可见内容收起来。
 *
 * 分组标题（`group.heading`）由 Obsidian 自己渲染成 `<h3>`，
 * 不在 Setting 行里 —— 所以这里**不收**它，标题单独比。
 */
function declarativeRows(): Row[] {
	const tab = makeTab();
	const defs = tab.getSettingDefinitions() as unknown as DefinitionGroup[];
	const rows: Row[] = [];

	for (const group of defs) {
		for (const item of group.items ?? []) {
			// 用 mock 的 Setting 桩当宿主 —— 它自带 controlEl / setName / setDesc，
			// 正是 render 回调需要的形状。
			const host = new Setting(createContainerEl());
			// 真实 Obsidian 会用定义里的 name / desc 填好这一行，
			// 然后才调 render（或挂 control 控件）。
			if (item.name) host.setName(item.name);
			if (item.desc) host.setDesc(item.desc);
			if (item.render) {
				item.render(host);
			}
			// 声明式控件由**框架**渲染 —— 插件只声明 { key, type, options }。
			// 桩按同样规格画出来，两条路径才能比对。
			if (item.control) {
				host.renderDeclarativeControl(item.control);
			}
			// 信息列（行名 + 行描述）与控制列（正文）都要收 ——
			// 用户看到的是整行，不是其中一半。
			rows.push({
				name: item.name ?? '',
				desc: item.desc ?? '',
				content: [
					...collectVisibleContent(host.infoEl),
					...collectVisibleContent(host.controlEl),
				],
				controls: collectControls(host.controlEl),
			});
		}
	}
	return rows;
}

/** 命令式路径：跑真实的 display()，拿到渲染后的容器。 */
function imperativeContainer(): HTMLElement {
	__setApiVersion('1.12.3');
	__createdSettings.length = 0;
	__createdControls.length = 0;
	const tab = makeTab();
	try {
		tab.display();
	} finally {
		__setApiVersion('1.13.0');
	}
	return tab.containerEl;
}

/** 命令式路径的行：按 Setting 桩的记录还原成与声明式同构的形状。 */
function imperativeRows(): Row[] {
	const container = imperativeContainer();
	return __createdSettings
		.filter((s) => !s.heading)
		.map((s) => ({
			name: s.name ?? '',
			desc: s.desc ?? '',
			content: [
				...collectVisibleContent(s.infoEl),
				...collectVisibleContent(s.controlEl),
			],
			controls: collectControls(s.controlEl),
		}));
}

/** 两条路径的分组标题。 */
function declarativeHeadings(): string[] {
	const defs = makeTab().getSettingDefinitions() as unknown as DefinitionGroup[];
	return defs.map((d) => d.heading ?? '').filter((h) => h !== '');
}

function imperativeHeadings(): string[] {
	imperativeContainer();
	return __createdSettings
		.filter((s) => s.heading)
		.map((s) => s.name ?? '')
		.filter((n) => n !== '');
}

// --- 1. 分组标题一致 ---

check(
	'两条路径的分组标题一致',
	JSON.stringify(declarativeHeadings().sort()) ===
		JSON.stringify(imperativeHeadings().sort()),
	`decl=${JSON.stringify(declarativeHeadings())} imp=${JSON.stringify(imperativeHeadings())}`,
);

// --- 2. 行数与行名一致 ---

const declRows = declarativeRows();
const impRows = imperativeRows();

check(
	'声明式路径产出了行',
	declRows.length > 0,
	`got ${declRows.length}`,
);
check(
	'两条路径的行数一致',
	declRows.length === impRows.length,
	`decl=${declRows.length} imp=${impRows.length}`,
);

const declNames = declRows.map((r) => r.name);
const impNames = impRows.map((r) => r.name);
check(
	'两条路径的行名逐项一致',
	JSON.stringify(declNames) === JSON.stringify(impNames),
	`decl=${JSON.stringify(declNames)} imp=${JSON.stringify(impNames)}`,
);

// --- 3. 描述一致 ---

const declDescs = declRows.map((r) => r.desc);
const impDescs = impRows.map((r) => r.desc);
check(
	'两条路径的行描述逐项一致',
	JSON.stringify(declDescs) === JSON.stringify(impDescs),
	`decl=${JSON.stringify(declDescs)} imp=${JSON.stringify(impDescs)}`,
);

// --- 4. 可见内容一致（跨容器边界） ---

const declContent = declRows.flatMap((r) => r.content).sort();
const impContent = impRows.flatMap((r) => r.content).sort();
check(
	'两条路径的可见内容完全相同',
	JSON.stringify(declContent) === JSON.stringify(impContent),
	`\n     decl=${JSON.stringify(declContent)}\n     imp =${JSON.stringify(impContent)}`,
);

// --- 5. 控件一致（带类名与选项） ---

const declControls = declRows.flatMap((r) => r.controls).sort();
const impControls = impRows.flatMap((r) => r.controls).sort();
check(
	'两条路径的控件集合一致',
	JSON.stringify(declControls) === JSON.stringify(impControls),
	`\n     decl=${JSON.stringify(declControls)}\n     imp =${JSON.stringify(impControls)}`,
);

// --- 6. 关键控件必须存在（这是反证要抓的东西） ---

/** 某一行的控件（按行名定位）。 */
function controlsOf(rows: Row[], rowName: string): string[] {
	const row = rows.find((r) => r.name === rowName);
	return row ? row.controls : [];
}

// Token 行的「测试连接」按钮：两条路径都必须有。
// 注意要按**控件**找，不能按文字找 —— 「测试连接」也出现在使用说明里。
const declTokenCtrls = controlsOf(declRows, 'API Token');
const impTokenCtrls = controlsOf(impRows, 'API Token');
check(
	'声明式路径的 Token 行有输入框',
	declTokenCtrls.some((c) => c.startsWith('input|')),
	`got ${JSON.stringify(declTokenCtrls)}`,
);
check(
	'命令式路径的 Token 行有输入框',
	impTokenCtrls.some((c) => c.startsWith('input|')),
	`got ${JSON.stringify(impTokenCtrls)}`,
);
check(
	'声明式路径的 Token 行有「测试连接」按钮',
	declTokenCtrls.some((c) => c.startsWith('button|') && c.includes('测试连接')),
	`got ${JSON.stringify(declTokenCtrls)}`,
);
check(
	'命令式路径的 Token 行有「测试连接」按钮',
	impTokenCtrls.some((c) => c.startsWith('button|') && c.includes('测试连接')),
	`got ${JSON.stringify(impTokenCtrls)}`,
);

// 两个下拉框（模型 / 语言）。
const declDropdowns = declControls.filter((c) => c.startsWith('select|'));
const impDropdowns = impControls.filter((c) => c.startsWith('select|'));
check('声明式路径有两个下拉框', declDropdowns.length === 2, `got ${declDropdowns.length}`);
check('命令式路径有两个下拉框', impDropdowns.length === 2, `got ${impDropdowns.length}`);
check(
	'模型下拉框有 3 个选项（vlm / pipeline / MinerU-HTML）',
	declDropdowns.some((c) => (c.split('|')[3] ?? '').split(',').length === 3),
	`got ${JSON.stringify(declDropdowns)}`,
);
check(
	'语言下拉框有 7 个选项',
	declDropdowns.some((c) => (c.split('|')[3] ?? '').split(',').length === 7),
	`got ${JSON.stringify(declDropdowns)}`,
);

// 三个开关（公式 / 表格 / 自动拆分）。
const declToggles = declControls.filter((c) => c.startsWith('label|'));
const impToggles = impControls.filter((c) => c.startsWith('label|'));
check('声明式路径有三个开关', declToggles.length === 3, `got ${declToggles.length}`);
check('命令式路径有三个开关', impToggles.length === 3, `got ${impToggles.length}`);

// --- 7. 使用说明必须在两条路径里都出现（1.13+ 用户曾看不到它） ---

check(
	'声明式路径有使用说明',
	declContent.some((c) => c.includes('使用说明')),
);
check(
	'命令式路径有使用说明',
	impContent.some((c) => c.includes('使用说明')),
);

// --- 8. Token 的显示 / 隐藏按钮必须在两条路径里都在 ---

// 没有它，用户唯一能确认「我粘贴对了没有」的办法是数星星 ——
// 而粘贴时多一个空格就会导致 401，而错误只说「Token 无效」。
// 图标记在按钮的类名上（`icon-eye`），所以查控件集合而不是查文字。
const declHasEye = declControls.some((c) => c.includes('icon-eye'));
const impHasEye = impControls.some((c) => c.includes('icon-eye'));
check('声明式路径有 Token 显示 / 隐藏按钮', declHasEye);
check('命令式路径有 Token 显示 / 隐藏按钮', impHasEye);

// --- 9. 文案与实现必须一致（不允许承诺「会询问」但从不询问） ---

/**
 * 读取使用说明文案。
 *
 * 用途：文案里承诺的行为必须真的存在。
 * 2026-11-20 实测：文案第 4 步写「完成后会询问是否打开」，
 * 但代码里 `openFile` 只在用户点「打开 Markdown」按钮时调用 ——
 * **从来没有「询问」这个动作**。用户照着说明找那个询问框，找不到。
 */
function hintBody(): string {
	const tab = makeTab();
	const defs = tab.getSettingDefinitions() as unknown as DefinitionGroup[];
	const item = (defs[0]?.items ?? []).find((i) => i.name === '使用说明');
	return item?.desc ?? '';
}

const hint = hintBody();
check('使用说明提到了「打开 Markdown」按钮', hint.includes('打开 Markdown'), hint);
check(
	'使用说明不再承诺「会询问是否打开」（实现里没有这个动作）',
	!hint.includes('询问'),
	hint,
);

if (failures > 0) {
	console.error(`\n${failures} check(s) failed.`);
	process.exit(1);
}
console.log('\nAll settings-parity checks passed.');
