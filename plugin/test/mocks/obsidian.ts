/**
 * Obsidian API 的最小桩模块。
 *
 * 只在测试里使用。mineru 的测试是自定义的 verify-* 脚本（不是 vitest），
 * 所以这个桩通过 esbuild 的 alias 注入 —— 见 test/run.mjs。
 *
 * ## 为什么 mineru 需要它
 *
 * mineru 的设置页有两条渲染路径：
 *   - 声明式（Obsidian 1.13+）：`getSettingDefinitions()` + 每项的 `render` 回调；
 *   - 命令式（1.5–1.12，插件的 minAppVersion）：`display()` 里手写的 `new Setting(...)`。
 *
 * Obsidian 1.13+ 一旦发现 `getSettingDefinitions()` 返回非空数组，
 * 就**完全不再调用 `display()`**。所以两条路径表达同一组设置，但代码是两处 ——
 * 历史上同 fleet 的 JEV / folio / adaptive-workspace / media-speed-enhancer
 * 都因此出过一次真实缺陷（声明式路径缺控件、缺说明段落、分组标题被清掉）。
 *
 * 反证（2026-11-20 实测）：把 `src/settings.ts` 声明式路径里
 * `render: (setting) => this.addTokenControls(setting)` 整段删掉 ——
 * Token 行就没有「测试连接」按钮了 —— mineru 原来的 4 个验证脚本**全部通过**。
 * 也就是说 mineru 没有任何一条断言能发现「声明式路径少了一个控件」。
 *
 * 所以这里提供桩，让 `test/verify-settings-parity.ts` 能断言
 * 「两条路径产出的可见内容完全一致」。
 *
 * ## 这个桩是从哪来的
 *
 * 从 obsidian-folio 搬过来的（同 fleet 的机械复用，不是重新设计）。
 * folio 那边先加的，理由也一样：断言的对象必须是**用户能感知的东西**，
 * 而不是「某个中间结构的记录」。
 */

/** Obsidian 界面语言。src/i18n/helpers.ts 通过 getLanguage() 读它。 */
let mockLanguage = 'zh-cn';

export function __setLanguage(language: string): void {
	mockLanguage = language;
}

export function getLanguage(): string {
	return mockLanguage;
}

/**
 * Runtime feature probe (Obsidian 1.13+)。
 * 桩按测试要求的版本作答，`__setApiVersion()` 翻转它，
 * 这样两条渲染路径都能被测到。
 */
let mockApiVersion = '1.13.0';

export function __setApiVersion(version: string): void {
	mockApiVersion = version;
}

export function requireApiVersion(version: string): boolean {
	const parse = (v: string): [number, number, number] => {
		const [a = 0, b = 0, c = 0] = v.split('.').map((n) => parseInt(n, 10) || 0);
		return [a, b, c];
	};
	const [a, b, c] = parse(mockApiVersion);
	const [x, y, z] = parse(version);
	if (a !== x) return a > x;
	if (b !== y) return b > y;
	return c >= z;
}

// ---------------------------------------------------------------- 类型桩

export class App {
	vault!: unknown;
	workspace!: unknown;
	metadataCache!: unknown;
}

export class Plugin {
	app!: App;
	manifest!: unknown;
	settings!: unknown;

	constructor(app?: App) {
		if (app) this.app = app;
	}

	addRibbonIcon(): HTMLElement {
		return undefined as unknown as HTMLElement;
	}

	addStatusBarItem(): HTMLElement {
		return undefined as unknown as HTMLElement;
	}

	addCommand(): void {
		/* noop */
	}

	addSettingTab(): void {
		/* noop */
	}

	registerEvent(): void {
		/* noop */
	}

	async loadData(): Promise<unknown> {
		return null;
	}

	async saveData(_data: unknown): Promise<void> {
		/* noop */
	}

	onload(): void {
		/* noop */
	}

	onunload(): void {
		/* noop */
	}
}

export class PluginSettingTab {
	app!: App;
	plugin!: Plugin;
	containerEl: HTMLElement = createContainerEl();

	constructor(app: App, plugin: Plugin) {
		this.app = app;
		this.plugin = plugin;
	}

	getSettingDefinitions(): never[] {
		// 真实 Obsidian 里基类返回 undefined（没有声明式设置）。
		// 桩返回空数组即可 —— 子类会覆盖它。
		return [] as never[];
	}

