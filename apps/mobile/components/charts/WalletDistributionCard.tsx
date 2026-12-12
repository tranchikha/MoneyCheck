import React from 'react';
import { Text, View } from 'react-native';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';

export interface WalletDistributionItem {
  id: string;
  name: string;
  color: string;
  balanceMinor: number;
  pct: number;
}

interface Props {
  items: readonly WalletDistributionItem[];
  currency: CurrencyCode;
}

export function WalletDistributionCard({ items, currency }: Props) {
  return (
    <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
      <Text className="mb-3 text-sm font-bold text-slate-900">Wallet Distribution</Text>

      {items.length === 0 ? (
        <Text className="py-5 text-center text-xs text-slate-400">No active wallets found.</Text>
      ) : (
        <View className="gap-3">
          {items.map((w) => {
            const pct = Math.min(100, Math.max(0, w.pct));
            const color = w.color || '#2563EB';
            return (
              <View key={w.id}>
                <View className="flex-row items-center justify-between">
                  <View className="flex-1 flex-row items-center gap-2 pr-2">
                    <View className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
                    <Text className="text-xs font-semibold text-slate-800" numberOfLines={1}>
                      {w.name}
                    </Text>
                  </View>
                  <Text className="text-xs font-bold text-slate-900">
                    {formatMoney(w.balanceMinor, currency)}{' '}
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
