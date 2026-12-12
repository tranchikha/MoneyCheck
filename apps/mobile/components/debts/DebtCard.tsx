import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';
import type { DebtItem } from '../../db';

interface Props {
  debt: DebtItem;
  currency: CurrencyCode;
  onRepay: (debt: DebtItem) => void;
}

export function DebtCard({ debt, currency, onRepay }: Props) {
  const isLend = debt.type === 'lend';
  const settled = debt.remainingMinor <= 0 || debt.status === 'settled';
  const pct = Math.min(100, Math.max(0, Math.round(debt.pctPaid)));

  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-2">
          <View className="flex-row items-center gap-2">
            <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>{debt.personName}</Text>
            <View className={`rounded-full px-2 py-0.5 ${isLend ? 'bg-emerald-50' : 'bg-rose-50'}`}>
              <Text className={`text-[10px] font-semibold ${isLend ? 'text-emerald-700' : 'text-rose-700'}`}>
                {isLend ? 'Lend' : 'Borrow'}
              </Text>
            </View>
          </View>
          <Text className="mt-0.5 text-[11px] text-slate-500">
            {debt.dueDate ? `Due ${debt.dueDate}` : 'No due date'}
          </Text>
        </View>
        {settled ? (
          <View className="rounded-full bg-slate-100 px-2.5 py-1">
            <Text className="text-[11px] font-semibold text-slate-600">Settled</Text>
          </View>
        ) : (
          <Pressable onPress={() => onRepay(debt)} className="flex-row items-center gap-1 rounded-xl bg-brand-700 px-2.5 py-1.5">
            <Ionicons name="add" size={14} color="#FFFFFF" />
            <Text className="text-xs font-semibold text-white">Repay</Text>
          </Pressable>
        )}
      </View>

      <View className="mt-3 flex-row items-baseline justify-between">
        <Text className={`text-sm font-bold ${isLend ? 'text-emerald-700' : 'text-rose-700'}`}>
          {formatMoney(debt.remainingMinor, currency)} left
        </Text>
        <Text className="text-xs text-slate-500">of {formatMoney(debt.principalAmountMinor, currency)}</Text>
      </View>

      <View className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
        <View className={`h-2.5 rounded-full ${isLend ? 'bg-emerald-500' : 'bg-rose-500'}`} style={{ width: `${pct}%` }} />
      </View>
    </View>
  );
}
