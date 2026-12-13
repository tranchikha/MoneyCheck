import React, { useState } from 'react';
import { Alert, Image, Pressable, Text, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, PRO_FEATURES, type ParsedReceiptDraft } from '@moneycheck/shared';
import { createDraftTransaction } from '../../db';
import { useEntitlement } from '../../hooks/useEntitlement';
import { useI18n } from '../../hooks/useI18n';
import { enqueueReceiptUpload, type ReceiptMimeType } from '../../services/mediaQueue';
import { parseReceiptLocallyOrPro, scanReceiptPhoto } from '../../services/smartInput';
import { ProGate } from '../ProGate';

const SAMPLE_RECEIPT = 'HIGHLANDS COFFEE\n13/12/2026 08:30\nPhin Sua Da x1 39,000\nBanh Mi x1 25,000\nTONG CONG: 64,000 VND';

export function ReceiptOcrSection({ onDraftCreated }: { onDraftCreated: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { t } = useI18n();
  const { isEntitled: canUseOcr, openPaywall } = useEntitlement('ai_ocr');
  const { isEntitled: canBackupReceipt } = useEntitlement('r2_receipts');
  const [rawText, setRawText] = useState('');
  const [busy, setBusy] = useState(false);
  const [receiptPhoto, setReceiptPhoto] = useState<{ uri: string; base64?: string; mimeType: ReceiptMimeType } | null>(null);
  const [result, setResult] = useState<{ draft: ParsedReceiptDraft; source: 'local' | 'pro_ai' } | null>(null);

  const scanAttachedPhoto = async (b64: string) => {
    setBusy(true);
    try {
      const scanned = await scanReceiptPhoto(b64, 'VND');
      if (scanned.rawText) setRawText(scanned.rawText);
      if (scanned.draft.amountMinor <= 0) {
        setResult(null);
        Alert.alert('Could Not Read Total', 'Try retaking the photo closer to the total line or edit the text below.');
      } else {
        setResult({ draft: scanned.draft, source: scanned.source });
      }
    } catch (e) {
      Alert.alert('Scan Error', e instanceof Error ? e.message : 'Unable to scan receipt photo.');
    } finally {
      setBusy(false);
    }
  };

  const pickReceipt = async (source: 'camera' | 'gallery') => {
    if (!canUseOcr) { openPaywall('ai_ocr'); return; }
    try {
      const perm = source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!perm.granted) { Alert.alert('Permission Required', `Allow ${source} access to attach receipt photos.`); return; }
      const opts: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 0.35, base64: true };
      const picked = source === 'camera'
        ? await ImagePicker.launchCameraAsync(opts)
        : await ImagePicker.launchImageLibraryAsync(opts);
      if (picked.canceled || !picked.assets?.[0]?.uri) return;
      const asset = picked.assets[0];
      const mimeType: ReceiptMimeType = asset.mimeType === 'image/webp' ? 'image/webp' : 'image/jpeg';
      const dataUrl = asset.base64 ? `data:${mimeType};base64,${asset.base64}` : undefined;
      setReceiptPhoto({ uri: asset.uri, base64: dataUrl, mimeType });
      if (dataUrl) await scanAttachedPhoto(dataUrl);
    } catch (e) {
      Alert.alert('Image Error', e instanceof Error ? e.message : 'Unable to capture receipt photo.');
    }
  };

  const runParse = async () => {
    if (!canUseOcr) { openPaywall('ai_ocr'); return; }
    if (!rawText.trim() && receiptPhoto?.base64) {
      await scanAttachedPhoto(receiptPhoto.base64);
      return;
    }
    if (!rawText.trim()) { Alert.alert('Receipt Text Required', 'Capture a receipt photo, paste OCR text, or load the sample receipt.'); return; }
    setBusy(true);
    try {
      const parsed = await parseReceiptLocallyOrPro(rawText, true);
      if (parsed.draft.amountMinor <= 0) {
        setResult(null);
        Alert.alert('Could Not Read Total', 'Could not detect a valid total amount in this receipt.');
      } else {
        setResult(parsed);
      }
    }
    catch (e) { Alert.alert('Parse Error', e instanceof Error ? e.message : 'Unable to parse receipt.'); }
    finally { setBusy(false); }
  };

  const saveDraft = async () => {
    if (!result || result.draft.amountMinor <= 0) { Alert.alert('No Amount Found', 'Could not detect a valid total amount.'); return; }
    const { draft } = result;
    const draftId = await createDraftTransaction({
      type: 'expense', amountMinor: draft.amountMinor, currency: draft.currency,
      categoryId: draft.suggestedCategoryId, occurredDate: draft.occurredDate,
      note: draft.merchant ? `[OCR] ${draft.merchant}` : '[OCR] Receipt',
    });
    if (receiptPhoto && canBackupReceipt) {
      await enqueueReceiptUpload({ id: `rcpt_${draftId}`, transactionId: draftId, localUri: receiptPhoto.uri, mimeType: receiptPhoto.mimeType }).catch(() => undefined);
    }
    await qc.invalidateQueries({ queryKey: ['drafts'] });
    setResult(null);
    setReceiptPhoto(null);
    setRawText('');
    onDraftCreated();
  };

  const openQuickAdd = () => {
    if (!result || result.draft.amountMinor <= 0) return;
    const { draft } = result;
    setResult(null);
    setReceiptPhoto(null);
    setRawText('');
    router.push({
      pathname: '/add-transaction',
      params: {
        type: 'expense',
        amountMinor: String(draft.amountMinor),
        currency: draft.currency,
        categoryId: draft.suggestedCategoryId,
        occurredDate: draft.occurredDate,
        note: draft.merchant ? `[OCR] ${draft.merchant}` : '[OCR] Receipt',
      },
    });
  };

  return (
    <View className="gap-4">
      <View className={`rounded-2xl border p-4 ${canUseOcr ? 'border-slate-200 bg-white' : 'border-slate-200 bg-slate-100 opacity-60'}`}>
        <View className="flex-row items-center justify-between">
          <Text className={`text-sm font-bold ${canUseOcr ? 'text-slate-900' : 'text-slate-500'}`}>{t('ocr.title')}</Text>
          {canUseOcr ? (
            <Pressable onPress={() => setRawText(SAMPLE_RECEIPT)}><Text className="text-xs font-semibold text-brand-700">Load Sample</Text></Pressable>
          ) : (
            <Pressable onPress={() => openPaywall('ai_ocr')} className="flex-row items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5">
              <Ionicons name="lock-closed" size={11} color="#64748B" /><Text className="text-[11px] font-bold text-slate-600">PRO</Text>
            </Pressable>
          )}
        </View>
        <Text className={`mt-0.5 text-xs ${canUseOcr ? 'text-slate-500' : 'text-slate-400'}`}>{canUseOcr ? t('ocr.subtitle') : t('ocr.proLockedHint')}</Text>
        <View className="mt-3 flex-row gap-2">
          <Pressable disabled={busy} onPress={() => void pickReceipt('camera')} className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border py-2 ${canUseOcr ? 'border-slate-200 bg-slate-50' : 'border-slate-300 bg-slate-200/70'}`}>
            <Ionicons name={canUseOcr ? 'camera-outline' : 'lock-closed-outline'} size={15} color={canUseOcr ? '#0F766E' : '#94A3B8'} /><Text className={`text-xs font-semibold ${canUseOcr ? 'text-slate-800' : 'text-slate-400'}`}>{t('ocr.camera')}</Text>
          </Pressable>
          <Pressable disabled={busy} onPress={() => void pickReceipt('gallery')} className={`flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border py-2 ${canUseOcr ? 'border-slate-200 bg-slate-50' : 'border-slate-300 bg-slate-200/70'}`}>
            <Ionicons name={canUseOcr ? 'images-outline' : 'lock-closed-outline'} size={15} color={canUseOcr ? '#0F766E' : '#94A3B8'} /><Text className={`text-xs font-semibold ${canUseOcr ? 'text-slate-800' : 'text-slate-400'}`}>{t('ocr.gallery')}</Text>
          </Pressable>
        </View>
        {canUseOcr && receiptPhoto ? (
          <View className="mt-3 flex-row items-center gap-3 rounded-xl border border-slate-200 bg-slate-50 p-2">
            <Image source={{ uri: receiptPhoto.uri }} className="h-14 w-14 rounded-lg bg-slate-200" />
            <View className="flex-1">
              <Text className="text-xs font-semibold text-slate-900">Receipt attached</Text>
              <Text className="text-[11px] text-slate-500">{canBackupReceipt ? 'Queued for Pro cloud backup on save' : 'Stored locally (Pro backs up to cloud)'}</Text>
            </View>
            <Pressable onPress={() => setReceiptPhoto(null)} hitSlop={8}><Ionicons name="close-circle" size={18} color="#94A3B8" /></Pressable>
          </View>
        ) : null}
        <Pressable disabled={canUseOcr} onPress={() => openPaywall('ai_ocr')}>
          <TextInput value={canUseOcr ? rawText : ''} onChangeText={setRawText} editable={canUseOcr && !busy} multiline numberOfLines={5} textAlignVertical="top" placeholder={canUseOcr ? 'Paste receipt OCR text here...' : t('ocr.proLockedHint')} placeholderTextColor="#94A3B8" className={`mt-3 min-h-[100px] rounded-xl border p-3 text-xs ${canUseOcr ? 'border-slate-200 bg-slate-50 text-slate-900' : 'border-slate-300 bg-slate-200/50 text-slate-400'}`} />
        </Pressable>
        <Pressable disabled={busy} onPress={() => void runParse()} className={`mt-3 flex-row items-center justify-center gap-1.5 rounded-xl py-2.5 ${canUseOcr ? 'bg-brand-700' : 'bg-slate-300'}`}>
          <Ionicons name={canUseOcr ? 'sparkles' : 'lock-closed'} size={16} color={canUseOcr ? '#FFF' : '#64748B'} /><Text className={`text-xs font-semibold ${canUseOcr ? 'text-white' : 'text-slate-600'}`}>{busy ? t('ocr.scanning') : canUseOcr ? t('ocr.parseAi') : t('ocr.unlockPro')}</Text>
        </Pressable>
      </View>
      <ProGate feature="ai_ocr" title={PRO_FEATURES.ai_ocr.label} description={t('ocr.proLockedHint')}>
        <View />
      </ProGate>
      {canUseOcr && result ? (
        <View className="rounded-2xl border border-brand-200 bg-white p-4">
          <Text className="text-xs font-bold uppercase text-brand-700">Extracted ({result.source === 'pro_ai' ? 'Workers AI' : 'On-Device'} • {result.draft.confidence})</Text>
          <Text className="mt-1 text-base font-bold text-slate-900">{result.draft.merchant || 'Unknown Merchant'}</Text>
          <Text className="mt-0.5 text-sm font-semibold text-expense">{formatMoney(result.draft.amountMinor, result.draft.currency)} • {result.draft.occurredDate}</Text>
          <View className="mt-3 flex-row gap-2">
            <Pressable onPress={() => void saveDraft()} className="flex-1 items-center rounded-xl bg-brand-700 py-2.5"><Text className="text-xs font-semibold text-white">Save as Draft</Text></Pressable>
            <Pressable onPress={openQuickAdd} className="flex-1 items-center rounded-xl border border-slate-200 bg-slate-50 py-2.5"><Text className="text-xs font-semibold text-slate-800">Open Quick Add</Text></Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}
