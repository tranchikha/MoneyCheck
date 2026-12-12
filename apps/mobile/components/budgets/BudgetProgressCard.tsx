import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';
import type { BudgetProgressItem } from '../../db';

interface Props {
  item: BudgetProgressItem;
  currency: CurrencyCode;
  onDelete: (id: string) => void;
}

const STATUS_STYLE = {
  exceeded: { bg: 'bg-rose-100', text: 'text-rose-700', bar: 'bg-rose-500', label: 'Exceeded' },
  warning: { bg: 'bg-amber-100', text: 'text-amber-800', bar: 'bg-amber-500', label: 'Warning' },
  on_track: { bg: 'bg-emerald-100', text: 'text-emerald-800', bar: 'bg-emerald-500', label: 'On track' },
} as const;

export function BudgetProgressCard({ item, currency, onDelete }: Props) {
  const fillPct = Math.min(100, Math.max(0, item.pctSpent));
  const pacePct = Math.min(100, Math.max(0, item.pctElapsed));
  const style = STATUS_STYLE[item.status];

  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-4">
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-2">
          <Text className="text-sm font-bold text-slate-900" numberOfLines={1}>
            {item.name}
          </Text>
          <Text className="mt-0.5 text-[11px] capitalize text-slate-500">
            {item.period} · {item.startDate} → {item.endDate}
          </Text>
        </View>
        <View className="flex-row items-center gap-2">
          <View className={`rounded-full px-2.5 py-0.5 ${style.bg}`}>
            <Text className={`text-[11px] font-semibold ${style.text}`}>{style.label}</Text>
          </View>
          <Pressable onPress={() => onDelete(item.id)} hitSlop={8} accessibilityLabel={`Delete ${item.name}`}>
            <Ionicons name="trash-outline" size={16} color="#94A3B8" />
          </Pressable>
        </View>
      </View>

      <View className="mt-3 flex-row items-baseline justify-between">
        <Text className="text-sm font-bold text-slate-900">
          {formatMoney(item.spentMinor, currency)}
        </Text>
        <Text className="text-xs text-slate-500">
          of {formatMoney(item.amountLimitMinor, currency)}
        </Text>
      </View>

      <View className="relative mt-2 h-2.5 justify-center rounded-full bg-slate-100">
        <View className={`h-2.5 rounded-full ${style.bar}`} style={{ width: `${fillPct}%` }} />
        <View className="absolute h-4 w-0.5 rounded-full bg-slate-800" style={{ left: `${pacePct}%` }} />
      </View>

      <View className="mt-2.5 flex-row items-center justify-between">
        <Text className="text-[11px] text-slate-500">
          {item.pctSpent}% used · Pace {pacePct}%
        </Text>
        <Text className="text-[11px] font-semibold text-brand-700">
          {formatMoney(item.dailyAllowanceMinor, currency)}/day
        </Text>
      </View>
    </View>
  );
}