	getControlValue(_key: string): unknown {
		return undefined;
	}

	setControlValue(_key: string, _value: unknown): void {
		/* noop */
	}

	display(): void {
		/* noop */
	}
}

export const __createdNotices: Notice[] = [];

export class Notice {
	hidden = false;

	constructor(
		public message: string | DocumentFragment,
		public timeout?: number,
	) {
		__createdNotices.push(this);
	}

	hide(): void {
		this.hidden = true;
	}
}

export class TAbstractFile {
	vault: unknown = undefined;
	path = '';
	name = '';
	parent: TFolder | null = null;
}

export class TFile extends TAbstractFile {
	basename = '';
	extension = '';
	stat = { ctime: 0, mtime: 0, size: 0 };
}

export class TFolder extends TAbstractFile {
	children: TAbstractFile[] = [];

	isRoot(): boolean {
		return this.path === '';
	}
}

export class Vault {
	adapter: unknown = undefined;

	async readBinary(_file: TFile): Promise<ArrayBuffer> {
		return new ArrayBuffer(0);
	}

	getAbstractFileByPath(_path: string): TAbstractFile | null {
		return null;
	}

	getFiles(): TFile[] {
		return [];
	}

	async create(_path: string, _content: string): Promise<TFile> {
		return new TFile();
	}

	async modify(_file: TFile, _content: string): Promise<void> {
		/* noop */
	}
}

export const __createdModals: Modal[] = [];

export class Modal {
	app!: App;
	contentEl: HTMLElement = createContainerEl();
	titleEl: HTMLElement = createContainerEl();
	containerEl: HTMLElement = createContainerEl();

	constructor(app: App) {
		this.app = app;
		__createdModals.push(this);
	}

	open(): void {
		this.onOpen();
	}

	close(): void {
		this.onClose();
	}

	onOpen(): void {
		/* noop */
	}

	onClose(): void {
		/* noop */
	}
}

export const __createdSuggestModals: SuggestModal<unknown>[] = [];

/** SuggestModal 桩 —— 文件选择器入口用。 */
export class SuggestModal<T> extends Modal {
	limit = 100;
	emptyStateText = '';
	placeholder = '';
	instructions: unknown = null;
	inputEl: HTMLElement = createContainerEl();
	resultContainerEl: HTMLElement = createContainerEl();

	constructor(app: App) {
		super(app);
		__createdSuggestModals.push(this as unknown as SuggestModal<unknown>);
	}

	setPlaceholder(placeholder: string): void {
		this.placeholder = placeholder;
	}

	setInstructions(instructions: unknown): void {
		this.instructions = instructions;
	}

	getSuggestions(_query: string): T[] | Promise<T[]> {
		return [];
	}

	renderSuggestion(_value: T, _el: HTMLElement): void {
		/* noop */
	}

	onChooseSuggestion(_value: T, _evt: unknown): void {
		/* noop */
	}
}

export interface ConfirmationButtonRecord {
	text: string;
	icon: string;
	destructive: boolean;
	cancel: boolean;
	initialFocus: boolean;
	click?: () => unknown;
}

export const __createdConfirmationModals: ConfirmationModal[] = [];

/**
 * ConfirmationModal 桩（Obsidian 1.13+）。
 *
 * ConflictModal 依赖它渲染按钮行。桩记录每个按钮的文案 / 图标 /
 * setDestructive / setCancel / setInitialFocus，让测试能断言
 *「默认焦点不在破坏性按钮上」。
 */
export class ConfirmationModal extends Modal {
	buttonContainerEl: HTMLElement = createContainerEl();
	buttons: ConfirmationButtonRecord[] = [];

	constructor(app: App) {
		super(app);
		__createdConfirmationModals.push(this);
	}

	addClass(_cls: string): this {
		return this;
	}

