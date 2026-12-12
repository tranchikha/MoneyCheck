import React, { useMemo, useState } from 'react';
import { FlatList, Linking, Pressable, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import rawLicenses from '../assets/oss-licenses.json';

interface OssLicenseEntry { name: string; version: string; license: string; author?: string; homepage?: string }
const LICENSES = rawLicenses as OssLicenseEntry[];

export default function LicensesScreen() {
  const router = useRouter();
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return LICENSES;
    return LICENSES.filter((item) =>
      item.name.toLowerCase().includes(q) ||
      item.license.toLowerCase().includes(q) ||
      (item.author ?? '').toLowerCase().includes(q),
    );
  }, [query]);

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <View className="flex-row items-center gap-3">
          <Pressable onPress={() => router.back()} className="h-9 w-9 items-center justify-center rounded-full bg-slate-100">
            <Ionicons name="arrow-back" size={18} color="#334155" />
          </Pressable>
          <Text className="text-lg font-bold text-slate-900">Open Source Licenses</Text>
        </View>
        <Text className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600">{filtered.length}</Text>
      </View>

      <View className="px-4 pt-3">
        <View className="rounded-2xl border border-brand-200 bg-brand-50 p-3">
          <Text className="text-xs font-semibold text-brand-900">Commercial-Safe Open Source Policy</Text>
          <Text className="mt-0.5 text-xs text-brand-800">
            MoneyCheck ships exclusively with permissive MIT, Apache-2.0, BSD, and ISC libraries. Zero GPL/AGPL/SSPL code.
          </Text>
        </View>
        <TextInput
          value={query}
          onChangeText={setQuery}
          placeholder="Search packages or licenses (e.g. MIT, expo)..."
          className="mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900"
        />
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item, idx) => `${item.name}@${item.version}-${idx}`}
        contentContainerStyle={{ padding: 16, gap: 10 }}
        renderItem={({ item }) => (
          <Pressable onPress={() => { if (item.homepage?.startsWith('https://')) void Linking.openURL(item.homepage); }} className="rounded-2xl border border-slate-200 bg-white p-3.5 active:bg-slate-50">
            <View className="flex-row items-center justify-between gap-2">
              <Text className="flex-1 text-sm font-semibold text-slate-900">{item.name}</Text>
              <View className="rounded-full bg-emerald-100 px-2.5 py-0.5"><Text className="text-[11px] font-bold text-emerald-800">{item.license}</Text></View>
            </View>
            <Text className="mt-1 text-xs text-slate-500">v{item.version}{item.author ? ` • ${item.author}` : ''}</Text>
            {item.homepage ? <Text className="mt-0.5 text-xs text-brand-700" numberOfLines={1}>{item.homepage}</Text> : null}
          </Pressable>
        )}
      />
    </SafeAreaView>
  );
}
