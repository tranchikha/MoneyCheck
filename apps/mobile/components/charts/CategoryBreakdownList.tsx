import React from 'react';
import { Text, View } from 'react-native';
import { formatMoney, type CategoryBreakdownItem, type CurrencyCode } from '@moneycheck/shared';

interface Props {
  items: readonly CategoryBreakdownItem[];
  currency: CurrencyCode;
}

export function CategoryBreakdownList({ items, currency }: Props) {
  return (
    <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
      <Text className="mb-3 text-sm font-bold text-slate-900">Spending by Category</Text>

      {items.length === 0 ? (
        <Text className="py-5 text-center text-xs text-slate-400">
          No expense transactions in this month.
        </Text>
      ) : (
        <View className="gap-3">
          {items.map((item) => {
            const pct = Math.min(100, Math.max(0, item.pct));
            const color = item.color || '#0F766E';
            return (
              <View key={item.categoryId}>
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 flex-row items-center gap-2 pr-2">
                    <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    <Text className="text-xs font-semibold text-slate-800" numberOfLines={1}>
                      {item.name}
                    </Text>
                  </View>
                  <Text className="text-xs font-bold text-slate-900">
                    {formatMoney(item.totalMinor, currency)}{' '}
                    <Text className="font-normal text-slate-500">({pct}%)</Text>
                  </Text>
                </View>
                <View className="mt-1.5 h-2 rounded-full bg-slate-100">
                  <View
                    className="h-2 rounded-full"
                    style={{ width: `${Math.max(2, pct)}%`, backgroundColor: color }}
                  />
                </View>
              </View>
            );
          })}
        </View>
      )}
    </View>
  );
}
