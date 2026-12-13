import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';

interface CameraBatchBannerProps {
  secondsLeft: number;
  count: number;
  totalMinor: number;
  currency: CurrencyCode;
  busy: boolean;
  onScanNext: () => void;
  onFinish: () => void;
}

export function CameraBatchBanner({
  secondsLeft, count, totalMinor, currency, busy, onScanNext, onFinish,
}: CameraBatchBannerProps) {
  return (
    <View className="rounded-2xl border border-brand-300 bg-brand-50 p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-row items-center gap-1.5">
          <Ionicons name="camera" size={16} color="#0F766E" />
          <Text className="text-xs font-bold uppercase text-brand-800">
            Camera Batch • {count} {count === 1 ? 'receipt' : 'receipts'}
          </Text>
        </View>
        <View className="rounded-full bg-brand-700 px-2.5 py-0.5">
          <Text className="text-[11px] font-bold text-white">{secondsLeft}s</Text>
        </View>
      </View>
      <Text className="mt-1 text-xs text-brand-900">
        Running total: {formatMoney(totalMinor, currency)}. Tap Scan Next for another receipt, or wait {secondsLeft}s to finish & summarize.
      </Text>
      <View className="mt-3 flex-row gap-2">
        <Pressable disabled={busy} onPress={onScanNext} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-brand-700 py-2.5">
          <Ionicons name="camera-outline" size={15} color="#FFF" />
          <Text className="text-xs font-semibold text-white">Scan Next Receipt</Text>
        </Pressable>
        <Pressable disabled={busy} onPress={onFinish} className="items-center justify-center rounded-xl border border-brand-300 bg-white px-4 py-2.5">
          <Text className="text-xs font-semibold text-brand-800">Finish</Text>
        </Pressable>
      </View>
    </View>
  );
}
