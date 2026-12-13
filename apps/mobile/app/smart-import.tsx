import React, { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import { listDraftTransactions } from '../db';
import { BankImportSection } from '../components/smart/BankImportSection';
import { DraftInboxSection } from '../components/smart/DraftInboxSection';
import { ReceiptOcrSection } from '../components/smart/ReceiptOcrSection';
import { useEntitlement } from '../hooks/useEntitlement';
import { useI18n } from '../hooks/useI18n';

type SmartTab = 'drafts' | 'ocr' | 'bank';

export default function SmartImportScreen() {
  const router = useRouter();
  const { t } = useI18n();
  const { isEntitled: canUseOcr } = useEntitlement('ai_ocr');
  const [tab, setTab] = useState<SmartTab>('drafts');

  const draftsQuery = useQuery({
    queryKey: ['drafts'],
    queryFn: listDraftTransactions,
  });

  const drafts = draftsQuery.data ?? [];

  const tabs: Array<{ key: SmartTab; label: string }> = [
    { key: 'drafts', label: drafts.length > 0 ? `${t('smart.drafts')} (${drafts.length})` : t('smart.drafts') },
    { key: 'ocr', label: t('smart.ocr') },
    { key: 'bank', label: t('smart.bank') },
  ];

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <Pressable onPress={() => router.back()} hitSlop={8}>
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </Pressable>
        <View className="flex-1">
          <Text className="text-lg font-bold text-slate-900">{t('more.smartImport')}</Text>
          <Text className="text-xs text-slate-500">
            {t('smart.subtitle')}
          </Text>
        </View>
      </View>

      <View className="border-b border-slate-200 bg-white px-4 py-2.5">
        <View className="flex-row rounded-xl bg-slate-100 p-1">
          {tabs.map((item) => {
            const active = tab === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTab(item.key)}
                className={`flex-1 flex-row items-center justify-center gap-1 rounded-lg py-2 ${active ? 'bg-white border border-slate-200' : 'border border-transparent'}`}
              >
                {item.key === 'ocr' && !canUseOcr ? <Ionicons name="lock-closed" size={11} color="#94A3B8" /> : null}
                <Text className={`text-xs font-semibold ${item.key === 'ocr' && !canUseOcr ? 'text-slate-400' : active ? 'text-brand-700' : 'text-slate-600'}`}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 36 }}>
        {tab === 'drafts' ? (
          <DraftInboxSection drafts={drafts} isLoading={draftsQuery.isLoading} />
        ) : tab === 'ocr' ? (
          <ReceiptOcrSection onDraftCreated={() => setTab('drafts')} />
        ) : (
          <BankImportSection onDraftCreated={() => setTab('drafts')} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
