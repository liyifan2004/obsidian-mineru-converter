/** 把毫秒格式化成 12s / 3m05s / 1h02m 的紧凑时长。 */
export function formatElapsed(ms: number): string {
	const s = Math.round(ms / 1000);
	if (s < 60) return `${s}s`;
	const m = Math.floor(s / 60);
	const rs = s % 60;
	if (m < 60) return `${m}m${rs.toString().padStart(2, '0')}s`;
	const h = Math.floor(m / 60);
	const rm = m % 60;
	return `${h}h${rm.toString().padStart(2, '0')}m`;
}

/** 取第一行并截断到 max 个字符（后台通知用，避免长文案钉满屏幕）。 */
export function truncateLine(text: string, max: number): string {
	const first = text.split('\n')[0] ?? '';
	return first.length > max ? `${first.slice(0, max)}…` : first;
}

/** 取路径最后一段作为文件名（用于按钮文案）。 */
export function baseName(path: string): string {
	const idx = path.lastIndexOf('/');
	return idx >= 0 ? path.slice(idx + 1) : path;
}
