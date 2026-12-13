import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type ParsedReceiptDraft } from '@moneycheck/shared';
import type { ReceiptMimeType } from '../../services/mediaQueue';

export interface ScannedReceiptItem {
  id: string;
  draft: ParsedReceiptDraft;
  source: 'local' | 'pro_ai';
  photo?: { uri: string; base64?: string; mimeType: ReceiptMimeType };
}

interface ScannedReceiptsListProps {
  items: ScannedReceiptItem[];
  busy: boolean;
  batchSummaryReady?: boolean;
  onSaveDraft: (item: ScannedReceiptItem) => void;
  onSaveAllDrafts: () => void;
  onOpenQuickAdd: (item: ScannedReceiptItem) => void;
  onDismiss: (id: string) => void;
}

export function ScannedReceiptsList({
  items, busy, batchSummaryReady, onSaveDraft, onSaveAllDrafts, onOpenQuickAdd, onDismiss,
}: ScannedReceiptsListProps) {
  if (items.length === 0) return null;
  const currency = items[0]?.draft.currency ?? 'VND';
  const totalMinor = items.reduce((sum, x) => sum + x.draft.amountMinor, 0);

  return (
    <View className="gap-3">
      {items.length > 1 || batchSummaryReady ? (
        <View className="rounded-2xl border border-brand-200 bg-brand-50/70 p-4">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-bold uppercase text-brand-800">
              Scan Summary ({items.length} {items.length === 1 ? 'receipt' : 'receipts'})
            </Text>
            <Text className="text-sm font-bold text-expense">{formatMoney(totalMinor, currency)}</Text>
          </View>
          {items.length > 1 ? (
            <Pressable
              disabled={busy}
              onPress={onSaveAllDrafts}
              className="mt-2.5 flex-row items-center justify-center gap-1.5 rounded-xl bg-brand-700 py-2.5"
            >
              <Ionicons name="checkmark-done" size={16} color="#FFF" />
              <Text className="text-xs font-bold text-white">Save All as Drafts ({items.length})</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {items.map((item) => (
        <View key={item.id} className="rounded-2xl border border-brand-200 bg-white p-4">
          <View className="flex-row items-start justify-between gap-2">
            <View className="flex-1">
              <Text className="text-xs font-bold uppercase text-brand-700">
                Extracted ({item.source === 'pro_ai' ? 'Workers AI' : 'On-Device'} • {item.draft.confidence})
              </Text>
              <Text className="mt-1 text-base font-bold text-slate-900">
                {item.draft.merchant || 'Unknown Merchant'}
              </Text>
              <Text className="mt-0.5 text-sm font-semibold text-expense">
                {formatMoney(item.draft.amountMinor, item.draft.currency)} • {item.draft.occurredDate}
              </Text>
            </View>
            {item.photo ? <Image source={{ uri: item.photo.uri }} className="h-12 w-12 rounded-lg bg-slate-200" /> : null}
            <Pressable onPress={() => onDismiss(item.id)} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </Pressable>
          </View>
          <View className="mt-3 flex-row gap-2">
            <Pressable disabled={busy} onPress={() => onSaveDraft(item)} className="flex-1 items-center rounded-xl bg-brand-700 py-2.5">
              <Text className="text-xs font-semibold text-white">Save as Draft</Text>
            </Pressable>
            <Pressable disabled={busy} onPress={() => onOpenQuickAdd(item)} className="flex-1 items-center rounded-xl border border-slate-200 bg-slate-50 py-2.5">
              <Text className="text-xs font-semibold text-slate-800">Open Quick Add</Text>
            </Pressable>
          </View>
        </View>
      ))}
    </View>
  );
}
