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
import { PRO_FEATURES, type ProFeatureKey } from '@moneycheck/shared';
import { useEntitlement } from '../hooks/useEntitlement';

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
    subtitle: 'Flexible monthly billing, cancel anytime',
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
  const [selectedPlan, setSelectedPlan] = useState<PlanId>('yearly');

  const highlightedFeature =
    params.feature && params.feature in PRO_FEATURES
      ? PRO_FEATURES[params.feature as ProFeatureKey]
      : null;

  const handleSubscribe = () => {
    const plan = PLAN_OPTIONS.find((p) => p.id === selectedPlan);
    Alert.alert(
      'In-App Purchases Reserved',
      `Selected ${plan?.title ?? selectedPlan} (${plan?.price ?? ''}). StoreKit 2 & Google Play Billing via RevenueCat will be activated in Phase 7.`,
    );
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

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 36 }}>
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
          onPress={handleSubscribe}
          disabled={isPro}
          className={`mt-6 items-center justify-center rounded-2xl py-4 ${
            isPro ? 'bg-slate-300' : 'bg-brand-700 active:bg-brand-800'
          }`}
        >
          <Text className="text-base font-semibold text-white">
            {isPro ? 'Pro Already Active' : 'Continue'}
          </Text>
        </Pressable>

        {/* Restore Purchases (App Store Requirement) */}
        <Pressable
          onPress={() => void handleRestore()}
          disabled={isRefreshing}
          className="mt-3 flex-row items-center justify-center py-2.5"
        >
          {isRefreshing ? (
            <ActivityIndicator size="small" color="#0F766E" />
          ) : (
            <Text className="text-sm font-semibold text-brand-700">
              Restore Purchases
            </Text>
          )}
        </Pressable>

        {/* Graceful Downgrade Guarantee */}
        <Text className="mt-2 text-center text-xs leading-5 text-slate-500">
          Your local data always belongs to you. If a Pro subscription ever expires,
          MoneyCheck never locks or deletes your offline transactions or local exports.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}
