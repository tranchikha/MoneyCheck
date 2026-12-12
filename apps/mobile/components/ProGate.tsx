import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { ProFeatureKey } from '@moneycheck/shared';
import { useEntitlement } from '../hooks/useEntitlement';

export interface ProGateProps {
  feature: ProFeatureKey;
  title?: string;
  description?: string;
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function ProGate({
  feature,
  title = 'Upgrade to MoneyCheck Pro',
  description = 'Unlock cloud sync across devices, receipt backups, and advanced financial planning.',
  fallback,
  children,
}: ProGateProps) {
  const { isEntitled, openPaywall } = useEntitlement(feature);

  if (isEntitled) {
    return <>{children}</>;
  }

  if (fallback !== undefined) {
    return <>{fallback}</>;
  }

  return (
    <View className="rounded-2xl border border-amber-200 bg-amber-50 p-4">
      <View className="flex-row items-center gap-2">
        <View className="h-9 w-9 items-center justify-center rounded-full bg-amber-100">
          <Ionicons name="sparkles" size={18} color="#D97706" />
        </View>
        <View className="flex-1">
          <Text className="text-base font-semibold text-slate-900">{title}</Text>
          <Text className="mt-0.5 text-xs text-slate-600">{description}</Text>
        </View>
      </View>

      <Pressable
        onPress={() => openPaywall(feature)}
        className="mt-3 flex-row items-center justify-center gap-1.5 rounded-xl bg-amber-600 px-4 py-2.5 active:bg-amber-700"
      >
        <Ionicons name="diamond-outline" size={16} color="#FFFFFF" />
        <Text className="text-sm font-semibold text-white">Upgrade to Pro</Text>
      </Pressable>
    </View>
  );
}
