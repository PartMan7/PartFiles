// Classic script (not a module). Injected by background.js and registered as a content script by the paste rules.
// Defines globals on re-injection safely, so everything lives in an IIFE.
(() => {
	const TEXT_FIELD =
		'textarea, input:not([type]), input[type=text], input[type=search], input[type=url], input[type=email], input[type=tel]';

	globalThis.partfilesIsTextField = el => !!el?.matches?.(TEXT_FIELD);

	/** Replaces the first `from` in a text field's value with `to` ('' deletes it). Returns false if not found. */
	globalThis.partfilesReplace = (target, from, to) => {
		const start = target.value?.indexOf(from) ?? -1;
		if (start === -1) return false;
		target.focus();
		target.setSelectionRange(start, start + from.length);
		return to ? document.execCommand('insertText', false, to) : document.execCommand('delete');
	};

	/**
	 * Inserts text at the caret of the focused field, or copies it when no text field has focus.
	 * Returns 'inserted' | 'copied' | 'failed'.
	 */
	globalThis.partfilesInsert = (text, target) => {
		if (target?.isConnected) target.focus();
		let el = document.activeElement;
		while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;

		const editable = el?.isContentEditable || globalThis.partfilesIsTextField(el);
		if (editable && document.execCommand('insertText', false, text)) return 'inserted';

		const ta = document.createElement('textarea');
		ta.value = text;
		ta.setAttribute('readonly', '');
		ta.style.position = 'fixed';
		ta.style.opacity = '0';
		document.body.append(ta);
		ta.select();
		try {
			return document.execCommand('copy') ? 'copied' : 'failed';
		} finally {
			ta.remove();
		}
	};
})();
