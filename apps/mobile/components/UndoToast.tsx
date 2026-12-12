import React, { useEffect } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export interface UndoToastProps {
  visible: boolean;
  message?: string;
  actionLabel?: string;
  durationMs?: number;
  onUndo: () => void;
  onDismiss: () => void;
}

export function UndoToast({
  visible,
  message = 'Transaction deleted',
  actionLabel = 'UNDO',
  durationMs = 5000,
  onUndo,
  onDismiss,
}: UndoToastProps) {
  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(() => {
      onDismiss();
    }, durationMs);
    return () => clearTimeout(timer);
  }, [visible, message, durationMs, onDismiss]);

  if (!visible) {
    return null;
  }

  return (
    <View
      pointerEvents="box-none"
      className="absolute bottom-4 left-4 right-4 z-50"
    >
      <View
        className="flex-row items-center justify-between rounded-2xl bg-slate-900 px-4 py-3.5 shadow-lg"
        accessibilityLiveRegion="polite"
      >
        <View className="flex-1 flex-row items-center gap-2.5 pr-3">
          <Ionicons name="trash-outline" size={18} color="#94A3B8" />
          <Text className="text-sm font-medium text-white" numberOfLines={2}>
            {message}
          </Text>
        </View>

        <Pressable
          onPress={onUndo}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel={actionLabel}
          className="rounded-lg bg-emerald-500/20 px-3 py-1.5 active:bg-emerald-500/30"
        >
          <Text className="text-xs font-bold tracking-wider text-emerald-400">
            {actionLabel}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}