	addButton(cb: (btn: unknown) => unknown): this {
		const rec: ConfirmationButtonRecord = {
			text: '',
			icon: '',
			destructive: false,
			cancel: false,
			initialFocus: false,
		};
		this.buttons.push(rec);
		const btn = {
			buttonEl: createContainerEl(),
			setButtonText(text: string) {
				rec.text = text;
				return btn;
			},
			setIcon(icon: string) {
				rec.icon = icon;
				return btn;
			},
			setDestructive() {
				rec.destructive = true;
				return btn;
			},
			setWarning() {
				rec.destructive = true;
				return btn;
			},
			setCancel() {
				rec.cancel = true;
				return btn;
			},
			setInitialFocus() {
				rec.initialFocus = true;
				return btn;
			},
			setCta() {
				return btn;
			},
			setTooltip() {
				return btn;
			},
			setDisabled() {
				return btn;
			},
			onClick(cb: () => unknown) {
				rec.click = cb;
				return btn;
			},
		};
		cb(btn);
		return this;
	}

	addCancelButton(text?: string): this {
		this.buttons.push({
			text: text ?? 'Cancel',
			icon: '',
			destructive: false,
			cancel: true,
			initialFocus: false,
		});
		return this;
	}
}

export class Menu {
	items: MenuItem[] = [];

	addItem(cb: (item: MenuItem) => void): this {
		const item = new MenuItem();
		cb(item);
		this.items.push(item);
		return this;
	}
}

export class MenuItem {
	title = '';
	icon = '';
	_section = '';

	setTitle(title: string): this {
		this.title = title;
		return this;
	}

	setIcon(icon: string): this {
		this.icon = icon;
		return this;
	}

	setSection(_section: string): this {
		return this;
	}

	onClick(_callback: () => void): this {
		return this;
	}
}

/** setIcon —— 把 lucide 图标名记成元素上的类名，方便断言。 */
export function setIcon(parent: HTMLElement, icon: string): void {
	parent.addClass(`icon-${icon}`);
	parent.setAttribute('data-icon', icon);
}

/**
 * 全局 createFragment 的桩（Obsidian 把它注入到全局）。
 * 返回一个容器元素充当 DocumentFragment —— 支持 createEl / createDiv / createSpan。
 */
export function createFragment(
	callback?: (el: DocumentFragment) => void,
): DocumentFragment {
	const frag = createContainerEl();
	callback?.(frag as unknown as DocumentFragment);
	return frag as unknown as DocumentFragment;
}

// src 里直接调用全局 createFragment；Node 环境没有 Obsidian 注入，这里补上。
(globalThis as { createFragment?: unknown }).createFragment ??= createFragment;

/** 与 Obsidian 一致：统一分隔符、去掉首尾斜杠。 */
export function normalizePath(input: string): string {
	return String(input ?? '')
		.replace(/\\/g, '/')
		.replace(/\/{2,}/g, '/')
		.replace(/^\/+|\/+$/g, '');
}

/** requestUrl —— mineru 的 API 客户端用它。测试里不联网，直接拒绝。 */
export async function requestUrl(_options: unknown): Promise<never> {
	throw new Error('requestUrl is not available in tests');
}

// ---------------------------------------------------------------- DOM 桩

/**
 * 造一个「什么都做但什么方法都有」的元素桩。
 *
 * 关键点是**父子关系是真的**：`appendChild` 会把子节点挂上去，
 * `empty()` 会把子节点一起清掉。这样「内容画进了还活着的容器」
 * 才能被断言出来。
 */
