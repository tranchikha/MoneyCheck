import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import {
  CURRENCIES,
  toMinorUnits,
  type CurrencyCode,
} from '@moneycheck/shared';
import { completeOnboarding } from '../db';
import { useI18nStore } from '../hooks/useI18n';

const SUPPORTED_ONBOARDING_CURRENCIES: CurrencyCode[] = ['VND', 'USD'];
const PAYDAY_PRESETS = [1, 5, 10, 15, 25];

function parseNumericInput(raw: string): number {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return 0;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}

export default function OnboardingScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [reportingCurrency, setReportingCurrency] = useState<CurrencyCode>('VND');
  const [locale, setLocale] = useState<'vi' | 'en'>('vi');
  const [paydayDayOfMonth, setPaydayDayOfMonth] = useState<number>(1);
  const [cashInput, setCashInput] = useState<string>('');
  const [bankInput, setBankInput] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const currencySymbol = CURRENCIES[reportingCurrency]?.symbol ?? reportingCurrency;

  const handleAdjustPayday = (delta: number) => {
    setPaydayDayOfMonth((prev) => Math.min(28, Math.max(1, prev + delta)));
  };

  const handleComplete = async () => {
    if (submitting) return;
    setSubmitting(true);
    try {
      const cashMajor = parseNumericInput(cashInput);
      const bankMajor = parseNumericInput(bankInput);

      const cashInitialMinor = toMinorUnits(cashMajor, reportingCurrency);
      const bankInitialMinor = toMinorUnits(bankMajor, reportingCurrency);

      await completeOnboarding({
        reportingCurrency,
        locale,
        paydayDayOfMonth,
        cashInitialMinor,
        bankInitialMinor,
      });
      await useI18nStore.getState().setLocale(locale);

      queryClient.setQueryData(['onboardingStatus'], true);
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      await queryClient.invalidateQueries({ queryKey: ['wallets'] });
      router.replace('/(tabs)');
    } catch (err) {
      Alert.alert(
        locale === 'vi' ? 'Không thể lưu thiết lập' : 'Setup Error',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          contentContainerStyle={{ padding: 20, paddingBottom: 40 }}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View className="mb-6 items-center">
            <View className="h-14 w-14 items-center justify-center rounded-2xl bg-brand-700">
              <Ionicons name="wallet" size={28} color="#FFFFFF" />
            </View>
            <Text className="mt-3 text-2xl font-bold text-slate-900">
              {locale === 'vi' ? 'Chào mừng đến MoneyCheck' : 'Welcome to MoneyCheck'}
            </Text>
            <Text className="mt-1 text-center text-sm text-slate-500">
              {locale === 'vi'
                ? 'Thiết lập ví và kế hoạch chi tiêu cá nhân trong 30 giây.'
                : 'Set up your wallets and monthly spending cycle in 30 seconds.'}
            </Text>
          </View>

          {/* Language Selection */}
          <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-semibold text-slate-800">
              {locale === 'vi' ? 'Ngôn ngữ / Language' : 'Language / Ngôn ngữ'}
            </Text>
            <View className="mt-3 flex-row gap-3">
              {(
                [
                  { code: 'vi', label: 'Tiếng Việt' },
                  { code: 'en', label: 'English' },
                ] as const
              ).map((item) => {
                const active = locale === item.code;
                return (
                  <Pressable
                    key={item.code}
                    onPress={() => setLocale(item.code)}
                    className={`flex-1 items-center rounded-xl border py-3 ${
                      active
                        ? 'border-brand-700 bg-brand-50'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <Text
                      className={`text-sm font-semibold ${
                        active ? 'text-brand-800' : 'text-slate-600'
                      }`}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Currency Selection */}
          <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-semibold text-slate-800">
              {locale === 'vi' ? 'Đơn vị tiền tệ chính' : 'Primary Currency'}
            </Text>
            <View className="mt-3 flex-row gap-3">
              {SUPPORTED_ONBOARDING_CURRENCIES.map((code) => {
                const active = reportingCurrency === code;
                const meta = CURRENCIES[code];
                return (
                  <Pressable
                    key={code}
                    onPress={() => setReportingCurrency(code)}
                    className={`flex-1 items-center rounded-xl border py-3 ${
                      active
                        ? 'border-brand-700 bg-brand-50'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <Text
                      className={`text-base font-bold ${
                        active ? 'text-brand-800' : 'text-slate-700'
                      }`}
                    >
                      {code} ({meta?.symbol ?? code})
                    </Text>
                    <Text className="mt-0.5 text-xs text-slate-500">
                      {code === 'VND' ? 'Vietnamese Dong' : 'US Dollar'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Payday Day of Month */}
          <View className="mb-4 rounded-2xl border border-slate-200 bg-white p-4">
            <View className="flex-row items-center justify-between">
              <View>
                <Text className="text-sm font-semibold text-slate-800">
                  {locale === 'vi' ? 'Ngày bắt đầu chu kỳ (Ngày lương)' : 'Monthly Payday'}
                </Text>
                <Text className="mt-0.5 text-xs text-slate-500">
                  {locale === 'vi' ? 'Chọn từ ngày 1 đến 28' : 'Choose day 1 to 28'}
                </Text>
              </View>
              <View className="flex-row items-center gap-2">
                <Pressable
                  onPress={() => handleAdjustPayday(-1)}
                  className="h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50"
                >
                  <Ionicons name="remove" size={18} color="#334155" />
                </Pressable>
                <Text className="w-8 text-center text-base font-bold text-brand-700">
                  {paydayDayOfMonth}
                </Text>
                <Pressable
                  onPress={() => handleAdjustPayday(1)}
                  className="h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50"
                >
                  <Ionicons name="add" size={18} color="#334155" />
                </Pressable>
              </View>
            </View>

            <View className="mt-3 flex-row justify-between gap-2">
              {PAYDAY_PRESETS.map((day) => {
                const active = paydayDayOfMonth === day;
                return (
                  <Pressable
                    key={day}
                    onPress={() => setPaydayDayOfMonth(day)}
                    className={`flex-1 items-center rounded-lg border py-2 ${
                      active
                        ? 'border-brand-700 bg-brand-50'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <Text
                      className={`text-xs font-semibold ${
                        active ? 'text-brand-800' : 'text-slate-600'
                      }`}
                    >
                      {locale === 'vi' ? `Ngày ${day}` : `Day ${day}`}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {/* Initial Balances */}
          <View className="mb-6 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-semibold text-slate-800">
              {locale === 'vi' ? 'Số dư ban đầu (Tùy chọn)' : 'Initial Wallet Balances (Optional)'}
            </Text>
            <Text className="mt-0.5 text-xs text-slate-500">
              {locale === 'vi'
                ? 'Bạn có thể điều chỉnh lại bất cứ lúc nào.'
                : 'You can adjust or add more wallets anytime.'}
            </Text>

            <View className="mt-3">
              <Text className="mb-1 text-xs font-medium text-slate-600">
                {locale === 'vi' ? 'Tiền mặt (Cash)' : 'Cash Wallet'} ({currencySymbol})
              </Text>
              <TextInput
                value={cashInput}
                onChangeText={setCashInput}
                keyboardType={reportingCurrency === 'VND' ? 'number-pad' : 'decimal-pad'}
                placeholder={reportingCurrency === 'VND' ? '0' : '0.00'}
                placeholderTextColor="#94A3B8"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-base font-medium text-slate-900"
              />
            </View>

            <View className="mt-3">
              <Text className="mb-1 text-xs font-medium text-slate-600">
                {locale === 'vi' ? 'Tài khoản ngân hàng (Bank)' : 'Bank Account'} ({currencySymbol})
              </Text>
              <TextInput
                value={bankInput}
                onChangeText={setBankInput}
                keyboardType={reportingCurrency === 'VND' ? 'number-pad' : 'decimal-pad'}
                placeholder={reportingCurrency === 'VND' ? '0' : '0.00'}
                placeholderTextColor="#94A3B8"
                className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-base font-medium text-slate-900"
              />
            </View>
          </View>

          {/* Submit CTA */}
          <Pressable
            onPress={() => void handleComplete()}
            disabled={submitting}
            className="flex-row items-center justify-center gap-2 rounded-2xl bg-brand-700 py-4 active:bg-brand-800"
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <>
                <Text className="text-base font-semibold text-white">
                  {locale === 'vi' ? 'Bắt đầu ghi chép' : 'Start Tracking'}
                </Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
              </>
            )}
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
