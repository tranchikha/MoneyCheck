import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { toMinorUnits, type CurrencyCode } from '@moneycheck/shared';
import type { GoalItem } from '../../db';

function Sheet({ visible, title, saving, cta, onClose, onSave, children }: {
  visible: boolean; title: string; saving: boolean; cta: string;
  onClose: () => void; onSave: () => void; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40">
        <View className="rounded-t-3xl bg-white p-5">
          <Text className="text-lg font-bold text-slate-900">{title}</Text>
          {children}
          <View className="mt-4 flex-row gap-2.5">
            <Pressable onPress={onClose} className="flex-1 items-center rounded-xl bg-slate-100 py-3"><Text className="text-sm font-semibold text-slate-700">Cancel</Text></Pressable>
            <Pressable onPress={onSave} className="flex-1 items-center rounded-xl bg-brand-700 py-3"><Text className="text-sm font-semibold text-white">{saving ? 'Saving...' : cta}</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function CreateGoalModal({ visible, currency, onClose, onSubmit }: {
  visible: boolean; currency: CurrencyCode; onClose: () => void;
  onSubmit: (i: { name: string; targetAmountMinor: number; targetDate: string | null }) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [targetDate, setTargetDate] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const n = Number(amount.replace(/[^0-9.]/g, ''));
    if (!name.trim() || !Number.isFinite(n) || n <= 0 || saving) return;
    setSaving(true);
    try {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(targetDate.trim()) ? targetDate.trim() : null;
      await onSubmit({ name: name.trim(), targetAmountMinor: toMinorUnits(n, currency), targetDate: d });
      setName(''); setAmount(''); setTargetDate(''); onClose();
    } finally { setSaving(false); }
  };
  return (
    <Sheet visible={visible} title="New Savings Goal" saving={saving} cta="Create" onClose={onClose} onSave={() => void save()}>
      <TextInput value={name} onChangeText={setName} placeholder="Goal name (e.g. Emergency Fund)" className="mt-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
      <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={`Target amount (${currency})`} className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
      <TextInput value={targetDate} onChangeText={setTargetDate} placeholder="Target date YYYY-MM-DD (optional)" className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
    </Sheet>
  );
}

export function ContributeGoalModal({ goal, currency, wallets, onClose, onSubmit }: {
  goal: GoalItem | null; currency: CurrencyCode; wallets: ReadonlyArray<{ id: string; name: string }>;
  onClose: () => void; onSubmit: (i: { goalId: string; walletId: string; amountMinor: number }) => Promise<void>;
}) {
  const [amount, setAmount] = useState('');
  const [walletId, setWalletId] = useState('');
  const [saving, setSaving] = useState(false);
  const selected = walletId || wallets[0]?.id || '';
  const save = async () => {
    const n = Number(amount.replace(/[^0-9.]/g, ''));
    if (!goal || !selected || !Number.isFinite(n) || n <= 0 || saving) return;
    setSaving(true);
    try { await onSubmit({ goalId: goal.id, walletId: selected, amountMinor: toMinorUnits(n, currency) }); setAmount(''); onClose(); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={Boolean(goal)} title={`Deposit to ${goal?.name ?? ''}`} saving={saving} cta="Deposit" onClose={onClose} onSave={() => void save()}>
      <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={`Deposit amount (${currency})`} className="mt-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-3"><View className="flex-row gap-2">
        {wallets.map((w) => (<Pressable key={w.id} onPress={() => setWalletId(w.id)} className={`rounded-full px-3 py-1.5 ${selected === w.id ? 'bg-slate-900' : 'bg-slate-100'}`}><Text className={`text-xs font-medium ${selected === w.id ? 'text-white' : 'text-slate-700'}`}>{w.name}</Text></Pressable>))}
      </View></ScrollView>
    </Sheet>
  );
}
