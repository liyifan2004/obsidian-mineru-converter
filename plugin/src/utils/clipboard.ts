import { Notice } from 'obsidian';
import { t } from '../i18n/helpers';

/**
 * 复制文本到剪贴板。成功时可选弹一条短 Notice；失败时提示用户手动复制。
 * 返回是否成功，方便调用方决定是否再给反馈。
 */
export async function copyToClipboard(
	text: string,
	successMessage?: string,
): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		if (successMessage) new Notice(successMessage, 3000);
		return true;
	} catch {
		new Notice(t('copyFailed'), 6000);
		return false;
	}
}
