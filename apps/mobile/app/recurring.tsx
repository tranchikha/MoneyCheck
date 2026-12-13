import React, { useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import type { CurrencyCode } from '@moneycheck/shared';
import { createRecurringRule, getDashboardSummary, listRecurringRules, listWallets, runDueRecurringRules } from '../db';
import { RecurringCard } from '../components/recurring/RecurringCard';
import { CreateRecurringModal } from '../components/recurring/CreateRecurringModal';
import { useI18n } from '../hooks/useI18n';

export default function RecurringScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { t } = useI18n();
  const [modalOpen, setModalOpen] = useState(false);
  const [posting, setPosting] = useState(false);

  const rulesQ = useQuery({ queryKey: ['recurring'], queryFn: listRecurringRules });
  const walletsQ = useQuery({ queryKey: ['wallets'], queryFn: () => listWallets() });
  const dashQ = useQuery({ queryKey: ['dashboard'], queryFn: getDashboardSummary });

  const items = rulesQ.data ?? [];
  const currency: CurrencyCode = dashQ.data?.reportingCurrency ?? 'VND';
  const invalidate = () => Promise.all(['recurring', 'transactions', 'wallets', 'dashboard'].map((k) => qc.invalidateQueries({ queryKey: [k] })));

  const handleRunDue = async () => {
    if (posting) return;
    setPosting(true);
    try {
      const posted = await runDueRecurringRules();
      await invalidate();
      Alert.alert('Recurring Engine', posted > 0 ? `Posted ${posted} due transaction(s).` : 'No auto-post rules are due today.');
    } finally { setPosting(false); }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <View className="flex-row items-center gap-2.5">
          <Pressable onPress={() => router.back()} hitSlop={8}><Ionicons name="arrow-back" size={22} color="#0F172A" /></Pressable>
          <View>
            <Text className="text-lg font-bold text-slate-900">{t('recurring.title')}</Text>
            <Text className="text-xs text-slate-500">{t('recurring.subtitle')}</Text>
          </View>
        </View>
        <View className="flex-row gap-2">
          <Pressable onPress={() => void handleRunDue()} className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2">
            <Text className="text-xs font-semibold text-brand-700">{posting ? t('recurring.posting') : t('recurring.postDue')}</Text>
          </Pressable>
          <Pressable onPress={() => setModalOpen(true)} className="rounded-xl bg-brand-700 px-2.5 py-2">
            <Ionicons name="add" size={16} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 32 }}
        refreshControl={<RefreshControl refreshing={rulesQ.isRefetching} onRefresh={() => void rulesQ.refetch()} tintColor="#0F766E" />}
      >
        {items.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-200 bg-white p-6">
            <Ionicons name="repeat-outline" size={28} color="#0F766E" />
            <Text className="mt-2 text-sm font-semibold text-slate-900">{t('recurring.emptyTitle')}</Text>
            <Text className="mt-1 text-center text-xs text-slate-500">{t('recurring.emptyBody')}</Text>
          </View>
        ) : (
          <View className="gap-3">{items.map((item) => <RecurringCard key={item.id} item={item} currency={currency} />)}</View>
        )}
      </ScrollView>

      <CreateRecurringModal visible={modalOpen} currency={currency} wallets={walletsQ.data ?? []} onClose={() => setModalOpen(false)} onSubmit={async (i) => { await createRecurringRule(i); await invalidate(); }} />
    </SafeAreaView>
  );
}
