// Classic content script, registered by background.js for the sites in the user's paste rules.
// Loaded after insert.js. Uploads pasted images and inserts the resulting URL instead.
(() => {
	const ext = globalThis.browser ?? globalThis.chrome;
	const TOAST_MS = 4_000;
	let rules = [];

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

	function toast(message) {
		const el = document.createElement('div');
		el.textContent = `PartFiles: ${message}`;
		el.style.cssText =
			'position:fixed;z-index:2147483647;bottom:16px;right:16px;max-width:320px;padding:8px 12px;border-radius:6px;background:#c62828;color:#fff;font:13px system-ui,sans-serif';
		document.documentElement.append(el);
		setTimeout(() => el.remove(), TOAST_MS);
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
			try {
				const files = await Promise.all(images.map(async f => ({ name: f.name, type: f.type, data: await toBase64(f) })));
				const reply = await ext.runtime.sendMessage({ type: 'upload', files });
				if (reply?.urls) globalThis.partfilesInsert(reply.urls.join('\n'), target);
				else toast(reply?.message ?? 'Upload failed.');
			} catch {
				toast('Upload failed.');
			}
		},
		true
	);
})();
