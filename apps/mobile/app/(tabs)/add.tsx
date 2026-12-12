import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';

/**
 * Fallback route for the center (+) tab. Pressing the center tab intercepts
 * navigation and presents the /add-transaction modal directly.
 */
export default function AddTabFallbackScreen() {
  const router = useRouter();

  return (
    <SafeAreaView className="flex-1 items-center justify-center bg-slate-50 px-6">
      <Pressable
        onPress={() => router.push('/add-transaction')}
        className="flex-row items-center gap-2 rounded-2xl bg-brand-700 px-6 py-3.5"
      >
        <Ionicons name="add" size={20} color="#FFFFFF" />
        <Text className="text-base font-semibold text-white">
          Open Quick Add
        </Text>
      </Pressable>
    </SafeAreaView>
  );
}
