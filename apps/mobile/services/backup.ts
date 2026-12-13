import { Share } from 'react-native';
import * as FileSystem from 'expo-file-system';
import type { SQLiteBindValue } from 'expo-sqlite';
import { ExportBackupSchema, SYNC_PUSH_ORDER, toCivilDate } from '@moneycheck/shared';
import { initDatabase, sqlite } from '../db';

const SAFE_COL = /^[a-z0-9_]+$/;
const CSV_COLS = ['id', 'occurred_date', 'type', 'amount_minor', 'currency', 'reporting_amount_minor', 'wallet_id', 'to_wallet_id', 'category_id', 'note'] as const;

function ensureExportDir(): string {
  if (!FileSystem.documentDirectory) throw new Error('Local document directory unavailable');
  return FileSystem.documentDirectory;
}

function escapeCsv(value: unknown): string {
  const s = value === null || value === undefined ? '' : String(value);
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export async function exportBackupJson(): Promise<{ fileUri: string; rowCount: number }> {
  await initDatabase();
  const tables: Record<string, Record<string, unknown>[]> = {};
  let rowCount = 0;
  for (const table of SYNC_PUSH_ORDER) {
    const rows = await sqlite.getAllAsync<Record<string, unknown>>(`SELECT * FROM ${table}`);
    tables[table] = rows;
    rowCount += rows.length;
  }
  const payload = ExportBackupSchema.parse({ schemaVersion: 1, exportedAt: Date.now(), tables });
  const fileUri = `${ensureExportDir()}moneycheck-backup-${toCivilDate()}-${Date.now()}.json`;
  await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2));
  return { fileUri, rowCount };
}

export async function exportTransactionsCsv(): Promise<{ fileUri: string; rowCount: number }> {
  await initDatabase();
  const rows = await sqlite.getAllAsync<Record<string, unknown>>(
    `SELECT ${CSV_COLS.join(', ')} FROM transactions WHERE status = 'confirmed' AND deleted_at IS NULL ORDER BY occurred_date DESC, occurred_at DESC`,
  );
  const lines = [CSV_COLS.join(','), ...rows.map((r) => CSV_COLS.map((c) => escapeCsv(r[c])).join(','))];
  const fileUri = `${ensureExportDir()}moneycheck-transactions-${toCivilDate()}-${Date.now()}.csv`;
  await FileSystem.writeAsStringAsync(fileUri, lines.join('\n'));
  return { fileUri, rowCount: rows.length };
}

export async function importBackupJson(rawJson: string): Promise<{ imported: number; skipped: number }> {
  await initDatabase();
  const backup = ExportBackupSchema.parse(JSON.parse(rawJson));
  let imported = 0;
  let skipped = 0;

  await sqlite.withTransactionAsync(async () => {
    for (const table of SYNC_PUSH_ORDER) {
      const rows = backup.tables[table] ?? [];
      for (const raw of rows) {
        const cols = Object.keys(raw).filter((k) => SAFE_COL.test(k));
        if (!cols.includes('id')) { skipped += 1; continue; }
        const vals = cols.map((k) => {
          const v = raw[k];
          return typeof v === 'boolean' ? (v ? 1 : 0) : ((v ?? null) as SQLiteBindValue);
        });
        const res = await sqlite.runAsync(
          `INSERT OR IGNORE INTO ${table} (${cols.join(',')}) VALUES (${cols.map(() => '?').join(',')})`,
          vals,
        );
        if (res.changes > 0) imported += 1;
        else skipped += 1;
      }
    }
  });
  return { imported, skipped };
}

export interface LocalBackupFile {
  name: string;
  fileUri: string;
}

export async function listLocalBackups(): Promise<LocalBackupFile[]> {
  try {
    const dir = ensureExportDir();
    const names = await FileSystem.readDirectoryAsync(dir);
    return names
      .filter((n) => n.startsWith('moneycheck-backup-') && n.endsWith('.json'))
      .sort()
      .reverse()
      .slice(0, 5)
      .map((name) => ({ name, fileUri: `${dir}${name}` }));
  } catch {
    return [];
  }
}

export async function restoreLocalBackupFile(fileUri: string): Promise<{ imported: number; skipped: number }> {
  const raw = await FileSystem.readAsStringAsync(fileUri);
  return importBackupJson(raw);
}

export async function shareBackupContent(fileUri: string, title: string): Promise<void> {
  const content = await FileSystem.readAsStringAsync(fileUri);
  await Share.share({ title, message: content.slice(0, 50_000) });
}