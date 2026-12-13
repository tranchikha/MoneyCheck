import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Text,
  Vibration,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';
import {
  applyQuickTemplate,
  getDashboardSummary,
  listCategories,
  listQuickTemplates,
  listWallets,
} from '../../db';
import { useEntitlement } from '../../hooks/useEntitlement';
import { useI18n } from '../../hooks/useI18n';
import { resolveIoniconName } from '../../components/iconMap';
import { ProTrialModal } from '../../components/ProTrialModal';

export default function OverviewScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [hideBalances, setHideBalances] = useState(false);
  const [applyingTemplateId, setApplyingTemplateId] = useState<string | null>(null);
  const { isPro, openPaywall } = useEntitlement();
  const { t, locale } = useI18n();

  const summaryQuery = useQuery({
    queryKey: ['dashboard'],
    queryFn: getDashboardSummary,
  });

  const templatesQuery = useQuery({
    queryKey: ['quickTemplates'],
    queryFn: listQuickTemplates,
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => listCategories(),
  });

  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: () => listWallets(false),
  });

  const summary = summaryQuery.data;
  const templates = templatesQuery.data ?? [];
  const reportingCurrency: CurrencyCode = summary?.reportingCurrency ?? 'VND';

  const categoryMap = useMemo(() => {
    const map = new Map<string, { name: string; icon: string; color: string }>();
    for (const cat of categoriesQuery.data ?? []) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categoriesQuery.data]);

  const walletMap = useMemo(() => {
    const map = new Map<string, { name: string; currency: CurrencyCode }>();
    for (const w of walletsQuery.data ?? []) {
      map.set(w.id, { name: w.name, currency: w.currency as CurrencyCode });
    }
    return map;
  }, [walletsQuery.data]);

  const handleRefresh = () => {
    void Promise.all([
      summaryQuery.refetch(),
      templatesQuery.refetch(),
      walletsQuery.refetch(),
      categoriesQuery.refetch(),
    ]);
  };

  const handleApplyTemplate = async (templateId: string) => {
    if (applyingTemplateId) return;
    setApplyingTemplateId(templateId);
    try {
      if (Platform.OS !== 'web') {
        Vibration.vibrate(10);
      }
      await applyQuickTemplate(templateId);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['wallets'] }),
      ]);
    } catch (err) {
      Alert.alert(
        'Quick Template Error',
        err instanceof Error ? err.message : 'Could not apply quick template.',
      );
    } finally {
      setApplyingTemplateId(null);
    }
  };

  const maskOrFormat = (amountMinor: number, currency: CurrencyCode = reportingCurrency) =>
    hideBalances ? '••••••' : formatMoney(amountMinor, currency, locale);

  const recentTransactions = summary?.recentTransactions ?? [];

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={
          <RefreshControl
            refreshing={summaryQuery.isRefetching}
            onRefresh={handleRefresh}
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
            <Text className="text-2xl font-bold text-slate-900">{t('tabs.home')}</Text>
          </View>
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => router.push('/wallets')}
              className="h-9 w-9 items-center justify-center rounded-full border border-slate-200 bg-white active:bg-slate-100"
              accessibilityLabel="Manage wallets"
            >
              <Ionicons name="wallet-outline" size={18} color="#0F766E" />
            </Pressable>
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
                {isPro ? t('dashboard.proActive') : t('dashboard.buyPro')}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Net Balance Hero Card */}
        <View className="rounded-3xl bg-brand-700 p-5 shadow-sm">
          <View className="flex-row items-center justify-between">
            <Text className="text-sm font-medium text-brand-100">
              {t('dashboard.netWorth')}
            </Text>
            <Pressable
              onPress={() => setHideBalances((prev) => !prev)}
              hitSlop={10}
              className="rounded-full bg-brand-800/70 p-2"
              accessibilityLabel={hideBalances ? t('dashboard.showBalances') : t('dashboard.hideBalances')}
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
              {summary
                ? hideBalances
                  ? '••••••••'
                  : formatMoney(summary.totalBalanceMinor, reportingCurrency, locale)
                : '—'}
            </Text>
          )}

          <View className="mt-5 flex-row gap-3">
            <Pressable
              onPress={() => router.push('/wallets')}
              className="flex-1 rounded-2xl bg-brand-800/60 px-3.5 py-2.5 active:bg-brand-800"
            >
              <Text className="text-xs text-brand-200">{t('dashboard.activeWallets')}</Text>
              <Text className="mt-0.5 text-base font-bold text-white">
                {summary?.walletCount ?? 0}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => router.push('/(tabs)/transactions')}
              className="flex-1 rounded-2xl bg-brand-800/60 px-3.5 py-2.5 active:bg-brand-800"
            >
              <Text className="text-xs text-brand-200">{t('dashboard.transactionsCount')}</Text>
              <Text className="mt-0.5 text-base font-bold text-white">
                {summary?.transactionCount ?? 0}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* This Month Income vs Expense */}
        <View className="mt-4 flex-row gap-3">
          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
            <View className="flex-row items-center gap-1.5">
              <Ionicons name="arrow-down-circle" size={18} color="#16A34A" />
              <Text className="text-xs font-medium text-slate-500">{t('dashboard.thisMonthIn')}</Text>
            </View>
            <Text
              className="mt-2 text-lg font-bold text-income"
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {summary ? maskOrFormat(summary.monthIncomeMinor) : '—'}
            </Text>
          </View>

          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-4">
            <View className="flex-row items-center gap-1.5">
              <Ionicons name="arrow-up-circle" size={18} color="#DC2626" />
              <Text className="text-xs font-medium text-slate-500">{t('dashboard.thisMonthOut')}</Text>
            </View>
            <Text
              className="mt-2 text-lg font-bold text-expense"
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {summary ? maskOrFormat(summary.monthExpenseMinor) : '—'}
            </Text>
          </View>
        </View>

        {/* Safe to Spend Today Highlight Card */}
        <View className="mt-3 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <View className="flex-row items-center gap-1.5">
                <Ionicons name="shield-checkmark" size={16} color="#059669" />
                <Text className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                  {t('dashboard.safeToSpend')}
                </Text>
              </View>
              <Text className="mt-1.5 text-2xl font-bold text-emerald-950">
                {summary ? maskOrFormat(summary.safeToSpendTodayMinor) : '—'}
              </Text>
              <Text className="mt-0.5 text-xs text-emerald-700">
                {t('dashboard.safeToSpendHint')}
              </Text>
            </View>
            <View className="h-11 w-11 items-center justify-center rounded-2xl bg-emerald-100">
              <Ionicons name="sparkles-outline" size={22} color="#059669" />
            </View>
          </View>
        </View>

        {/* Quick Templates 1-Tap Row */}
        {templates.length > 0 ? (
          <View className="mt-5">
            <View className="mb-2.5 flex-row items-center justify-between">
              <Text className="text-sm font-bold text-slate-900">{t('dashboard.quickTemplates')}</Text>
              <Text className="text-xs text-slate-500">{t('dashboard.tapToLog')}</Text>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              <View className="flex-row gap-2.5">
                {templates.map((tpl) => {
                  const cat = tpl.categoryId ? categoryMap.get(tpl.categoryId) : undefined;
                  const accentColor = tpl.categoryColor ?? cat?.color ?? '#0F766E';
                  const isBusy = applyingTemplateId === tpl.id;
                  const tplCurrency = (tpl.currency ?? reportingCurrency) as CurrencyCode;

                  return (
                    <Pressable
                      key={tpl.id}
                      onPress={() => void handleApplyTemplate(tpl.id)}
                      disabled={Boolean(applyingTemplateId)}
                      className="w-36 rounded-2xl border border-slate-200 bg-white p-3 active:bg-slate-50"
                    >
                      <View className="flex-row items-center justify-between">
                        <View
                          className="h-8 w-8 items-center justify-center rounded-xl"
                          style={{ backgroundColor: `${accentColor}20` }}
                        >
                          {isBusy ? (
                            <ActivityIndicator size="small" color={accentColor} />
                          ) : (
                            <Ionicons
                              name={resolveIoniconName(tpl.categoryIcon ?? cat?.icon)}
                              size={16}
                              color={accentColor}
                            />
                          )}
                        </View>
                        <Ionicons name="flash" size={14} color="#F59E0B" />
                      </View>
                      <Text
                        className="mt-2 text-xs font-semibold text-slate-900"
                        numberOfLines={1}
                      >
                        {tpl.label}
                      </Text>
                      <Text
                        className={`mt-0.5 text-xs font-bold ${
                          tpl.type === 'income' ? 'text-income' : 'text-expense'
                        }`}
                        numberOfLines={1}
                      >
                        {tpl.type === 'income' ? '+' : '-'}
                        {maskOrFormat(tpl.amountMinor, tplCurrency)}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </View>
        ) : null}

        {/* Recent Transactions */}
        <View className="mt-5 rounded-2xl border border-slate-200 bg-white">
          <View className="flex-row items-center justify-between border-b border-slate-100 px-4 py-3.5">
            <Text className="text-base font-bold text-slate-900">
              {t('dashboard.recentTransactions')}
            </Text>
            <Pressable
              onPress={() => router.push('/(tabs)/transactions')}
              hitSlop={8}
              className="flex-row items-center gap-0.5"
            >
              <Text className="text-xs font-semibold text-brand-700">{t('dashboard.seeAll')}</Text>
              <Ionicons name="chevron-forward" size={14} color="#0F766E" />
            </Pressable>
          </View>

          {recentTransactions.length === 0 ? (
            <View className="items-center px-5 py-7">
              <View className="h-12 w-12 items-center justify-center rounded-full bg-brand-50">
                <Ionicons name="receipt-outline" size={24} color="#0F766E" />
              </View>
              <Text className="mt-3 text-sm font-semibold text-slate-900">
                {t('dashboard.noTransactions')}
              </Text>
              <Text className="mt-1 text-center text-xs text-slate-500">
                Tap + below or use Quick Add to record your first entry.
              </Text>
              <Pressable
                onPress={() => router.push('/add-transaction')}
                className="mt-4 rounded-xl bg-brand-700 px-4 py-2.5 active:bg-brand-800"
              >
                <Text className="text-xs font-semibold text-white">{t('dashboard.quickAdd')}</Text>
              </Pressable>
            </View>
          ) : (
            recentTransactions.map((tx, idx) => {
              const cat = tx.categoryId ? categoryMap.get(tx.categoryId) : undefined;
              const wallet = walletMap.get(tx.walletId);
              const txCurrency = (tx.currency ?? reportingCurrency) as CurrencyCode;
              const isIncome = tx.type === 'income';
              const isExpense = tx.type === 'expense';
              const isTransfer = tx.type === 'transfer';

              const iconColor = isTransfer
                ? '#0F766E'
                : tx.type === 'adjustment'
                  ? '#475569'
                  : cat?.color ?? (isIncome ? '#16A34A' : '#DC2626');
              const iconName = isTransfer
                ? 'swap-horizontal-outline'
                : tx.type === 'adjustment'
                  ? 'options-outline'
                  : resolveIoniconName(cat?.icon);

              const title =
                tx.note?.trim() ||
                cat?.name ||
                (isTransfer ? 'Transfer' : tx.type === 'adjustment' ? 'Balance Adjustment' : 'Transaction');

              const sign = isIncome ? '+' : isExpense ? '-' : tx.type === 'adjustment' && tx.amountMinor >= 0 ? '+' : '';
              const amountColor = isIncome
                ? 'text-income'
                : isExpense
                  ? 'text-expense'
                  : 'text-slate-700';

              return (
                <View key={tx.id}>
                  {idx > 0 ? <View className="mx-4 h-px bg-slate-100" /> : null}
                  <Pressable
                    onPress={() =>
                      router.push({ pathname: '/add-transaction', params: { id: tx.id } })
                    }
                    className="flex-row items-center gap-3 px-4 py-3 active:bg-slate-50"
                  >
                    <View
                      className="h-10 w-10 items-center justify-center rounded-xl"
                      style={{ backgroundColor: `${iconColor}18` }}
                    >
                      <Ionicons name={iconName} size={18} color={iconColor} />
                    </View>

                    <View className="flex-1 pr-2">
                      <Text className="text-sm font-semibold text-slate-900" numberOfLines={1}>
                        {title}
                      </Text>
                      <Text className="mt-0.5 text-xs text-slate-500" numberOfLines={1}>
                        {wallet?.name ?? 'Wallet'} • {tx.occurredDate}
                      </Text>
                    </View>

                    <Text className={`text-sm font-bold ${amountColor}`}>
                      {hideBalances
                        ? '••••'
                        : `${sign}${formatMoney(Math.abs(tx.amountMinor), txCurrency, locale)}`}
                    </Text>
                  </Pressable>
                </View>
              );
            })
          )}
        </View>
      </ScrollView>
      <ProTrialModal />
    </SafeAreaView>
  );
}
