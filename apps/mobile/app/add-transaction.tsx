import React, { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

type DraftTxType = 'expense' | 'income' | 'transfer';

export default function AddTransactionModal() {
  const router = useRouter();
  const [txType, setTxType] = useState<DraftTxType>('expense');

  return (
    <SafeAreaView className="flex-1 bg-slate-50">
      {/* Modal Header */}
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5">
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          className="h-9 w-9 items-center justify-center rounded-full bg-slate-100"
          accessibilityLabel="Close modal"
        >
          <Ionicons name="close" size={20} color="#334155" />
        </Pressable>
        <Text className="text-base font-bold text-slate-900">Quick Add</Text>
        <View className="w-9" />
      </View>

      {/* Segmented Switch Preview */}
      <View className="px-4 pt-4">
        <View className="flex-row rounded-2xl bg-slate-200/70 p-1">
          {(
            [
              { key: 'expense', label: 'Expense' },
              { key: 'income', label: 'Income' },
              { key: 'transfer', label: 'Transfer' },
            ] as const
          ).map((item) => {
            const active = txType === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTxType(item.key)}
                className={`flex-1 items-center rounded-xl py-2.5 ${
                  active ? 'bg-white shadow-sm' : ''
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    active ? 'text-brand-700' : 'text-slate-600'
                  }`}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      {/* Phase 2 Placeholder Body */}
      <View className="flex-1 items-center justify-center px-8">
        <View className="h-16 w-16 items-center justify-center rounded-2xl bg-brand-50">
          <Ionicons name="calculator-outline" size={32} color="#0F766E" />
        </View>
        <Text className="mt-4 text-lg font-bold text-slate-900">
          MISA-Style Quick Add (Phase 2)
        </Text>
        <Text className="mt-2 text-center text-sm text-slate-500">
          Built-in calculator keypad with 000 shortcut, tactile haptics, fast category grid,
          wallet picker, and receipt attachment will be implemented here in Phase 2.
        </Text>

        <Pressable
          onPress={() => router.back()}
          className="mt-6 rounded-2xl bg-brand-700 px-6 py-3 active:bg-brand-800"
        >
          <Text className="text-sm font-semibold text-white">Back to Ledger</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}
