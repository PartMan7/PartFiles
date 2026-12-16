// Classic content script, registered by background.js for the sites in the user's paste rules.
// Loaded after insert.js. Uploads pasted images and inserts the resulting URL instead.
(() => {
	const ext = globalThis.browser ?? globalThis.chrome;
	const TOAST_MS = 4_000;
	let rules = [];
	let uploads = 0;

	ext.storage.local.get('rules').then(stored => {
		rules = stored.rules ?? [];
	});
	ext.storage.onChanged.addListener((changes, area) => {
		if (area === 'local' && changes.rules) rules = changes.rules.newValue ?? [];
	});

	const appliesHere = host => host === location.hostname || (host.startsWith('*.') && location.hostname.endsWith(host.slice(1)));

	function matches(node, selector) {
		try {
			return node.matches(selector);
		} catch {
			return false;
		}
	}

	function toBase64(file) {
		return new Promise((resolve, reject) => {
			const reader = new FileReader();
			reader.onload = () => resolve(String(reader.result).split(',')[1]);
			reader.onerror = reject;
			reader.readAsDataURL(file);
		});
	}

	/** Error toast (auto-dismisses), or with `busy` a spinner toast that stays until the returned function is called. */
	function toast(message, busy = false) {
		const el = document.createElement('div');
		el.style.cssText = `position:fixed;z-index:2147483647;bottom:16px;right:16px;max-width:320px;padding:8px 12px;border-radius:8px;border:1px solid ${
			busy ? '#4a474b' : '#f38ba8'
		};background:#363236;color:${busy ? '#cdd6f4' : '#f38ba8'};font:13px ui-sans-serif,system-ui,sans-serif;display:flex;align-items:center;gap:8px`;
		if (busy) {
			const spinner = document.createElement('span');
			spinner.style.cssText = 'width:12px;height:12px;border:2px solid #4a474b;border-top-color:#cba6f7;border-radius:50%';
			spinner.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(360deg)' }], { duration: 800, iterations: Infinity });
			el.append(spinner);
		}
		el.append(`PartFiles: ${message}`);
		document.documentElement.append(el);
		if (!busy) setTimeout(() => el.remove(), TOAST_MS);
		return () => el.remove();
	}

	window.addEventListener(
		'paste',
		async event => {
			if (!event.isTrusted) return;
			const images = [...(event.clipboardData?.files ?? [])].filter(f => f.type.startsWith('image/'));
			if (images.length === 0) return;

			const path = event.composedPath().filter(n => n instanceof Element);
			const target = rules
				.filter(r => appliesHere(r.host))
				.map(r => path.find(n => matches(n, r.selector)))
				.find(Boolean);
			if (!target) return;

			event.preventDefault();
			event.stopImmediatePropagation();

			// Plain text fields get a placeholder at the caret; other editors get a spinner toast.
			const placeholder = `[uploading image ${++uploads}...]`;
			target.focus();
			const inField = globalThis.partfilesIsTextField(target) && document.execCommand('insertText', false, placeholder);
			const dismiss = inField ? null : toast('Uploading...', true);

			let urls;
			let message = 'Upload failed.';
			try {
				const files = await Promise.all(images.map(async f => ({ name: f.name, type: f.type, data: await toBase64(f) })));
				const reply = await ext.runtime.sendMessage({ type: 'upload', files });
				urls = reply?.urls;
				message = reply?.message ?? message;
			} catch {
				// Keeps the default message.
			}

			dismiss?.();
			if (urls) {
				const text = urls.join('\n');
				if (!(inField && globalThis.partfilesReplace(target, placeholder, text))) globalThis.partfilesInsert(text, target);
			} else {
				if (inField) globalThis.partfilesReplace(target, placeholder, '');
				toast(message);
			}
		},
		true
	);
})();
