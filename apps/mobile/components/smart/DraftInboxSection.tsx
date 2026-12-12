import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '@moneycheck/shared';
import { approveDraftTransaction, dismissDraftTransaction, type DraftTransactionItem } from '../../db';

interface Props { drafts: DraftTransactionItem[]; isLoading?: boolean; }
const INVALIDATE_KEYS = ['drafts', 'dashboard', 'transactions', 'wallets', 'budgets'];

export function DraftInboxSection({ drafts, isLoading }: Props) {
  const qc = useQueryClient();
  const [busyId, setBusyId] = useState<string | null>(null);

  const handleAction = async (id: string, action: 'approve' | 'dismiss') => {
    setBusyId(id);
    try {
      if (action === 'approve') await approveDraftTransaction(id);
      else await dismissDraftTransaction(id);
      await Promise.all(INVALIDATE_KEYS.map((k) => qc.invalidateQueries({ queryKey: [k] })));
    } catch (e) {
      Alert.alert('Error', e instanceof Error ? e.message : 'Action failed.');
    } finally { setBusyId(null); }
  };

  if (isLoading) {
    return <View className="items-center py-10"><ActivityIndicator size="small" color="#0F766E" /></View>;
  }

  if (drafts.length === 0) {
    return (
      <View className="items-center rounded-2xl border border-slate-200 bg-white px-5 py-8">
        <Ionicons name="file-tray-outline" size={32} color="#94A3B8" />
        <Text className="mt-2 text-sm font-semibold text-slate-800">No Pending Drafts</Text>
        <Text className="mt-1 text-center text-xs text-slate-500">
          Bank notifications, Receipt OCR, and iOS Shortcuts land here for 1-tap approval before affecting balances.
        </Text>
      </View>
    );
  }

  return (
    <View className="gap-3">
      {drafts.map((d) => {
        const isIncome = d.type === 'income';
        const busy = busyId === d.id;
        return (
          <View key={d.id} className="rounded-2xl border border-slate-200 bg-white p-3.5">
            <View className="flex-row items-start justify-between gap-2">
              <View className="flex-1">
                <Text className="text-sm font-semibold text-slate-900" numberOfLines={2}>{d.note || 'Imported Draft'}</Text>
                <Text className="mt-0.5 text-xs text-slate-500">{d.occurredDate} • {d.walletName}</Text>
              </View>
              <Text className={`text-base font-bold ${isIncome ? 'text-income' : 'text-expense'}`}>
                {isIncome ? '+' : '-'}{formatMoney(d.amountMinor, d.currency)}
              </Text>
            </View>
            <View className="mt-3 flex-row gap-2">
              <Pressable disabled={busy} onPress={() => void handleAction(d.id, 'approve')} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-brand-700 py-2">
                <Ionicons name="checkmark-circle-outline" size={16} color="#FFF" />
                <Text className="text-xs font-semibold text-white">Approve</Text>
              </Pressable>
              <Pressable disabled={busy} onPress={() => void handleAction(d.id, 'dismiss')} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2">
                <Ionicons name="close-circle-outline" size={16} color="#64748B" />
                <Text className="text-xs font-semibold text-slate-700">Dismiss</Text>
              </Pressable>
            </View>
          </View>
        );
      })}
    </View>
  );
}
