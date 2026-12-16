import { describe, it, expect } from 'vitest';
import {
	buildAuthUrl,
	isValidToken,
	latestRawUrl,
	normalizeRuleHost,
	normalizeServerUrl,
	parseTokenFromRedirect,
	ruleMatchPattern,
	shortcutFromKeydown,
} from '../extension/src/lib.js';

const REDIRECT = 'https://abcdef.chromiumapp.org/';
const TOKEN = 'partf_' + 'a'.repeat(43);

describe('extension normalizeServerUrl', () => {
	it('accepts https origins and strips paths', () => {
		expect(normalizeServerUrl('https://files.example.com/some/path')).toBe('https://files.example.com');
	});

	it('allows http only for localhost', () => {
		expect(normalizeServerUrl('http://localhost:3000')).toBe('http://localhost:3000');
		expect(normalizeServerUrl('http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000');
		expect(normalizeServerUrl('http://files.example.com')).toBeNull();
	});

	it('rejects credentials, other schemes and garbage', () => {
		expect(normalizeServerUrl('https://user:pass@files.example.com')).toBeNull();
		expect(normalizeServerUrl('javascript:alert(1)')).toBeNull();
		expect(normalizeServerUrl('not a url')).toBeNull();
		expect(normalizeServerUrl(undefined)).toBeNull();
	});
});

describe('extension buildAuthUrl', () => {
	it('points at generate-token with me scope and encoded callback', () => {
		const url = new URL(buildAuthUrl('https://files.example.com', REDIRECT));
		expect(url.pathname).toBe('/generate-token');
		expect(url.searchParams.get('scopes')).toBe('me,upload');
		expect(url.searchParams.get('expires')).toBe('90');
		expect(url.searchParams.get('callback-url')).toBe(REDIRECT);
	});
});

describe('extension parseTokenFromRedirect', () => {
	it('returns the token from the fragment', () => {
		expect(parseTokenFromRedirect(`${REDIRECT}#token=${TOKEN}`, REDIRECT)).toBe(TOKEN);
	});

	it('rejects redirects that are not ours', () => {
		expect(parseTokenFromRedirect(`https://evil.example/#token=${TOKEN}`, REDIRECT)).toBeNull();
	});

	it('rejects missing or malformed tokens', () => {
		expect(parseTokenFromRedirect(REDIRECT, REDIRECT)).toBeNull();
		expect(parseTokenFromRedirect(`${REDIRECT}#token=bogus`, REDIRECT)).toBeNull();
		expect(parseTokenFromRedirect(undefined, REDIRECT)).toBeNull();
	});
});

describe('extension isValidToken', () => {
	it('requires the server prefix', () => {
		expect(isValidToken(TOKEN)).toBe(true);
		expect(isValidToken('partf_')).toBe(false);
		expect(isValidToken('sk_live_123')).toBe(false);
	});
});

describe('extension latestRawUrl', () => {
	it('accepts http(s) raw URLs', () => {
		expect(latestRawUrl({ rawUrl: 'https://files.example.com/r/ab12cd34' })).toBe('https://files.example.com/r/ab12cd34');
	});

	it('rejects other schemes and malformed bodies', () => {
		expect(latestRawUrl({ rawUrl: 'javascript:alert(1)' })).toBeNull();
		expect(latestRawUrl({ rawUrl: 42 })).toBeNull();
		expect(latestRawUrl({})).toBeNull();
		expect(latestRawUrl(null)).toBeNull();
	});
});

describe('extension paste rule hosts', () => {
	it('normalizes hosts and wildcards', () => {
		expect(normalizeRuleHost(' ShowDown.com ')).toBe('showdown.com');
		expect(normalizeRuleHost('*.example.com')).toBe('*.example.com');
		expect(normalizeRuleHost('localhost')).toBe('localhost');
	});

	it('rejects URLs, paths, ports and broad wildcards', () => {
		expect(normalizeRuleHost('https://example.com')).toBeNull();
		expect(normalizeRuleHost('example.com/path')).toBeNull();
		expect(normalizeRuleHost('example.com:8080')).toBeNull();
		expect(normalizeRuleHost('*')).toBeNull();
		expect(normalizeRuleHost('*.com')).toBeNull();
	});

	it('builds match patterns', () => {
		expect(ruleMatchPattern('*.example.com')).toBe('https://*.example.com/*');
		expect(ruleMatchPattern('localhost')).toBe('http://localhost/*');
	});
});

describe('extension shortcutFromKeydown', () => {
	const ev = (key: string, mods: Partial<Record<'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey', boolean>> = {}) => ({
		key,
		ctrlKey: false,
		metaKey: false,
		altKey: false,
		shiftKey: false,
		...mods,
	});

	it('formats modifier combos', () => {
		expect(shortcutFromKeydown(ev('c', { metaKey: true, altKey: true }))).toBe('Command+Alt+C');
		expect(shortcutFromKeydown(ev('1', { ctrlKey: true, shiftKey: true }))).toBe('Ctrl+Shift+1');
	});

	it('rejects bare keys, lone modifiers and non-alphanumeric keys', () => {
		expect(shortcutFromKeydown(ev('c'))).toBeNull();
		expect(shortcutFromKeydown(ev('Alt', { altKey: true }))).toBeNull();
		expect(shortcutFromKeydown(ev('ArrowUp', { ctrlKey: true }))).toBeNull();
	});
});
