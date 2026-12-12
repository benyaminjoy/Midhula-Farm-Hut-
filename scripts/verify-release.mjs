import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const distDir = path.resolve(rootDir, 'dist');
const indexPath = path.join(distDir, 'index.html');
const swPath = path.join(distDir, 'sw.js');

function fail(message) {
  console.error(`[verify-release] ${message}`);
  process.exit(1);
}

if (!fs.existsSync(indexPath)) {
  fail('Missing dist/index.html');
}

const indexHtml = fs.readFileSync(indexPath, 'utf8');
if (/AdminPage-|vendor-firebase-admin-/i.test(indexHtml)) {
  fail('dist/index.html must not reference admin chunks.');
}

if (fs.existsSync(swPath)) {
  const swJs = fs.readFileSync(swPath, 'utf8');
  if (/AdminPage-|vendor-firebase-admin-/i.test(swJs)) {
    fail('dist/sw.js must not precache admin chunks.');
  }
}

const publicSeoFiles = ['index.html', 'sitemap.xml', 'robots.txt'];
for (const rel of publicSeoFiles) {
  const target = path.join(distDir, rel);
  if (!fs.existsSync(target)) continue;
  const text = fs.readFileSync(target, 'utf8');
  if (/YOUR-DOMAIN|__SITE_URL__|%VITE_SITE_URL%/i.test(text)) {
    fail(`dist/${rel} still contains an unreplaced domain placeholder.`);
  }
  if (/href\s*=\s*["']tel:/i.test(text)) {
    fail(`dist/${rel} must not contain clickable tel: links.`);
  }
}

const sitemapPath = path.join(distDir, 'sitemap.xml');
if (fs.existsSync(sitemapPath)) {
  const sitemap = fs.readFileSync(sitemapPath, 'utf8');
  if (/\/admin/i.test(sitemap)) {
    fail('dist/sitemap.xml must never list /admin.');
  }
}

if (fs.existsSync(path.join(rootDir, 'firebase-applet-config.json'))) {
  fail('firebase-applet-config.json must not be committed to the repository.');
}

if (process.env.VITE_ENABLE_ADMIN === 'false') {
  const assetsDir = path.join(distDir, 'assets');
  if (fs.existsSync(assetsDir)) {
    const adminAssets = fs.readdirSync(assetsDir).filter((f) => /AdminPage-|vendor-firebase-admin-/i.test(f));
    if (adminAssets.length > 0) {
      fail(`VITE_ENABLE_ADMIN=false must exclude admin chunks, found: ${adminAssets.join(', ')}`);
    }
  }
}

console.info('[verify-release] Release verification passed.');
