import React from 'react';
import { Text, View } from 'react-native';
import { formatMoney, type CurrencyCode, type MonthlyCashflowPoint } from '@moneycheck/shared';

interface Props {
  data: readonly MonthlyCashflowPoint[];
  currency: CurrencyCode;
}

const MAX_BAR_H = 100;

export function MonthlyBarChart({ data, currency }: Props) {
  const maxMinor = Math.max(
    1,
    ...data.flatMap((d) => [Math.max(0, d.incomeMinor), Math.max(0, d.expenseMinor)]),
  );

  return (
    <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
      <View className="mb-3 flex-row items-center justify-between">
        <Text className="text-sm font-bold text-slate-900">Monthly Cashflow</Text>
        <View className="flex-row items-center gap-3">
          <View className="flex-row items-center gap-1">
            <View className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
            <Text className="text-[11px] text-slate-500">Income</Text>
          </View>
          <View className="flex-row items-center gap-1">
            <View className="h-2.5 w-2.5 rounded-full bg-rose-500" />
            <Text className="text-[11px] text-slate-500">Expense</Text>
          </View>
        </View>
      </View>

      {data.length === 0 ? (
        <Text className="py-6 text-center text-xs text-slate-400">No cashflow history yet.</Text>
      ) : (
        <View className="flex-row items-end justify-between pt-2">
          {data.map((pt) => {
            const incH = pt.incomeMinor > 0 ? Math.max(4, Math.round((pt.incomeMinor / maxMinor) * MAX_BAR_H)) : 2;
            const expH = pt.expenseMinor > 0 ? Math.max(4, Math.round((pt.expenseMinor / maxMinor) * MAX_BAR_H)) : 2;
            return (
              <View key={pt.yearMonth} className="flex-1 items-center">
                <View className="flex-row items-end gap-1" style={{ height: MAX_BAR_H }}>
                  <View className="w-3 rounded-t-md bg-emerald-500" style={{ height: incH }} />
                  <View className="w-3 rounded-t-md bg-rose-500" style={{ height: expH }} />
                </View>
                <Text className="mt-1.5 text-[11px] font-medium text-slate-500">{pt.label}</Text>
              </View>
            );
          })}
        </View>
      )}
      {data.length > 0 ? (
        <Text className="mt-2 text-right text-[10px] text-slate-400">
          Peak: {formatMoney(maxMinor, currency)}
        </Text>
      ) : null}
    </View>
  );
}
