import '../global.css';

import React, { useEffect, useState } from 'react';
import { ActivityIndicator, AppState, Text, View } from 'react-native';
import { Stack, useRouter, useSegments, type Href } from 'expo-router';
import * as Linking from 'expo-linking';
import { StatusBar } from 'expo-status-bar';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { parseQuickAddDeepLink } from '@moneycheck/shared';
import { createDraftTransaction, hasCompletedOnboarding, initDatabase } from '../db';
import { registerLocalMutationListener } from '../db/syncHook';
import { useEntitlementStore } from '../services/entitlements';
import { hydrateAuth } from '../services/auth';
import { hydrateSecurity } from '../services/security';
import { subscribeToAndroidBankNotifications } from '../services/smartInput';
import { AUTO_SYNC_CHECK_MS, scheduleDebouncedSync, syncIfDue } from '../services/syncEngine';
import { hydrateI18n } from '../hooks/useI18n';
import { AppLockOverlay } from '../components/AppLockOverlay';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 1000 * 30,
    },
  },
});

function RootNavigator() {
  const router = useRouter();
  const segments = useSegments();
  const [dbReady, setDbReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    async function bootstrap() {
      try {
        await initDatabase();
        await Promise.all([
          useEntitlementStore.getState().hydrate(),
          hydrateAuth(),
          hydrateSecurity(),
          hydrateI18n(),
        ]);
        if (mounted) {
          setDbReady(true);
        }
      } catch (err) {
        if (mounted) {
          setInitError(
            err instanceof Error ? err.message : 'Failed to initialize local database.',
          );
        }
      }
    }
    void bootstrap();
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    if (!dbReady) return;
    const handleUrl = async (url: string | null) => {
      if (!url) return;
      const parsed = parseQuickAddDeepLink(url);
      if (!parsed) return;
      await createDraftTransaction(parsed);
      await queryClient.invalidateQueries({ queryKey: ['drafts'] });
      router.push('/smart-import' as Href);
    };
    void Linking.getInitialURL().then((url) => handleUrl(url));
    const sub = Linking.addEventListener('url', ({ url }) => void handleUrl(url));
    return () => sub.remove();
  }, [dbReady, router]);

  useEffect(() => {
    if (!dbReady) return;
    const unsubBank = subscribeToAndroidBankNotifications(() => {
      void queryClient.invalidateQueries({ queryKey: ['drafts'] });
    });
    const runDueSync = () => {
      void useEntitlementStore.getState().refreshEntitlement().catch(() => undefined);
      void syncIfDue()
        .then((res) => { if (res.synced && res.pulled > 0) void queryClient.invalidateQueries(); })
        .catch(() => undefined);
    };
    const unsubMutation = registerLocalMutationListener(() => {
      scheduleDebouncedSync((res) => { if (res.pulled > 0) void queryClient.invalidateQueries(); });
    });
    runDueSync();
    const interval = setInterval(runDueSync, AUTO_SYNC_CHECK_MS);
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') runDueSync();
    });
    return () => { unsubBank(); unsubMutation(); clearInterval(interval); appStateSub.remove(); };
  }, [dbReady]);

  const onboardingQuery = useQuery({
    queryKey: ['onboardingStatus'],
    queryFn: hasCompletedOnboarding,
    enabled: dbReady,
  });

  useEffect(() => {
    if (!dbReady || onboardingQuery.isLoading || onboardingQuery.data === undefined) {
      return;
    }

    const inOnboarding = segments[0] === 'onboarding';
    const completed = onboardingQuery.data;

    if (!completed && !inOnboarding) {
      router.replace('/onboarding');
    } else if (completed && inOnboarding) {
      router.replace('/(tabs)');
    }
  }, [dbReady, onboardingQuery.isLoading, onboardingQuery.data, segments, router]);

  if (initError) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50 px-6">
        <Text className="text-lg font-semibold text-red-600">Startup Error</Text>
        <Text className="mt-2 text-center text-sm text-slate-600">{initError}</Text>
      </View>
    );
  }

  if (!dbReady || onboardingQuery.isLoading) {
    return (
      <View className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#0F766E" />
        <Text className="mt-3 text-sm font-medium text-slate-500">
          Loading MoneyCheck...
        </Text>
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen
        name="onboarding"
        options={{ headerShown: false, gestureEnabled: false }}
      />
      <Stack.Screen
        name="add-transaction"
        options={{ presentation: 'modal', headerShown: false }}
      />
      <Stack.Screen
        name="wallets"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="categories"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="analytics"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="goals"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="recurring"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="debts"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="sync-settings"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="smart-import"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="security"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="licenses"
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="paywall"
        options={{ presentation: 'modal', headerShown: false }}
      />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <StatusBar style="dark" />
        <RootNavigator />
        <AppLockOverlay />
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
