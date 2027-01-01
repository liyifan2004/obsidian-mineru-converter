/**
 * verify-conflict-modal.ts —— 冲突确认弹窗的断言。
 *
 * 覆盖三件容易回归的事：
 *   1. 默认焦点落在 Cancel，而不是破坏性的 Overwrite（误按回车不会毁笔记）。
 *   2. 覆盖按钮有破坏性样式与警示图标。
 *   3. 描述说明覆盖的后果（替换 .md 与 images/ 同名图片、无法撤销），
 *      并且路径只展示一次。
 *
 * Run: esbuild-bundle to ESM, then `node` it.
 */
import { promptConflict } from '../src/ui/ConflictModal';
import {
	__createdConfirmationModals,
	__setLanguage,
	collectRecords,
	collectVisibleContent,
} from './mocks/obsidian';

let failures = 0;
function check(label: string, cond: boolean, extra = ''): void {
	if (cond) console.log(`  PASS  ${label}`);
	else {
		failures++;
		console.log(`  FAIL  ${label} ${extra}`);
	}
}

const app = {} as unknown as Parameters<typeof promptConflict>[0];
const MD_PATH = 'notes/foo.md';

for (const lang of ['zh-cn', 'en'] as const) {
	__setLanguage(lang);
	__createdConfirmationModals.length = 0;

	const choicePromise = promptConflict(app, MD_PATH);
	// ConfirmationModal.onOpen is async in production; let it settle.
	await Promise.resolve();
	await Promise.resolve();
	const modal = __createdConfirmationModals.at(-1);
	check(`${lang}: 打开了 ConfirmationModal`, modal !== undefined);
	if (!modal) continue;

	// 路径只在 <pre> 里出现一次（描述里不再重复路径）。
	const visible = collectVisibleContent(modal.contentEl);
	const pathEntries = visible.filter((v) => v.includes(MD_PATH));
	check(
		`${lang}: 路径只展示一次（行内 <code> + 标签，S11）`,
		pathEntries.length === 1 && pathEntries[0]!.startsWith('code|'),
		`got ${JSON.stringify(pathEntries)}`,
	);
	check(
		`${lang}: 目标文件带小标签`,
		visible.some((v) => v.includes(lang === 'zh-cn' ? '将被覆盖的文件' : 'File to be overwritten')),
		JSON.stringify(visible),
	);
	check(
		`${lang}: 弹窗正文有警示图标（颜色以外的第二通道，F9）`,
		modal.contentEl
			.querySelector !== undefined &&
			JSON.stringify(collectRecords(modal.contentEl)).includes('icon-triangle-alert'),
		JSON.stringify(collectRecords(modal.contentEl)),
	);

	const desc = visible.find((v) => v.startsWith('p|')) ?? '';
	check(
		`${lang}: 描述说明了覆盖的后果`,
		lang === 'zh-cn'
			? desc.includes('无法撤销') && desc.includes('images/')
			: desc.includes('cannot be undone') && desc.includes('images/'),
		desc,
	);

	const overwrite = modal.buttons.find((b) => b.destructive);
	const cancel = modal.buttons.find((b) => b.cancel);
	check(`${lang}: 有破坏性覆盖按钮`, overwrite !== undefined);
	check(`${lang}: 有取消按钮`, cancel !== undefined);
	check(
		`${lang}: 按钮顺序为 取消 / 跳过 / 覆盖（危险动作最右，Y7）`,
		modal.buttons.length === 3 &&
			modal.buttons[0]?.cancel === true &&
			modal.buttons[2]?.destructive === true,
		JSON.stringify(modal.buttons.map((b) => ({ text: b.text, cancel: b.cancel, destructive: b.destructive }))),
	);
	check(
		`${lang}: 默认焦点在取消按钮上`,
		cancel?.initialFocus === true && overwrite?.initialFocus !== true,
		`cancel=${cancel?.initialFocus} overwrite=${overwrite?.initialFocus}`,
	);
	check(
		`${lang}: 覆盖按钮带警示图标（lucide 新名 triangle-alert）`,
		overwrite?.icon === 'triangle-alert',
		`got ${overwrite?.icon}`,
	);
	check(
		`${lang}: 跳过按钮文案写明跳过什么（S12）`,
		modal.buttons.some((b) =>
			lang === 'zh-cn' ? b.text === '跳过，不转换' : b.text === "Skip, don't convert",
		),
		JSON.stringify(modal.buttons.map((b) => b.text)),
	);

	// 点取消 → 解析为 cancel。
	cancel?.click?.();
	modal.close();
	const choice = await choicePromise;
	check(`${lang}: 点取消解析为 cancel`, choice === 'cancel', `got ${choice}`);
}

// 点覆盖 → 解析为 overwrite，且随后模态框关闭不会覆盖成 cancel。
{
	__setLanguage('en');
	__createdConfirmationModals.length = 0;
	const choicePromise = promptConflict(app, MD_PATH);
	await Promise.resolve();
	await Promise.resolve();
	const modal = __createdConfirmationModals.at(-1)!;
	const overwrite = modal.buttons.find((b) => b.destructive);
	overwrite?.click?.();
	modal.close();
	const choice = await choicePromise;
	check('点覆盖解析为 overwrite（关闭不会改写结果）', choice === 'overwrite', `got ${choice}`);
}

__setLanguage('zh-cn');

if (failures > 0) {
	console.error(`\n${failures} check(s) failed.`);
	process.exit(1);
}
console.log('\nAll conflict-modal checks passed.');