export function createContainerEl(): HTMLElement {
	const make = (tag: string): HTMLElement => {
		const el = {
			tagName: tag,
			children: [] as HTMLElement[],
			classes: new Set<string>(),
			textContent: '',
			style: {},
			/**
			 * 这个元素**直接**创建出来的可见内容（tag / 文本 / 类名 / 选项）。
			 *
			 * 为什么要单独记一份，而不是只靠 `textContent`：
			 * `textContent` 是元素自己的文字，孩子上的文字不在里面；
			 * 而设置页的正文画在**嵌套**容器里（`controlEl` → `input` / `button`），
			 * 要断言「用户能看到的文字」就得跨容器边界收集。
			 *
			 * `options` 是下拉框的选项值 —— 用户在菜单里看得见，
			 * 所以它也算「用户能感知的东西」。
			 */
			__visible: [] as ElementRecord[],
			appendChild(child: HTMLElement) {
				el.children.push(child);
				return child;
			},
			addClass(...cls: string[]) {
				for (const c of cls) el.classes.add(c);
				// 类名同步到记录 —— 按钮的图标就是靠类名（「icon-eye」）
				// 才能被断言看到。
				(el as unknown as { __syncOwnClass?: () => void }).__syncOwnClass?.();
			},
			removeClass(...cls: string[]) {
				for (const c of cls) el.classes.delete(c);
			},
			toggleClass(cls: string, on: boolean) {
				if (on) el.classes.add(cls);
				else el.classes.delete(cls);
				(el as unknown as { __syncOwnClass?: () => void }).__syncOwnClass?.();
			},
			hasClass(cls: string) {
				return el.classes.has(cls);
			},
			setText(text: string) {
				el.textContent = text;
				const own = (el as unknown as { __own?: ElementRecord }).__own;
				if (own) own.text = text;
			},
			empty() {
				el.children.length = 0;
				// 清空也意味着「这些文字不再被用户看到」。
				el.__visible.length = 0;
			},
			setCssProps(_props: Record<string, string>) {
				/* noop */
			},
			attrs: {} as Record<string, string>,
			setAttribute(name: string, value: string) {
				el.attrs[name] = value;
				const own = (el as unknown as { __own?: ElementRecord }).__own;
				if (own) own.attrs = { ...el.attrs };
			},
			removeAttribute(name: string) {
				delete el.attrs[name];
				const own = (el as unknown as { __own?: ElementRecord }).__own;
				if (own) own.attrs = { ...el.attrs };
			},
			getAttribute(name: string): string | null {
				return el.attrs[name] ?? null;
			},
			listeners: {} as Record<
				string,
				Array<(...args: unknown[]) => unknown>
			>,
			dataset: {} as Record<string, string>,
			addEventListener(type: string, cb: (...args: unknown[]) => unknown) {
				(el.listeners[type] ??= []).push(cb);
			},
			removeEventListener(
				type: string,
				cb: (...args: unknown[]) => unknown,
			) {
				const list = el.listeners[type];
				if (!list) return;
				el.listeners[type] = list.filter((fn) => fn !== cb);
			},
			dispatch(type: string, event?: unknown) {
				const evt = event ?? {
					preventDefault() {
						/* noop */
					},
					stopPropagation() {
						/* noop */
					},
					target: el,
				};
				for (const cb of el.listeners[type] ?? []) cb(evt);
			},
			click() {
				el.dispatch('click');
			},
			querySelector(_sel: string): HTMLElement | null {
				return null;
			},
			querySelectorAll(_sel: string): HTMLElement[] {
				return [];
			},
			createDiv(options?: CreateElOptions): HTMLElement {
				return el.createEl('div', options);
			},
			createSpan(options?: CreateElOptions): HTMLElement {
				return el.createEl('span', options);
			},
			createEl(tag: string, options?: CreateElOptions): HTMLElement {
				const child = make(tag);
				if (options?.cls) child.addClass(options.cls);
				if (options?.text) child.setText(options.text);
				el.appendChild(child);
				const own: ElementRecord = {
					tag,
					text: options?.text ?? '',
					cls: options?.cls ?? '',
					options: options?.options ?? [],
					attrs: {},
				};
				el.__visible.push(own);
				// 元素记住自己那条记录 —— 「往这个 select 里加选项」
				// 要改的是 select 自己的记录，不是最后一条 option 的。
				(child as unknown as { __own?: ElementRecord }).__own = own;
				for (const [name, value] of Object.entries(options?.attr ?? {})) {
					if (value !== null && value !== undefined && value !== false) {
						child.setAttribute(name, String(value));
					}
				}
				return child;
			},
			/**
			 * 给元素加类名时，同步到它自己的记录。
			 *
			 * 为什么需要：按钮的图标是**加在按钮元素上**的类名
			 * （`icon-eye`），不是新元素。记录里不反映类名的话，
			 * 「眼睛按钮还在不在」对断言就是隐形的。
			 */
			__syncOwnClass() {
				const own = (el as unknown as { __own?: ElementRecord }).__own;
				if (own) own.cls = [...el.classes].join(' ');
			},
		};
		return el as unknown as HTMLElement;
	};
	return make('div');
}

