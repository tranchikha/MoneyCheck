import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../../hooks/useI18n';
import type { LocalBackupFile } from '../../services/backup';

interface LocalBackupCardProps {
  busy: string | null;
  backups: LocalBackupFile[];
  onExportJson: () => void;
  onExportCsv: () => void;
  onRestoreFile: (file: LocalBackupFile) => void;
  onShareFile: (file: LocalBackupFile) => void;
}

export function LocalBackupCard({
  busy, backups, onExportJson, onExportCsv, onRestoreFile, onShareFile,
}: LocalBackupCardProps) {
  const { t } = useI18n();
  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-4">
      <Text className="text-sm font-bold text-slate-900">{t('sync.localBackup')}</Text>
      <Text className="mt-0.5 text-xs text-slate-500">{t('sync.localBackupDesc')}</Text>
      <View className="mt-3 flex-row gap-2">
        <Pressable disabled={!!busy} onPress={onExportJson} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5">
          <Ionicons name="download-outline" size={15} color="#0F172A" />
          <Text className="text-xs font-semibold text-slate-800">Export JSON</Text>
        </Pressable>
        <Pressable disabled={!!busy} onPress={onExportCsv} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2.5">
          <Ionicons name="document-text-outline" size={15} color="#0F172A" />
          <Text className="text-xs font-semibold text-slate-800">Export CSV</Text>
        </Pressable>
      </View>
      {backups.length > 0 ? (
        <View className="mt-3 gap-2 border-t border-slate-100 pt-3">
          <Text className="text-[11px] font-bold uppercase tracking-wider text-slate-500">Saved Local Backups</Text>
          {backups.map((file) => (
            <View key={file.fileUri} className="flex-row items-center justify-between rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <Text className="flex-1 text-[11px] font-medium text-slate-700" numberOfLines={1}>{file.name}</Text>
              <View className="ml-2 flex-row gap-1.5">
                <Pressable disabled={!!busy} onPress={() => onShareFile(file)} className="rounded-lg border border-slate-300 bg-white px-2 py-1">
                  <Text className="text-[11px] font-semibold text-slate-700">Share</Text>
                </Pressable>
                <Pressable disabled={!!busy} onPress={() => onRestoreFile(file)} className="rounded-lg bg-brand-700 px-2.5 py-1">
                  <Text className="text-[11px] font-semibold text-white">Restore</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
