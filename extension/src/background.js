import { COMMAND_NAME, latestRawUrl, ruleMatchPattern } from './lib.js';

const ext = globalThis.browser ?? globalThis.chrome;

const FETCH_TIMEOUT_MS = 10_000;
const UPLOAD_TIMEOUT_MS = 60_000;
const BADGE_MS = 3_000;
const BADGE = {
	ok: { text: 'OK', color: [46, 125, 50, 255] },
	empty: { text: '-', color: [97, 97, 97, 255] },
	signin: { text: '!', color: [198, 40, 40, 255] },
	error: { text: 'ERR', color: [198, 40, 40, 255] },
};

/** Returns { rawUrl } or { code } where code is 'signin' | 'empty' | 'error'. */
async function fetchLatest() {
	const { server, token } = await ext.storage.local.get(['server', 'token']);
	if (!server || !token) return { code: 'signin' };

	let res;
	try {
		res = await fetch(`${server}/api/upload/latest`, {
			headers: { Authorization: `Bearer ${token}` },
			credentials: 'omit',
			cache: 'no-store',
			signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
		});
	} catch {
		return { code: 'error' };
	}
	if (res.status === 401) {
		await ext.storage.local.remove('token');
		return { code: 'signin' };
	}
	if (res.status === 404) return { code: 'empty' };
	if (!res.ok) return { code: 'error' };

	const rawUrl = latestRawUrl(await res.json().catch(() => null));
	return rawUrl ? { rawUrl } : { code: 'error' };
}

/** files: [{ name, type, data (base64) }]. Returns { urls } or { code, message }. */
async function uploadImages(files) {
	const { server, token } = await ext.storage.local.get(['server', 'token']);
	if (!server || !token) return { code: 'signin', message: 'Sign in from the extension first.' };

	const form = new FormData();
	for (const f of files) {
		const bytes = Uint8Array.from(atob(f.data), c => c.charCodeAt(0));
		form.append('files', new File([bytes], f.name || `pasted.${f.type.split('/')[1] || 'png'}`, { type: f.type }));
	}

	let res;
	try {
		res = await fetch(`${server}/api/upload`, {
			method: 'POST',
			headers: { Authorization: `Bearer ${token}` },
			body: form,
			credentials: 'omit',
			signal: AbortSignal.timeout(UPLOAD_TIMEOUT_MS),
		});
	} catch {
		return { code: 'error', message: 'Could not reach the server.' };
	}
	const data = await res.json().catch(() => null);
	if (res.status === 401) {
		await ext.storage.local.remove('token');
		return { code: 'signin', message: 'Sign in again from the extension (uploads need a new token).' };
	}
	if (!res.ok) return { code: 'error', message: typeof data?.error === 'string' ? data.error.slice(0, 200) : 'Upload failed.' };

	const urls = (data?.content ? [data.content] : (data?.contents ?? [])).map(latestRawUrl);
	return urls.length > 0 && urls.every(Boolean) ? { urls } : { code: 'error', message: 'Unexpected server response.' };
}

async function flash(kind) {
	await ext.action.setBadgeBackgroundColor({ color: BADGE[kind].color });
	await ext.action.setBadgeText({ text: BADGE[kind].text });
	setTimeout(() => ext.action.setBadgeText({ text: '' }), BADGE_MS);
}

/** Types the latest URL into the focused field of the active tab, or copies it when no field has focus. */
async function insertLatest() {
	const result = await fetchLatest();
	if (!result.rawUrl) return flash(result.code);

	const [tab] = await ext.tabs.query({ active: true, currentWindow: true });
	if (!tab?.id) return flash('error');
	try {
		await ext.scripting.executeScript({ target: { tabId: tab.id }, files: ['insert.js'] });
		const [{ result: outcome }] = await ext.scripting.executeScript({
			target: { tabId: tab.id },
			func: text => globalThis.partfilesInsert(text),
			args: [result.rawUrl],
		});
		flash(outcome === 'failed' ? 'error' : 'ok');
	} catch {
		// Restricted pages (chrome://, about:, web stores) cannot be scripted.
		flash('error');
	}
}

/** One content script covers every host in the user's paste rules. */
async function syncPasteScripts() {
	const { rules = [] } = await ext.storage.local.get('rules');
	const registered = await ext.scripting.getRegisteredContentScripts();
	if (registered.length > 0) await ext.scripting.unregisterContentScripts({ ids: registered.map(s => s.id) });
	if (rules.length === 0) return;

	await ext.scripting.registerContentScripts([
		{
			id: 'paste',
			matches: [...new Set(rules.map(r => ruleMatchPattern(r.host)))],
			js: ['insert.js', 'paste.js'],
			allFrames: true,
			runAt: 'document_start',
		},
	]);
}

// Browsers drop registered content scripts when the extension is updated or reloaded, so re-register every time.
ext.runtime.onInstalled.addListener(({ reason }) => {
	if (reason === 'install') ext.runtime.openOptionsPage();
	syncPasteScripts();
});

ext.runtime.onStartup.addListener(syncPasteScripts);

ext.commands.onCommand.addListener(command => {
	if (command === COMMAND_NAME) insertLatest();
});

ext.storage.onChanged.addListener((changes, area) => {
	if (area === 'local' && changes.rules) syncPasteScripts();
});

ext.runtime.onMessage.addListener(message => {
	// The popup asks for the URL and writes it itself, since it has a user gesture.
	if (message?.type === 'latest') return fetchLatest();
	if (message?.type === 'upload') {
		return uploadImages(message.files).then(result => {
			flash(result.urls ? 'ok' : result.code);
			return result;
		});
	}
});
