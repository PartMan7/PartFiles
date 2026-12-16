# Store listing

## Short description

Insert the link to your latest PartFiles upload with a keyboard shortcut, and upload pasted images on sites you choose.

## Single purpose

Put links to the user's PartFiles uploads where they are typing: the latest one on a shortcut, and new ones when they paste an image on a site they configured.

## Permission justifications

- `storage`: keep the server URL and the user's API token on this device.
- `identity`: sign in through the server's own token page in a browser sign-in window.
- `activeTab` and `scripting`: write the URL to the clipboard in the tab the user is looking at, after the shortcut is pressed.
- `clipboardWrite`: copy without a page gesture when the shortcut is used.
- Optional host access (`https://*/*`, `http://localhost/*`): requested at runtime only for the user's server origin and for each site the user adds as a paste rule. Removed when the rule is removed.

## Data disclosure

- Stored locally: server URL, paste rules (site and selector), and an API token with the `me` and `upload` scopes.
- Sent: the API token, and images the user pastes on configured sites, to the user's configured server only. Nothing is sent to the developer or to third parties.
- Not collected: browsing history, page content other than the pasted image, analytics, or any other personal data.
- No remote code. All scripts ship inside the package.

## Privacy policy

Link to the site's `/privacy` page. Add a short section covering the points above before submitting.

## Assets

- Icons: 16, 32, 48, 128 px (in `icons/`).
- Screenshots: 1280x800, taken by the developer (options page, shortcut in use).

## Firefox (AMO)

- Upload `dist/partfiles-clipboard-firefox-<version>.zip`.
- The gecko ID in `scripts/build-extension.mjs` must match the listing. It cannot change after the first submission.
- Source code is unminified and included in the zip, so no separate source upload is needed.

## Chrome Web Store

- Upload `dist/partfiles-clipboard-chrome-<version>.zip`. The same package works in Brave.
