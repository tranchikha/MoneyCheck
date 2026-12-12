import React from 'react';
import { Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';
import type { BudgetAlertItem } from '../../services/budgetAlerts';

interface Props {
  alerts: readonly BudgetAlertItem[];
  currency: CurrencyCode;
}

export function BudgetAlertBanner({ alerts, currency }: Props) {
  if (alerts.length === 0) return null;

  return (
    <View className="mb-3 gap-2">
      {alerts.map((alert) => {
        const exceeded = alert.severity === 'exceeded';
        return (
          <View
            key={alert.budgetId}
            className={`flex-row items-center justify-between rounded-2xl border px-3.5 py-2.5 ${
              exceeded ? 'border-rose-200 bg-rose-50' : 'border-amber-200 bg-amber-50'
            }`}
          >
            <View className="flex-1 flex-row items-center gap-2 pr-2">
              <Ionicons
                name={exceeded ? 'alert-circle' : 'warning'}
                size={18}
                color={exceeded ? '#E11D48' : '#D97706'}
              />
              <View className="flex-1">
                <Text
                  className={`text-xs font-bold ${exceeded ? 'text-rose-900' : 'text-amber-900'}`}
                  numberOfLines={1}
                >
                  {alert.budgetName} · {exceeded ? 'Exceeded' : 'Near limit'}
                </Text>
                <Text className={`text-[11px] ${exceeded ? 'text-rose-700' : 'text-amber-700'}`}>
                  {formatMoney(alert.spentMinor, currency)} /{' '}
                  {formatMoney(alert.amountLimitMinor, currency)}
                </Text>
              </View>
            </View>
            <View className={`rounded-full px-2.5 py-1 ${exceeded ? 'bg-rose-600' : 'bg-amber-500'}`}>
              <Text className="text-[11px] font-bold text-white">{alert.pctSpent}%</Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
