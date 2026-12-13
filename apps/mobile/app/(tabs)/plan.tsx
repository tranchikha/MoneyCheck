import React, { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { canCreateBudget, type CurrencyCode } from '@moneycheck/shared';
import { createBudget, deleteBudget, getDashboardSummary, listBudgetsWithProgress, listCategories } from '../../db';
import { useEntitlement } from '../../hooks/useEntitlement';
import { getTriggeredBudgetAlerts } from '../../services/budgetAlerts';
import { BudgetAlertBanner } from '../../components/budgets/BudgetAlertBanner';
import { PaydayPlannerCard } from '../../components/budgets/PaydayPlannerCard';
import { BudgetProgressCard } from '../../components/budgets/BudgetProgressCard';
import { CreateBudgetModal } from '../../components/budgets/CreateBudgetModal';

export default function PlanScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { state: entitlement, openPaywall } = useEntitlement('unlimited_budgets');
  const [modalOpen, setModalOpen] = useState(false);

  const budgetsQ = useQuery({ queryKey: ['budgets'], queryFn: listBudgetsWithProgress });
  const catsQ = useQuery({ queryKey: ['categories', 'expense'], queryFn: () => listCategories('expense') });
  const dashQ = useQuery({ queryKey: ['dashboard'], queryFn: getDashboardSummary });

  const budgets = budgetsQ.data ?? [];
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
    Alert.alert('Delete Budget', 'Remove this budget?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => void deleteBudget(id).then(invalidate) },
    ]);

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <View>
          <Text className="text-xl font-bold text-slate-900">Spending Plan</Text>
          <Text className="text-xs text-slate-500">Budgets, pace & payday planner</Text>
        </View>
        <View className="flex-row items-center gap-2">
          <Pressable onPress={() => router.push('/analytics')} className="flex-row items-center gap-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
            <Ionicons name="bar-chart-outline" size={15} color="#0F766E" />
            <Text className="text-xs font-semibold text-slate-800">Analytics</Text>
          </Pressable>
          <Pressable onPress={handleNewBudget} className="flex-row items-center gap-1 rounded-xl bg-brand-700 px-2.5 py-2">
            <Ionicons name="add" size={16} color="#FFFFFF" />
            <Text className="text-xs font-semibold text-white">New Budget</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={budgetsQ.isRefetching} onRefresh={() => { void budgetsQ.refetch(); void dashQ.refetch(); }} tintColor="#0F766E" />}
      >
        <BudgetAlertBanner alerts={alerts} currency={currency} />
        <PaydayPlannerCard activeBudgetsTotalMinor={totalBudgetsMinor} currency={currency} />
        <Text className="mb-2.5 text-sm font-bold text-slate-900">Active Budgets</Text>
        {budgets.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-200 bg-white p-6">
            <Ionicons name="pie-chart-outline" size={28} color="#0F766E" />
            <Text className="mt-2 text-sm font-semibold text-slate-900">No budgets yet</Text>
            <Text className="mt-1 text-center text-xs text-slate-500">Tap + New Budget to track pace & alerts.</Text>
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
