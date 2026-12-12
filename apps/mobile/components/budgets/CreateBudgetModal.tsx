import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { toMinorUnits, type CurrencyCode } from '@moneycheck/shared';

type Period = 'weekly' | 'monthly' | 'yearly';
const PERIODS: readonly Period[] = ['weekly', 'monthly', 'yearly'];

interface Props {
  visible: boolean;
  currency: CurrencyCode;
  categories: ReadonlyArray<{ id: string; name: string }>;
  onClose: () => void;
  onSubmit: (input: {
    name: string; categoryId: string | null; amountLimitMinor: number; period: Period; alertThresholdPct: number;
  }) => Promise<void>;
}

export function CreateBudgetModal({ visible, currency, categories, onClose, onSubmit }: Props) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [period, setPeriod] = useState<Period>('monthly');
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    const parsed = Number(amount.replace(/[^0-9.]/g, ''));
    if (!Number.isFinite(parsed) || parsed <= 0 || saving) return;
    setSaving(true);
    try {
      await onSubmit({
        name: name.trim() || (categoryId ? 'Category Budget' : 'Overall Budget'),
        categoryId, amountLimitMinor: toMinorUnits(parsed, currency), period, alertThresholdPct: 80,
      });
      setName(''); setAmount(''); setCategoryId(null); onClose();
    } finally { setSaving(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <View className="rounded-t-3xl bg-white p-5">
          <Text className="text-lg font-bold text-slate-900">New Budget</Text>
          <TextInput value={name} onChangeText={setName} placeholder="Budget name (e.g. Monthly Food)" className="mt-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
          <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={`Limit amount (${currency})`} className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
          <View className="mt-3 flex-row gap-2">
            {PERIODS.map((p) => (
              <Pressable key={p} onPress={() => setPeriod(p)} className={`flex-1 items-center rounded-xl py-2 ${period === p ? 'bg-brand-700' : 'bg-slate-100'}`}>
                <Text className={`text-xs font-semibold capitalize ${period === p ? 'text-white' : 'text-slate-700'}`}>{p}</Text>
              </Pressable>
            ))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-3">
            <View className="flex-row gap-2">
              {[{ id: null, name: 'Overall' }, ...categories].map((c) => (
                <Pressable key={c.id ?? 'overall'} onPress={() => setCategoryId(c.id)} className={`rounded-full px-3 py-1.5 ${categoryId === c.id ? 'bg-slate-900' : 'bg-slate-100'}`}>
                  <Text className={`text-xs font-medium ${categoryId === c.id ? 'text-white' : 'text-slate-700'}`}>{c.name}</Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          <Text className="mt-2.5 text-[11px] text-slate-500">Alert threshold: 80% warning · 100% exceeded</Text>
          <View className="mt-4 flex-row gap-2.5">
            <Pressable onPress={onClose} className="flex-1 items-center rounded-xl bg-slate-100 py-3">
              <Text className="text-sm font-semibold text-slate-700">Cancel</Text>
            </Pressable>
            <Pressable onPress={() => void handleSave()} className="flex-1 items-center rounded-xl bg-brand-700 py-3">
              <Text className="text-sm font-semibold text-white">{saving ? 'Saving...' : 'Create'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
