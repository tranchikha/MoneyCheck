import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

export default function TransactionsScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="border-b border-slate-200 bg-white px-4 py-3.5">
        <Text className="text-xl font-bold text-slate-900">Transactions</Text>
        <Text className="mt-0.5 text-xs text-slate-500">
          Daily ledger, search, filters & quick templates
        </Text>
      </View>

      <View className="flex-1 items-center justify-center px-8">
        <View className="h-16 w-16 items-center justify-center rounded-full bg-brand-50">
          <Ionicons name="receipt-outline" size={30} color="#0F766E" />
        </View>
        <Text className="mt-4 text-lg font-semibold text-slate-900">
          No transactions yet
        </Text>
        <Text className="mt-1.5 text-center text-sm text-slate-500">
          Grouped daily transactions, search, and 5-second undo delete arrive in Phase 2.
        </Text>

        <Pressable
          onPress={() => router.push('/add-transaction')}
          className="mt-6 flex-row items-center gap-2 rounded-2xl bg-brand-700 px-5 py-3 active:bg-brand-800"
        >
          <Ionicons name="add-circle-outline" size={18} color="#FFFFFF" />
          <Text className="text-sm font-semibold text-white">Add Transaction</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
