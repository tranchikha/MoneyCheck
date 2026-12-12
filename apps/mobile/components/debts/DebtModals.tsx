import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { toMinorUnits, type CurrencyCode, type DebtType } from '@moneycheck/shared';
import type { DebtItem } from '../../db';

function Sheet({ visible, title, saving, cta, onClose, onSave, children }: {
  visible: boolean; title: string; saving: boolean; cta: string;
  onClose: () => void; onSave: () => void; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40"><View className="rounded-t-3xl bg-white p-5">
        <Text className="text-lg font-bold text-slate-900">{title}</Text>
        {children}
        <View className="mt-4 flex-row gap-2.5">
          <Pressable onPress={onClose} className="flex-1 items-center rounded-xl bg-slate-100 py-3"><Text className="text-sm font-semibold text-slate-700">Cancel</Text></Pressable>
          <Pressable onPress={onSave} className="flex-1 items-center rounded-xl bg-brand-700 py-3"><Text className="text-sm font-semibold text-white">{saving ? 'Saving...' : cta}</Text></Pressable>
        </View>
      </View></View>
    </Modal>
  );
}

export function CreateDebtModal({ visible, currency, wallets, onClose, onSubmit }: {
  visible: boolean; currency: CurrencyCode; wallets: ReadonlyArray<{ id: string; name: string }>; onClose: () => void;
  onSubmit: (i: { type: DebtType; personName: string; principalAmountMinor: number; dueDate: string | null; walletId: string }) => Promise<void>;
}) {
  const [type, setType] = useState<DebtType>('lend');
  const [personName, setPersonName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    const n = Number(amount.replace(/[^0-9.]/g, ''));
    const walletId = wallets[0]?.id ?? '';
    if (!personName.trim() || !walletId || !Number.isFinite(n) || n <= 0 || saving) return;
    setSaving(true);
    try {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(dueDate.trim()) ? dueDate.trim() : null;
      await onSubmit({ type, personName: personName.trim(), principalAmountMinor: toMinorUnits(n, currency), dueDate: d, walletId });
      setPersonName(''); setAmount(''); setDueDate(''); onClose();
    } finally { setSaving(false); }
  };
  return (
    <Sheet visible={visible} title="New Debt / Loan" saving={saving} cta="Create" onClose={onClose} onSave={() => void save()}>
      <View className="mt-3 flex-row gap-2">{(['lend', 'borrow'] as const).map((t) => (<Pressable key={t} onPress={() => setType(t)} className={`flex-1 items-center rounded-xl py-2 ${type === t ? 'bg-slate-900' : 'bg-slate-100'}`}><Text className={`text-xs font-semibold ${type === t ? 'text-white' : 'text-slate-700'}`}>{t === 'lend' ? 'I Lent' : 'I Borrowed'}</Text></Pressable>))}</View>
      <TextInput value={personName} onChangeText={setPersonName} placeholder="Person name" className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
      <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={`Principal (${currency})`} className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
      <TextInput value={dueDate} onChangeText={setDueDate} placeholder="Due date YYYY-MM-DD (optional)" className="mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
    </Sheet>
  );
}

export function RepayDebtModal({ debt, currency, wallets, onClose, onSubmit }: {
  debt: DebtItem | null; currency: CurrencyCode; wallets: ReadonlyArray<{ id: string; name: string }>; onClose: () => void;
  onSubmit: (i: { debtId: string; walletId: string; amountMinor: number }) => Promise<void>;
}) {
  const [amount, setAmount] = useState('');
  const [walletId, setWalletId] = useState('');
  const [saving, setSaving] = useState(false);
  const selected = walletId || wallets[0]?.id || '';
  const save = async () => {
    const n = Number(amount.replace(/[^0-9.]/g, ''));
    if (!debt || !selected || !Number.isFinite(n) || n <= 0 || saving) return;
    setSaving(true);
    try { await onSubmit({ debtId: debt.id, walletId: selected, amountMinor: toMinorUnits(n, currency) }); setAmount(''); onClose(); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={Boolean(debt)} title={`Repay ${debt?.personName ?? ''}`} saving={saving} cta="Record" onClose={onClose} onSave={() => void save()}>
      <TextInput value={amount} onChangeText={setAmount} keyboardType="numeric" placeholder={`Repayment (${currency})`} className="mt-3 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-3"><View className="flex-row gap-2">{wallets.map((w) => (<Pressable key={w.id} onPress={() => setWalletId(w.id)} className={`rounded-full px-3 py-1.5 ${selected === w.id ? 'bg-slate-900' : 'bg-slate-100'}`}><Text className={`text-xs font-medium ${selected === w.id ? 'text-white' : 'text-slate-700'}`}>{w.name}</Text></Pressable>))}</View></ScrollView>
    </Sheet>
  );
}
