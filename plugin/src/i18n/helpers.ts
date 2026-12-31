import { getLanguage } from 'obsidian';
import en from './locale/en';
import zhCn from './locale/zh-cn';

/**
 * Map of Obsidian language codes -> translation objects.
 * Add new locales by importing them here and adding to the map.
 *
 * The plugin follows Obsidian's UI language via `getLanguage()`. The lookup is
 * resolved lazily (and memoised per language) so switching Obsidian's language
 * takes effect without reloading the plugin.
 */
const localeMap: Record<string, Partial<typeof en>> = {
	en,
	'zh-cn': zhCn,
};

/** Fallback chain if the exact language code isn't in the map. */
const FALLBACK_CHAIN: ReadonlyArray<readonly [string, string]> = [
	['zh', 'zh-cn'], // any zh variant (zh, zh-cn, zh-tw) → zh-cn
	['zh-cn', 'en'], // any zh variant → zh-cn
	['en', 'en'], // final fallback
];

function resolveLocale(language: string): typeof en {
	const primary = localeMap[language];
	if (primary) return { ...en, ...primary };

	// Try fallback chain
	for (const [from, to] of FALLBACK_CHAIN) {
		if (language.startsWith(from) && localeMap[to]) {
			return { ...en, ...localeMap[to] };
		}
	}
	return en;
}

let cachedLocale: { language: string; table: typeof en } | null = null;

/** Resolved active locale, recomputed when Obsidian's UI language changes. */
function activeLocale(): typeof en {
	const language = getLanguage().toLowerCase();
	if (cachedLocale?.language === language) return cachedLocale.table;
	const table = resolveLocale(language);
	cachedLocale = { language, table };
	return table;
}

/**
 * Translate a key using the active locale. Falls back to English, then to
 * the key itself, so missing translations never crash the UI.
 */
export function t<K extends keyof typeof en>(key: K): typeof en[K] {
	const value = activeLocale()[key];
	if (value !== undefined) return value;
	const fallback = en[key];
	if (fallback !== undefined) return fallback;
	// Final guard: return the key itself as a string.
	return key as unknown as typeof en[K];
}
