import { Notice, setIcon } from 'obsidian';

export type NoticeTone = 'info' | 'success' | 'error' | 'warning';

export interface NoticeAction {
	label: string;
	cta?: boolean;
	/** `notice.hide()` 可直接关掉当前通知。 */
	onClick: (notice: Notice) => void;
}

export interface NoticeOptions {
	tone?: NoticeTone;
	/** lucide 图标名；省略时不画图标。 */
	icon?: string;
	/** 毫秒；0 表示常驻（需要用户点关闭）。默认 6000。 */
	timeout?: number;
	actions?: NoticeAction[];
}

/**
 * 带图标与动作按钮的 Notice。
 *
 * Obsidian 的 Notice 没有动作 API，但接受 DocumentFragment，所以把图标、
 * 文案和按钮一起画进 fragment 里。视觉不变量：错误 / 成功 / 提示都带
 * 对应的 lucide 图标（颜色走 CSS 变量），按钮是真正的 `<button>`。
 */
export function showNotice(text: string, options: NoticeOptions = {}): Notice {
	const { tone = 'info', icon, timeout = 6000, actions = [] } = options;
	let noticeRef: Notice | null = null;

	const fragment = createFragment((frag) => {
		const root = frag.createDiv({ cls: 'mineru-notice' });
		if (icon) {
			const iconEl = root.createSpan({
				cls: `mineru-notice-icon is-${tone}`,
				attr: { 'aria-hidden': 'true' },
			});
			setIcon(iconEl, icon);
		}
		root.createSpan({ cls: 'mineru-notice-text', text });
		if (actions.length > 0) {
			const row = root.createDiv({ cls: 'mineru-notice-actions' });
			for (const action of actions) {
				const btn = row.createEl('button', {
					text: action.label,
					cls: action.cta ? 'mod-cta' : undefined,
				});
				btn.addEventListener('click', () => {
					if (noticeRef) action.onClick(noticeRef);
				});
			}
		}
	});

	const notice = new Notice(fragment, timeout);
	noticeRef = notice;
	return notice;
}
