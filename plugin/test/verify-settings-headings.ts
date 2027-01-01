/**
 * verify-settings-headings.ts —— 设置页分组标题的验证脚本。
 *
 * 背景：Obsidian 官方规则 `settings-tab/no-problematic-settings-headings`
 * 禁止设置分组标题里出现插件名、`settings`、`options`、`general`。
 * 这条规则是 error 级，而且官方只检查直接字面量，本插件的文案都走 `t()`。
 *
 * Wave 2 之后设置页只有一个分组，并按「只有一个分区就完全不要标题」的
 * 官方规则去掉标题。这里直接渲染声明式定义，钉住两件事：
 *   1. 当前单分组不带标题；
 *   2. 任何未来新增的分组标题都不得包含插件名或禁用泛化词。
 *
 * Run: esbuild-bundle to ESM, then `node` it.
 */
import { MinerUConverterSettingTab, DEFAULT_SETTINGS } from '../src/settings';
import {
	__setLanguage,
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

/** 插件名（取自 manifest.json）—— 标题里不能出现它。 */
const PLUGIN_NAME = 'MinerU Converter';

/** 被官方规则禁止的泛化词。 */
const BANNED_WORDS = [/\bsettings\b/i, /\boptions\b/i, /\bgeneral\b/i];

interface DefinitionGroup {
	type?: string;
	heading?: string;
	cls?: string;
	items?: unknown[];
}

const plugin = {
	settings: { ...DEFAULT_SETTINGS },
	saveSettings: async () => {
		/* noop */
	},
};
const tab = new MinerUConverterSettingTab(
	{} as unknown as ConstructorParameters<typeof MinerUConverterSettingTab>[0],
	plugin as unknown as ConstructorParameters<typeof MinerUConverterSettingTab>[1],
);
tab.containerEl = createContainerEl();

for (const [lang, expectedHeading] of [
	['zh-cn', '文档转换'],
	['en', 'Conversion'],
] as const) {
	__setLanguage(lang);
	const defs = tab.getSettingDefinitions() as unknown as DefinitionGroup[];
	const groups = defs.filter((d) => d.type === 'group' || d.type === 'list');
	const headings = groups
		.map((g) => g.heading)
		.filter((h): h is string => typeof h === 'string' && h.trim().length > 0);

	check(`${lang}: 设置页只有一个分组`, groups.length === 1, `got ${groups.length}`);
	check(
		`${lang}: 分组带 mineru-settings-group 类（窄窗下拉框规则用）`,
		groups[0]?.cls === 'mineru-settings-group',
		`got ${JSON.stringify(groups[0]?.cls)}`,
	);
	check(
		`${lang}: 分组标题为「${expectedHeading}」（Y6）`,
		headings.length === 1 && headings[0] === expectedHeading,
		`got ${JSON.stringify(headings)}`,
	);
	for (const heading of headings) {
		check(
			`${lang}: 分组标题「${heading}」不含插件名`,
			!heading.toLowerCase().includes(PLUGIN_NAME.toLowerCase()),
		);
		for (const banned of BANNED_WORDS) {
			check(
				`${lang}: 分组标题「${heading}」不含 ${banned.source}`,
				!banned.test(heading),
			);
		}
	}
}

__setLanguage('zh-cn');

if (failures > 0) {
	console.error(`\n${failures} check(s) failed.`);
	process.exit(1);
}
console.log('\nALL CHECKS PASSED');
