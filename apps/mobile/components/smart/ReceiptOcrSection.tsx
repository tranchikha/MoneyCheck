import React, { useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, PRO_FEATURES, type ParsedReceiptDraft } from '@moneycheck/shared';
import { createDraftTransaction } from '../../db';
import { parseReceiptLocallyOrPro } from '../../services/smartInput';
import { ProGate } from '../ProGate';

const SAMPLE_RECEIPT = 'HIGHLANDS COFFEE\n13/12/2026 08:30\nPhin Sua Da x1 39,000\nBanh Mi x1 25,000\nTONG CONG: 64,000 VND';

export function ReceiptOcrSection({ onDraftCreated }: { onDraftCreated: () => void }) {
  const router = useRouter();
  const qc = useQueryClient();
  const [rawText, setRawText] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ draft: ParsedReceiptDraft; source: 'local' | 'pro_ai' } | null>(null);

  const runParse = async (useProAi: boolean) => {
    if (!rawText.trim()) { Alert.alert('Receipt Text Required', 'Paste OCR text or load the sample receipt.'); return; }
    setBusy(true);
    try { setResult(await parseReceiptLocallyOrPro(rawText, useProAi)); }
    catch (e) { Alert.alert('Parse Error', e instanceof Error ? e.message : 'Unable to parse receipt.'); }
    finally { setBusy(false); }
  };

  const saveDraft = async () => {
    if (!result || result.draft.amountMinor <= 0) { Alert.alert('No Amount Found', 'Could not detect a valid total amount.'); return; }
    const { draft } = result;
    await createDraftTransaction({
      type: 'expense', amountMinor: draft.amountMinor, currency: draft.currency,
      categoryId: draft.suggestedCategoryId, occurredDate: draft.occurredDate,
      note: draft.merchant ? `[OCR] ${draft.merchant}` : '[OCR] Receipt',
    });
    await qc.invalidateQueries({ queryKey: ['drafts'] });
    onDraftCreated();
  };

  return (
    <View className="gap-4">
      <View className="rounded-2xl border border-slate-200 bg-white p-4">
        <View className="flex-row items-center justify-between">
          <Text className="text-sm font-bold text-slate-900">Receipt OCR Input</Text>
          <Pressable onPress={() => setRawText(SAMPLE_RECEIPT)}><Text className="text-xs font-semibold text-brand-700">Load Sample</Text></Pressable>
        </View>
        <Text className="mt-0.5 text-xs text-slate-500">Paste receipt text (ready for ML Kit / Apple Vision camera bridge in Dev Build).</Text>
        <TextInput value={rawText} onChangeText={setRawText} multiline numberOfLines={5} textAlignVertical="top" placeholder="Paste receipt OCR text here..." placeholderTextColor="#94A3B8" className="mt-3 min-h-[100px] rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-900" />
        <Pressable disabled={busy} onPress={() => void runParse(false)} className="mt-3 flex-row items-center justify-center gap-1.5 rounded-xl bg-brand-700 py-2.5">
          <Ionicons name="scan-outline" size={16} color="#FFF" /><Text className="text-xs font-semibold text-white">Parse On-Device (Free)</Text>
        </Pressable>
      </View>
      <ProGate feature="ai_ocr" title={PRO_FEATURES.ai_ocr.label} description={PRO_FEATURES.ai_ocr.description}>
        <Pressable disabled={busy} onPress={() => void runParse(true)} className="flex-row items-center justify-center gap-1.5 rounded-2xl border border-amber-300 bg-amber-50 py-3">
          <Ionicons name="sparkles" size={16} color="#B45309" /><Text className="text-xs font-semibold text-amber-900">Parse with Workers AI (Pro)</Text>
        </Pressable>
      </ProGate>
      {result ? (
        <View className="rounded-2xl border border-brand-200 bg-white p-4">
          <Text className="text-xs font-bold uppercase text-brand-700">Extracted ({result.source === 'pro_ai' ? 'Workers AI' : 'On-Device'} • {result.draft.confidence})</Text>
          <Text className="mt-1 text-base font-bold text-slate-900">{result.draft.merchant || 'Unknown Merchant'}</Text>
          <Text className="mt-0.5 text-sm font-semibold text-expense">{formatMoney(result.draft.amountMinor, result.draft.currency)} • {result.draft.occurredDate}</Text>
          <View className="mt-3 flex-row gap-2">
            <Pressable onPress={() => void saveDraft()} className="flex-1 items-center rounded-xl bg-brand-700 py-2.5"><Text className="text-xs font-semibold text-white">Save as Draft</Text></Pressable>
            <Pressable onPress={() => router.push('/add-transaction')} className="flex-1 items-center rounded-xl border border-slate-200 bg-slate-50 py-2.5"><Text className="text-xs font-semibold text-slate-800">Open Quick Add</Text></Pressable>
          </View>
        </View>
      ) : null}
    </View>
  );
}
