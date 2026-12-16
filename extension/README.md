# PartFiles Clipboard

Inserts the raw URL of your latest upload into the focused field (or copies it), and can turn pasted images into uploads on sites you choose. Works in Chrome, Brave and Firefox.

## Build

```bash
npm run ext:build   # writes extension/dist/{chrome,firefox} and zips
npm run ext:lint    # web-ext lint on the Firefox build
```

The `zip` CLI must be installed. Chrome's zip also installs in Brave.

## Use

1. Set the server URL on the options page, then click **Save and sign in**. The server's token page opens. Approve it, and the token is stored locally.
2. Press **Cmd+Shift+V** (Ctrl+Shift+V on Windows and Linux) on any normal web page. The URL is typed into the focused text field, or copied if none has focus. The badge shows OK, `-` (no uploads), `!` (sign in again) or ERR.
3. The toolbar popup has a **Copy latest upload** button as a fallback. It also works on pages where the shortcut cannot inject.

## Paste upload rules

On the options page, add a site (`showdown.com` or `*.example.com`) and a CSS selector (`.chatbox textarea`). Your browser asks for access to that site only. After that, pasting an image into a matching field on that site uploads it to PartFiles and inserts the link instead. Reload tabs already open on the site. While uploading, plain text fields show `[uploading image 1...]` at the caret, which is replaced by the link. Other editors show an "Uploading..." toast. Remove a rule to revoke the access.

Uploads need a token with the `upload` scope. If you signed in with an older version, sign in again.

## Change the shortcut

- **Firefox:** options page, **Change shortcut**, then press the combination.
- **Chrome and Brave:** options page, **Open shortcut settings**, then edit the row (chrome://extensions/shortcuts or brave://extensions/shortcuts).

## Load for testing

- **Chrome / Brave:** open `chrome://extensions` (or `brave://extensions`), enable Developer mode, **Load unpacked**, select `extension/dist/chrome`.
- **Firefox:** open `about:debugging#/runtime/this-firefox`, **Load Temporary Add-on**, select `extension/dist/firefox/manifest.json`.

## Security notes

- The token has the `me` and `upload` scopes. It can read your latest upload and upload files as you. It is used only by the background script, never exposed to web pages.
- Paste rules run only on sites you add, and only react to real (trusted) paste events containing images.
- The token is stored in `storage.local` on this device and sent only to the server you configured.
- Revoke it on your server's `/tokens` page. Signing out in the extension only deletes the local copy.

## Layout

- `src/lib.js`: pure helpers, unit-tested in `__tests__/extension-lib.test.ts`.
- `src/background.js`: shortcut handler, latest-URL fetch, image upload, content script registration.
- `src/insert.js`, `src/paste.js`: classic scripts injected into pages (insert text, intercept image pastes).
- `src/options.*`, `src/popup.*`: UI.
- `manifest.base.json`: shared manifest. `scripts/build-extension.mjs` adds per-browser keys.

Store listing text and permission justifications are in [STORE.md](STORE.md).
