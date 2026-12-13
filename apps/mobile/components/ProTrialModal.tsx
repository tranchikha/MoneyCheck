import React from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PRO_FEATURES, PRO_MONTHLY_PRICE_USD, PRO_TRIAL_DAYS } from '@moneycheck/shared';
import { useEntitlementStore } from '../services/entitlements';

const HIGHLIGHTS = [PRO_FEATURES.cloud_sync, PRO_FEATURES.r2_receipts, PRO_FEATURES.ai_ocr];

export function ProTrialModal() {
  const router = useRouter();
  const visible = useEntitlementStore((s) => s.shouldShowTrialPrompt());
  const startFreeTrial = useEntitlementStore((s) => s.startFreeTrial);
  const dismissTrialPrompt = useEntitlementStore((s) => s.dismissTrialPrompt);

  const handleStartTrial = async () => {
    await startFreeTrial();
    Alert.alert(
      `${PRO_TRIAL_DAYS}-Day Pro Trial Active`,
      `Enjoy full MoneyCheck Pro free for ${PRO_TRIAL_DAYS} days! After trial, $${PRO_MONTHLY_PRICE_USD.toFixed(2)}/month via App Store / Google Play. Cancel anytime.`,
    );
  };

  if (!visible) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => void dismissTrialPrompt()}>
      <View className="flex-1 items-center justify-center bg-slate-900/60 px-5">
        <View className="w-full max-w-sm rounded-3xl bg-white p-6">
          <View className="items-center">
            <View className="h-14 w-14 items-center justify-center rounded-2xl bg-amber-100">
              <Ionicons name="diamond" size={28} color="#D97706" />
            </View>
            <View className="mt-3 rounded-full bg-emerald-100 px-3 py-1">
              <Text className="text-xs font-bold uppercase text-emerald-800">
                {PRO_TRIAL_DAYS}-Day Free Trial
              </Text>
            </View>
            <Text className="mt-2.5 text-center text-xl font-bold text-slate-900">
              Try MoneyCheck Pro Free
            </Text>
            <Text className="mt-1 text-center text-xs text-slate-600">
              Test every Pro tool for {PRO_TRIAL_DAYS} days before deciding—then just ${PRO_MONTHLY_PRICE_USD.toFixed(2)}/mo.
            </Text>
          </View>

          <View className="mt-4 gap-2.5 rounded-2xl bg-slate-50 p-3.5">
            {HIGHLIGHTS.map((item) => (
              <View key={item.key} className="flex-row items-center gap-2.5">
                <Ionicons name="checkmark-circle" size={18} color="#0F766E" />
                <Text className="flex-1 text-xs font-semibold text-slate-800">{item.label}</Text>
              </View>
            ))}
          </View>

          <Pressable onPress={() => void handleStartTrial()} className="mt-5 items-center rounded-2xl bg-brand-700 py-3.5 active:bg-brand-800">
            <Text className="text-sm font-bold text-white">Start {PRO_TRIAL_DAYS}-Day Free Trial</Text>
          </Pressable>

          <Text className="mt-2 text-center text-[11px] leading-4 text-slate-500">
            Free for {PRO_TRIAL_DAYS} days, then ${PRO_MONTHLY_PRICE_USD.toFixed(2)}/month unless cancelled at least 24h before trial ends. Local data is never locked.
          </Text>

          <View className="mt-3 flex-row items-center justify-between pt-1">
            <Pressable
              onPress={() => {
                void dismissTrialPrompt();
                router.push('/paywall');
              }}
              className="py-1.5"
            >
              <Text className="text-xs font-semibold text-brand-700">See All Plans</Text>
            </Pressable>
            <Pressable onPress={() => void dismissTrialPrompt()} className="py-1.5">
              <Text className="text-xs font-semibold text-slate-500">Continue Free</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
