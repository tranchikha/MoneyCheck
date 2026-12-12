import React, { useMemo, useState } from 'react';
import { Alert, Platform, Pressable, Text, View } from 'react-native';
import * as Linking from 'expo-linking';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { buildQuickAddDeepLink } from '@moneycheck/shared';
import { getCachedBankParserRules, ingestBankNotificationLocally, refreshBankParserRules } from '../../services/smartInput';

const SAMPLE_VCB = { packageName: 'com.VCB', title: 'VCB Digibank', body: 'SD TK 1029384 -45,000 VND luc 08:15. ND: Highlands Coffee' };
const SAMPLE_MOMO = { packageName: 'com.mservice.momotransfer', title: 'MoMo', body: 'Bạn vừa thanh toán thành công 55.000đ cho GrabFood' };

export function BankImportSection({ onDraftCreated }: { onDraftCreated: () => void }) {
  const qc = useQueryClient();
  const [ruleCount, setRuleCount] = useState(() => getCachedBankParserRules().length);
  const [busy, setBusy] = useState(false);

  const shortcutTemplate = useMemo(() => buildQuickAddDeepLink({ amountMinor: 45000, type: 'expense', currency: 'VND', note: 'Coffee' }), []);

  const testNotification = async (sample: typeof SAMPLE_VCB) => {
    setBusy(true);
    try {
      const res = await ingestBankNotificationLocally(sample);
      if (!res) { Alert.alert('Not Matched', 'No bank parser rule matched this notification.'); return; }
      await qc.invalidateQueries({ queryKey: ['drafts'] });
      Alert.alert('Draft Captured Locally', `${res.parsed.bankName}: added to Draft Inbox for 1-tap approval.`);
      onDraftCreated();
    } finally { setBusy(false); }
  };

  const handleRefreshRules = async () => {
    setBusy(true);
    try {
      const { rules, fromRemote } = await refreshBankParserRules();
      setRuleCount(rules.length);
      Alert.alert('Parser Rules', fromRemote ? `Updated ${rules.length} bank rules from cloud.` : `Using ${rules.length} built-in offline bank rules.`);
    } finally { setBusy(false); }
  };

  return (
    <View className="gap-4">
      <View className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
        <View className="flex-row items-center gap-2">
          <Ionicons name="shield-checkmark-outline" size={18} color="#047857" />
          <Text className="text-sm font-bold text-emerald-900">Android On-Device Privacy Disclosure</Text>
        </View>
        <Text className="mt-1 text-xs leading-4 text-emerald-800">
          MoneyCheck uses Android NotificationListenerService solely to detect banking & e-wallet transaction alerts (VCB, TCB, MBBank, ACB, MoMo, ZaloPay) 100% locally on your device. Raw notification text is never uploaded or shared.
        </Text>
        <View className="mt-3 flex-row gap-2">
          <Pressable disabled={busy} onPress={() => void testNotification(SAMPLE_VCB)} className="flex-1 items-center rounded-xl bg-brand-700 py-2.5"><Text className="text-xs font-semibold text-white">Test VCB Sample</Text></Pressable>
          <Pressable disabled={busy} onPress={() => void testNotification(SAMPLE_MOMO)} className="flex-1 items-center rounded-xl bg-slate-900 py-2.5"><Text className="text-xs font-semibold text-white">Test MoMo Sample</Text></Pressable>
        </View>
        <Pressable disabled={busy} onPress={() => void handleRefreshRules()} className="mt-2 items-center rounded-xl border border-emerald-300 bg-white py-2">
          <Text className="text-xs font-semibold text-emerald-900">Refresh Bank Rules ({ruleCount} active)</Text>
        </Pressable>
      </View>

      <View className="rounded-2xl border border-slate-200 bg-white p-4">
        <View className="flex-row items-center gap-2">
          <Ionicons name="link-outline" size={18} color="#0F766E" />
          <Text className="text-sm font-bold text-slate-900">iOS Apple Shortcuts & Deep Link</Text>
        </View>
        <Text className="mt-1 text-xs text-slate-500">
          {Platform.OS === 'ios' ? 'Create an iOS Automation ("Open URL")' : 'On iOS, trigger drafts via Apple Shortcuts'} using this URL scheme:
        </Text>
        <View className="mt-2.5 rounded-xl bg-slate-100 p-3"><Text selectable className="font-mono text-[11px] text-slate-800">{shortcutTemplate}</Text></View>
        <Pressable onPress={() => void Linking.openURL(shortcutTemplate)} className="mt-3 items-center rounded-xl border border-slate-200 bg-slate-50 py-2.5">
          <Text className="text-xs font-semibold text-slate-800">Test Deep Link Locally</Text>
        </Pressable>
      </View>
    </View>
  );
}
