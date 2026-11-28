// Sanity checks before packaging: manifest parses, referenced files exist, JS parses.
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const manifest = JSON.parse(readFileSync('manifest.json', 'utf8'));
const files = [
  manifest.background.service_worker,
  manifest.side_panel.default_path,
  manifest.options_page,
  ...Object.values(manifest.icons),
  ...Object.values(manifest.action.default_icon),
  ...manifest.content_scripts.flatMap((c) => c.js)
];

let ok = true;
for (const f of files) {
  if (!existsSync(f)) { console.error('missing:', f); ok = false; }
}

const js = ['background.js', 'content.js', 'lib/doi.js', 'lib/api.js', 'lib/parse.js', 'sidepanel/sidepanel.js', 'sidepanel/icons.js', 'options/options.js'];
for (const f of js) {
  try { execFileSync(process.execPath, ['--check', f], { stdio: 'pipe' }); }
  catch (e) { console.error('syntax error in', f, '\n', e.stderr.toString()); ok = false; }
}

if (manifest.manifest_version !== 3) { console.error('not MV3'); ok = false; }
console.log(ok ? `ok: ${files.length} manifest files, ${js.length} scripts` : 'checks failed');
process.exit(ok ? 0 : 1);
