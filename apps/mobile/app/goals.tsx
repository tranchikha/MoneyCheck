import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { canCreateGoal, formatMoney, FREE_MAX_GOALS, type CurrencyCode } from '@moneycheck/shared';
import { contributeToGoal, createGoal, getDashboardSummary, listGoals, listWallets, type GoalItem } from '../db';
import { useEntitlement } from '../hooks/useEntitlement';
import { useI18n } from '../hooks/useI18n';
import { GoalCard } from '../components/goals/GoalCard';
import { ContributeGoalModal, CreateGoalModal } from '../components/goals/GoalModals';

export default function GoalsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { isEntitled: hasUnlimitedGoals, state: entitlement, openPaywall } = useEntitlement('unlimited_goals');
  const { t, locale } = useI18n();
  const [createOpen, setCreateOpen] = useState(false);
  const [depositGoal, setDepositGoal] = useState<GoalItem | null>(null);

  const goalsQ = useQuery({ queryKey: ['goals'], queryFn: listGoals });
  const walletsQ = useQuery({ queryKey: ['wallets'], queryFn: () => listWallets() });
  const dashQ = useQuery({ queryKey: ['dashboard'], queryFn: getDashboardSummary });

  const goals = goalsQ.data ?? [];
  const currency: CurrencyCode = dashQ.data?.reportingCurrency ?? 'VND';
  const totals = useMemo(() => goals.reduce((a, g) => ({ saved: a.saved + g.savedMinor, target: a.target + g.targetAmountMinor }), { saved: 0, target: 0 }), [goals]);
  const invalidate = () => Promise.all(['goals', 'wallets', 'dashboard', 'transactions'].map((k) => qc.invalidateQueries({ queryKey: [k] })));
  const activeGoalsCount = useMemo(() => goals.filter((g) => g.status === 'active').length, [goals]);
  const goalLimitReached = !canCreateGoal(activeGoalsCount, entitlement);
  const handleNewGoal = () => {
    if (!canCreateGoal(activeGoalsCount, entitlement)) {
      openPaywall('unlimited_goals');
      return;
    }
    setCreateOpen(true);
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <View className="flex-row items-center gap-2.5">
          <Pressable onPress={() => router.back()} hitSlop={8}><Ionicons name="arrow-back" size={22} color="#0F172A" /></Pressable>
          <View>
            <Text className="text-lg font-bold text-slate-900">{t('more.savingsGoals')}</Text>
            <Text className="text-xs text-slate-500">{t('goals.subtitle')}</Text>
          </View>
        </View>
        <Pressable
          onPress={handleNewGoal}
          className={`flex-row items-center gap-1 rounded-xl px-3 py-2 ${goalLimitReached ? 'bg-slate-200' : 'bg-brand-700'}`}
        >
          <Ionicons name={goalLimitReached ? 'lock-closed' : 'add'} size={15} color={goalLimitReached ? '#64748B' : '#FFFFFF'} />
          <Text className={`text-xs font-semibold ${goalLimitReached ? 'text-slate-500' : 'text-white'}`}>{t('goals.new')}</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={goalsQ.isRefetching} onRefresh={() => void goalsQ.refetch()} tintColor="#0F766E" />}
      >
        <View className="mb-4 flex-row gap-2.5">
          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-3.5">
            <Text className="text-[11px] text-slate-500">{t('goals.totalSaved')}</Text>
            <Text className="mt-1 text-base font-bold text-brand-700">{formatMoney(totals.saved, currency, locale)}</Text>
          </View>
          <View className="flex-1 rounded-2xl border border-slate-200 bg-white p-3.5">
            <Text className="text-[11px] text-slate-500">{t('goals.totalTarget')}</Text>
            <Text className="mt-1 text-base font-bold text-slate-900">{formatMoney(totals.target, currency, locale)}</Text>
          </View>
        </View>

        {!hasUnlimitedGoals ? (
          <Pressable
            onPress={() => openPaywall('unlimited_goals')}
            className="mb-3 flex-row items-center justify-between rounded-xl border border-slate-200 bg-slate-100 px-3 py-2"
          >
            <Text className="text-xs font-medium text-slate-600">
              Free limit: {activeGoalsCount}/{FREE_MAX_GOALS} active goals
            </Text>
            <View className="flex-row items-center gap-1 rounded-full bg-slate-200 px-2 py-0.5">
              <Ionicons name="lock-closed" size={10} color="#64748B" />
              <Text className="text-[11px] font-bold text-slate-600">PRO</Text>
            </View>
          </Pressable>
        ) : null}

        {goals.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-200 bg-white p-6">
            <Ionicons name="flag-outline" size={28} color="#0F766E" />
            <Text className="mt-2 text-sm font-semibold text-slate-900">{t('goals.emptyTitle')}</Text>
            <Text className="mt-1 text-center text-xs text-slate-500">{t('goals.emptyBody')}</Text>
          </View>
        ) : (
          <View className="gap-3">{goals.map((g) => <GoalCard key={g.id} goal={g} currency={currency} onDeposit={setDepositGoal} />)}</View>
        )}
      </ScrollView>

      <CreateGoalModal visible={createOpen} currency={currency} onClose={() => setCreateOpen(false)} onSubmit={async (i) => { await createGoal(i); await invalidate(); }} />
      <ContributeGoalModal goal={depositGoal} currency={currency} wallets={walletsQ.data ?? []} onClose={() => setDepositGoal(null)} onSubmit={async (i) => { await contributeToGoal(i); await invalidate(); }} />
    </SafeAreaView>
  );
}
