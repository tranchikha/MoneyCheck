import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { authenticateWithBiometrics, isBiometricAvailable, useSecurityStore } from '../services/security';
import { useI18n } from '../hooks/useI18n';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '<'];

export function AppLockOverlay() {
  const isVi = useI18n().locale === 'vi';
  const { lockEnabled, privacyBlurEnabled, isLocked, verifyPin, lockApp } = useSecurityStore();
  const [appState, setAppState] = useState(AppState.currentState);
  const [pin, setPin] = useState('');
  const [error, setError] = useState(false);
  const [biometricReady, setBiometricReady] = useState(false);
  const autoPromptedRef = useRef(false);

  const handleBiometricUnlock = useCallback(async () => {
    setError(false);
    await authenticateWithBiometrics(isVi ? 'Mở khóa MoneyCheck' : 'Unlock MoneyCheck');
  }, [isVi]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      setAppState(next);
      if (next === 'background' || next === 'inactive') {
        if (useSecurityStore.getState().lockEnabled) lockApp();
        autoPromptedRef.current = false;
        setPin(''); setError(false);
      }
    });
    return () => sub.remove();
  }, [lockApp]);

  const showShield = privacyBlurEnabled && appState !== 'active';
  const showPinPad = !showShield && lockEnabled && isLocked;

  useEffect(() => {
    if (!showPinPad) {
      autoPromptedRef.current = false;
      return;
    }
    let active = true;
    void isBiometricAvailable().then((ready) => {
      if (!active) return;
      setBiometricReady(ready);
      if (ready && !autoPromptedRef.current) {
        autoPromptedRef.current = true;
        void handleBiometricUnlock();
      }
    });
    return () => { active = false; };
  }, [showPinPad, handleBiometricUnlock]);

  if (!showShield && !showPinPad) return null;

  const onKey = (k: string) => {
    setError(false);
    if (k === 'C') return setPin('');
    if (k === '<') return setPin((prev) => prev.slice(0, -1));
    if (pin.length >= 4) return;
    const next = `${pin}${k}`; setPin(next);
    if (next.length === 4) {
      if (verifyPin(next)) { setPin(''); setError(false); } else { setError(true); setPin(''); }
    }
  };

  return (
    <View style={styles.overlay} className="items-center justify-center bg-slate-950/95 px-6">
      <View className="h-16 w-16 items-center justify-center rounded-2xl bg-brand-700/20">
        <Ionicons name={showShield ? 'shield-checkmark' : 'lock-closed'} size={32} color="#14B8A6" />
      </View>
      <Text className="mt-4 text-xl font-bold text-white">MoneyCheck</Text>
      <Text className="mt-1 text-center text-xs text-slate-400">
        {showShield
          ? isVi ? 'Màn hình đã được ẩn để bảo vệ số dư' : 'Privacy Shield active — balances hidden'
          : isVi ? 'Nhập mã PIN 4 chữ số để mở khóa' : 'Enter your 4-digit PIN to unlock'}
      </Text>
      {showPinPad ? (
        <>
          <View className="mt-6 flex-row gap-4">
            {[0, 1, 2, 3].map((i) => <View key={i} className={`h-3.5 w-3.5 rounded-full ${i < pin.length ? 'bg-brand-500' : 'bg-slate-700'}`} />)}
          </View>
          <Text className="mt-3 h-5 text-xs font-medium text-rose-400">{error ? (isVi ? 'Mã PIN không đúng. Vui lòng thử lại.' : 'Incorrect PIN. Please try again.') : ''}</Text>
          <View className="mt-4 w-64 flex-row flex-wrap justify-between gap-y-3">
            {KEYS.map((k) => (
              <Pressable key={k} onPress={() => onKey(k)} className="h-16 w-16 items-center justify-center rounded-full bg-slate-800 active:bg-slate-700">
                <Text className="text-xl font-semibold text-white">{k === '<' ? '⌫' : k}</Text>
              </Pressable>
            ))}
          </View>
          {biometricReady ? (
            <Pressable onPress={() => void handleBiometricUnlock()} className="mt-6 flex-row items-center gap-2 rounded-full border border-brand-500/40 bg-brand-700/20 px-4 py-2.5 active:bg-brand-700/30">
              <Ionicons name="finger-print" size={18} color="#14B8A6" />
              <Text className="text-xs font-semibold text-teal-300">
                {isVi ? 'Mở khóa bằng Vân tay / Face ID' : 'Unlock with Fingerprint / Face ID'}
              </Text>
            </Pressable>
          ) : null}
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({ overlay: { ...StyleSheet.absoluteFillObject, zIndex: 9999 } });
