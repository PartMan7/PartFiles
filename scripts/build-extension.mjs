#!/usr/bin/env node
// Builds the browser extension into extension/dist/{chrome,firefox} and zips each for store upload.
// Chrome zip also installs in Brave. Requires the `zip` CLI.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'extension');
// Fixed for the lifetime of the AMO listing. Change only before the first submission.
const FIREFOX_ID = 'partfiles-clipboard@partman.dev';

const { version } = JSON.parse(readFileSync(path.join(root, 'package.json'), 'utf8'));
const base = JSON.parse(readFileSync(path.join(root, 'manifest.base.json'), 'utf8'));
base.version = version;

const targets = {
	chrome: m => m,
	firefox: m => ({
		...m,
		background: { scripts: ['background.js'], type: 'module' },
		browser_specific_settings: {
			gecko: {
				id: FIREFOX_ID,
				strict_min_version: '128.0',
				data_collection_permissions: { required: ['authenticationInfo'] },
			},
		},
	}),
};

for (const [name, makeManifest] of Object.entries(targets)) {
	const out = path.join(root, 'dist', name);
	rmSync(out, { recursive: true, force: true });
	mkdirSync(out, { recursive: true });
	cpSync(path.join(root, 'src'), out, { recursive: true });
	cpSync(path.join(root, 'icons'), path.join(out, 'icons'), { recursive: true });
	writeFileSync(path.join(out, 'manifest.json'), `${JSON.stringify(makeManifest(base), null, 2)}\n`);

	const zip = path.join(root, 'dist', `partfiles-clipboard-${name}-${version}.zip`);
	rmSync(zip, { force: true });
	execFileSync('zip', ['-qr', zip, '.'], { cwd: out });
	console.log(`built ${path.relative(process.cwd(), zip)}`);
}
