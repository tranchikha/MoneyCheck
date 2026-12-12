import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { PRO_FEATURES } from '@moneycheck/shared';
import { ProGate } from '../../components/ProGate';

export default function PlanScreen() {
  const unlimitedBudgetsMeta = PRO_FEATURES.unlimited_budgets;

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="border-b border-slate-200 bg-white px-4 py-3.5">
        <Text className="text-xl font-bold text-slate-900">Spending Plan</Text>
        <Text className="mt-0.5 text-xs text-slate-500">
          Payday budgets, pace tracking & savings goals
        </Text>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 32 }}>
        {/* Core Budget Card */}
        <View className="rounded-2xl border border-slate-200 bg-white p-5">
          <View className="flex-row items-center gap-3">
            <View className="h-11 w-11 items-center justify-center rounded-xl bg-brand-50">
              <Ionicons name="pie-chart-outline" size={22} color="#0F766E" />
            </View>
            <View className="flex-1">
              <Text className="text-base font-semibold text-slate-900">
                Monthly Budget & Safe-to-Spend
              </Text>
              <Text className="mt-0.5 text-xs text-slate-500">
                Payday cycle allocation, pace bars, and 80%/100% alerts are scheduled for Phase 3.
              </Text>
            </View>
          </View>
        </View>

        {/* ProGate Reservation Example */}
        <View className="mt-4">
          <ProGate
            feature="unlimited_budgets"
            title={unlimitedBudgetsMeta.label}
            description={unlimitedBudgetsMeta.description}
          >
            <View className="rounded-2xl border border-brand-200 bg-brand-50 p-4">
              <View className="flex-row items-center gap-2">
                <Ionicons name="checkmark-circle" size={20} color="#0F766E" />
                <Text className="text-sm font-semibold text-brand-900">
                  Unlimited Budgets Unlocked (Pro)
                </Text>
              </View>
              <Text className="mt-1 text-xs text-brand-800">
                You have full access to unlimited category, wallet, and custom-period budgets.
              </Text>
            </View>
          </ProGate>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
