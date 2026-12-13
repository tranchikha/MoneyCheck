import * as ImagePicker from 'expo-image-picker';
import { createDraftTransaction } from '../../db';
import { enqueueReceiptUpload, type ReceiptMimeType } from '../../services/mediaQueue';
import { scanReceiptPhoto } from '../../services/smartInput';
import type { ScannedReceiptItem } from './ScannedReceiptsList';

export interface PickedReceiptPhoto {
  uri: string;
  base64?: string;
  mimeType: ReceiptMimeType;
}

export async function pickReceiptPhotos(source: 'camera' | 'gallery'): Promise<PickedReceiptPhoto[] | 'denied' | 'canceled'> {
  const perm = source === 'camera'
    ? await ImagePicker.requestCameraPermissionsAsync()
    : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!perm.granted) return 'denied';
  const opts: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'], quality: 0.35, base64: true,
    ...(source === 'gallery' ? { allowsMultipleSelection: true, selectionLimit: 10 } : {}),
  };
  const picked = source === 'camera'
    ? await ImagePicker.launchCameraAsync(opts)
    : await ImagePicker.launchImageLibraryAsync(opts);
  if (picked.canceled || !picked.assets?.length) return 'canceled';
  return picked.assets.filter((a) => Boolean(a.uri)).map((asset) => {
    const mimeType: ReceiptMimeType = asset.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
    return { uri: asset.uri, base64: asset.base64 ? `data:${mimeType};base64,${asset.base64}` : undefined, mimeType };
  });
}

export async function scanPhotosBatch(
  photos: PickedReceiptPhoto[],
  onProgress: (current: number, total: number) => void,
): Promise<{ added: ScannedReceiptItem[]; failed: number; singleRawText?: string }> {
  const added: ScannedReceiptItem[] = [];
  let failed = 0;
  let singleRawText: string | undefined;
  for (let i = 0; i < photos.length; i++) {
    const photo = photos[i];
    onProgress(i + 1, photos.length);
    if (!photo?.base64) { failed++; continue; }
    try {
      const scanned = await scanReceiptPhoto(photo.base64, 'VND');
      if (photos.length === 1 && scanned.rawText) singleRawText = scanned.rawText;
      if (scanned.draft.amountMinor > 0) {
        added.push({ id: `ocr_${Date.now()}_${i}`, draft: scanned.draft, source: scanned.source, photo });
      } else {
        failed++;
      }
    } catch {
      failed++;
    }
  }
  return { added, failed, singleRawText };
}

export async function persistScannedDraft(item: ScannedReceiptItem, canBackupReceipt: boolean): Promise<void> {
  const { draft, photo } = item;
  const draftId = await createDraftTransaction({
    type: 'expense', amountMinor: draft.amountMinor, currency: draft.currency,
    categoryId: draft.suggestedCategoryId, occurredDate: draft.occurredDate,
    note: draft.merchant ? `[OCR] ${draft.merchant}` : '[OCR] Receipt',
  });
  if (photo && canBackupReceipt) {
    await enqueueReceiptUpload({
      id: `rcpt_${draftId}`, transactionId: draftId, localUri: photo.uri, mimeType: photo.mimeType,
    }).catch(() => undefined);
  }
}
