import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSecurityStore } from '../services/security';
import { useI18n } from '../hooks/useI18n';

export default function SecurityScreen() {
  const router = useRouter();
  const { locale, setLocale } = useI18n();
  const isVi = locale === 'vi';
  const { lockEnabled, privacyBlurEnabled, setPin, disableLock, lockApp, togglePrivacyBlur } = useSecurityStore();
  const [pinInput, setPinInput] = useState('');
  const [editingPin, setEditingPin] = useState(false);

  const handleSavePin = async () => {
    if (!(await setPin(pinInput.trim()))) { Alert.alert(isVi ? 'PIN không hợp lệ' : 'Invalid PIN', isVi ? 'Vui lòng nhập đúng 4 chữ số.' : 'Please enter exactly 4 digits.'); return; }
    setPinInput(''); setEditingPin(false);
    Alert.alert(isVi ? 'Đã bật khóa ứng dụng' : 'App Lock Enabled', isVi ? 'Mã PIN 4 số đã được lưu an toàn.' : 'Your 4-digit PIN is saved securely.');
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      <View className="flex-row items-center gap-3 border-b border-slate-200 bg-white px-4 py-3">
        <Pressable onPress={() => router.back()} className="h-9 w-9 items-center justify-center rounded-full bg-slate-100"><Ionicons name="arrow-back" size={18} color="#334155" /></Pressable>
        <Text className="text-lg font-bold text-slate-900">{isVi ? 'Bảo mật & Ngôn ngữ' : 'Security & Language'}</Text>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
        <View className="rounded-2xl border border-slate-200 bg-white p-4">
          <View className="flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-sm font-semibold text-slate-900">{isVi ? 'Khóa ứng dụng (PIN / Sinh trắc học)' : 'App Lock (PIN / Biometric Ready)'}</Text>
              <Text className="mt-0.5 text-xs text-slate-500">{isVi ? 'Yêu cầu mã PIN 4 số khi quay lại ứng dụng.' : 'Require a 4-digit PIN when returning from background.'}</Text>
            </View>
            <Switch value={lockEnabled || editingPin} onValueChange={(next) => (next ? setEditingPin(true) : (setEditingPin(false), void disableLock()))} trackColor={{ false: '#CBD5E1', true: '#14B8A6' }} thumbColor="#FFFFFF" />
          </View>
          {(editingPin || lockEnabled) ? (
            <View className="mt-3 border-t border-slate-100 pt-3">
              <View className="flex-row items-center gap-2">
                <TextInput value={pinInput} onChangeText={(v) => setPinInput(v.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" maxLength={4} secureTextEntry placeholder={isVi ? 'Nhập mã PIN 4 số' : 'Enter 4-digit PIN'} className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900" />
                <Pressable onPress={() => void handleSavePin()} className="rounded-xl bg-brand-700 px-4 py-2.5"><Text className="text-xs font-semibold text-white">{isVi ? 'Lưu PIN' : 'Save PIN'}</Text></Pressable>
              </View>
              {lockEnabled ? (
                <Pressable onPress={lockApp} className="mt-2.5 flex-row items-center justify-center gap-1.5 rounded-xl bg-slate-100 py-2">
                  <Ionicons name="lock-closed-outline" size={14} color="#334155" /><Text className="text-xs font-semibold text-slate-700">{isVi ? 'Khóa ngay để kiểm tra' : 'Lock Now to Test'}</Text>
                </Pressable>
              ) : null}
            </View>
          ) : null}
        </View>
        <View className="flex-row items-center justify-between rounded-2xl border border-slate-200 bg-white p-4">
          <View className="flex-1 pr-3">
            <Text className="text-sm font-semibold text-slate-900">{isVi ? 'Làm mờ bảo vệ khi chuyển ứng dụng' : 'App-Switcher Privacy Blur'}</Text>
            <Text className="mt-0.5 text-xs text-slate-500">{isVi ? 'Ẩn số dư khi ứng dụng chạy nền hoặc mở đa nhiệm.' : 'Hide balances with a privacy shield in iOS/Android app switcher.'}</Text>
          </View>
          <Switch value={privacyBlurEnabled} onValueChange={(next) => void togglePrivacyBlur(next)} trackColor={{ false: '#CBD5E1', true: '#14B8A6' }} thumbColor="#FFFFFF" />
        </View>
        <View className="rounded-2xl border border-slate-200 bg-white p-4">
          <Text className="text-sm font-semibold text-slate-900">{isVi ? 'Ngôn ngữ hiển thị' : 'App Language'}</Text>
          <View className="mt-3 flex-row gap-2.5">
            {([{ id: 'vi', label: 'Tiếng Việt' }, { id: 'en', label: 'English' }] as const).map((opt) => (
              <Pressable key={opt.id} onPress={() => setLocale(opt.id)} className={`flex-1 items-center rounded-xl border py-2.5 ${locale === opt.id ? 'border-brand-700 bg-brand-50' : 'border-slate-200 bg-slate-50'}`}>
                <Text className={`text-sm font-semibold ${locale === opt.id ? 'text-brand-800' : 'text-slate-700'}`}>{opt.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
