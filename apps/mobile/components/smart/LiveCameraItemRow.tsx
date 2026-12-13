import React from 'react';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '@moneycheck/shared';
import type { ScannedReceiptItem } from './ScannedReceiptsList';

export interface LiveScanEntry {
  id: string;
  uri: string;
  status: 'scanning' | 'done' | 'error';
  item?: ScannedReceiptItem;
}

export function LiveCameraItemRow({
  entry, index, onRemove,
}: {
  entry: LiveScanEntry; index: number; onRemove: (id: string) => void;
}) {
  return (
    <View className="flex-row items-center gap-3 rounded-xl border border-slate-200 bg-white p-2.5">
      <Image source={{ uri: entry.uri }} className="h-11 w-11 rounded-lg bg-slate-200" />
      <View className="flex-1">
        {entry.status === 'scanning' ? (
          <View className="flex-row items-center gap-2">
            <ActivityIndicator size="small" color="#0F766E" />
            <Text className="text-xs font-semibold text-slate-600">Scanning receipt #{index + 1}...</Text>
          </View>
        ) : entry.status === 'done' && entry.item ? (
          <>
            <Text className="text-xs font-bold text-slate-900" numberOfLines={1}>
              {entry.item.draft.merchant || `Receipt #${index + 1}`}
            </Text>
            <Text className="text-xs font-semibold text-expense">
              {formatMoney(entry.item.draft.amountMinor, entry.item.draft.currency)} • {entry.item.draft.occurredDate}
            </Text>
          </>
        ) : (
          <Text className="text-xs font-semibold text-rose-600">Receipt #{index + 1} — Could not read total</Text>
        )}
      </View>
      {entry.status === 'done' ? <Ionicons name="checkmark-circle" size={18} color="#0F766E" /> : null}
      <Pressable onPress={() => onRemove(entry.id)} hitSlop={8}>
        <Ionicons name="close-circle" size={18} color="#94A3B8" />
      </Pressable>
    </View>
  );
}
