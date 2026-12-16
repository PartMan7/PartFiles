// Pure helpers shared by the background, options and popup scripts. No browser APIs here.

export const COMMAND_NAME = 'copy-latest';
export const TOKEN_PREFIX = 'partf_';
export const TOKEN_DAYS = 90;

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);

/** https only (http allowed for localhost). Returns the origin, or null. */
export function normalizeServerUrl(raw) {
	let url;
	try {
		url = new URL(String(raw ?? '').trim());
	} catch {
		return null;
	}
	if (url.username || url.password) return null;
	const local = LOCAL_HOSTS.has(url.hostname);
	if (url.protocol === 'https:' || (url.protocol === 'http:' && local)) return url.origin;
	return null;
}

/** Link to the existing token page; the server mints the token and redirects to redirectUrl#token=... */
export function buildAuthUrl(server, redirectUrl) {
	const url = new URL('/generate-token', server);
	url.searchParams.set('scopes', 'me,upload');
	url.searchParams.set('name', 'Clipboard extension');
	url.searchParams.set('expires', String(TOKEN_DAYS));
	url.searchParams.set('callback-url', redirectUrl);
	return url.toString();
}

/** Returns the token from the auth redirect, or null if the URL is not ours or has no valid token. */
export function parseTokenFromRedirect(responseUrl, redirectUrl) {
	if (typeof responseUrl !== 'string' || !responseUrl.startsWith(redirectUrl)) return null;
	const hash = new URL(responseUrl).hash.replace(/^#/, '');
	const token = new URLSearchParams(hash).get('token');
	return isValidToken(token) ? token : null;
}

export function isValidToken(token) {
	return typeof token === 'string' && token.startsWith(TOKEN_PREFIX) && token.length > TOKEN_PREFIX.length && token.length < 256;
}

/** Validates the /api/upload/latest body. Returns the raw URL, or null. */
export function latestRawUrl(data) {
	if (!data || typeof data !== 'object' || typeof data.rawUrl !== 'string') return null;
	try {
		const url = new URL(data.rawUrl);
		return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
	} catch {
		return null;
	}
}

const RULE_HOST = /^(\*\.)?([a-z0-9-]+\.)+[a-z]{2,}$/;

/** "example.com", "*.example.com" or "localhost" (lowercased), or null. */
export function normalizeRuleHost(raw) {
	const host = String(raw ?? '')
		.trim()
		.toLowerCase();
	return host === 'localhost' || RULE_HOST.test(host) ? host : null;
}

/** Host permission / content script match pattern for a paste rule host. */
export function ruleMatchPattern(host) {
	return host === 'localhost' ? 'http://localhost/*' : `https://${host}/*`;
}

/** Builds a WebExtension shortcut string from a keydown event, or null if it has no modifier and a key. */
export function shortcutFromKeydown(event) {
	const key = event.key;
	if (['Control', 'Alt', 'Shift', 'Meta'].includes(key)) return null;
	const letter = /^[a-z]$/i.test(key) ? key.toUpperCase() : /^[0-9]$/.test(key) ? key : null;
	if (!letter) return null;
	const parts = [];
	if (event.ctrlKey) parts.push('Ctrl');
	if (event.metaKey) parts.push('Command');
	if (event.altKey) parts.push('Alt');
	if (event.shiftKey) parts.push('Shift');
	if (parts.length === 0) return null;
	parts.push(letter);
	return parts.join('+');
}
