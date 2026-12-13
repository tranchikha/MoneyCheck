import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  SectionList,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import {
  formatMoney,
  groupTransactionsByCivilDate,
  toCivilDate,
  type CivilDate,
  type CurrencyCode,
} from '@moneycheck/shared';
import {
  listCategories,
  listTransactions,
  listWallets,
  restoreTransaction,
  softDeleteTransaction,
} from '../../db';
import { UndoToast } from '../../components/UndoToast';
import { resolveIoniconName } from '../../components/iconMap';
import { useI18n } from '../../hooks/useI18n';

type TypeFilter = 'all' | 'expense' | 'income' | 'transfer';

function getYesterdayCivilDate(): CivilDate {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toCivilDate(d);
}

function formatDateHeaderLabel(
  date: CivilDate,
  today: CivilDate,
  yesterday: CivilDate,
  todayLabel: string,
  yesterdayLabel: string,
): string {
  if (date === today) return `${todayLabel} • ${date}`;
  if (date === yesterday) return `${yesterdayLabel} • ${date}`;
  return date;
}

export default function TransactionsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();

  const [search, setSearch] = useState<string>('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [walletFilter, setWalletFilter] = useState<string>('all');
  const [deletedTxId, setDeletedTxId] = useState<string | null>(null);
  const [toastVisible, setToastVisible] = useState<boolean>(false);

  const todayDate = useMemo(() => toCivilDate(new Date()), []);
  const yesterdayDate = useMemo(() => getYesterdayCivilDate(), []);

  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: () => listWallets(false),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories'],
    queryFn: () => listCategories(),
  });

  const transactionsQuery = useQuery({
    queryKey: ['transactions', { search: search.trim(), typeFilter, walletFilter }],
    queryFn: () =>
      listTransactions({
        search: search.trim() || undefined,
        type: typeFilter === 'all' ? undefined : typeFilter,
        walletId: walletFilter === 'all' ? undefined : walletFilter,
      }),
  });

  const wallets = walletsQuery.data ?? [];
  const transactions = transactionsQuery.data ?? [];

  const categoryMap = useMemo(() => {
    const map = new Map<string, { name: string; icon: string; color: string }>();
    for (const cat of categoriesQuery.data ?? []) {
      map.set(cat.id, cat);
    }
    return map;
  }, [categoriesQuery.data]);

  const walletMap = useMemo(() => {
    const map = new Map<string, { name: string; currency: CurrencyCode }>();
    for (const w of wallets) {
      map.set(w.id, { name: w.name, currency: w.currency as CurrencyCode });
    }
    return map;
  }, [wallets]);

  const primaryCurrency: CurrencyCode = useMemo(() => {
    if (walletFilter !== 'all') {
      const selected = walletMap.get(walletFilter);
      if (selected) return selected.currency;
    }
    return (wallets[0]?.currency as CurrencyCode | undefined) ?? 'VND';
  }, [walletFilter, walletMap, wallets]);

  const sections = useMemo(() => {
    const grouped = groupTransactionsByCivilDate(transactions);
    return grouped.map((group) => ({
      date: group.date,
      dailyIncomeMinor: group.dailyIncomeMinor,
      dailyExpenseMinor: group.dailyExpenseMinor,
      dailyNetMinor: group.dailyNetMinor,
      data: group.items,
    }));
  }, [transactions]);

  const invalidateLedgerQueries = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      queryClient.invalidateQueries({ queryKey: ['wallets'] }),
    ]);
  }, [queryClient]);

  const handleDelete = async (txId: string) => {
    try {
      await softDeleteTransaction(txId);
      setDeletedTxId(txId);
      setToastVisible(true);
      await invalidateLedgerQueries();
    } catch (err) {
      Alert.alert(
        'Delete Failed',
        err instanceof Error ? err.message : 'Could not delete transaction.',
      );
    }
  };

  const handleUndo = useCallback(async () => {
    if (!deletedTxId) return;
    const idToRestore = deletedTxId;
    setToastVisible(false);
    setDeletedTxId(null);
    try {
      await restoreTransaction(idToRestore);
      await invalidateLedgerQueries();
    } catch (err) {
      Alert.alert(
        'Undo Failed',
        err instanceof Error ? err.message : 'Could not restore transaction.',
      );
    }
  }, [deletedTxId, invalidateLedgerQueries]);

  const handleDismissToast = useCallback(() => {
    setToastVisible(false);
    setDeletedTxId(null);
  }, []);

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      {/* Header + Search + Filter Bar */}
      <View className="border-b border-slate-200 bg-white px-4 pb-3 pt-3.5">
        <View className="flex-row items-center justify-between">
          <Text className="text-xl font-bold text-slate-900">{t('tabs.transactions')}</Text>
          <Pressable
            onPress={() => router.push('/add-transaction')}
            className="flex-row items-center gap-1 rounded-full bg-brand-700 px-3 py-1.5 active:bg-brand-800"
          >
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text className="text-xs font-semibold text-white">{t('tabs.add')}</Text>
          </Pressable>
        </View>

        {/* Search Input */}
        <View className="mt-3 flex-row items-center rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
          <Ionicons name="search-outline" size={18} color="#64748B" />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={t('transactions.searchPlaceholder')}
            placeholderTextColor="#94A3B8"
            className="ml-2 flex-1 text-sm text-slate-900"
            returnKeyType="search"
          />
          {search.length > 0 ? (
            <Pressable onPress={() => setSearch('')} hitSlop={8}>
              <Ionicons name="close-circle" size={18} color="#94A3B8" />
            </Pressable>
          ) : null}
        </View>

        {/* Type Filter Chips */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          className="mt-2.5"
        >
          <View className="flex-row gap-2">
            {(
              [
                { key: 'all', label: t('transactions.all') },
                { key: 'expense', label: t('transactions.expense') },
                { key: 'income', label: t('transactions.income') },
                { key: 'transfer', label: t('transactions.transfer') },
              ] as const
            ).map((chip) => {
              const active = typeFilter === chip.key;
              return (
                <Pressable
                  key={chip.key}
                  onPress={() => setTypeFilter(chip.key)}
                  className={`rounded-full px-3.5 py-1.5 ${
                    active ? 'bg-brand-700' : 'bg-slate-100'
                  }`}
                >
                  <Text
                    className={`text-xs font-semibold ${
                      active ? 'text-white' : 'text-slate-600'
                    }`}
                  >
                    {chip.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </ScrollView>

        {/* Wallet Filter Chips */}
        {wallets.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            className="mt-2"
          >
            <View className="flex-row gap-2">
              <Pressable
                onPress={() => setWalletFilter('all')}
                className={`rounded-full border px-3 py-1 ${
                  walletFilter === 'all'
                    ? 'border-brand-600 bg-brand-50'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <Text
                  className={`text-xs font-medium ${
                    walletFilter === 'all' ? 'text-brand-800' : 'text-slate-600'
                  }`}
                >
                  {t('transactions.allWallets')}
                </Text>
              </Pressable>

              {wallets.map((w) => {
                const active = walletFilter === w.id;
                return (
                  <Pressable
                    key={w.id}
                    onPress={() => setWalletFilter(w.id)}
                    className={`rounded-full border px-3 py-1 ${
                      active
                        ? 'border-brand-600 bg-brand-50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <Text
                      className={`text-xs font-medium ${
                        active ? 'text-brand-800' : 'text-slate-600'
                      }`}
                    >
                      {w.name}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>
        ) : null}
      </View>

      {/* Daily Grouped SectionList */}
      {transactionsQuery.isLoading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="large" color="#0F766E" />
          <Text className="mt-2 text-xs text-slate-500">{t('common.loading')}</Text>
        </View>
      ) : sections.length === 0 ? (
        <View className="flex-1 items-center justify-center px-8">
          <View className="h-16 w-16 items-center justify-center rounded-full bg-brand-50">
            <Ionicons name="receipt-outline" size={30} color="#0F766E" />
          </View>
          <Text className="mt-4 text-lg font-semibold text-slate-900">
            {search.trim() || typeFilter !== 'all' || walletFilter !== 'all'
              ? 'No matching transactions'
              : 'No transactions yet'}
          </Text>
          <Text className="mt-1.5 text-center text-sm text-slate-500">
            {search.trim() || typeFilter !== 'all' || walletFilter !== 'all'
              ? 'Try clearing your search or switching filters.'
              : 'Tap Add Transaction to start building your daily ledger.'}
          </Text>

          <Pressable
            onPress={() => router.push('/add-transaction')}
            className="mt-6 flex-row items-center gap-2 rounded-2xl bg-brand-700 px-5 py-3 active:bg-brand-800"
          >
            <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
            <Text className="text-sm font-semibold text-white">Add Transaction</Text>
          </Pressable>
        </View>
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{ padding: 14, paddingBottom: 88 }}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl
              refreshing={transactionsQuery.isRefetching}
              onRefresh={() => void transactionsQuery.refetch()}
              tintColor="#0F766E"
            />
          }
          renderSectionHeader={({ section }) => {
            const netSign = section.dailyNetMinor > 0 ? '+' : '';
            const netColor =
              section.dailyNetMinor > 0
                ? 'text-income'
                : section.dailyNetMinor < 0
                  ? 'text-expense'
                  : 'text-slate-500';
            return (
              <View className="mb-2 mt-3 flex-row items-center justify-between px-1">
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  {formatDateHeaderLabel(
                    section.date,
                    todayDate,
                    yesterdayDate,
                    t('transactions.today'),
                    t('transactions.yesterday'),
                  )}
                </Text>
                <Text className={`text-xs font-bold ${netColor}`}>
                  {netSign}
                  {formatMoney(section.dailyNetMinor, primaryCurrency, locale)}
                </Text>
              </View>
            );
          }}
          renderItem={({ item }) => {
            const cat = item.categoryId ? categoryMap.get(item.categoryId) : undefined;
            const srcWallet = walletMap.get(item.walletId);
            const destWallet = item.toWalletId ? walletMap.get(item.toWalletId) : undefined;
            const txCurrency = (item.currency ?? primaryCurrency) as CurrencyCode;

            const isIncome = item.type === 'income';
            const isExpense = item.type === 'expense';
            const isTransfer = item.type === 'transfer';

            const iconColor = isTransfer
              ? '#0F766E'
              : item.type === 'adjustment'
                ? '#475569'
                : cat?.color ?? (isIncome ? '#16A34A' : '#DC2626');
            const iconName = isTransfer
              ? 'swap-horizontal-outline'
              : item.type === 'adjustment'
                ? 'options-outline'
                : resolveIoniconName(cat?.icon);

            const title =
              item.note?.trim() ||
              cat?.name ||
              (isTransfer
                ? 'Transfer'
                : item.type === 'adjustment'
                  ? 'Balance Adjustment'
                  : 'Transaction');

            const subtitle = isTransfer
              ? `${srcWallet?.name ?? 'Wallet'} → ${destWallet?.name ?? 'Wallet'}`
              : `${cat?.name ? `${cat.name} • ` : ''}${srcWallet?.name ?? 'Wallet'}`;

            const sign = isIncome
              ? '+'
              : isExpense
                ? '-'
                : item.type === 'adjustment' && item.amountMinor >= 0
                  ? '+'
                  : '';
            const amountColor = isIncome
              ? 'text-income'
              : isExpense
                ? 'text-expense'
                : 'text-slate-700';

            return (
              <Pressable
                onPress={() =>
                  router.push({ pathname: '/add-transaction', params: { id: item.id } })
                }
                className="mb-2 flex-row items-center gap-3 rounded-2xl border border-slate-200 bg-white px-3.5 py-3 active:bg-slate-50"
              >
                <View
                  className="h-10 w-10 items-center justify-center rounded-xl"
                  style={{ backgroundColor: `${iconColor}18` }}
                >
                  <Ionicons name={iconName} size={18} color={iconColor} />
                </View>

                <View className="flex-1 pr-1">
                  <Text className="text-sm font-semibold text-slate-900" numberOfLines={1}>
                    {title}
                  </Text>
                  <Text className="mt-0.5 text-xs text-slate-500" numberOfLines={1}>
                    {subtitle}
                  </Text>
                </View>

                <Text className={`text-sm font-bold ${amountColor}`}>
                  {sign}
                  {formatMoney(Math.abs(item.amountMinor), txCurrency, locale)}
                </Text>

                <Pressable
                  onPress={() => void handleDelete(item.id)}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Delete transaction"
                  className="ml-1 h-8 w-8 items-center justify-center rounded-lg bg-slate-50 active:bg-red-50"
                >
                  <Ionicons name="trash-outline" size={16} color="#94A3B8" />
                </Pressable>
              </Pressable>
            );
          }}
        />
      )}

      {/* 5-Second Floating Undo Toast */}
      <UndoToast
        visible={toastVisible}
        message={t('transactions.deleted')}
        actionLabel={t('transactions.undo')}
        durationMs={5000}
        onUndo={() => void handleUndo()}
        onDismiss={handleDismissToast}
      />
    </SafeAreaView>
  );
}
