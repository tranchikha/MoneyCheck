import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as SecureStore from 'expo-secure-store';
import { PRO_FEATURES, type EntitlementState, type ProFeatureKey } from '@moneycheck/shared';
import { useEntitlement } from '../hooks/useEntitlement';
import { useEntitlementStore } from '../services/entitlements';
import { API_BASE_URL, refreshAccessToken, useAuthStore } from '../services/auth';

type PlanId = 'monthly' | 'yearly' | 'lifetime';

interface PlanOption {
  id: PlanId;
  title: string;
  price: string;
  subtitle: string;
  badge?: string;
}

const PLAN_OPTIONS: PlanOption[] = [
  {
    id: 'monthly',
    title: 'Monthly',
    price: '$2.99 / mo',
    subtitle: '3-day free trial, then $2.99/mo. Cancel anytime.',
    badge: '3 Days Free',
  },
  {
    id: 'yearly',
    title: 'Yearly',
    price: '$19.99 / yr',
    subtitle: 'Save 44% — just $1.67 per month',
    badge: 'Best Value',
  },
  {
    id: 'lifetime',
    title: 'Lifetime Pro',
    price: '$49.99',
    subtitle: 'One-time purchase, own Pro forever',
  },
];

const FEATURE_LIST: ProFeatureKey[] = [
  'cloud_sync',
  'r2_receipts',
  'ai_ocr',
  'unlimited_budgets',
  'unlimited_goals',
  'bulk_export',
];

