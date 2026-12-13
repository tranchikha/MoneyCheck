import React, { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { canCreateBudget, FREE_MAX_BUDGETS, type CurrencyCode } from '@moneycheck/shared';
import { createBudget, deleteBudget, getDashboardSummary, listBudgetsWithProgress, listCategories } from '../../db';
import { useEntitlement } from '../../hooks/useEntitlement';
import { useI18n } from '../../hooks/useI18n';
import { getTriggeredBudgetAlerts } from '../../services/budgetAlerts';
import { BudgetAlertBanner } from '../../components/budgets/BudgetAlertBanner';
import { PaydayPlannerCard } from '../../components/budgets/PaydayPlannerCard';
import { BudgetProgressCard } from '../../components/budgets/BudgetProgressCard';
import { CreateBudgetModal } from '../../components/budgets/CreateBudgetModal';

export default function PlanScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { isEntitled: hasUnlimitedBudgets, state: entitlement, openPaywall } = useEntitlement('unlimited_budgets');
  const { t } = useI18n();
  const [modalOpen, setModalOpen] = useState(false);

  const budgetsQ = useQuery({ queryKey: ['budgets'], queryFn: listBudgetsWithProgress });
  const catsQ = useQuery({ queryKey: ['categories', 'expense'], queryFn: () => listCategories('expense') });
  const dashQ = useQuery({ queryKey: ['dashboard'], queryFn: getDashboardSummary });

  const budgets = budgetsQ.data ?? [];
  const budgetLimitReached = !canCreateBudget(budgets.length, entitlement);
  const currency: CurrencyCode = dashQ.data?.reportingCurrency ?? 'VND';
  const alerts = useMemo(() => getTriggeredBudgetAlerts(budgets), [budgets]);
  const totalBudgetsMinor = useMemo(() => budgets.reduce((s, b) => s + b.amountLimitMinor, 0), [budgets]);
  const invalidate = () => Promise.all([qc.invalidateQueries({ queryKey: ['budgets'] }), qc.invalidateQueries({ queryKey: ['dashboard'] })]);

  const handleNewBudget = () => {
    if (!canCreateBudget(budgets.length, entitlement)) {
      openPaywall('unlimited_budgets');
      return;
    }
    setModalOpen(true);
  };

  const handleDelete = (id: string) =>
    Alert.alert(t('common.delete'), t('plan.activeBudgets'), [
      { text: t('common.cancel'), style: 'cancel' },
      { text: t('common.delete'), style: 'destructive', onPress: () => void deleteBudget(id).then(invalidate) },
    ]);

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <View>
          <Text className="text-xl font-bold text-slate-900">{t('plan.title')}</Text>
          <Text className="text-xs text-slate-500">{t('plan.subtitle')}</Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Pressable onPress={() => router.push('/analytics')} className="flex-row items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
            <Ionicons name="bar-chart-outline" size={15} color="#0F766E" />
            <Text className="text-xs font-semibold text-slate-800">{t('plan.analytics')}</Text>
          </Pressable>
          <Pressable
            onPress={handleNewBudget}
            className={`flex-row items-center gap-1 rounded-xl px-2.5 py-2 ${budgetLimitReached ? 'bg-slate-200' : 'bg-brand-700'}`}
          >
            <Ionicons name={budgetLimitReached ? 'lock-closed' : 'add'} size={15} color={budgetLimitReached ? '#64748B' : '#FFFFFF'} />
            <Text className={`text-xs font-semibold ${budgetLimitReached ? 'text-slate-500' : 'text-white'}`}>{t('budgets.create')}</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={budgetsQ.isRefetching} onRefresh={() => { void budgetsQ.refetch(); void dashQ.refetch(); }} tintColor="#0F766E" />}
      >
        <BudgetAlertBanner alerts={alerts} currency={currency} />
        <PaydayPlannerCard activeBudgetsTotalMinor={totalBudgetsMinor} currency={currency} />
        <View className="mb-2.5 flex-row items-center justify-between">
          <Text className="text-sm font-bold text-slate-900">{t('plan.activeBudgets')}</Text>
          {!hasUnlimitedBudgets ? (
            <Pressable onPress={() => openPaywall('unlimited_budgets')} className="flex-row items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5">
              <Ionicons name="lock-closed" size={10} color="#64748B" />
              <Text className="text-[11px] font-semibold text-slate-600">{budgets.length}/{FREE_MAX_BUDGETS} Free • PRO</Text>
            </Pressable>
          ) : null}
        </View>
        {budgets.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-200 bg-white p-6">
            <Ionicons name="pie-chart-outline" size={28} color="#0F766E" />
            <Text className="mt-2 text-sm font-semibold text-slate-900">{t('plan.emptyTitle')}</Text>
            <Text className="mt-1 text-center text-xs text-slate-500">{t('plan.emptyBody')}</Text>
          </View>
        ) : (
          <View className="gap-3">
            {budgets.map((item) => <BudgetProgressCard key={item.id} item={item} currency={currency} onDelete={handleDelete} />)}
          </View>
        )}
      </ScrollView>

      <CreateBudgetModal visible={modalOpen} currency={currency} categories={catsQ.data ?? []} onClose={() => setModalOpen(false)} onSubmit={async (input) => { await createBudget(input); await invalidate(); }} />
    </SafeAreaView>
  );
}
