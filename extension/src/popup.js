const ext = globalThis.browser ?? globalThis.chrome;

const MESSAGES = {
	empty: 'No uploads yet.',
	signin: 'Sign in to PartFiles first.',
	error: 'Could not copy. Try again.',
};

const status = document.getElementById('status');
const copyBtn = document.getElementById('copy');
const signInBtn = document.getElementById('sign-in');

function showSignIn() {
	copyBtn.hidden = true;
	signInBtn.hidden = false;
	status.textContent = MESSAGES.signin;
}

signInBtn.addEventListener('click', () => {
	ext.runtime.openOptionsPage();
	window.close();
});

copyBtn.addEventListener('click', async () => {
	status.textContent = '';
	const result = await ext.runtime.sendMessage({ type: 'latest' });
	if (result?.code === 'signin') return showSignIn();
	if (!result?.rawUrl) {
		status.textContent = MESSAGES[result?.code] ?? MESSAGES.error;
		return;
	}
	try {
		await navigator.clipboard.writeText(result.rawUrl);
		status.textContent = 'Copied.';
	} catch {
		status.textContent = MESSAGES.error;
	}
});

const { server, token } = await ext.storage.local.get(['server', 'token']);
if (server && token) copyBtn.hidden = false;
else showSignIn();
