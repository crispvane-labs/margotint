#!/usr/bin/env node
/**
 * MargoTint — Dual-Target Release Packager & CycloneDX SBOM Generator
 *
 * Produces:
 *   1. dist/cws/margotint-cws-v<version>.zip (clean MV3 store archive; root manifest.json)
 *   2. dist/sbom.cdx.json (CycloneDX 1.5 SBOM documenting zero runtime dependencies)
 *
 * Optional store-only publisher attribution (--cws-publisher / --cws-email or env
 * CWS_PUBLISHER_NAME / CWS_PUBLISHER_EMAIL) is injected strictly into the untracked
 * dist/cws/ staging copy so Git-tracked source remains 100% zero-PII.
 */

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ROOT = path.resolve(import.meta.dirname, '..');
const DIST_DIR = path.join(ROOT, 'dist');
const STAGE_DIR = path.join(DIST_DIR, 'cws', 'stage');

function parseArgs(argv) {
  const opts = {
    publisher: process.env.CWS_PUBLISHER_NAME || '',
    email: process.env.CWS_PUBLISHER_EMAIL || ''
  };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--cws-publisher' && argv[i + 1]) {
      opts.publisher = argv[++i].trim();
    } else if (argv[i] === '--cws-email' && argv[i + 1]) {
      opts.email = argv[++i].trim();
    }
  }
  return opts;
}

function escapeHtml(str) {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function copyDirClean(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.name === '.DS_Store' || entry.name.startsWith('.')) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirClean(srcPath, destPath);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function injectStoreAttribution(stageRoot, publisher, email) {
  if (!publisher || !email) return;

  // Neutralize comment terminators so attribution text cannot break out of comments
  const headerLine = `Developer: ${publisher} <${email}>`
    .replaceAll('*/', '* /')
    .replaceAll('--', '- -');

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.name.endsWith('.js') || entry.name.endsWith('.css')) {
        const content = fs.readFileSync(full, 'utf8');
        fs.writeFileSync(full, `/* ${headerLine} */\n${content}`, 'utf8');
      } else if (entry.name === 'popup.html') {
        let html = fs.readFileSync(full, 'utf8');
        const safePub = escapeHtml(publisher);
        const safeEmail = escapeHtml(email);
        const footer = [
          '  <footer class="app-footer">',
          `    Developer: ${safePub} &middot; <a href="mailto:${safeEmail}">${safeEmail}</a>`,
          '  </footer>',
          '  <script type="module" src="popup.js"></script>'
        ].join('\n');
        html = html.replace(
          '  <script type="module" src="popup.js"></script>',
          () => footer
        );
        fs.writeFileSync(full, `<!-- ${headerLine} -->\n${html}`, 'utf8');
      }
    }
  }

  walk(path.join(stageRoot, 'src'));
}

function writeCycloneDxSbom(manifest) {
  const sbom = {
    bomFormat: 'CycloneDX',
    specVersion: '1.5',
    version: 1,
    metadata: {
      timestamp: new Date().toISOString(),
      component: {
        type: 'application',
        name: 'margotint-youtube-captions',
        version: manifest.version,
        description: manifest.description,
        licenses: [{ license: { id: 'MIT' } }]
      }
    },
    components: []
  };
  fs.writeFileSync(
    path.join(DIST_DIR, 'sbom.cdx.json'),
    `${JSON.stringify(sbom, null, 2)}\n`,
    'utf8'
  );
}

function main() {
  const { publisher, email } = parseArgs(process.argv.slice(2));
  const manifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8')
  );

  // Clean staging directory
  fs.rmSync(STAGE_DIR, { recursive: true, force: true });
  fs.mkdirSync(STAGE_DIR, { recursive: true });

  // Copy strictly runtime-essential files
  fs.copyFileSync(
    path.join(ROOT, 'manifest.json'),
    path.join(STAGE_DIR, 'manifest.json')
  );
  copyDirClean(path.join(ROOT, 'src'), path.join(STAGE_DIR, 'src'));
  copyDirClean(path.join(ROOT, 'assets'), path.join(STAGE_DIR, 'assets'));

  // Inject store-only publisher attribution strictly into untracked staging copy
  injectStoreAttribution(STAGE_DIR, publisher, email);

  // Package clean .zip with manifest.json at archive root, then remove staging directory
  const zipPath = path.join(DIST_DIR, 'cws', `margotint-cws-v${manifest.version}.zip`);
  fs.rmSync(zipPath, { force: true });
  execFileSync('zip', ['-r', '-X', '-q', zipPath, '.'], { cwd: STAGE_DIR });
  fs.rmSync(STAGE_DIR, { recursive: true, force: true });

  // Generate CycloneDX 1.5 SBOM
  writeCycloneDxSbom(manifest);

  const stat = fs.statSync(zipPath);
  console.log(`Built CWS archive: ${path.relative(ROOT, zipPath)} (${stat.size} bytes)`);
  console.log(`Built SBOM: dist/sbom.cdx.json`);
}

main();
