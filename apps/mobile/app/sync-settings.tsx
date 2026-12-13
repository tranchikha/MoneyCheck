import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { PRO_FEATURES } from '@moneycheck/shared';
import { ProGate } from '../components/ProGate';
import { CloudAccountCard } from '../components/sync/CloudAccountCard';
import { LocalBackupCard } from '../components/sync/LocalBackupCard';
import { deleteCloudAccount, signInWithEmail, signInWithOidc, signOut, useAuthStore, type OidcProvider } from '../services/auth';
import { useEntitlementStore } from '../services/entitlements';
import { exportBackupJson, exportTransactionsCsv, listLocalBackups, restoreLocalBackupFile, shareBackupContent, type LocalBackupFile } from '../services/backup';
import { flushReceiptQueue, getPendingReceiptCount } from '../services/mediaQueue';
import { AUTO_SYNC_INTERVAL_MS, getLastSyncedAt, getPendingSyncCount, runDeltaSync, upgradeGuestToUser, useSyncStore } from '../services/syncEngine';
import { useEntitlement } from '../hooks/useEntitlement';
import { useI18n } from '../hooks/useI18n';

const SYNC_KEYS = ['dashboard', 'wallets', 'transactions', 'budgets', 'goals', 'recurring', 'debts'];
export default function SyncSettingsScreen() {
  const router = useRouter();
  const qc = useQueryClient();
  const { t, locale } = useI18n();
  const { isEntitled: canCloudSync, openPaywall } = useEntitlement('cloud_sync');
  const { isGuest } = useAuthStore();
  const [busy, setBusy] = useState<string | null>(null);
  const { lastSyncedAt: storeTs, pendingCount: storePending, isSyncing: autoSyncing } = useSyncStore();
  const [meta, setMeta] = useState<{ ts: number | null; n: number; pending: number }>({ ts: null, n: 0, pending: 0 });
  const [backups, setBackups] = useState<LocalBackupFile[]>([]);
  const refreshMeta = useCallback(async () => {
    const [ts, n, pending, files] = await Promise.all([getLastSyncedAt(), getPendingReceiptCount(), getPendingSyncCount(), listLocalBackups()]);
    setMeta({ ts, n, pending });
    useSyncStore.setState({ lastSyncedAt: ts, pendingCount: pending });
    setBackups(files);
  }, []);
  useFocusEffect(useCallback(() => { void refreshMeta(); }, [refreshMeta]));
  const displayTs = storeTs ?? meta.ts;
  const displayPending = storeTs !== null ? storePending : meta.pending;

  const invalidateAll = () => Promise.all(SYNC_KEYS.map((k) => qc.invalidateQueries({ queryKey: [k] })));
  const run = (key: string, fn: () => Promise<void>) => { setBusy(key); void fn().catch((e: unknown) => Alert.alert('Error', e instanceof Error ? e.message : 'Action failed')).finally(() => setBusy(null)); };
  const onEmailAuth = (mode: 'login' | 'register', email: string, password: string) => run('email', async () => {
    const s = await signInWithEmail(mode, email, password);
    if (s.userId) await upgradeGuestToUser(s.userId);
    await useEntitlementStore.getState().refreshEntitlement();
    await refreshMeta();
    Alert.alert(mode === 'register' ? 'Account Created' : 'Signed In', `Connected as ${s.email ?? s.userId}. Tap Sync Now to back up to Cloudflare.`);
  });
  const onOidc = (p: OidcProvider) => run(p, async () => {
    const tok = process.env.EXPO_PUBLIC_DEV_OIDC_TOKEN;
    if (!tok) { Alert.alert(`Sign in with ${p === 'apple' ? 'Apple' : 'Google'}`, 'Use Email Sign In above, or configure native OIDC credentials in EAS build.'); return; }
    const s = await signInWithOidc(p, tok);
    if (s.userId) await upgradeGuestToUser(s.userId);
    await refreshMeta();
    Alert.alert('Signed In', `Connected via ${p} and upgraded local guest records.`);
  });
  const onSync = () => run('sync', async () => {
    const [res, media] = [await runDeltaSync(), await flushReceiptQueue()];
    await invalidateAll();
    await refreshMeta();
    Alert.alert('Sync Complete', `Pushed ${res.pushed}, pulled ${res.pulled}. Receipts uploaded: ${media.uploaded} (${media.remaining} queued).`);
  });
  const onRestoreBackup = (file: LocalBackupFile) => Alert.alert('Restore Backup', `Restore records from ${file.name}? Existing records with the same ID will be preserved.`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Restore', onPress: () => run('restore', async () => { const r = await restoreLocalBackupFile(file.fileUri); await invalidateAll(); await refreshMeta(); Alert.alert('Backup Restored', `Imported ${r.imported} records (${r.skipped} already existed).`); }) },
  ]);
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
        <CloudAccountCard
          busy={busy}
          onEmailAuth={onEmailAuth}
          onOidc={onOidc}
          onSignOut={() => run('out', async () => { await signOut(); await useEntitlementStore.getState().clearEntitlementCache(); await useEntitlementStore.getState().refreshEntitlement(); await refreshMeta(); })}
        />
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
              ? `${t('sync.lastSynced')}: ${displayTs ? new Date(displayTs).toLocaleString(locale === 'vi' ? 'vi-VN' : 'en-US') : '—'} • ${displayPending} pending • ${meta.n} receipts • Auto-sync every ${AUTO_SYNC_INTERVAL_MS >= 3_600_000 ? `${Math.round(AUTO_SYNC_INTERVAL_MS / 3_600_000)}h` : `${Math.round(AUTO_SYNC_INTERVAL_MS / 60_000)}m`}`
              : PRO_FEATURES.cloud_sync.description}
          </Text>
          <Pressable
            disabled={!!busy || autoSyncing}
            onPress={() => (canCloudSync ? onSync() : openPaywall('cloud_sync'))}
            className={`mt-3 flex-row items-center justify-center gap-2 rounded-xl py-2.5 ${canCloudSync ? 'bg-brand-700' : 'bg-slate-300'}`}
          >
            {busy === 'sync' || autoSyncing ? (
              <ActivityIndicator size="small" color="#FFF" />
            ) : (
              <Ionicons name={canCloudSync ? 'sync-outline' : 'lock-closed'} size={16} color={canCloudSync ? '#FFF' : '#64748B'} />
            )}
            <Text className={`text-sm font-semibold ${canCloudSync ? 'text-white' : 'text-slate-600'}`}>
              {canCloudSync ? (busy === 'sync' || autoSyncing ? t('sync.syncing') : t('sync.now')) : t('ocr.unlockPro')}
            </Text>
          </Pressable>
        </View>
        <ProGate feature="cloud_sync" title={PRO_FEATURES.cloud_sync.label} description={PRO_FEATURES.cloud_sync.description}>
          <View />
        </ProGate>
        <LocalBackupCard
          busy={busy}
          backups={backups}
          onExportJson={() => run('json', async () => { const r = await exportBackupJson(); await refreshMeta(); await shareBackupContent(r.fileUri, 'MoneyCheck Backup JSON').catch(() => undefined); Alert.alert('JSON Exported', `Saved ${r.rowCount} records locally.`); })}
          onExportCsv={() => run('csv', async () => { const r = await exportTransactionsCsv(); await shareBackupContent(r.fileUri, 'MoneyCheck Transactions CSV').catch(() => undefined); Alert.alert('CSV Exported', `Saved ${r.rowCount} transactions locally.`); })}
          onRestoreFile={onRestoreBackup}
          onShareFile={(f) => run('share', () => shareBackupContent(f.fileUri, f.name))}
        />
        <View className="rounded-2xl border border-rose-200 bg-rose-50 p-4">
          <Text className="text-sm font-bold text-rose-800">{t('sync.dangerZone')}</Text><Text className="mt-0.5 text-xs text-rose-700">Permanently purge your cloud account and synced cloud copies.</Text>
          <Pressable disabled={!!busy || isGuest} onPress={onDeleteCloud} className={`mt-3 items-center rounded-xl py-2.5 ${isGuest ? 'bg-rose-200' : 'bg-rose-600'}`}><Text className="text-xs font-semibold text-white">{t('security.deleteAccount')}</Text></Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}