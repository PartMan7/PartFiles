import {
	COMMAND_NAME,
	buildAuthUrl,
	isValidToken,
	normalizeRuleHost,
	normalizeServerUrl,
	parseTokenFromRedirect,
	ruleMatchPattern,
	shortcutFromKeydown,
} from './lib.js';

const ext = globalThis.browser ?? globalThis.chrome;
const $ = id => document.getElementById(id);

const serverInput = $('server');
const statusEl = $('status');
const shortcutEl = $('shortcut');
const shortcutHint = $('shortcut-hint');
const changeBtn = $('shortcut-change');
const resetBtn = $('shortcut-reset');
const openBtn = $('shortcut-open');

const isBrave = typeof navigator.brave !== 'undefined';
// Firefox exposes commands.update; Chrome and Brave do not.
const canEditShortcut = typeof ext.commands?.update === 'function';
const shortcutsPage = isBrave ? 'brave://extensions/shortcuts' : 'chrome://extensions/shortcuts';

function setStatus(text, isError = false) {
	statusEl.textContent = text;
	statusEl.className = isError ? 'status error' : 'status';
}

async function refresh() {
	const { server, token } = await ext.storage.local.get(['server', 'token']);
	if (server) serverInput.value = server;
	$('account').textContent = token ? `Signed in to ${server}.` : 'Not signed in.';
	$('tokens-link').textContent = server ? `${server}/tokens` : 'your server /tokens page';
	await refreshShortcut();
}

async function refreshShortcut() {
	const commands = await ext.commands.getAll();
	const command = commands.find(c => c.name === COMMAND_NAME);
	shortcutEl.textContent = command?.shortcut || 'Not set';

	if (canEditShortcut) {
		changeBtn.hidden = false;
		resetBtn.hidden = false;
		shortcutHint.textContent = 'Click Change, then press the new key combination (it needs a modifier).';
	} else {
		openBtn.hidden = false;
		shortcutHint.textContent = `Set it on the ${isBrave ? 'Brave' : 'Chrome'} shortcuts page.`;
	}
}

// Must run synchronously in the click so the permission prompt is allowed.
$('sign-in').addEventListener('click', async () => {
	const origin = normalizeServerUrl(serverInput.value);
	if (!origin) return setStatus('Use an https URL, or http for localhost.', true);

	const granted = await ext.permissions.request({ origins: [`${origin}/*`] });
	if (!granted) return setStatus('Access to the server was not granted.', true);

	const redirect = ext.identity.getRedirectURL();
	setStatus('Waiting for sign-in...');
	let responseUrl;
	try {
		responseUrl = await ext.identity.launchWebAuthFlow({ url: buildAuthUrl(origin, redirect), interactive: true });
	} catch {
		return setStatus('Sign-in was cancelled or failed.', true);
	}

	const token = parseTokenFromRedirect(responseUrl, redirect);
	if (!token) return setStatus('Sign-in did not return a valid token.', true);

	await ext.storage.local.set({ server: origin, token });
	setStatus('Signed in.');
	await refresh();
});

$('sign-out').addEventListener('click', async () => {
	await ext.storage.local.remove('token');
	setStatus('Signed out. Revoke the token on your server /tokens page.');
	await refresh();
});

$('token-save').addEventListener('click', async () => {
	const token = $('token-input').value.trim();
	const { server } = await ext.storage.local.get('server');
	if (!server) return setStatus('Save and sign in with your server URL first.', true);
	if (!isValidToken(token)) return setStatus('That does not look like a PartFiles token.', true);

	await ext.storage.local.set({ token });
	$('token-input').value = '';
	setStatus('Token saved.');
	await refresh();
});

changeBtn.addEventListener('click', () => {
	setStatus('Press the new combination now (Esc to cancel).');
	const onKey = async event => {
		event.preventDefault();
		if (event.key === 'Escape') {
			document.removeEventListener('keydown', onKey, true);
			return setStatus('');
		}
		const shortcut = shortcutFromKeydown(event);
		if (!shortcut) return;
		document.removeEventListener('keydown', onKey, true);
		try {
			await ext.commands.update({ name: COMMAND_NAME, shortcut });
			setStatus('Shortcut updated.');
		} catch {
			setStatus('The browser rejected that shortcut. Try another.', true);
		}
		await refreshShortcut();
	};
	document.addEventListener('keydown', onKey, true);
});

resetBtn.addEventListener('click', async () => {
	await ext.commands.reset(COMMAND_NAME);
	setStatus('Shortcut reset to default.');
	await refreshShortcut();
});

openBtn.addEventListener('click', () => ext.tabs.create({ url: shortcutsPage }));

async function renderRules() {
	const { rules = [] } = await ext.storage.local.get('rules');
	const list = $('rules-list');
	list.replaceChildren();
	for (const rule of rules) {
		const item = document.createElement('li');
		item.textContent = `${rule.host}: ${rule.selector} `;
		const remove = document.createElement('button');
		remove.type = 'button';
		remove.className = 'secondary';
		remove.textContent = 'Remove';
		remove.addEventListener('click', () => removeRule(rule));
		item.append(remove);
		list.append(item);
	}
}

async function removeRule(rule) {
	const { rules = [] } = await ext.storage.local.get('rules');
	const remaining = rules.filter(r => !(r.host === rule.host && r.selector === rule.selector));
	await ext.storage.local.set({ rules: remaining });
	if (!remaining.some(r => r.host === rule.host)) {
		await ext.permissions.remove({ origins: [ruleMatchPattern(rule.host)] }).catch(() => {});
	}
	await renderRules();
}

// Must run synchronously in the click so the permission prompt is allowed.
$('rule-add').addEventListener('click', async () => {
	const host = normalizeRuleHost($('rule-host').value);
	const selector = $('rule-selector').value.trim();
	if (!host) return setStatus('Enter a site like example.com or *.example.com.', true);
	try {
		document.createDocumentFragment().querySelector(selector);
	} catch {
		return setStatus('That CSS selector is not valid.', true);
	}

	const granted = await ext.permissions.request({ origins: [ruleMatchPattern(host)] });
	if (!granted) return setStatus('Access to that site was not granted.', true);

	const { rules = [] } = await ext.storage.local.get('rules');
	if (!rules.some(r => r.host === host && r.selector === selector)) rules.push({ host, selector });
	await ext.storage.local.set({ rules });
	$('rule-host').value = '';
	$('rule-selector').value = '';
	setStatus('Rule added. Reload open tabs on that site.');
	await renderRules();
});

refresh();
renderRules();
