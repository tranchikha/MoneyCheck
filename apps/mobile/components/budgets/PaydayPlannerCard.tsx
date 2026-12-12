import React, { useMemo, useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { computePaydayAllocation, formatMoney, toMinorUnits, type CurrencyCode } from '@moneycheck/shared';

interface Props {
  activeBudgetsTotalMinor: number;
  currency: CurrencyCode;
}

function parseToMinor(raw: string, currency: CurrencyCode): number {
  const n = Number(raw.replace(/[^0-9.]/g, ''));
  return Number.isFinite(n) && n > 0 ? toMinorUnits(n, currency) : 0;
}

export function PaydayPlannerCard({ activeBudgetsTotalMinor, currency }: Props) {
  const [income, setIncome] = useState('');
  const [savings, setSavings] = useState('');

  const result = useMemo(
    () =>
      computePaydayAllocation({
        monthlyIncomeMinor: parseToMinor(income, currency),
        savingsMinor: parseToMinor(savings, currency),
        allocations: [{ categoryId: 'active_budgets', plannedMinor: activeBudgetsTotalMinor }],
      }),
    [income, savings, activeBudgetsTotalMinor, currency],
  );

  return (
    <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
      <View className="flex-row items-center gap-2">
        <Ionicons name="calculator-outline" size={18} color="#0F766E" />
        <Text className="text-sm font-bold text-slate-900">Payday Planner · How will I spend?</Text>
      </View>

      <View className="mt-3 flex-row gap-2.5">
        <View className="flex-1">
          <Text className="mb-1 text-[11px] font-medium text-slate-500">Monthly Income ({currency})</Text>
          <TextInput
            value={income}
            onChangeText={setIncome}
            keyboardType="numeric"
            placeholder="0"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900"
          />
        </View>
        <View className="flex-1">
          <Text className="mb-1 text-[11px] font-medium text-slate-500">Savings Target ({currency})</Text>
          <TextInput
            value={savings}
            onChangeText={setSavings}
            keyboardType="numeric"
            placeholder="0"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold text-slate-900"
          />
        </View>
      </View>

      <View className="mt-3 flex-row items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5">
        <View>
          <Text className="text-[11px] text-slate-500">Unallocated</Text>
          <Text className={`text-sm font-bold ${result.unallocatedMinor < 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
            {formatMoney(result.unallocatedMinor, currency)}
          </Text>
        </View>
        <View className="items-end">
          <Text className="text-[11px] text-slate-500">Budgets: {formatMoney(activeBudgetsTotalMinor, currency)}</Text>
          <Text className="text-xs font-bold text-brand-700">Savings rate: {result.savingsRatePct}%</Text>
        </View>
      </View>
    </View>
  );
}
