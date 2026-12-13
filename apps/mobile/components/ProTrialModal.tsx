import React from 'react';
import { Alert, Modal, Pressable, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { PRO_FEATURES, PRO_MONTHLY_PRICE_USD, PRO_TRIAL_DAYS } from '@moneycheck/shared';
import { useI18n } from '../hooks/useI18n';
import { useEntitlementStore } from '../services/entitlements';

const HIGHLIGHTS = [
  { key: PRO_FEATURES.cloud_sync.key, en: PRO_FEATURES.cloud_sync.label, vi: 'Đồng bộ đám mây đa thiết bị' },
  { key: PRO_FEATURES.r2_receipts.key, en: PRO_FEATURES.r2_receipts.label, vi: 'Sao lưu ảnh hóa đơn đám mây' },
  { key: PRO_FEATURES.ai_ocr.key, en: PRO_FEATURES.ai_ocr.label, vi: 'Quét hóa đơn thông minh AI' },
];

export function ProTrialModal() {
  const router = useRouter();
  const { t, locale } = useI18n();
  const isVi = locale === 'vi';
  const visible = useEntitlementStore((s) => s.shouldShowTrialPrompt());
  const startFreeTrial = useEntitlementStore((s) => s.startFreeTrial);
  const dismissTrialPrompt = useEntitlementStore((s) => s.dismissTrialPrompt);

  const handleStartTrial = async () => {
    await startFreeTrial();
    Alert.alert(
      isVi ? `Đã kích hoạt dùng thử Pro ${PRO_TRIAL_DAYS} ngày` : `${PRO_TRIAL_DAYS}-Day Pro Trial Active`,
      isVi
        ? `Trải nghiệm đầy đủ MoneyCheck Pro miễn phí trong ${PRO_TRIAL_DAYS} ngày! Sau đó $${PRO_MONTHLY_PRICE_USD.toFixed(2)}/tháng qua App Store / Google Play. Hủy bất cứ lúc nào.`
        : `Enjoy full MoneyCheck Pro free for ${PRO_TRIAL_DAYS} days! After trial, $${PRO_MONTHLY_PRICE_USD.toFixed(2)}/month via App Store / Google Play. Cancel anytime.`,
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
                {t('trial.trialBadge')}
              </Text>
            </View>
            <Text className="mt-2.5 text-center text-xl font-bold text-slate-900">
              {t('trial.trialTitle')}
            </Text>
            <Text className="mt-1 text-center text-xs text-slate-600">
              {t('trial.trialSubtitle')}
            </Text>
          </View>

          <View className="mt-4 gap-2.5 rounded-2xl bg-slate-50 p-3.5">
            {HIGHLIGHTS.map((item) => (
              <View key={item.key} className="flex-row items-center gap-2.5">
                <Ionicons name="checkmark-circle" size={18} color="#0F766E" />
                <Text className="flex-1 text-xs font-semibold text-slate-800">
                  {isVi ? item.vi : item.en}
                </Text>
              </View>
            ))}
          </View>

          <Pressable onPress={() => void handleStartTrial()} className="mt-5 items-center rounded-2xl bg-brand-700 py-3.5 active:bg-brand-800">
            <Text className="text-sm font-bold text-white">{t('trial.trialCta')}</Text>
          </Pressable>

          <Text className="mt-2 text-center text-[11px] leading-4 text-slate-500">
            {isVi
              ? `Miễn phí ${PRO_TRIAL_DAYS} ngày, sau đó $${PRO_MONTHLY_PRICE_USD.toFixed(2)}/tháng nếu không hủy trước 24 giờ. ${t('paywall.localDataSafe')}`
              : `Free for ${PRO_TRIAL_DAYS} days, then $${PRO_MONTHLY_PRICE_USD.toFixed(2)}/month unless cancelled at least 24h before trial ends. ${t('paywall.localDataSafe')}`}
          </Text>

          <View className="mt-3 flex-row items-center justify-between pt-1">
            <Pressable
              onPress={() => {
                void dismissTrialPrompt();
                router.push('/paywall');
              }}
              className="py-1.5"
            >
              <Text className="text-xs font-semibold text-brand-700">{t('trial.seeAllPlans')}</Text>
            </Pressable>
            <Pressable onPress={() => void dismissTrialPrompt()} className="py-1.5">
              <Text className="text-xs font-semibold text-slate-500">{t('trial.continueFree')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
