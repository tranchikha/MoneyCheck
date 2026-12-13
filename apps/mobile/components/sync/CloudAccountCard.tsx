import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n } from '../../hooks/useI18n';
import { type OidcProvider, useAuthStore } from '../../services/auth';
import { ForgotPasswordModal } from './ForgotPasswordModal';

interface CloudAccountCardProps {
  busy: string | null;
  onEmailAuth: (mode: 'login' | 'register', email: string, password: string) => void;
  onOidc: (provider: OidcProvider) => void;
  onSignOut: () => void;
}

export function CloudAccountCard({ busy, onEmailAuth, onOidc, onSignOut }: CloudAccountCardProps) {
  const { t } = useI18n();
  const { isGuest, userId, email, provider } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [emailInput, setEmailInput] = useState('');
  const [password, setPassword] = useState('');
  const [forgotOpen, setForgotOpen] = useState(false);

  const submitEmail = () => {
    if (!emailInput.includes('@') || password.length < 6) {
      Alert.alert('Invalid Credentials', 'Enter a valid email and password (at least 6 characters).');
      return;
    }
    onEmailAuth(mode, emailInput.trim(), password);
  };

  return (
    <View className="rounded-2xl border border-slate-200 bg-white p-4">
      <Text className="text-xs font-bold uppercase tracking-wider text-slate-500">{t('sync.account')}</Text>
      <Text className="mt-1 text-base font-bold text-slate-900">
        {isGuest ? t('sync.guestMode') : (email ?? `${provider ?? 'Cloud'} Account`)}
      </Text>
      <Text className="mt-0.5 text-xs text-slate-500">
        {isGuest ? 'Sign in or create an account to sync your ledger across devices.' : `Account ID: ${userId}`}
      </Text>
      {isGuest ? (
        <View className="mt-3 gap-2.5">
          <View className="flex-row rounded-xl bg-slate-100 p-1">
            {(['login', 'register'] as const).map((m) => (
              <Pressable key={m} onPress={() => setMode(m)} className={`flex-1 items-center rounded-lg py-1.5 ${mode === m ? 'border border-slate-200 bg-white' : 'border border-transparent'}`}>
                <Text className={`text-xs font-semibold ${mode === m ? 'text-brand-700' : 'text-slate-600'}`}>{m === 'login' ? 'Sign In' : 'Create Account'}</Text>
              </Pressable>
            ))}
          </View>
          <TextInput value={emailInput} onChangeText={setEmailInput} keyboardType="email-address" autoCapitalize="none" placeholder="Email (e.g. you@gmail.com)" placeholderTextColor="#94A3B8" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900" />
          <TextInput value={password} onChangeText={setPassword} secureTextEntry placeholder="Password (min 6 chars)" placeholderTextColor="#94A3B8" className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900" />
          {mode === 'login' ? (
            <Pressable onPress={() => setForgotOpen(true)} className="self-end">
              <Text className="text-xs font-semibold text-brand-700">Forgot password?</Text>
            </Pressable>
          ) : null}
          <Pressable disabled={!!busy} onPress={submitEmail} className="flex-row items-center justify-center gap-2 rounded-xl bg-brand-700 py-2.5">
            {busy === 'email' ? <ActivityIndicator size="small" color="#FFF" /> : <Ionicons name="mail-outline" size={16} color="#FFF" />}
            <Text className="text-xs font-semibold text-white">{mode === 'login' ? 'Sign In with Email' : 'Create Cloud Account'}</Text>
          </Pressable>
          <View className="flex-row gap-2">
            <Pressable disabled={!!busy} onPress={() => onOidc('google')} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-slate-900 py-2"><Ionicons name="logo-google" size={14} color="#FFF" /><Text className="text-xs font-semibold text-white">Google</Text></Pressable>
            <Pressable disabled={!!busy} onPress={() => onOidc('apple')} className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white py-2"><Ionicons name="logo-apple" size={14} color="#0F172A" /><Text className="text-xs font-semibold text-slate-900">Apple</Text></Pressable>
          </View>
        </View>
      ) : (
        <Pressable disabled={!!busy} onPress={onSignOut} className="mt-3 items-center rounded-xl border border-slate-300 py-2.5">
          <Text className="text-xs font-semibold text-slate-700">{t('sync.signOut')}</Text>
        </Pressable>
      )}
      <ForgotPasswordModal
        visible={forgotOpen}
        initialEmail={emailInput}
        onClose={() => setForgotOpen(false)}
        onResetComplete={(e) => { setEmailInput(e); setPassword(''); setMode('login'); }}
      />
    </View>
  );
}
