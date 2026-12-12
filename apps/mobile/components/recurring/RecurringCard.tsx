import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';
import type { RecurringItem } from '../../db';

interface Props {
  item: RecurringItem;
  currency: CurrencyCode;
}

export function RecurringCard({ item, currency }: Props) {
  const isIncome = item.type === 'income';
  const freqLabel = item.interval > 1 ? `Every ${item.interval} ${item.frequency}` : item.frequency;

  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-2">
          <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>{item.title}</Text>
          <Text className="mt-0.5 text-[11px] capitalize text-slate-500">
            {freqLabel} · Next {item.nextRunDate}
          </Text>
        </View>
        <Text className={`text-sm font-bold ${isIncome ? 'text-emerald-600' : 'text-rose-600'}`}>
          {isIncome ? '+' : '-'}
          {formatMoney(item.amountMinor, currency)}
        </Text>
      </View>

      <View className="mt-2.5 flex-row items-center gap-2">
        <View className={`rounded-full px-2.5 py-0.5 ${isIncome ? 'bg-emerald-50' : 'bg-rose-50'}`}>
          <Text className={`text-[11px] font-semibold capitalize ${isIncome ? 'text-emerald-700' : 'text-rose-700'}`}>{item.type}</Text>
        </View>
        {item.isDue ? (
          <View className="rounded-full bg-amber-100 px-2.5 py-0.5">
            <Text className="text-[11px] font-semibold text-amber-800">Due</Text>
          </View>
        ) : null}
        {item.autoCreate ? (
          <View className="flex-row items-center gap-1 rounded-full bg-brand-50 px-2.5 py-0.5">
            <Ionicons name="flash-outline" size={11} color="#0F766E" />
            <Text className="text-[11px] font-semibold text-brand-700">Auto-post</Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}
