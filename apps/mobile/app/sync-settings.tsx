import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { PRO_FEATURES } from '@moneycheck/shared';
import { ProGate } from '../components/ProGate';
import { deleteCloudAccount, signInWithOidc, signOut, useAuthStore, type OidcProvider } from '../services/auth';
import { exportBackupJson, exportTransactionsCsv } from '../services/backup';
import { flushReceiptQueue, getPendingReceiptCount } from '../services/mediaQueue';
import { getLastSyncedAt, runDeltaSync, upgradeGuestToUser } from '../services/syncEngine';
import { useEntitlement } from '../hooks/useEntitlement';
import { useI18n } from '../hooks/useI18n';

const SYNC_KEYS = ['dashboard', 'wallets', 'transactions', 'budgets', 'goals', 'recurring', 'debts'];
export default function SyncSettingsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { t, locale } = useI18n();
  const { isEntitled: canCloudSync, openPaywall } = useEntitlement('cloud_sync');
  const { isGuest, userId, provider } = useAuthStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [meta, setMeta] = useState<{ ts: number | null; n: number }>({ ts: null, n: 0 });
  const refreshMeta = async () => { const [ts, n] = await Promise.all([getLastSyncedAt(), getPendingReceiptCount()]); setMeta({ ts, n }); };
  useEffect(() => { void refreshMeta(); }, []);

  const run = (key: string, fn: () => Promise<void>) => { setBusy(key); void fn().catch((e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Action failed')).finally(() => setBusy(null)); };
  const onOidc = (p: OidcProvider) => run(p, async () => {
    const tok = process.env.EXPO_PUBLIC_DEV_OIDC_TOKEN;
    if (!tok) { Alert.alert(`Sign in with ${p === 'apple' ? 'Apple' : 'Google'}`, 'Configure native OIDC credentials in EAS build to sign in.'); return; }
    const s = await signInWithOidc(p, tok);
    if (s.userId) await upgradeGuestToUser(s.userId);
    Alert.alert('Signed In', `Connected via ${p} and upgraded local guest records.`);
  });
  const onSync = () => run('sync', async () => {
    const [res, media] = [await runDeltaSync(), await flushReceiptQueue()];
    await Promise.all(SYNC_KEYS.map((k) => qc.invalidateQueries({ queryKey: [k] })));
    await refreshMeta();
    Alert.alert('Sync Complete', `Pushed ${res.pushed}, pulled ${res.pulled}. Receipts uploaded: ${media.uploaded} (${media.remaining} queued).`);
  });
  const onDeleteCloud = () => Alert.alert('Delete Account & Cloud Data', 'Permanently delete your cloud account and synced copies? Local device data stays intact.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete Cloud Data', style: 'destructive', onPress: () => run('del', async () => { await deleteCloudAccount(); Alert.alert('Deleted', 'Cloud account and data removed.'); }) },
  ]);

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <Pressable onPress={() => router.back()} hitSlop={8}><Ionicons name="arrow-back" size={22} color="#0F172A" /></Pressable>
        <View><Text className="text-lg font-bold text-slate-900">{t('more.cloudSyncBackup')}</Text><Text className="text-xs text-slate-500">{t('sync.subtitle')}</Text></View>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: 36 }}>
        <View className="rounded-2xl border border-slate-200 bg-white p-4">
          <Text className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('sync.account')}</Text>
          <Text className="mt-1 text-base font-bold text-slate-900">{isGuest ? t('sync.guestMode') : `${provider ?? 'OIDC'}`}</Text>
          <Text className="mt-0.5 text-xs text-slate-500">{isGuest ? 'Sign in to link your local ledger for multi-device backup.' : `User ID: ${userId}`}</Text>
          {isGuest ? (<View className="mt-3 flex-row gap-2"><Pressable disabled={!!busy} onPress={() => onOidc('google')} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2.5"><Ionicons name="logo-google" size={16} color="#FFF" /><Text className="text-xs font-semibold text-white">Google</Text></Pressable><Pressable disabled={!!busy} onPress={() => onOidc('apple')} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2.5"><Ionicons name="logo-apple" size={16} color="#0F172A" /><Text className="text-xs font-semibold text-slate-900">Apple</Text></Pressable></View>) : (<Pressable disabled={!!busy} onPress={() => run('out', signOut)} className="mt-3 items-center rounded-xl border border-slate-300 py-2.5"><Text className="text-xs font-semibold text-slate-700">{t('sync.signOut')}</Text></Pressable>)}
        </View>
        <View className={`rounded-2xl border p-4 ${canCloudSync ? 'border-brand-200 bg-white' : 'border-slate-200 bg-slate-100 opacity-60'}`}>
          <View className="flex-row items-center justify-between">
            <Text className={`text-sm font-bold ${canCloudSync ? 'text-slate-900' : 'text-slate-500'}`}>{t('sync.title')}</Text>
            {canCloudSync ? (
              <Ionicons name="cloud-done-outline" size={20} color="#0F766E" />
            ) : (
              <Pressable onPress={() => openPaywall('cloud_sync')} className="flex-row items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5">
                <Ionicons name="lock-closed" size={11} color="#64748B" /><Text className="text-[11px] font-bold text-slate-600">PRO</Text>
              </Pressable>
            )}
          </View>
          <Text className={`mt-1 text-xs ${canCloudSync ? 'text-slate-500' : 'text-slate-400'}`}>
            {canCloudSync
              ? `${t('sync.lastSynced')}: ${meta.ts ? new Date(meta.ts).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US') : '—'} • ${meta.n} queued receipts`
              : PRO_FEATURES.cloud_sync.description}
          </Text>
          <Pressable
            disabled={!!busy}
            onPress={() => (canCloudSync ? onSync() : openPaywall('cloud_sync'))}
            className={`mt-3 flex-row items-center justify-center gap-2 rounded-xl py-2.5 ${canCloudSync ? 'bg-brand-700' : 'bg-slate-300'}`}
          >
            {busy === 'sync' ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Ionicons name={canCloudSync ? 'sync-outline' : 'lock-closed'} size={16} color={canCloudSync ? '#FFF' : '#64748B'} />
            )}
            <Text className={`text-sm font-semibold ${canCloudSync ? 'text-white' : 'text-slate-600'}`}>
              {canCloudSync ? (busy === 'sync' ? t('sync.syncing') : t('sync.now')) : t('ocr.unlockPro')}
            </Text>
          </Pressable>
        </View>
        <ProGate feature="cloud_sync" title={PRO_FEATURES.cloud_sync.label} description={PRO_FEATURES.cloud_sync.description}>
          <View />
        </ProGate>
        <View className="rounded-2xl border border-slate-200 bg-white p-4">
          <Text className="text-sm font-bold text-slate-900">{t('sync.localBackup')}</Text><Text className="mt-0.5 text-xs text-slate-500">{t('sync.localBackupDesc')}</Text>
          <View className="mt-3 flex-row gap-2"><Pressable disabled={!!busy} onPress={() => run('json', async () => { const r = await exportBackupJson(); Alert.alert('JSON Exported', `Saved ${r.rowCount} records to:\n${r.fileUri}`); })} className="flex-1 items-center rounded-xl bg-slate-100 py-2.5"><Text className="text-xs font-semibold text-slate-800">Export JSON</Text></Pressable><Pressable disabled={!!busy} onPress={() => run('csv', async () => { const r = await exportTransactionsCsv(); Alert.alert('CSV Exported', `Saved ${r.rowCount} transactions to:\n${r.fileUri}`); })} className="flex-1 items-center rounded-xl bg-slate-100 py-2.5"><Text className="text-xs font-semibold text-slate-800">Export CSV</Text></Pressable></View>
        </View>
        <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
          <Text className="text-sm font-bold text-rose-800">{t('sync.dangerZone')}</Text><Text className="mt-0.5 text-xs text-rose-700">Permanently purge your cloud account and synced cloud copies.</Text>
          <Pressable disabled={!!busy || isGuest} onPress={onDeleteCloud} className={`mt-3 items-center rounded-xl py-2.5 ${isGuest ? 'bg-rose-200' : 'bg-rose-600'}`}><Text className="text-xs font-semibold text-white">{t('security.deleteAccount')}</Text></Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}