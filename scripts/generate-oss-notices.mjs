#!/usr/bin/env node
import { execSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outputPath = resolve(rootDir, 'apps/mobile/assets/oss-licenses.json');

function formatAuthor(author) {
  if (!author) return undefined;
  if (typeof author === 'string') return author.trim() || undefined;
  if (typeof author === 'object' && typeof author.name === 'string') return author.name.trim() || undefined;
  return undefined;
}

function collectNotices(rawJson) {
  const byKey = new Map();
  const parsed = JSON.parse(rawJson);
  const groups = Array.isArray(parsed)
    ? [['UNKNOWN', parsed]]
    : Object.entries(parsed);

  for (const [groupLicense, entries] of groups) {
    if (!Array.isArray(entries)) continue;
    for (const pkg of entries) {
      if (!pkg || typeof pkg.name !== 'string') continue;
      const versions = Array.isArray(pkg.versions)
        ? pkg.versions
        : pkg.version
          ? [String(pkg.version)]
          : ['0.0.0'];
      const license = String(pkg.license || groupLicense || 'UNKNOWN');
      const author = formatAuthor(pkg.author);
      const homepage = typeof pkg.homepage === 'string' && pkg.homepage.trim() ? pkg.homepage.trim() : undefined;

      for (const version of versions) {
        const key = `${pkg.name}@${version}`;
        if (byKey.has(key)) continue;
        const item = { name: pkg.name, version: String(version), license };
        if (author) item.author = author;
        if (homepage) item.homepage = homepage;
        byKey.set(key, item);
      }
    }
  }

  return [...byKey.values()].sort(
    (a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version),
  );
}

const raw = execSync('pnpm -r licenses list --prod --json', {
  cwd: rootDir,
  encoding: 'utf8',
  maxBuffer: 32 * 1024 * 1024,
});

const notices = collectNotices(raw);
mkdirSync(dirname(outputPath), { recursive: true });
writeFileSync(outputPath, `${JSON.stringify(notices, null, 2)}\n`, 'utf8');
console.log(`Wrote ${notices.length} OSS license notices to ${outputPath}`);
