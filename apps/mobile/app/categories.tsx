import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney, type CurrencyCode } from '@moneycheck/shared';
import { archiveEvent, createCustomCategory, createEvent, getDashboardSummary, listCategories, listEventsWithTotals } from '../db';
import { CreateCategoryModal, CreateEventModal } from '../components/categories/CreateCategoryEventModals';

export default function CategoriesEventsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const [tab, setTab] = useState<'categories' | 'events'>('categories');
  const [catOpen, setCatOpen] = useState(false); const [evtOpen, setEvtOpen] = useState(false);
  const catsQ = useQuery({ queryKey: ['categories'], queryFn: () => listCategories() });
  const eventsQ = useQuery({ queryKey: ['events'], queryFn: listEventsWithTotals });
  const dashQ = useQuery({ queryKey: ['dashboard'], queryFn: getDashboardSummary });
  const currency: CurrencyCode = dashQ.data?.reportingCurrency ?? 'VND';
  const sections = useMemo(() => [['Expense Categories', (catsQ.data ?? []).filter((c) => c.type === 'expense')], ['Income Categories', (catsQ.data ?? []).filter((c) => c.type === 'income')]] as const, [catsQ.data]);
  const events = eventsQ.data ?? [];
  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <View className="flex-row items-center gap-2.5">
          <Pressable onPress={() => router.back()} hitSlop={8}><Ionicons name="arrow-back" size={22} color="#0F172A" /></Pressable>
          <View><Text className="text-lg font-bold text-slate-900">Categories & Events</Text><Text className="text-xs text-slate-500">Custom tags & trip budgets</Text></View>
        </View>
        <Pressable onPress={() => (tab === 'categories' ? setCatOpen(true) : setEvtOpen(true))} className="flex-row items-center gap-1 rounded-xl bg-brand-700 px-3 py-2">
          <Ionicons name="add" size={16} color="#FFFFFF" /><Text className="text-xs font-semibold text-white">{tab === 'categories' ? 'New Category' : 'New Event'}</Text>
        </Pressable>
      </View>
      <View className="mx-4 mt-3 flex-row rounded-xl bg-slate-200/80 p-1">{([['categories', 'Categories'], ['events', 'Events / Trips']] as const).map(([key, label]) => (
        <Pressable key={key} onPress={() => setTab(key)} className={`flex-1 items-center rounded-lg py-2 ${tab === key ? 'bg-white' : ''}`}><Text className={`text-xs font-bold ${tab === key ? 'text-slate-900' : 'text-slate-500'}`}>{label}</Text></Pressable>
      ))}</View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }} refreshControl={<RefreshControl refreshing={catsQ.isRefetching || eventsQ.isRefetching} onRefresh={() => { void catsQ.refetch(); void eventsQ.refetch(); }} tintColor="#0F766E" />}>
        {tab === 'categories' ? (
          <View className="gap-4">{sections.map(([title, list]) => (
            <View key={title} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
              <Text className="border-b border-slate-100 bg-slate-50 px-4 py-2 text-xs font-bold uppercase text-slate-500">{title} ({list.length})</Text>
              {list.map((c) => (
                <View key={c.id} className="flex-row items-center gap-3 border-b border-slate-100 px-4 py-3">
                  <View style={{ backgroundColor: `${c.color}22` }} className="h-7 w-7 items-center justify-center rounded-full"><View style={{ backgroundColor: c.color }} className="h-3 w-3 rounded-full" /></View>
                  <Text className="flex-1 text-sm font-medium text-slate-900">{c.name}</Text><Text className="text-[11px] capitalize text-slate-400">{c.type}</Text>
                </View>
              ))}
            </View>
          ))}</View>
        ) : events.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-200 bg-white p-6">
            <Ionicons name="airplane-outline" size={28} color="#0F766E" /><Text className="mt-2 text-sm font-semibold text-slate-900">No active events yet</Text>
            <Text className="mt-1 text-center text-xs text-slate-500">Track trips like Tết 2027 with ledger-derived spending totals.</Text>
          </View>
        ) : (
          <View className="gap-3">{events.map((e) => {
            const pct = e.budgetMinor && e.budgetMinor > 0 ? Math.min(100, Math.round((e.spentMinor / e.budgetMinor) * 100)) : 0;
            const over = e.budgetMinor != null && e.spentMinor > e.budgetMinor;
            return (<View key={e.id} className="rounded-2xl border border-slate-200 bg-white p-4">
                <View className="flex-row items-start justify-between">
                  <View className="flex-1 pr-2"><Text className="text-base font-bold text-slate-900">{e.name}</Text><Text className="mt-0.5 text-xs text-slate-500">{e.startDate} → {e.endDate ?? 'Ongoing'}</Text></View>
                  <Pressable onPress={() => void archiveEvent(e.id).then(() => qc.invalidateQueries({ queryKey: ['events'] }))} className="rounded-lg bg-slate-100 px-2.5 py-1"><Text className="text-xs font-semibold text-slate-600">Archive</Text></Pressable>
                </View>
                <View className="mt-3 flex-row items-baseline justify-between"><Text className={`text-sm font-bold ${over ? 'text-red-600' : 'text-brand-700'}`}>Spent {formatMoney(e.spentMinor, currency)}</Text>{e.budgetMinor != null ? <Text className="text-xs text-slate-500">of {formatMoney(e.budgetMinor, currency)}</Text> : null}</View>
                {e.budgetMinor != null && e.budgetMinor > 0 ? <View className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"><View style={{ width: `${pct}%` }} className={`h-full rounded-full ${over ? 'bg-red-500' : 'bg-brand-600'}`} /></View> : null}
              </View>);
          })}</View>
        )}
      </ScrollView>
      <CreateCategoryModal visible={catOpen} onClose={() => setCatOpen(false)} onSubmit={async (i) => { await createCustomCategory(i); await qc.invalidateQueries({ queryKey: ['categories'] }); }} />
      <CreateEventModal visible={evtOpen} currency={currency} onClose={() => setEvtOpen(false)} onSubmit={async (i) => { await createEvent(i); await qc.invalidateQueries({ queryKey: ['events'] }); }} />
    </SafeAreaView>
  );
}
