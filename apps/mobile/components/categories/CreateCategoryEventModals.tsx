import React, { useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { toCivilDate, toMinorUnits, type CivilDate, type CurrencyCode } from '@moneycheck/shared';

const COLORS = ['#0D9488', '#EF4444', '#F59E0B', '#10B981', '#3B82F6', '#8B5CF6'] as const;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const INP = 'mt-2.5 rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm text-slate-900';
function Sheet({ visible, title, saving, onClose, onSave, children }: {
  visible: boolean; title: string; saving: boolean; onClose: () => void; onSave: () => void; children: React.ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View className="flex-1 justify-end bg-black/40"><View className="rounded-t-3xl bg-white p-5">
        <Text className="text-lg font-bold text-slate-900">{title}</Text>
        {children}
        <View className="mt-4 flex-row gap-2.5">
          <Pressable onPress={onClose} className="flex-1 items-center rounded-xl bg-slate-100 py-3"><Text className="text-sm font-semibold text-slate-700">Cancel</Text></Pressable>
          <Pressable onPress={onSave} className="flex-1 items-center rounded-xl bg-brand-700 py-3"><Text className="text-sm font-semibold text-white">{saving ? 'Saving...' : 'Create'}</Text></Pressable>
        </View>
      </View></View>
    </Modal>
  );
}

export function CreateCategoryModal({ visible, onClose, onSubmit }: { visible: boolean; onClose: () => void; onSubmit: (i: { name: string; type: 'expense' | 'income'; color: string; icon: string }) => Promise<void> }) {
  const [name, setName] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [color, setColor] = useState<string>(COLORS[0]);
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try { await onSubmit({ name: name.trim(), type, color, icon: type === 'income' ? 'cash-outline' : 'pricetag-outline' }); setName(''); onClose(); } finally { setSaving(false); }
  };
  return (
    <Sheet visible={visible} title="New Custom Category" saving={saving} onClose={onClose} onSave={() => void save()}>
      <View className="mt-3 flex-row gap-2">{(['expense', 'income'] as const).map((t) => (
        <Pressable key={t} onPress={() => setType(t)} className={`flex-1 items-center rounded-xl py-2 ${type === t ? 'bg-slate-900' : 'bg-slate-100'}`}><Text className={`text-xs font-semibold capitalize ${type === t ? 'text-white' : 'text-slate-700'}`}>{t}</Text></Pressable>
      ))}</View>
      <TextInput value={name} onChangeText={setName} placeholder="Category name (e.g. Coffee, Freelance)" className={INP} />
      <View className="mt-3 flex-row gap-2.5">{COLORS.map((c) => <Pressable key={c} onPress={() => setColor(c)} style={{ backgroundColor: c }} className={`h-7 w-7 rounded-full ${color === c ? 'border-2 border-slate-900' : ''}`} />)}</View>
    </Sheet>
  );
}

export function CreateEventModal({ visible, currency, onClose, onSubmit }: { visible: boolean; currency: CurrencyCode; onClose: () => void; onSubmit: (i: { name: string; startDate: CivilDate; endDate: CivilDate | null; budgetMinor: number | null }) => Promise<void> }) {
  const [name, setName] = useState('');
  const [startDate, setStartDate] = useState<string>(toCivilDate());
  const [endDate, setEndDate] = useState('');
  const [budget, setBudget] = useState('');
  const [saving, setSaving] = useState(false);
  const save = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    try {
      const n = Number(budget.replace(/[^0-9.]/g, ''));
      await onSubmit({ name: name.trim(), startDate: DATE_RE.test(startDate.trim()) ? startDate.trim() : toCivilDate(), endDate: DATE_RE.test(endDate.trim()) ? endDate.trim() : null, budgetMinor: budget.trim() && Number.isFinite(n) && n > 0 ? toMinorUnits(n, currency) : null });
      setName(''); setEndDate(''); setBudget(''); onClose();
    } finally { setSaving(false); }
  };
  return (
    <Sheet visible={visible} title="New Event / Trip" saving={saving} onClose={onClose} onSave={() => void save()}>
      <TextInput value={name} onChangeText={setName} placeholder="Event name (e.g. Tết 2027, Đà Nẵng Trip)" className={INP} />
      <TextInput value={startDate} onChangeText={setStartDate} placeholder="Start date YYYY-MM-DD" className={INP} />
      <TextInput value={endDate} onChangeText={setEndDate} placeholder="End date YYYY-MM-DD (optional)" className={INP} />
      <TextInput value={budget} onChangeText={setBudget} keyboardType="numeric" placeholder={`Budget in ${currency} (optional)`} className={INP} />
    </Sheet>
  );
}
