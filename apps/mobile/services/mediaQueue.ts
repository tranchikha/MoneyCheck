import * as FileSystem from 'expo-file-system';
import { initDatabase, sqlite } from '../db';
import { API_BASE_URL, refreshAccessToken, useAuthStore } from './auth';

export const MAX_RECEIPT_BYTES = 2 * 1024 * 1024;
export type ReceiptMimeType = 'image/jpeg' | 'image/webp';
const ALLOWED_MIME = new Set<string>(['image/jpeg', 'image/webp']);
const QUEUE_FILE = `${FileSystem.documentDirectory ?? ''}receipt_upload_queue.json`;

export interface ReceiptUploadItem {
  id: string;
  transactionId: string;
  localUri: string;
  mimeType: ReceiptMimeType;
  enqueuedAt: number;
}

async function readQueue(): Promise<ReceiptUploadItem[]> {
  try {
    const info = await FileSystem.getInfoAsync(QUEUE_FILE);
    if (!info.exists) return [];
    const parsed = JSON.parse(await FileSystem.readAsStringAsync(QUEUE_FILE)) as unknown;
    return Array.isArray(parsed) ? (parsed as ReceiptUploadItem[]) : [];
  } catch { return []; }
}

async function writeQueue(items: ReceiptUploadItem[]): Promise<void> {
  if (FileSystem.documentDirectory) await FileSystem.writeAsStringAsync(QUEUE_FILE, JSON.stringify(items));
}

async function assertValidReceipt(localUri: string, mimeType: string): Promise<void> {
  if (!ALLOWED_MIME.has(mimeType)) throw new Error('Only image/jpeg and image/webp receipts are allowed');
  const info = await FileSystem.getInfoAsync(localUri);
  if (!info.exists) throw new Error('Receipt file not found');
  if (info.size > MAX_RECEIPT_BYTES) throw new Error('Receipt exceeds 2 MB limit');
}

export async function enqueueReceiptUpload(input: Omit<ReceiptUploadItem, 'enqueuedAt'>): Promise<void> {
  await assertValidReceipt(input.localUri, input.mimeType);
  const queue = (await readQueue()).filter((q) => q.id !== input.id);
  queue.push({ ...input, enqueuedAt: Date.now() });
  await writeQueue(queue);
}

export async function getPendingReceiptCount(): Promise<number> { return (await readQueue()).length; }

export async function flushReceiptQueue(): Promise<{ uploaded: number; failed: number; remaining: number }> {
  const queue = await readQueue();
  if (queue.length === 0) return { uploaded: 0, failed: 0, remaining: 0 };
  const token = useAuthStore.getState().accessToken ?? (await refreshAccessToken());
  if (!token) return { uploaded: 0, failed: 0, remaining: queue.length };

  await initDatabase();
  const remaining: ReceiptUploadItem[] = [];
  let uploaded = 0;
  let failed = 0;
  for (const item of queue) {
    try {
      await assertValidReceipt(item.localUri, item.mimeType);
      const res = await FileSystem.uploadAsync(`${API_BASE_URL}/media/receipts/${encodeURIComponent(item.id)}`, item.localUri, {
        httpMethod: 'PUT', uploadType: FileSystem.FileSystemUploadType.BINARY_CONTENT,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': item.mimeType },
      });
      if (res.status < 200 || res.status >= 300) throw new Error(`HTTP ${res.status}`);
      const body = res.body ? (JSON.parse(res.body) as { key?: string; r2Key?: string; receiptR2Key?: string }) : {};
      const key = body.receiptR2Key ?? body.r2Key ?? body.key ?? `receipts/${item.id}`;
      await sqlite.runAsync(`UPDATE transactions SET receipt_r2_key = ?, sync_status = 'pending', updated_at = ? WHERE id = ?`, [key, Date.now(), item.transactionId]);
      uploaded += 1;
    } catch { failed += 1; remaining.push(item); }
  }
  await writeQueue(remaining);
  return { uploaded, failed, remaining: remaining.length };
}