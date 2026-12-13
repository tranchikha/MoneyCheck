import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { Ionicons } from '@expo/vector-icons';
import { formatMoney } from '@moneycheck/shared';
import { scanReceiptPhoto } from '../../services/smartInput';
import { LiveCameraItemRow, type LiveScanEntry } from './LiveCameraItemRow';
import type { ScannedReceiptItem } from './ScannedReceiptsList';

interface LiveCameraBatchModalProps {
  visible: boolean;
  onClose: () => void;
  onFinish: (items: ScannedReceiptItem[]) => void;
}

export function LiveCameraBatchModal({ visible, onClose, onFinish }: LiveCameraBatchModalProps) {
  const cameraRef = useRef<CameraView | null>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [entries, setEntries] = useState<LiveScanEntry[]>([]);
  const [snapping, setSnapping] = useState(false);
  const [idleSeconds, setIdleSeconds] = useState<number | null>(null);

  const doneItems = entries.filter((e): e is LiveScanEntry & { item: ScannedReceiptItem } => e.status === 'done' && Boolean(e.item)).map((e) => e.item);
  const scanningCount = entries.filter((e) => e.status === 'scanning').length;
  const totalMinor = doneItems.reduce((s, x) => s + x.draft.amountMinor, 0);

  useEffect(() => {
    if (!visible) { setEntries([]); setIdleSeconds(null); return; }
    if (permission && !permission.granted) void requestPermission();
  }, [visible, permission, requestPermission]);

  useEffect(() => {
    if (!visible || idleSeconds === null) return;
    if (idleSeconds <= 0) {
      if (scanningCount === 0) onFinish(doneItems);
      return;
    }
    const t = setTimeout(() => setIdleSeconds((s) => (s !== null ? s - 1 : null)), 1000);
    return () => clearTimeout(t);
  }, [visible, idleSeconds, scanningCount, doneItems, onFinish]);

  if (!visible) return null;

  const snapReceipt = async () => {
    if (!cameraRef.current || snapping) return;
    setSnapping(true);
    try {
      const pic = await cameraRef.current.takePictureAsync({ quality: 0.35, base64: true });
      if (!pic?.uri || !pic.base64) return;
      const id = `cam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const dataUrl = `data:image/jpeg;base64,${pic.base64}`;
      setEntries((prev) => [{ id, uri: pic.uri, status: 'scanning' }, ...prev]);
      setIdleSeconds(10);
      void scanReceiptPhoto(dataUrl, 'VND')
        .then((res) => {
          const ok = res.draft.amountMinor > 0;
          setEntries((prev) => prev.map((e) => (e.id === id ? {
            ...e, status: ok ? 'done' : 'error',
            item: ok ? { id, draft: res.draft, source: res.source, photo: { uri: pic.uri, base64: dataUrl, mimeType: 'image/jpeg' } } : undefined,
          } : e)));
        })
        .catch(() => setEntries((prev) => prev.map((e) => (e.id === id ? { ...e, status: 'error' } : e))));
    } finally { setSnapping(false); }
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView className="flex-1 bg-slate-950" edges={['top', 'bottom']}>
        <View className="flex-1 overflow-hidden bg-black">
          {permission?.granted ? (
            <CameraView ref={cameraRef} style={{ flex: 1 }} facing="back" />
          ) : (
            <View className="flex-1 items-center justify-center p-6">
              <Text className="text-center text-sm font-semibold text-white">Camera permission required to scan receipts.</Text>
              <Pressable onPress={() => void requestPermission()} className="mt-3 rounded-xl bg-brand-600 px-4 py-2">
                <Text className="text-xs font-bold text-white">Grant Permission</Text>
              </Pressable>
            </View>
          )}
          <View className="absolute left-3 right-3 top-3 flex-row items-center justify-between">
            <Pressable onPress={onClose} className="h-9 w-9 items-center justify-center rounded-full bg-black/60">
              <Ionicons name="close" size={20} color="#FFF" />
            </Pressable>
            {idleSeconds !== null ? (
              <View className="rounded-full bg-black/70 px-3 py-1">
                <Text className="text-xs font-bold text-amber-300">Auto-finish in {idleSeconds}s</Text>
              </View>
            ) : <View />}
            <Pressable disabled={scanningCount > 0} onPress={() => onFinish(doneItems)} className="rounded-full bg-brand-600 px-3.5 py-1.5">
              <Text className="text-xs font-bold text-white">Done ({doneItems.length})</Text>
            </Pressable>
          </View>
          <View className="absolute bottom-4 left-0 right-0 items-center">
            <Pressable disabled={snapping || !permission?.granted} onPress={() => void snapReceipt()} className="h-16 w-16 items-center justify-center rounded-full border-4 border-white bg-brand-600/90">
              {snapping ? <ActivityIndicator color="#FFF" /> : <Ionicons name="camera" size={26} color="#FFF" />}
            </Pressable>
          </View>
        </View>
        <View className="flex-1 bg-slate-50">
          <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
            <Text className="text-xs font-bold uppercase text-slate-700">Live Receipts ({doneItems.length}{scanningCount > 0 ? ` + ${scanningCount} scanning` : ''})</Text>
            <Text className="text-sm font-bold text-expense">{formatMoney(totalMinor, 'VND')}</Text>
          </View>
          <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
            {entries.length === 0 ? (
              <Text className="mt-6 text-center text-xs text-slate-500">Point at receipt #1 and tap the camera button. Camera stays live for multiple receipts and stops after 10s idle.</Text>
            ) : entries.map((entry, idx) => (
              <LiveCameraItemRow key={entry.id} entry={entry} index={entries.length - 1 - idx} onRemove={(id) => setEntries((p) => p.filter((x) => x.id !== id))} />
            ))}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}
