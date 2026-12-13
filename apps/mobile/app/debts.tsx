import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, summarizeDebts, type CurrencyCode } from '@moneycheck/shared';
import { createDebt, getDashboardSummary, listDebts, listWallets, recordDebtRepayment, type DebtItem } from '../db';
import { DebtCard } from '../components/debts/DebtCard';
import { CreateDebtModal, RepayDebtModal } from '../components/debts/DebtModals';
import { useI18n } from '../hooks/useI18n';

export default function DebtsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { t, locale } = useI18n();
  const [createOpen, setCreateOpen] = useState(false);
  const [repayDebt, setRepayDebt] = useState<DebtItem | null>(null);

  const debtsQ = useQuery({ queryKey: ['debts'], queryFn: listDebts });
  const walletsQ = useQuery({ queryKey: ['wallets'], queryFn: () => listWallets() });
  const dashQ = useQuery({ queryKey: ['dashboard'], queryFn: getDashboardSummary });

  const debts = debtsQ.data ?? [];
  const currency: CurrencyCode = dashQ.data?.reportingCurrency ?? 'VND';
  const summary = useMemo(() => summarizeDebts(debts), [debts]);
  const invalidate = () => Promise.all(['debts', 'wallets', 'dashboard', 'transactions'].map((k) => qc.invalidateQueries({ queryKey: [k] })));

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <View className="flex-row items-center gap-2.5">
          <Pressable onPress={() => router.back()} hitSlop={8}><Ionicons name="arrow-back" size={22} color="#0F172A" /></Pressable>
          <View>
            <Text className="text-lg font-bold text-slate-900">{t('more.debtLedger')}</Text>
            <Text className="text-xs text-slate-500">{t('debts.subtitle')}</Text>
          </View>
        </View>
        <Pressable onPress={() => setCreateOpen(true)} className="flex-row items-center gap-1 rounded-xl bg-brand-700 px-3 py-2">
          <Ionicons name="add" size={16} color="#FFFFFF" /><Text className="text-xs font-semibold text-white">{t('debts.new')}</Text>
        </Pressable>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={debtsQ.isRefetching} onRefresh={() => void debtsQ.refetch()} tintColor="#0F766E" />}>
        <View className="mb-4 flex-row gap-2">
          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-3">
            <Text className="text-[11px] text-slate-500">{t('debts.receivable')}</Text>
            <Text className="mt-1 text-xs font-bold text-emerald-600" numberOfLines={1}>{formatMoney(summary.totalLentMinor, currency, locale)}</Text>
          </View>
          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-3">
            <Text className="text-[11px] text-slate-500">{t('debts.payable')}</Text>
            <Text className="mt-1 text-xs font-bold text-rose-600" numberOfLines={1}>{formatMoney(summary.totalBorrowedMinor, currency, locale)}</Text>
          </View>
          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-3">
            <Text className="text-[11px] text-slate-500">{t('debts.net')}</Text>
            <Text className={`mt-1 text-xs font-bold ${summary.netPositionMinor < 0 ? 'text-rose-600' : 'text-slate-900'}`} numberOfLines={1}>{formatMoney(summary.netPositionMinor, currency, locale)}</Text>
          </View>
        </View>

        {debts.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-200 bg-white p-6">
            <Ionicons name="people-outline" size={28} color="#0F766E" />
            <Text className="mt-2 text-sm font-semibold text-slate-900">{t('debts.emptyTitle')}</Text>
            <Text className="mt-1 text-center text-xs text-slate-500">{t('debts.emptyBody')}</Text>
          </View>
        ) : (
          <View className="gap-3">{debts.map((d) => <DebtCard key={d.id} debt={d} currency={currency} onRepay={setRepayDebt} />)}</View>
        )}
      </ScrollView>

      <CreateDebtModal visible={createOpen} currency={currency} wallets={walletsQ.data ?? []} onClose={() => setCreateOpen(false)} onSubmit={async (i) => { await createDebt(i); await invalidate(); }} />
      <RepayDebtModal debt={repayDebt} currency={currency} wallets={walletsQ.data ?? []} onClose={() => setRepayDebt(null)} onSubmit={async (i) => { await recordDebtRepayment(i); await invalidate(); }} />
    </SafeAreaView>
  );
}
