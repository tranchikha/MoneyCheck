import React, { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { confirmPasswordReset, requestPasswordReset } from '../../services/auth';

interface ForgotPasswordModalProps {
  visible: boolean;
  initialEmail?: string;
  onClose: () => void;
  onResetComplete: (email: string) => void;
}

export function ForgotPasswordModal({ visible, initialEmail = '', onClose, onResetComplete }: ForgotPasswordModalProps) {
  const [email, setEmail] = useState(initialEmail);
  const [step, setStep] = useState<'request' | 'verify'>('request');
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [previewCode, setPreviewCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (!visible) return null;

  const handleClose = () => {
    setStep('request'); setCode(''); setNewPassword(''); setPreviewCode(null);
    onClose();
  };

  const sendCode = async () => {
    if (!email.includes('@')) { Alert.alert('Invalid Email', 'Enter your registered email address.'); return; }
    setBusy(true);
    try {
      const res = await requestPasswordReset(email);
      setPreviewCode(res.previewCode ?? null);
      setStep('verify');
    } catch (e) { Alert.alert('Error', e instanceof Error ? e.message : 'Unable to send reset code.'); }
    finally { setBusy(false); }
  };

  const submitReset = async () => {
    if (!/^\d{6}$/.test(code.trim()) || newPassword.length < 6) {
      Alert.alert('Invalid Input', 'Enter the 6-digit code and a new password (min 6 characters).');
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset(email, code, newPassword);
      Alert.alert('Password Reset', 'Your password has been updated. Sign in with your new password.');
      onResetComplete(email.trim());
      handleClose();
    } catch (e) { Alert.alert('Reset Failed', e instanceof Error ? e.message : 'Invalid or expired code.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={handleClose}>
      <View className="flex-1 items-center justify-center bg-black/50 px-5">
        <View className="w-full max-w-sm rounded-3xl bg-white p-5">
          <View className="flex-row items-center justify-between">
            <Text className="text-base font-bold text-slate-900">Reset Cloud Password</Text>
            <Pressable onPress={handleClose} hitSlop={8}><Ionicons name="close" size={20} color="#64748B" /></Pressable>
          </View>
          <Text className="mt-1 text-xs text-slate-500">
            {step === 'request' ? 'Enter your account email to receive a 6-digit reset code.' : 'Enter the 6-digit code and choose a new password.'}
          </Text>
          {step === 'request' ? (
            <View className="mt-4 gap-3">
              <TextInput value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" placeholder="Email address" placeholderTextColor="#94A3B8" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900" />
              <Pressable disabled={busy} onPress={() => void sendCode()} className="items-center rounded-xl bg-brand-700 py-2.5">
                {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Text className="text-xs font-semibold text-white">Send 6-Digit Reset Code</Text>}
              </Pressable>
            </View>
          ) : (
            <View className="mt-4 gap-2.5">
              {previewCode ? (
                <View className="rounded-xl border border-amber-200 bg-amber-50 p-2.5">
                  <Text className="text-[11px] font-semibold text-amber-900">Preview Mode Code (until Resend email is configured): {previewCode}</Text>
                </View>
              ) : null}
              <TextInput value={code} onChangeText={(v) => setCode(v.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" maxLength={6} placeholder="6-digit reset code" placeholderTextColor="#94A3B8" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900" />
              <TextInput value={newPassword} onChangeText={setNewPassword} secureTextEntry placeholder="New password (min 6 chars)" placeholderTextColor="#94A3B8" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs text-slate-900" />
              <Pressable disabled={busy} onPress={() => void submitReset()} className="items-center rounded-xl bg-brand-700 py-2.5">
                {busy ? <ActivityIndicator size="small" color="#FFF" /> : <Text className="text-xs font-semibold text-white">Update Password</Text>}
              </Pressable>
            </View>
          )}
        </View>
      </View>
    </Modal>
  );
}