/** createEl / createDiv / createSpan 的入参。 */
export interface CreateElOptions {
	cls?: string;
	text?: string;
	/** 下拉框的选项值（用户看得见的菜单项）。 */
	options?: string[];
	/** HTML attributes (role / aria-live / aria-valuenow ...). */
	attr?: Record<string, string | number | boolean | null>;
}

/** 一个被创建出来的元素在「用户能感知什么」这个维度上的记录。 */
export interface ElementRecord {
	tag: string;
	text: string;
	cls: string;
	options: string[];
	attrs?: Record<string, string>;
}

/**
 * 跨容器边界收集「用户能看到的文字」。
 *
 * 从 `el` 出发递归走 `children`，把每个元素**直接**创建的可见内容
 * 收成 `"<tag>|<text>"` 的列表。
 *
 * 类名不收 —— 类名是样式，不是用户能读到的信息。
 * 空文本不收 —— 用户看不到空元素。
 */
export function collectVisibleContent(el: HTMLElement): string[] {
	return collectRecords(el)
		.filter((r) => r.text)
		.map((r) => `${r.tag}|${r.text}`);
}

/**
 * 同 collectVisibleContent，但**带上类名**。
 *
 * 控件类型靠类名区分（`dropdown` / `checkbox-container`），
 * 只有类名才能断言「这个下拉框还在」。
 */
export function collectVisibleContentWithClass(el: HTMLElement): string[] {
	return collectRecords(el)
		.filter((r) => r.text)
		.map((r) => `${r.tag}|${r.cls}|${r.text}`);
}

/**
 * 收集**控件**（不含普通文字行）。
 *
 * 为什么单独一个函数：`collectVisibleContent` 只收有文字的元素，
 * 而 `input` / `select` / `label` 没有文字 —— 它们会被过滤掉。
 * 但「Token 输入框还在不在」「两个下拉框还在不在」正是要断言的东西。
 *
 * 输出格式：`"<tag>|<cls>|<text>|<options 逗号分隔>"`。
 * 四段都在：标签（是什么控件）、类名（控件样式）、文字（按钮文案）、
 * 选项（下拉框里有哪些项）—— 四样都是用户在界面上能感知到的。
 */
const CONTROL_TAGS = new Set(['input', 'select', 'label', 'button', 'textarea']);

export function collectControls(el: HTMLElement): string[] {
	return collectRecords(el)
		.filter((r) => CONTROL_TAGS.has(r.tag))
		.map((r) => `${r.tag}|${r.cls}|${r.text}|${r.options.join(',')}`);
}

/** 收集全部创建记录（原始顺序）。 */
export function collectRecords(el: HTMLElement): ElementRecord[] {
	const out: ElementRecord[] = [];
	const walk = (node: HTMLElement): void => {
		const visible = (node as unknown as { __visible?: ElementRecord[] }).__visible;
		for (const v of visible ?? []) {
			out.push({ ...v, options: v.options ?? [] });
		}
		const children = (node as unknown as { children?: unknown[] }).children ?? [];
		for (const child of children) walk(child as HTMLElement);
	};
	walk(el);
	return out;
}

/** 所有被创建出来的 Setting 行 —— 测试用来断言两条渲染路径的一致性。 */
export const __createdSettings: Setting[] = [];

/**
 * 与真实 Obsidian 结构兼容的最小 Setting 桩。
 *
 * 真实 Obsidian 的结构是 `settingEl > (infoEl, controlEl)`，
 * 且 `infoEl > (nameEl, descEl)`。名字画在信息列，内容画在控制列。
 */
export class Setting {
	/** 整行根元素（真实 Obsidian 的 .setting-item）。 */
	settingEl: HTMLElement = createContainerEl();
	/** 控制列 —— 自定义 render 块把内容画在这里。 */
	controlEl: HTMLElement = createContainerEl();
	/** 信息列 —— 名字与描述的容器。 */
	infoEl: HTMLElement = createContainerEl();
	/**
	 * 描述元素（信息列里的 `div.setting-item-description`）。
	 *
	 * 真实 Obsidian 把它单独暴露出来，插件可以给它加类名
	 * （mineru 的 `mineru-howto` 就是这么加的）。
	 * 桩以前没有这个字段，于是 `setting.descEl.addClass(...)` 直接抛错。
	 */
	descEl: HTMLElement = createContainerEl();
	/** 名字元素（信息列里的 `div.setting-item-name`）。 */
	nameEl: HTMLElement = createContainerEl();
	name?: string;
	desc?: string;
	heading = false;
	/** 原生内联校验错误（Setting.setErrorMessage 的记录）。 */
	errorMessage: string | null = null;

