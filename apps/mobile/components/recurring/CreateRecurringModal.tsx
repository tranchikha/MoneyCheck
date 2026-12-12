import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { toCivilDate, toMinorUnits, type CurrencyCode, type RecurringFrequency } from '@moneycheck/shared';

const FREQS: readonly RecurringFrequency[] = ['daily', 'weekly', 'monthly', 'yearly'];

interface Props {
  visible: boolean;
  currency: CurrencyCode;
  wallets: ReadonlyArray<{ id: string; name: string }>;
  onClose: () => void;
  onSubmit: (i: {
    title: string; type: 'expense' | 'income'; amountMinor: number; currency: CurrencyCode;
    walletId: string; categoryId: string | null; frequency: RecurringFrequency; nextRunDate: string; autoCreate: boolean;
  }) => Promise<void>;
}

export function CreateRecurringModal({ visible, currency, wallets, onClose, onSubmit }: Props) {
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [nextRunDate, setNextRunDate] = useState(toCivilDate());
  const [walletId, setWalletId] = useState('');
  const [autoCreate, setAutoCreate] = useState(true);
  const [saving, setSaving] = useState(false);
  const selected = walletId || wallets[0]?.id || '';

  const save = async () => {
    const n = Number(amount.replace(/[^0-9.]/g, ''));
    if (!selected || !Number.isFinite(n) || n <= 0 || saving) return;
    setSaving(true);
    try {
      const date = /^\d{4}-\d{2}-\d{2}$/.test(nextRunDate.trim()) ? nextRunDate.trim() : toCivilDate();
      await onSubmit({ title: title.trim() || (type === 'income' ? 'Monthly Salary' : 'Recurring Bill'), type, amountMinor: toMinorUnits(n, currency), currency, walletId: selected, categoryId: null, frequency, nextRunDate: date, autoCreate });
      setTitle(''); setAmount(''); onClose();
    } finally { setSaving(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <View className="rounded-t-3xl bg-white p-5">
          <Text className="text-lg font-bold text-slate-900">New Recurring Rule</Text>
          <View className="mt-3 flex-row gap-2">
            {(['expense', 'income'] as const).map((t) => (
              <Pressable key={t} onPress={() => setType(t)} className={`flex-1 items-center rounded-xl py-2 ${type === t ? 'bg-slate-900' : 'bg-slate-100'}`}>
                <Text className={`text-xs font-semibold ${type === t ? 'text-white' : 'text-slate-700'}`}>{t === 'expense' ? 'Bill / Expense' : 'Salary / Income'}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={title} onChangeText={setTitle} placeholder="Label (e.g. Internet Bill, Salary)" className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
          <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={`Amount (${currency})`} className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
          <TextInput value={nextRunDate} onChangeText={setNextRunDate} placeholder="Next run YYYY-MM-DD" className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
          <View className="mt-2.5 flex-row gap-1.5">
            {FREQS.map((f) => (<Pressable key={f} onPress={() => setFrequency(f)} className={`flex-1 items-center rounded-xl py-2 ${frequency === f ? 'bg-brand-700' : 'bg-slate-100'}`}><Text className={`text-[11px] font-semibold capitalize ${frequency === f ? 'text-white' : 'text-slate-700'}`}>{f}</Text></Pressable>))}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2.5"><View className="flex-row gap-2">
            {wallets.map((w) => (<Pressable key={w.id} onPress={() => setWalletId(w.id)} className={`rounded-full px-3 py-1.5 ${selected === w.id ? 'bg-slate-900' : 'bg-slate-100'}`}><Text className={`text-xs font-medium ${selected === w.id ? 'text-white' : 'text-slate-700'}`}>{w.name}</Text></Pressable>))}
          </View></ScrollView>
          <View className="mt-2.5 flex-row items-center justify-between">
            <Text className="text-xs font-medium text-slate-700">Auto-post when due</Text>
            <Switch value={autoCreate} onValueChange={setAutoCreate} trackColor={{ false: '#CBD5E1', true: '#14B8A6' }} thumbColor="#FFFFFF" />
          </View>
          <View className="mt-4 flex-row gap-2.5">
            <Pressable onPress={onClose} className="flex-1 items-center rounded-xl bg-slate-100 py-3"><Text className="text-sm font-semibold text-slate-700">Cancel</Text></Pressable>
            <Pressable onPress={() => void save()} className="flex-1 items-center rounded-xl bg-brand-700 py-3"><Text className="text-sm font-semibold text-white">{saving ? 'Saving...' : 'Create'}</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
