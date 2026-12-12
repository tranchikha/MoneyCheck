import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';
import type { GoalItem } from '../../db';

interface Props {
  goal: GoalItem;
  currency: CurrencyCode;
  onDeposit: (goal: GoalItem) => void;
}

export function GoalCard({ goal, currency, onDeposit }: Props) {
  const pct = Math.min(100, Math.max(0, Math.round(goal.pctComplete)));
  const done = pct >= 100 || goal.status === 'completed';

  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-2">
          <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>{goal.name}</Text>
          <Text className="mt-0.5 text-[11px] text-slate-500">
            {goal.targetDate ? `Target ${goal.targetDate}` : 'No target date'}
            {goal.monthlyNeededMinor && !done ? ` · ${formatMoney(goal.monthlyNeededMinor, currency)}/mo` : ''}
          </Text>
        </View>
        {done ? (
          <View className="rounded-full bg-emerald-100 px-2.5 py-1">
            <Text className="text-[11px] font-semibold text-emerald-800">Completed</Text>
          </View>
        ) : (
          <Pressable onPress={() => onDeposit(goal)} className="flex-row items-center gap-1 rounded-xl bg-brand-700 px-2.5 py-1.5">
            <Ionicons name="add" size={14} color="#FFFFFF" />
            <Text className="text-xs font-semibold text-white">Deposit</Text>
          </Pressable>
        )}
      </View>

      <View className="mt-3 flex-row items-baseline justify-between">
        <Text className="text-sm font-bold text-slate-900">{formatMoney(goal.savedMinor, currency)}</Text>
        <Text className="text-xs text-slate-500">of {formatMoney(goal.targetAmountMinor, currency)}</Text>
      </View>

      <View className="mt-2 h-2.5 overflow-hidden rounded-full bg-slate-100">
        <View className={`h-2.5 rounded-full ${done ? 'bg-emerald-500' : 'bg-brand-600'}`} style={{ width: `${pct}%` }} />
      </View>

      <Text className="mt-2 text-right text-[11px] font-semibold text-slate-500">{pct}% reached</Text>
    </View>
  );
}