	constructor(el: unknown) {
		__createdSettings.push(this);
		// 真实 Obsidian 里，这一行会挂在传入的父容器上。
		// 桩以前忽略了这个参数，于是 `controlEl` 与父容器没有任何关系 ——
		// 从父容器收集可见内容就什么都收不到。
		const parent = el as
			| { appendChild?: (c: unknown) => unknown }
			| undefined;
		if (parent && typeof parent.appendChild === 'function') {
			parent.appendChild(this.infoEl);
			parent.appendChild(this.controlEl);
		}
		// nameEl / descEl 是 infoEl 的孩子 —— 真实 Obsidian 里也是如此。
		this.infoEl.appendChild(this.nameEl);
		this.infoEl.appendChild(this.descEl);
	}

	setName(name?: string): this {
		this.name = name;
		// 名字在真实 Obsidian 里是信息列里的 `div.setting-item-name` ——
		// 用户看得见的文字。记进可见内容，「标题文案变了」才查得出来。
		if (name) {
			this.nameEl.addClass('setting-item-name');
			this.nameEl.setText(name);
			this.infoEl.createDiv({ cls: 'setting-item-name', text: name });
		}
		return this;
	}

	setDesc(desc?: string): this {
		this.desc = desc;
		if (desc) {
			this.descEl.addClass('setting-item-description');
			this.descEl.setText(desc);
			// 与真实 DOM 一致：描述画在 descEl 里（render 可以 empty 后重建）。
			(
				this.descEl as unknown as { __visible: ElementRecord[] }
			).__visible.push({
				tag: 'div',
				text: desc,
				cls: 'setting-item-description',
				options: [],
			});
		}
		return this;
	}

	setErrorMessage(message: string | null): this {
		this.errorMessage = message;
		return this;
	}

	/**
	 * 按**声明式**控件规格渲染控件。
	 *
	 * Obsidian 1.13+ 的 `getSettingDefinitions()` 里，控件不是插件自己
	 * 画的 —— 插件只声明 `{ key, type, options }`，**框架**把它渲染成
	 * 下拉框 / 开关。命令式路径里则是插件自己调 `addDropdown()` /
	 * `addToggle()`。
	 *
	 * 所以两条路径产生同样外观的控件，但机制不同：
	 *   - 声明式：`renderDeclarativeControl(spec)`
	 *   - 命令式：`addDropdown(cb)` / `addToggle(cb)`
	 *
	 * 守卫要断言的是「用户看到的东西一样」，所以两种机制必须画出
	 * **同样的元素**。这个方法就是让桩能画出声明式那一份。
	 */
	renderDeclarativeControl(spec: {
		type?: string;
		options?: Record<string, string>;
	}): void {
		switch (spec.type) {
			case 'dropdown': {
				const rec: RecordedControl = {
					kind: 'dropdown',
					name: this.name,
					text: '',
					options: [],
				};
				__createdControls.push(rec);
				const selectEl = this.controlEl.createEl('select', { cls: 'dropdown' });
				for (const value of Object.keys(spec.options ?? {})) {
					rec.options.push(value);
					pushOption(selectEl, value);
				}
				// 选项记在 select 自己的记录上 —— 它才是「下拉框」这个控件。
				setOptionsOf(selectEl, rec.options);
				break;
			}
			case 'toggle': {
				const rec: RecordedControl = {
					kind: 'toggle',
					name: this.name,
					text: '',
					options: [],
				};
				__createdControls.push(rec);
				this.controlEl.createEl('label', { cls: 'checkbox-container' });
				break;
			}
			case 'text': {
				const rec: RecordedControl = {
					kind: 'text',
					name: this.name,
					text: '',
					options: [],
				};
				__createdControls.push(rec);
				this.controlEl.createEl('input', {});
				break;
			}
			default:
				break;
		}
	}

	setHeading(): this {
		this.heading = true;
		return this;
	}

	setTooltip(): this {
		return this;
	}

	setClass(_cls: string): this {
		return this;
	}