export default function PaywallModal() {
  const router = useRouter();
  const params = useLocalSearchParams<{ feature?: string }>();
  const { isPro, isRefreshing, restorePurchases } = useEntitlement();
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('monthly');
  const [syncingServer, setSyncingServer] = useState(false);

  const highlightedFeature =
    params.feature && params.feature in PRO_FEATURES
      ? PRO_FEATURES[params.feature as ProFeatureKey]
      : null;

  const handleSubscribe = async () => {
    if (selectedPlan === 'monthly' && !useEntitlementStore.getState().trialUsed) {
      await useEntitlementStore.getState().startFreeTrial();
      Alert.alert(
        '3-Day Free Trial Started',
        'MoneyCheck Pro is unlocked free for 3 days! In production, App Store / Google Play auto-renews at $2.99/mo after 3 days unless cancelled.',
      );
      return;
    }
    const plan = PLAN_OPTIONS.find((p) => p.id === selectedPlan);
    Alert.alert(
      'Store Billing Ready',
      `Selected ${plan?.title ?? selectedPlan} (${plan?.price ?? ''}). Complete checkout via App Store / Google Play once production SKUs are published, or sync an active server entitlement below.`,
    );
  };

  const handleSyncServerEntitlement = async () => {
    setSyncingServer(true);
    try {
      const token = useAuthStore.getState().accessToken ?? (await refreshAccessToken());
      if (!token) {
        Alert.alert('Sign In Required', 'Sign in under Cloud Sync & Backup to verify your MoneyCheck Pro server entitlement.');
        return;
      }
      const res = await fetch(`${API_BASE_URL}/billing/entitlement`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const next = (await res.json()) as EntitlementState;
      if (next.tier !== 'free' && next.tier !== 'pro') throw new Error('Invalid entitlement response');
      await SecureStore.setItemAsync('moneycheck_entitlement_cache_v1', JSON.stringify(next)).catch(() => undefined);
      useEntitlementStore.setState({ state: next, hydrated: true });
      Alert.alert('Entitlement Synced', next.tier === 'pro' ? 'Your MoneyCheck Pro entitlement is active.' : 'Synced: Free tier active. All local data remains unlocked and exportable.');
    } catch (err) {
      Alert.alert('Sync Failed', err instanceof Error ? err.message : 'Unable to reach billing server.');
    } finally {
      setSyncingServer(false);
    }
  };

  const handleRestore = async () => {
    const result = await restorePurchases();
    Alert.alert(
      'Restore Purchases',
      result.tier === 'pro'
        ? 'Your MoneyCheck Pro entitlement is active.'
        : 'No previous Pro purchases were found for this account.',
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      {/* Header */}
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          className="h-9 w-9 items-center justify-center rounded-full bg-slate-100"
          accessibilityLabel="Close paywall"
        >
          <Ionicons name="close" size={20} color="#334155" />
        </Pressable>
        <Text className="text-base font-bold text-slate-900">MoneyCheck Pro</Text>
        <View className="w-9" />
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 56 }}>
        {/* Hero */}
        <View className="items-center">
          <View className="h-14 w-14 items-center justify-center rounded-2xl bg-amber-100">
            <Ionicons name="diamond" size={28} color="#D97706" />
          </View>
          <Text className="mt-3 text-center text-2xl font-bold text-slate-900">
            {isPro ? 'You Are on MoneyCheck Pro' : 'Upgrade to MoneyCheck Pro'}
          </Text>
          <Text className="mt-1.5 text-center text-sm text-slate-600">
            {highlightedFeature
              ? `Unlock ${highlightedFeature.label} and all Pro capabilities.`
              : 'Sync across devices, back up receipts, and plan without limits.'}
          </Text>
        </View>

        {/* Feature Checklist */}
        <View className="mt-5 rounded-2xl border border-slate-200 bg-white p-4">
          {FEATURE_LIST.map((key, idx) => {
            const meta = PRO_FEATURES[key];
            return (
              <View
                key={key}
                className={`flex-row items-start gap-3 ${idx > 0 ? 'mt-3' : ''}`}
              >
                <Ionicons
                  name="checkmark-circle"
                  size={18}
                  color="#0F766E"
                  style={{ marginTop: 1 }}
                />
                <View className="flex-1">
                  <Text className="text-sm font-semibold text-slate-900">
                    {meta.label}
                  </Text>
                  <Text className="text-xs text-slate-500">{meta.description}</Text>
                </View>
              </View>
            );
          })}
        </View>

        {/* Plan Cards */}
        <View className="mt-5 gap-3">
          {PLAN_OPTIONS.map((plan) => {
            const active = selectedPlan === plan.id;
            return (
              <Pressable
                key={plan.id}
                onPress={() => setSelectedPlan(plan.id)}
                className={`rounded-2xl border-2 p-4 ${
                  active
                    ? 'border-brand-700 bg-brand-50/70'
                    : 'border-slate-200 bg-white'
                }`}
              >
                <View className="flex-row items-center justify-between">
                  <View className="flex-row items-center gap-2">
                    <Text className="text-base font-bold text-slate-900">
                      {plan.title}
                    </Text>
                    {plan.badge ? (
                      <View className="rounded-full bg-amber-500 px-2 py-0.5">
                        <Text className="text-[10px] font-bold uppercase text-white">
                          {plan.badge}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                  <Text className="text-base font-bold text-brand-700">
                    {plan.price}
                  </Text>
                </View>
                <Text className="mt-1 text-xs text-slate-600">{plan.subtitle}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* Subscribe CTA */}
        <Pressable
          onPress={() => void handleSubscribe()}
          disabled={isPro}
          className={`mt-6 items-center justify-center rounded-2xl py-4 ${
            isPro ? 'bg-slate-300' : 'bg-brand-700 active:bg-brand-800'
          }`}
        >
          <Text className="text-base font-semibold text-white">
            {isPro
              ? 'Pro Already Active'
              : selectedPlan === 'monthly'
                ? 'Start 3-Day Free Trial ($2.99/mo after)'
                : 'Continue'}
          </Text>
        </Pressable>

        {/* Restore Purchases & Server Sync */}
        <View className="mt-3 flex-row items-center justify-center gap-6 py-2">
          <Pressable onPress={() => void handleRestore()} disabled={isRefreshing || syncingServer} className="py-1">
            {isRefreshing ? <ActivityIndicator size="small" color="#0F766E" /> : <Text className="text-sm font-semibold text-brand-700">Restore Purchases</Text>}
          </Pressable>
          <Pressable onPress={() => void handleSyncServerEntitlement()} disabled={syncingServer || isRefreshing} className="py-1">
            {syncingServer ? <ActivityIndicator size="small" color="#0F766E" /> : <Text className="text-sm font-semibold text-brand-700">Sync Server Entitlement</Text>}
          </Pressable>
        </View>

        {/* Graceful Downgrade Guarantee */}
        <Text className="mt-2 text-center text-xs leading-5 text-slate-500">
          Your local data always belongs to you. Pro includes a 14-day offline grace window,
          and if a subscription ever expires, MoneyCheck never locks or deletes your offline
          transactions, wallets, or free local JSON/CSV exports.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
