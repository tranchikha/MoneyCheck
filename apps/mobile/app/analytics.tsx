import React from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';
import { getAnalyticsSnapshot } from '../db';
import { MonthlyBarChart } from '../components/charts/MonthlyBarChart';
import { CategoryBreakdownList } from '../components/charts/CategoryBreakdownList';
import { WalletDistributionCard } from '../components/charts/WalletDistributionCard';
import { useI18n } from '../hooks/useI18n';

export default function AnalyticsScreen() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const q = useQuery({ queryKey: ['analytics'], queryFn: () => getAnalyticsSnapshot() });
  const snap = q.data;
  const currency: CurrencyCode = snap?.reportingCurrency ?? 'VND';
  const income = snap?.monthIncomeMinor ?? 0;
  const expense = snap?.monthExpenseMinor ?? 0;
  const net = income - expense;

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center gap-2.5 border-b border-slate-200 bg-white px-4 py-3">
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </Pressable>
        <View>
          <Text className="text-lg font-bold text-slate-900">{t('analytics.title')}</Text>
          <Text className="text-xs text-slate-500">{t('analytics.subtitle')}</Text>
        </View>
      </View>

      {q.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0F766E" />
        </View>
      ) : (
        <ScrollView
          contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
          refreshControl={<RefreshControl refreshing={q.isRefetching} onRefresh={() => void q.refetch()} tintColor="#0F766E" />}
        >
          <View className="mb-4 flex-row gap-2.5">
            <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-3">
              <Text className="text-[11px] text-slate-500">{t('dashboard.income')}</Text>
              <Text className="mt-1 text-sm font-bold text-emerald-600" numberOfLines={1}>
                {formatMoney(income, currency, locale)}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-3">
              <Text className="text-[11px] text-slate-500">{t('dashboard.expense')}</Text>
              <Text className="mt-1 text-sm font-bold text-rose-600" numberOfLines={1}>
                {formatMoney(expense, currency, locale)}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-3">
              <Text className="text-[11px] text-slate-500">{t('analytics.net')}</Text>
              <Text className={`mt-1 text-sm font-bold ${net < 0 ? 'text-rose-600' : 'text-slate-900'}`} numberOfLines={1}>
                {formatMoney(net, currency, locale)}
              </Text>
            </View>
          </View>

          <MonthlyBarChart data={snap?.monthlyCashflow ?? []} currency={currency} />
          <CategoryBreakdownList items={snap?.categoryBreakdown ?? []} currency={currency} />
          <WalletDistributionCard items={snap?.walletDistribution ?? []} currency={currency} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}