	addButton(cb?: (b: unknown) => void): this {
		cb?.(makeButtonStub(this));
		return this;
	}

	addToggle(cb?: (t: unknown) => void): this {
		cb?.(makeToggleStub(this));
		return this;
	}

	addText(cb?: (t: unknown) => void): this {
		cb?.(makeTextStub(this));
		return this;
	}

	addExtraButton(cb?: (b: unknown) => void): this {
		cb?.(makeExtraButtonStub(this));
		return this;
	}

	addDropdown(cb?: (d: unknown) => void): this {
		cb?.(makeDropdownStub(this));
		return this;
	}
}

/** 记录下来的控件 —— 断言「某个控件还在」时用。 */
export interface RecordedInput {
	type: string;
	value: string;
	placeholder?: string;
	__change?: (value: string) => unknown;
	__focusCalled?: boolean;
	dataset: Record<string, string>;
	hasClass(cls: string): boolean;
	addClass(...cls: string[]): void;
	removeClass(...cls: string[]): void;
	setAttribute(name: string, value: string): void;
	removeAttribute(name: string): void;
	getAttribute(name: string): string | null;
	focus(): void;
	dispatch(type: string): void;
}

export interface RecordedControl {
	kind: 'button' | 'toggle' | 'text' | 'dropdown' | 'extra';
	name?: string;
	/** 按钮 / 开关的文案 */
	text?: string;
	/** 下拉框的选项 */
	options: string[];
	/** 按钮上的图标名 */
	icon?: string;
	/** 按钮的悬停提示 */
	tooltip?: string;
	/** 按钮上的 HTML 属性（aria-pressed 等）。 */
	attrs?: Record<string, string>;
	/** 按钮的点击回调（测试可直接调用）。 */
	click?: () => unknown;
	/** 按钮当前是否被禁用。 */
	disabled?: boolean;
	/** 按钮是否是强调按钮（mod-cta）。 */
	cta?: boolean;
	/** 文本输入控件的 inputEl 引用（测试可直接读/改 type / 触发输入）。 */
	input?: RecordedInput;
	/** ExtraButtonComponent 的按钮元素。 */
	extraSettingsEl?: HTMLElement;
}

export const __createdControls: RecordedControl[] = [];

function makeButtonStub(setting: Setting): unknown {
	const rec: RecordedControl = {
		kind: 'button',
		name: setting.name,
		text: '',
		options: [],
		attrs: {},
	};
	__createdControls.push(rec);
	// 控件必须挂在**这一行的控制列**上 —— 真实 Obsidian 就是这样。
	// 挂在别处的话，「这个控件还在不在」对断言就是隐形的。
	const el = setting.controlEl;
	// 真实 Obsidian 的 ButtonComponent 先建 `<button>`，再往里填内容。
	const buttonEl = el.createEl('button', {});
	const icon = { value: '' };
	const tooltip = { value: '' };
	return {
		/** 按钮上的图标 —— 用户看得见（眼睛 / 眼睛带斜杠）。 */
		setIcon(name: string) {
			icon.value = name;
			rec.icon = name;
			// 真实 Obsidian 的 ButtonComponent 总是先建一个 `<button>`，
			// 再往里填图标 / 文字。桩照做 —— 图标记在**按钮自己的类名**上，
			// 控件收集器按类名才认得出是哪个图标。
			buttonEl.addClass(`icon-${name}`);
			return this;
		},
		buttonEl: {
			addClass: (cls: string) => buttonEl.addClass(cls),
			setAttribute: (name: string, value: string) => {
				buttonEl.setAttribute(name, value);
				rec.attrs![name] = value;
			},
			removeAttribute: (name: string) => {
				buttonEl.removeAttribute(name);
				delete rec.attrs![name];
			},
		},
		/** 悬停提示 —— 用户能读到。 */
		setTooltip(text: string) {
			tooltip.value = text;
			rec.tooltip = text;
			return this;
		},
		setButtonText(text: string) {
			rec.text = text;
			// 按钮的文案是用户看得见的 —— 记进按钮元素的可见内容。
			buttonEl.setText(text);
			buttonEl.createEl('span', { text });
			// 文案也要落到按钮元素自己的记录上 ——
			// 否则「这个按钮上写的是什么」对断言是隐形的。
			const own = (buttonEl as unknown as { __own?: ElementRecord }).__own;
			if (own) own.text = text;
			return this;
		},
		onClick(cb: () => unknown) {
			rec.click = cb;
			return this;
		},
		setDisabled(value: boolean) {
			rec.disabled = value;
			return this;
		},
		setCta() {
			rec.cta = true;
			return this;
		},
	};
}

