import { execSync } from 'node:child_process';

const PERMISSIVE_RE = /^(MIT|Apache-2\.0|Apache 2\.0|BSD|BSD-2-Clause|BSD-3-Clause|ISC|0BSD|CC0-1\.0|Unlicense|BlueOak-1\.0\.0|Python-2\.0)$/i;
const BLOCKED_RE = /\b(A?GPL(?:-[\w.]+)?|SSPL(?:-[\w.]+)?|BUSL(?:-[\w.]+)?|CC-BY-NC(?:-[\w.]+)?|Proprietary|UNLICENSED|UNKNOWN)\b/i;
const REVIEW_RE = /\b(MPL-2\.0|LGPL(?:-[\w.]+)?|CC-BY-4\.0)\b/i;

function classifyLicense(expr) {
  const cleaned = expr.trim().replace(/^\((.*)\)$/, '$1').trim();
  // Handle top-level SPDX OR dual-licensing: commercial-safe if any OR branch is permissive.
  if (/\s+OR\s+/i.test(cleaned) && !/\s+AND\s+/i.test(cleaned)) {
    const branches = cleaned.split(/\s+OR\s+/i).map((s) => s.trim().replace(/^\((.*)\)$/, '$1'));
    if (branches.some((b) => PERMISSIVE_RE.test(b))) {
      return 'ok';
    }
  }
  if (BLOCKED_RE.test(cleaned)) return 'blocked';
  if (REVIEW_RE.test(cleaned)) return 'review';
  return 'ok';
}

function run() {
  let raw = '';
  try {
    raw = execSync('pnpm -r licenses list --prod --json', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      maxBuffer: 25 * 1024 * 1024,
    });
  } catch (err) {
    console.error('Failed to run `pnpm -r licenses list --prod --json`:', err?.stderr || err?.message);
    process.exit(1);
  }

  const jsonStart = raw.indexOf('{');
  if (jsonStart === -1) {
    console.error('Unexpected non-JSON output from pnpm licenses list.');
    process.exit(1);
  }

  const parsed = JSON.parse(raw.slice(jsonStart));
  const blocked = [];
  const review = [];
  const summary = [];
  let total = 0;

  for (const [license, entries] of Object.entries(parsed)) {
    const list = Array.isArray(entries) ? entries : [];
    summary.push({ license, count: list.length });
    const status = classifyLicense(license);
    for (const pkg of list) {
      total += 1;
      const item = { name: pkg.name, versions: pkg.versions, license };
      if (status === 'blocked') {
        blocked.push(item);
      } else if (status === 'review') {
        review.push(item);
      }
    }
  }

  if (total === 0) {
    console.error('License check failed: 0 production dependencies were scanned.');
    process.exit(1);
  }

  console.log(`Checked ${total} production dependency entries across all workspaces:`);
  for (const row of summary.sort((a, b) => b.count - a.count)) {
    console.log(`  - ${row.license}: ${row.count}`);
  }

  if (review.length > 0) {
    console.warn('\n[REVIEW REQUIRED] Weak copyleft / attribution licenses:');
    for (const item of review) {
      console.warn(`  - ${item.name} (${item.versions?.join(', ') || 'n/a'}): ${item.license}`);
    }
  }

  if (blocked.length > 0) {
    console.error('\n[BLOCKED] Restricted or non-commercial licenses detected:');
    for (const item of blocked) {
      console.error(`  - ${item.name} (${item.versions?.join(', ') || 'n/a'}): ${item.license}`);
    }
    process.exit(1);
  }

  console.log('\nLicense check passed: no blocked commercial licenses found.');
}

run();
