import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SHORT_WORD_LIMIT = 12;
const SKIP_DIRS = new Set(['node_modules', 'dist', 'betta']);
const CONTENT_FILES = [
  'src/content/en.ts',
  'src/content/ml.ts',
  'src/content/brand.ts',
  'src/content/instagram.ts',
  'src/config/siteConfig.ts',
  'src/data/products.json',
];
const FORBIDDEN_HERO = /\b(LIVE\.|COLOUR\.|FARM\.)/;

function walkFiles(dir, exts, out = []) {
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = path.join(dir, entry);
    const st = statSync(full);
    if (st.isDirectory()) {
      walkFiles(full, exts, out);
    } else if (exts.some((ext) => entry.endsWith(ext)) && !entry.endsWith('.test.ts')) {
      out.push(full);
    }
  }
  return out;
}

function isExemptShortCopy(text) {
  const s = text.trim();
  if (!s.endsWith('.') || s.endsWith('...')) return true;
  if (s.slice(0, -1).includes('. ')) return true;
  if (/(?:https?:|www\.|mailto:|tel:|wa\.me|\/assets\/|\.(?:webp|png|jpg|svg|json|html|ts|tsx|css|js))$/i.test(s)) return true;
  if (/(?:\b(?:Rs|Dr|Mr|Ms|St|No|e\.g|i\.e|etc|vs|approx|min|max|qty)\.$)/i.test(s)) return true;
  if (/^\d+\.$/.test(s) || /^[A-Z]\.$/.test(s)) return true;
  if (s.includes('—') && s.split(/\s+/).length >= SHORT_WORD_LIMIT) return true;
  return false;
}

function isShortTrailingPeriod(text) {
  const clean = text.replace(/\$\{[^}]+\}/g, 'x').replace(/\{[^}]+\}/g, 'x').replace(/\s+/g, ' ').trim();
  if (!clean || isExemptShortCopy(clean)) return false;
  const words = clean.split(' ').filter(Boolean);
  if (words.length === 0 || words.length >= SHORT_WORD_LIMIT) return false;
  return /[A-Za-z\u0D00-\u0D7F)]$/.test(clean.slice(0, -1));
}

function checkContentFile(relPath) {
  const full = path.join(ROOT, relPath);
  const lines = readFileSync(full, 'utf8').split('\n');
  const issues = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (/whatsappMessage|aboutParagraph|shippingDetails|storyP\d|note:\s*['"]Hi\b/i.test(line)) continue;
    const matches = [...line.matchAll(/(["'`])((?:\\.|(?!\1).)+)\1/g)];
    for (const m of matches) {
      const val = m[2];
      if (val.includes('Hi ') && val.includes('Midhula')) continue;
      if (isShortTrailingPeriod(val)) {
        issues.push(`${relPath}:${i + 1} -> "${val}"`);
      }
    }
  }
  return issues;
}

function checkJsxText(fullPath) {
  const relPath = path.relative(ROOT, fullPath);
  const lines = readFileSync(fullPath, 'utf8').split('\n');
  const issues = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (FORBIDDEN_HERO.test(line)) {
      issues.push(`${relPath}:${i + 1} -> forbidden trailing period in hero headline`);
    }
    const unwrapped = line.replace(/<\/?(?:strong|em|b|i|code|mark)\b[^>]*>/g, '');
    const jsxMatches = [...unwrapped.matchAll(/>([^<>]+)</g)];
    for (const m of jsxMatches) {
      const text = m[1].trim();
      if (text.length > 2 && !/[=<>]/.test(text) && isShortTrailingPeriod(text)) {
        issues.push(`${relPath}:${i + 1} -> "${text}"`);
      }
    }
  }
  return issues;
}

function main() {
  const issues = [];
  for (const rel of CONTENT_FILES) {
    issues.push(...checkContentFile(rel));
  }
  const srcFiles = walkFiles(path.join(ROOT, 'src'), ['.ts', '.tsx']);
  for (const file of srcFiles) {
    issues.push(...checkJsxText(file));
  }
  if (issues.length > 0) {
    console.error(`Copy check failed (${issues.length} short string(s) ending with a full stop):`);
    for (const issue of issues) console.error(`  - ${issue}`);
    process.exit(1);
  }
  console.log('Copy check passed: no short headings or UI labels end with a full stop.');
}

main();
