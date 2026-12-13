import React from 'react';
import { Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, type Href } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { PRO_FEATURES } from '@moneycheck/shared';
import { ProGate } from '../../components/ProGate';
import { useEntitlement } from '../../hooks/useEntitlement';
import { useI18n } from '../../hooks/useI18n';
import { useEntitlementStore } from '../../services/entitlements';
import { IS_TEST_MODE } from '../../services/testMode';

interface MenuRowProps {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  onPress: () => void;
}

function MenuRow({ icon, title, subtitle, onPress }: MenuRowProps) {
  return (
    <Pressable
      onPress={onPress}
      className="flex-row items-center gap-3 px-4 py-3.5 active:bg-slate-50"
    >
      <View className="h-9 w-9 items-center justify-center rounded-xl bg-slate-100">
        <Ionicons name={icon} size={18} color="#334155" />
      </View>
      <View className="flex-1">
        <Text className="text-sm font-semibold text-slate-900">{title}</Text>
        <Text className="text-xs text-slate-500">{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color="#94A3B8" />
    </Pressable>
  );
}

export default function MoreScreen() {
  const router = useRouter();
  const { isPro, state, openPaywall } = useEntitlement();
  const { t } = useI18n();
  const setDevProOverride = useEntitlementStore((s) => s.setDevProOverride);
  const handlePreviewTrial = async () => {
    await useEntitlementStore.getState().clearEntitlementCache();
    await SecureStore.deleteItemAsync('moneycheck_trial_meta_v1').catch(() => undefined);
    useEntitlementStore.setState({ hydrated: true, trialUsed: false, trialPromptDismissedAt: null });
    router.push('/(tabs)');
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="border-b border-slate-200 bg-white px-4 py-3.5">
        <Text className="text-xl font-bold text-slate-900">{t('tabs.more')}</Text>
        <Text className="mt-0.5 text-xs text-slate-500">{t('more.subtitle')}</Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        {/* Buy Pro Banner */}
        <Pressable
          onPress={() => openPaywall()}
          className={`rounded-2xl p-4 ${
            isPro ? 'bg-brand-700' : 'bg-amber-600'
          }`}
        >
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <View className="flex-row items-center gap-1.5">
                <Ionicons
                  name={isPro ? 'shield-checkmark' : 'diamond'}
                  size={18}
                  color="#FFFFFF"
                />
                <Text className="text-base font-bold text-white">
                  {isPro ? t('more.proActive') : t('paywall.title')}
                </Text>
              </View>
              <Text className="mt-1 text-xs text-white/90">
                {isPro
                  ? `Plan: ${state.promoLabel ?? state.planType ?? 'Pro'}${state.expiresAt ? ` • Until ${new Date(state.expiresAt).toLocaleDateString()}` : ' • Forever'}`
                  : 'Cloud sync across devices, R2 receipt backup, AI OCR & bulk export.'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </View>
        </Pressable>

        {/* Wallets & Core Tools */}
        <View className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <MenuRow
            icon="wallet-outline"
            title={t('more.walletsAccounts')}
            subtitle="Cash, Bank, E-Wallets & Adjustments"
            onPress={() => router.push('/wallets')}
          />
          <View className="h-px bg-slate-100" />
          <MenuRow
            icon="pricetags-outline"
            title={t('more.categoriesEvents')}
            subtitle="Vietnamese & English categories + trip budgets"
            onPress={() => router.push('/categories' as Href)}
          />
          <View className="h-px bg-slate-100" />
          <MenuRow
            icon="flag-outline"
            title={t('more.savingsGoals')}
            subtitle="Track targets, projections & deposits"
            onPress={() => router.push('/goals')}
          />
          <View className="h-px bg-slate-100" />
          <MenuRow
            icon="repeat-outline"
            title={t('more.recurringBills')}
            subtitle="Scheduled entries & one-tap posting"
            onPress={() => router.push('/recurring')}
          />
          <View className="h-px bg-slate-100" />
          <MenuRow
            icon="people-outline"
            title={t('more.debtLedger')}
            subtitle="Track receivables, payables & repayments"
            onPress={() => router.push('/debts')}
          />
          <View className="h-px bg-slate-100" />
          <MenuRow
            icon="scan-outline"
            title={t('more.smartImport')}
            subtitle="Draft inbox, receipt OCR, bank & iOS Shortcuts"
            onPress={() => router.push('/smart-import' as Href)}
          />
          <View className="h-px bg-slate-100" />
          <MenuRow
            icon="cloud-upload-outline"
            title={t('more.cloudSyncBackup')}
            subtitle="Account, delta sync & free JSON/CSV exports"
            onPress={() => router.push('/sync-settings')}
          />
        </View>

        {/* Cloud Sync (Pro Gated) */}
        <View className="mt-4">
          <ProGate
            feature="cloud_sync"
            title={PRO_FEATURES.cloud_sync.label}
            description={PRO_FEATURES.cloud_sync.description}
          >
            <Pressable
              onPress={() => router.push('/sync-settings')}
              className="rounded-2xl border border-brand-200 bg-brand-50 p-4 active:bg-brand-100"
            >
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-center gap-2">
                  <Ionicons name="cloud-done-outline" size={20} color="#0F766E" />
                  <Text className="text-sm font-semibold text-brand-900">
                    Cloud Sync & Backup Ready
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color="#0F766E" />
              </View>
              <Text className="mt-1 text-xs text-brand-800">
                Tap to sign in, run Cloudflare delta sync, or export local backups.
              </Text>
            </Pressable>
          </ProGate>
        </View>

        {/* Security, Language & Attribution */}
        <View className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <MenuRow
            icon="shield-checkmark-outline"
            title={t('more.securityLanguage')}
            subtitle="App PIN lock, privacy blur & Tiếng Việt / English"
            onPress={() => router.push('/security' as Href)}
          />
          <View className="h-px bg-slate-100" />
          <MenuRow
            icon="document-text-outline"
            title={t('more.openSourceLicenses')}
            subtitle="Commercial-safe MIT / Apache-2.0 / BSD notices"
            onPress={() => router.push('/licenses' as Href)}
          />
        </View>

        {/* Dev / Friend-Test Pro Entitlement Toggle */}
        {IS_TEST_MODE ? (
          <View className="mt-4 rounded-2xl border border-dashed border-slate-300 bg-slate-100 p-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-3">
                <Text className="text-xs font-bold uppercase tracking-wider text-slate-600">
                  Developer Mode
                </Text>
                <Text className="mt-0.5 text-sm font-semibold text-slate-900">
                  Simulate MoneyCheck Pro
                </Text>
                <Text className="text-xs text-slate-500">
                  Persists in SecureStore to test Free vs Pro gates offline.
                </Text>
              </View>
              <Switch
                value={isPro}
                onValueChange={(next) => void setDevProOverride(next)}
                trackColor={{ false: '#CBD5E1', true: '#14B8A6' }}
                thumbColor="#FFFFFF"
              />
            </View>
            <Pressable
              onPress={() => void handlePreviewTrial()}
              className="mt-3 items-center rounded-xl border border-amber-300 bg-amber-50 py-2 active:bg-amber-100"
            >
              <Text className="text-xs font-bold text-amber-900">
                Reset & Preview 3-Day Trial
              </Text>
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
