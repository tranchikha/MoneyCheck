import React, { useEffect, useState } from 'react';
import { Alert, Image, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { PRO_FEATURES } from '@moneycheck/shared';
import { useEntitlement } from '../../hooks/useEntitlement';
import { useI18n } from '../../hooks/useI18n';
import { parseReceiptLocallyOrPro } from '../../services/smartInput';
import { ProGate } from '../ProGate';
import { CameraBatchBanner } from './CameraBatchBanner';
import { persistScannedDraft, pickReceiptPhotos, scanPhotosBatch, type PickedReceiptPhoto } from './receiptBatch';
import { ScannedReceiptsList, type ScannedReceiptItem } from './ScannedReceiptsList';

const SAMPLE_RECEIPT = 'HIGHLANDS COFFEE\n13/12/2026 08:30\nPhin Sua Da x1 39,000\nBanh Mi x1 25,000\nTONG CONG: 64,000 VND';

export function ReceiptOcrSection({ onDraftCreated }: { onDraftCreated: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const { t } = useI18n();
  const { isEntitled: canUseOcr, openPaywall } = useEntitlement('ai_ocr');
  const { isEntitled: canBackupReceipt } = useEntitlement('r2_receipts');
  const [rawText, setRawText] = useState('');
  const [busy, setBusy] = useState(false);
  const [scanProgress, setScanProgress] = useState<{ current: number; total: number } | null>(null);
  const [cameraCountdown, setCameraCountdown] = useState<number | null>(null);
  const [batchSummaryReady, setBatchSummaryReady] = useState(false);
  const [receiptPhoto, setReceiptPhoto] = useState<PickedReceiptPhoto | null>(null);
  const [results, setResults] = useState<ScannedReceiptItem[]>([]);

  useEffect(() => {
    if (cameraCountdown === null || busy) return;
    if (cameraCountdown <= 0) {
      setCameraCountdown(null);
      setBatchSummaryReady(true);
      return;
    }
    const timer = setTimeout(() => setCameraCountdown((s) => (s !== null ? s - 1 : null)), 1000);
    return () => clearTimeout(timer);
  }, [cameraCountdown, busy]);

  const runBatchScan = async (photos: PickedReceiptPhoto[], fromCamera = false) => {
    setBusy(true);
    setCameraCountdown(null);
    setBatchSummaryReady(false);
    try {
      const { added, failed, singleRawText } = await scanPhotosBatch(photos, (current, total) => setScanProgress({ current, total }));
      if (singleRawText) setRawText(singleRawText);
      if (added.length > 0) {
        setResults((prev) => [...added, ...prev]);
        if (fromCamera) setCameraCountdown(10);
      }
      if (failed > 0) {
        Alert.alert(
          added.length > 0 ? 'Batch Scan Partial' : 'Could Not Read Total',
          added.length > 0
            ? `Scanned ${added.length} of ${photos.length} receipts. ${failed} photo(s) could not be read.`
            : 'Try retaking the photo closer to the total line or edit the text below.',
        );
      }
    } finally { setScanProgress(null); setBusy(false); }
  };

  const pickReceipt = async (source: 'camera' | 'gallery') => {
    if (!canUseOcr) { openPaywall('ai_ocr'); return; }
    setCameraCountdown(null);
    try {
      const picked = await pickReceiptPhotos(source);
      if (picked === 'denied') { Alert.alert('Permission Required', `Allow ${source} access to attach receipt photos.`); return; }
      if (picked === 'canceled' || !picked.length) {
        if (source === 'camera' && results.length > 0) setBatchSummaryReady(true);
        return;
      }
      setReceiptPhoto(picked.length === 1 ? picked[0]! : null);
      await runBatchScan(picked, source === 'camera');
    } catch (e) {
      Alert.alert('Image Error', e instanceof Error ? e.message : 'Unable to capture receipt photo.');
    }
  };

  const runParse = async () => {
    if (!canUseOcr) { openPaywall('ai_ocr'); return; }
    if (!rawText.trim() && receiptPhoto?.base64) { await runBatchScan([receiptPhoto]); return; }
    if (!rawText.trim()) { Alert.alert('Receipt Text Required', 'Capture a receipt photo, paste OCR text, or load the sample receipt.'); return; }
    setBusy(true);
    try {
      const parsed = await parseReceiptLocallyOrPro(rawText, true);
      if (parsed.draft.amountMinor <= 0) {
        Alert.alert('Could Not Read Total', 'Could not detect a valid total amount in this receipt.');
      } else {
        setResults((prev) => [{ id: `ocr_${Date.now()}`, ...parsed, photo: receiptPhoto ?? undefined }, ...prev]);
      }
    } catch (e) { Alert.alert('Parse Error', e instanceof Error ? e.message : 'Unable to parse receipt.'); }
    finally { setBusy(false); }
  };

  const saveDraft = async (item: ScannedReceiptItem) => {
    await persistScannedDraft(item, canBackupReceipt);
    await qc.invalidateQueries({ queryKey: ['drafts'] });
    setResults((prev) => prev.filter((x) => x.id !== item.id));
    if (results.length <= 1) { setReceiptPhoto(null); setRawText(''); onDraftCreated(); }
  };

  const saveAllDrafts = async () => {
    setBusy(true);
    try {
      for (const item of results) await persistScannedDraft(item, canBackupReceipt);
      await qc.invalidateQueries({ queryKey: ['drafts'] });
      setResults([]); setReceiptPhoto(null); setRawText('');
      onDraftCreated();
    } finally { setBusy(false); }
  };

  const openQuickAdd = (item: ScannedReceiptItem) => {
    const { draft } = item;
    setResults((prev) => prev.filter((x) => x.id !== item.id));
    if (results.length <= 1) { setReceiptPhoto(null); setRawText(''); }
    router.push({
      pathname: '/add-transaction',
      params: {
        type: 'expense', amountMinor: String(draft.amountMinor), currency: draft.currency,
        categoryId: draft.suggestedCategoryId, occurredDate: draft.occurredDate,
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
            <Ionicons name={canUseOcr ? 'images-outline' : 'lock-closed-outline'} size={15} color={canUseOcr ? '#0F766E' : '#94A3B8'} /><Text className={`text-xs font-semibold ${canUseOcr ? 'text-slate-800' : 'text-slate-400'}`}>{t('ocr.gallery')} (Multi)</Text>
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
          <Ionicons name={canUseOcr ? 'sparkles' : 'lock-closed'} size={16} color={canUseOcr ? '#FFF' : '#64748B'} />
          <Text className={`text-xs font-semibold ${canUseOcr ? 'text-white' : 'text-slate-600'}`}>
            {scanProgress ? `Scanning ${scanProgress.current}/${scanProgress.total}...` : busy ? t('ocr.scanning') : canUseOcr ? t('ocr.parseAi') : t('ocr.unlockPro')}
          </Text>
        </Pressable>
      </View>
      <ProGate feature="ai_ocr" title={PRO_FEATURES.ai_ocr.label} description={t('ocr.proLockedHint')}><View /></ProGate>
      {canUseOcr && cameraCountdown !== null && results.length > 0 ? (
        <CameraBatchBanner
          secondsLeft={cameraCountdown}
          count={results.length}
          totalMinor={results.reduce((s, x) => s + x.draft.amountMinor, 0)}
          currency={results[0]?.draft.currency ?? 'VND'}
          busy={busy}
          onScanNext={() => void pickReceipt('camera')}
          onFinish={() => { setCameraCountdown(null); setBatchSummaryReady(true); }}
        />
      ) : null}
      {canUseOcr ? (
        <ScannedReceiptsList
          items={results}
          busy={busy}
          batchSummaryReady={batchSummaryReady && cameraCountdown === null}
          onSaveDraft={(item) => void saveDraft(item)}
          onSaveAllDrafts={() => void saveAllDrafts()}
          onOpenQuickAdd={openQuickAdd}
          onDismiss={(id) => setResults((prev) => prev.filter((x) => x.id !== id))}
        />
      ) : null}
    </View>
  );
}