function makeToggleStub(setting: Setting): unknown {
	const rec: RecordedControl = {
		kind: 'toggle',
		name: setting.name,
		text: '',
		options: [],
	};
	__createdControls.push(rec);
	setting.controlEl.createEl('label', { cls: 'checkbox-container' });
	return {
		setValue(_v: boolean) {
			return this;
		},
		onChange(_cb: unknown) {
			return this;
		},
	};
}

function makeTextStub(setting: Setting): unknown {
	const rec: RecordedControl = {
		kind: 'text',
		name: setting.name,
		text: '',
		options: [],
	};
	const inputEl = createContainerEl() as unknown as RecordedInput & {
		focus(): void;
		setSelectionRange(start: number, end: number): void;
	};
	inputEl.type = 'text';
	inputEl.value = '';
	inputEl.placeholder = '';
	inputEl.focus = () => {
		inputEl.__focusCalled = true;
		inputEl.dispatch('focus');
	};
	inputEl.setSelectionRange = (start: number, end: number) => {
		inputEl.dataset.selection = `${start},${end}`;
	};
	rec.input = inputEl;
	__createdControls.push(rec);
	setting.controlEl.createEl('input', {});
	return {
		inputEl,
		setPlaceholder(text: string) {
			rec.text = text;
			inputEl.placeholder = text;
			return this;
		},
		setValue(v: string) {
			inputEl.value = v;
			return this;
		},
		onChange(cb: (value: string) => unknown) {
			inputEl.__change = cb;
			return this;
		},
	};
}

function makeExtraButtonStub(setting: Setting): unknown {
	const rec: RecordedControl = {
		kind: 'extra',
		name: setting.name,
		text: '',
		options: [],
		attrs: {},
	};
	__createdControls.push(rec);
	const buttonEl = setting.controlEl.createEl('button', {
		cls: 'clickable-icon',
	});
	rec.attrs = (
		buttonEl as unknown as { attrs: Record<string, string> }
	).attrs;
	rec.extraSettingsEl = buttonEl;
	return {
		extraSettingsEl: buttonEl,
		setIcon(name: string) {
			rec.icon = name;
			buttonEl.addClass(`icon-${name}`);
			return this;
		},
		setTooltip(text: string) {
			rec.tooltip = text;
			return this;
		},
		setDisabled(value: boolean) {
			rec.disabled = value;
			return this;
		},
		onClick(cb: () => unknown) {
			rec.click = cb;
			return this;
		},
	};
}

function makeDropdownStub(setting: Setting): unknown {
	const rec: RecordedControl = {
		kind: 'dropdown',
		name: setting.name,
		text: '',
		options: [],
	};
	__createdControls.push(rec);
	// 下拉框的选项值是用户在菜单里看得见的 —— 记进可见内容。
	const selectEl = setting.controlEl.createEl('select', { cls: 'dropdown' });
	return {
		addOption(value: string, _label: string) {
			rec.options.push(value);
			// 每次 addOption 都往 select 里塞一个 option 元素，
			// 这样「下拉框有几项、是哪几项」可以被断言。
			pushOption(selectEl, value);
			setOptionsOf(selectEl, rec.options);
			return this;
		},
		setValue(_v: string) {
			return this;
		},
		onChange(_cb: unknown) {
			return this;
		},
	};
}

/** 往 select 元素里记一条 option。 */
function pushOption(selectEl: HTMLElement, value: string): void {
	const sel = selectEl as unknown as {
		__visible: Array<{
			tag: string;
			text: string;
			cls: string;
			options: string[];
		}>;
	};
	sel.__visible.push({
		tag: 'option',
		text: value,
		cls: '',
		options: [],
	});
}

/** 把选项列表记到元素自己的记录上。 */
function setOptionsOf(el: HTMLElement, options: string[]): void {
	const own = (el as unknown as { __own?: ElementRecord }).__own;
	if (own) own.options = [...options];
}
