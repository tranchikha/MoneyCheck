import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '@moneycheck/shared';
import { getDashboardSummary } from '../../db';
import { useEntitlement } from '../../hooks/useEntitlement';

export default function OverviewScreen() {
  const router = useRouter();
  const [hideBalances, setHideBalances] = useState(false);
  const { isPro, openPaywall } = useEntitlement();

  const summaryQuery = useQuery({
    queryKey: ['dashboardSummary'],
    queryFn: getDashboardSummary,
  });

  const summary = summaryQuery.data;

  const formattedBalance = summary
    ? hideBalances
      ? '••••••••'
      : formatMoney(summary.totalBalanceMinor, summary.reportingCurrency)
    : '—';

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={summaryQuery.isRefetching}
            onRefresh={() => void summaryQuery.refetch()}
            tintColor="#0F766E"
          />
        }
      >
        {/* Top Bar */}
        <View className="mb-4 flex-row items-center justify-between">
          <View>
            <Text className="text-xs font-medium uppercase tracking-wider text-slate-500">
              MoneyCheck
            </Text>
            <Text className="text-2xl font-bold text-slate-900">Overview</Text>
          </View>
          <Pressable
            onPress={() => openPaywall()}
            className={`flex-row items-center gap-1 rounded-full px-3 py-1.5 ${
              isPro ? 'bg-brand-100' : 'bg-amber-100'
            }`}
          >
            <Ionicons
              name={isPro ? 'checkmark-circle' : 'sparkles'}
              size={14}
              color={isPro ? '#0F766E' : '#D97706'}
            />
            <Text
              className={`text-xs font-semibold ${
                isPro ? 'text-brand-800' : 'text-amber-800'
              }`}
            >
              {isPro ? 'Pro Active' : 'Buy Pro'}
            </Text>
          </Pressable>
        </View>

        {/* Net Balance Hero Card */}
        <View className="rounded-3xl bg-brand-700 p-5 shadow-sm">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-medium text-brand-100">
              Total Net Balance
            </Text>
            <Pressable
              onPress={() => setHideBalances((prev) => !prev)}
              hitSlop={10}
              className="rounded-full bg-brand-800/70 p-2"
              accessibilityLabel={hideBalances ? 'Show balance' : 'Hide balance'}
            >
              <Ionicons
                name={hideBalances ? 'eye-off-outline' : 'eye-outline'}
                size={18}
                color="#CCFBF1"
              />
            </Pressable>
          </View>

          {summaryQuery.isLoading ? (
            <View className="my-4 items-start">
              <ActivityIndicator color="#FFFFFF" />
            </View>
          ) : (
            <Text className="mt-2 text-3xl font-bold tracking-tight text-white">
              {formattedBalance}
            </Text>
          )}

          <View className="mt-5 flex-row gap-3">
            <View className="flex-1 rounded-2xl bg-brand-800/60 px-3.5 py-2.5">
              <Text className="text-xs text-brand-200">Active Wallets</Text>
              <Text className="mt-0.5 text-base font-bold text-white">
                {summary?.walletCount ?? 0}
              </Text>
            </View>
            <View className="flex-1 rounded-2xl bg-brand-800/60 px-3.5 py-2.5">
              <Text className="text-xs text-brand-200">Transactions</Text>
              <Text className="mt-0.5 text-base font-bold text-white">
                {summary?.transactionCount ?? 0}
              </Text>
            </View>
          </View>
        </View>

        {/* Monthly Income vs Expense Placeholder (Phase 2) */}
        <View className="mt-4 flex-row gap-3">
          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
            <View className="flex-row items-center gap-1.5">
              <Ionicons name="arrow-down-circle" size={18} color="#16A34A" />
              <Text className="text-xs font-medium text-slate-500">This Month In</Text>
            </View>
            <Text className="mt-2 text-lg font-bold text-income">
              {summary
                ? hideBalances
                  ? '••••'
                  : formatMoney(0, summary.reportingCurrency)
                : '—'}
            </Text>
          </View>

          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
            <View className="flex-row items-center gap-1.5">
              <Ionicons name="arrow-up-circle" size={18} color="#DC2626" />
              <Text className="text-xs font-medium text-slate-500">This Month Out</Text>
            </View>
            <Text className="mt-2 text-lg font-bold text-expense">
              {summary
                ? hideBalances
                  ? '••••'
                  : formatMoney(0, summary.reportingCurrency)
                : '—'}
            </Text>
          </View>
        </View>

        {/* Quick Add Prompt */}
        <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-5">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-base font-semibold text-slate-900">
                Recent Transactions
              </Text>
              <Text className="mt-1 text-xs text-slate-500">
                Your local SQLite ledger is initialized and ready. Tap + to log your first entry.
              </Text>
            </View>
            <Pressable
              onPress={() => router.push('/add-transaction')}
              className="rounded-xl bg-brand-700 px-3.5 py-2.5 active:bg-brand-800"
            >
              <Text className="text-xs font-semibold text-white">Quick Add</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
