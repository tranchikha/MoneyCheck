import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import {
  CURRENCIES,
  formatMoney,
  fromMinorUnits,
  toMinorUnits,
  type CurrencyCode,
  type WalletType,
} from '@moneycheck/shared';
import {
  archiveWallet,
  createBalanceAdjustment,
  createWallet,
  listWallets,
  type WalletWithBalance,
} from '../db';
import { resolveIoniconName } from '../components/iconMap';
import { useI18n } from '../hooks/useI18n';

interface WalletTypeOption {
  type: WalletType;
  label: string;
  icon: string;
  color: string;
}

const WALLET_TYPE_OPTIONS: readonly WalletTypeOption[] = [
  { type: 'cash', label: 'Cash', icon: 'wallet', color: '#16A34A' },
  { type: 'bank', label: 'Bank', icon: 'landmark', color: '#2563EB' },
  { type: 'ewallet', label: 'E-Wallet', icon: 'ewallet', color: '#9333EA' },
  { type: 'credit_card', label: 'Credit Card', icon: 'credit-card', color: '#EA580C' },
  { type: 'savings', label: 'Savings', icon: 'piggy-bank', color: '#0F766E' },
];

const CURRENCY_LIST: readonly CurrencyCode[] = ['VND', 'USD', 'EUR', 'JPY'];

function parseSignedDecimal(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.-]/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) ? parsed : null;
}

function getWalletTypeLabel(type: string): string {
  return WALLET_TYPE_OPTIONS.find((opt) => opt.type === type)?.label ?? type;
}

export default function WalletsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();

  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: () => listWallets(false),
  });

  const wallets = walletsQuery.data ?? [];

  // Add Wallet modal state
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<WalletType>('cash');
  const [newCurrency, setNewCurrency] = useState<CurrencyCode>('VND');
  const [newInitialInput, setNewInitialInput] = useState('');
  const [newIncludeInTotal, setNewIncludeInTotal] = useState(true);
  const [creatingWallet, setCreatingWallet] = useState(false);

  // Adjust Balance modal state
  const [adjustWallet, setAdjustWallet] = useState<WalletWithBalance | null>(null);
  const [targetBalanceInput, setTargetBalanceInput] = useState('');
  const [adjustNote, setAdjustNote] = useState('');
  const [adjusting, setAdjusting] = useState(false);

  const totalsByCurrency = useMemo(() => {
    const totals = new Map<CurrencyCode, number>();
    for (const w of wallets) {
      if (!w.includeInTotal) continue;
      const code = w.currency as CurrencyCode;
      totals.set(code, (totals.get(code) ?? 0) + w.balanceMinor);
    }
    return Array.from(totals.entries());
  }, [wallets]);

  const resetAddForm = () => {
    setNewName('');
    setNewType('cash');
    setNewCurrency((wallets[0]?.currency as CurrencyCode | undefined) ?? 'VND');
    setNewInitialInput('');
    setNewIncludeInTotal(true);
  };

  const openAddModal = () => {
    resetAddForm();
    setAddModalOpen(true);
  };

  const handleCreateWallet = async () => {
    if (creatingWallet) return;
    const trimmedName = newName.trim();
    if (!trimmedName) {
      Alert.alert('Wallet Name Required', 'Please enter a name for this wallet.');
      return;
    }

    const major = newInitialInput.trim() ? parseSignedDecimal(newInitialInput) : 0;
    if (major === null) {
      Alert.alert('Invalid Balance', 'Please enter a valid numeric starting balance.');
      return;
    }

    const typeMeta = WALLET_TYPE_OPTIONS.find((opt) => opt.type === newType);

    setCreatingWallet(true);
    try {
      await createWallet({
        name: trimmedName,
        type: newType,
        currency: newCurrency,
        initialBalanceMinor: toMinorUnits(major, newCurrency),
        icon: typeMeta?.icon ?? 'wallet',
        color: typeMeta?.color ?? '#16A34A',
        includeInTotal: newIncludeInTotal,
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wallets'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ]);

      setAddModalOpen(false);
    } catch (err) {
      Alert.alert(
        'Could Not Create Wallet',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setCreatingWallet(false);
    }
  };

  const openAdjustModal = (wallet: WalletWithBalance) => {
    setAdjustWallet(wallet);
    const currentMajor = fromMinorUnits(wallet.balanceMinor, wallet.currency as CurrencyCode);
    setTargetBalanceInput(String(currentMajor));
    setAdjustNote('');
  };

  const parsedTargetMajor = useMemo(
    () => parseSignedDecimal(targetBalanceInput),
    [targetBalanceInput],
  );

  const adjustDeltaMinor = useMemo(() => {
    if (!adjustWallet || parsedTargetMajor === null) return null;
    try {
      const targetMinor = toMinorUnits(parsedTargetMajor, adjustWallet.currency as CurrencyCode);
      return targetMinor - adjustWallet.balanceMinor;
    } catch {
      return null;
    }
  }, [adjustWallet, parsedTargetMajor]);

  const handleConfirmAdjustment = async () => {
    if (!adjustWallet || adjusting) return;
    if (parsedTargetMajor === null) {
      Alert.alert('Invalid Amount', 'Please enter a valid target balance.');
      return;
    }

    const targetMinor = toMinorUnits(parsedTargetMajor, adjustWallet.currency as CurrencyCode);
    if (targetMinor === adjustWallet.balanceMinor) {
      setAdjustWallet(null);
      return;
    }

    setAdjusting(true);
    try {
      await createBalanceAdjustment(
        adjustWallet.id,
        targetMinor,
        adjustNote.trim() || undefined,
      );

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['wallets'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
      ]);

      setAdjustWallet(null);
    } catch (err) {
      Alert.alert(
        'Adjustment Failed',
        err instanceof Error ? err.message : 'Could not create balance adjustment.',
      );
    } finally {
      setAdjusting(false);
    }
  };

  const handleArchiveWallet = (wallet: WalletWithBalance) => {
    Alert.alert(
      'Archive Wallet',
      `Archive "${wallet.name}"? Its historical transactions remain safely in your ledger, and it will be hidden from active wallets.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () => {
            void (async () => {
              try {
                await archiveWallet(wallet.id);
                await Promise.all([
                  queryClient.invalidateQueries({ queryKey: ['wallets'] }),
                  queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
                ]);
              } catch (err) {
                Alert.alert(
                  'Archive Failed',
                  err instanceof Error ? err.message : 'Please try again.',
                );
              }
            })();
          },
        },
      ],
    );
  };

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top']}>
      {/* Top Header */}
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3.5">
        <View className="flex-row items-center gap-3">
          <Pressable
            onPress={() => router.back()}
            hitSlop={10}
            className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
            accessibilityLabel="Go back"
          >
            <Ionicons name="arrow-back" size={20} color="#334155" />
          </Pressable>
          <View>
            <Text className="text-lg font-bold text-slate-900">{t('more.walletsAccounts')}</Text>
            <Text className="text-xs text-slate-500">
              {t('wallets.subtitle')}
            </Text>
          </View>
        </View>

        <Pressable
          onPress={openAddModal}
          className="flex-row items-center gap-1 rounded-full bg-brand-700 px-3.5 py-2 active:bg-brand-800"
        >
          <Ionicons name="add" size={16} color="#FFFFFF" />
          <Text className="text-xs font-semibold text-white">{t('wallets.add')}</Text>
        </Pressable>
      </View>

      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 36 }}
        refreshControl={
          <RefreshControl
            refreshing={walletsQuery.isRefetching}
            onRefresh={() => void walletsQuery.refetch()}
            tintColor="#0F766E"
          />
        }
      >
        {/* Summary Strip */}
        {totalsByCurrency.length > 0 ? (
          <View className="mb-4 rounded-2xl bg-brand-700 p-4">
            <Text className="text-xs font-medium text-brand-100">
              {t('wallets.includedTotal')}
            </Text>
            <View className="mt-1.5 gap-1">
              {totalsByCurrency.map(([code, totalMinor]) => (
                <Text key={code} className="text-2xl font-bold text-white">
                  {formatMoney(totalMinor, code, locale)}
                </Text>
              ))}
            </View>
          </View>
        ) : null}

        {/* Active Wallets List */}
        {walletsQuery.isLoading ? (
          <View className="py-12 items-center">
            <ActivityIndicator size="large" color="#0F766E" />
          </View>
        ) : wallets.length === 0 ? (
          <View className="items-center rounded-2xl border border-slate-200 bg-white px-6 py-10">
            <View className="h-14 w-14 items-center justify-center rounded-full bg-brand-50">
              <Ionicons name="wallet-outline" size={28} color="#0F766E" />
            </View>
            <Text className="mt-3 text-base font-semibold text-slate-900">
              {t('wallets.emptyTitle')}
            </Text>
            <Text className="mt-1 text-center text-xs text-slate-500">
              {t('wallets.emptyBody')}
            </Text>
            <Pressable
              onPress={openAddModal}
              className="mt-4 rounded-xl bg-brand-700 px-5 py-2.5 active:bg-brand-800"
            >
              <Text className="text-xs font-semibold text-white">+ {t('wallets.add')}</Text>
            </Pressable>
          </View>
        ) : (
          <View className="gap-3">
            {wallets.map((wallet) => {
              const currency = wallet.currency as CurrencyCode;
              return (
                <View
                  key={wallet.id}
                  className="rounded-2xl border border-slate-200 bg-white p-4"
                >
                  <View className="flex-row items-center justify-between">
                    <View className="flex-1 flex-row items-center gap-3 pr-2">
                      <View
                        className="h-11 w-11 items-center justify-center rounded-2xl"
                        style={{ backgroundColor: `${wallet.color}18` }}
                      >
                        <Ionicons
                          name={resolveIoniconName(wallet.icon, 'wallet-outline')}
                          size={20}
                          color={wallet.color}
                        />
                      </View>
                      <View className="flex-1">
                        <Text className="text-base font-bold text-slate-900" numberOfLines={1}>
                          {wallet.name}
                        </Text>
                        <View className="mt-0.5 flex-row items-center gap-1.5">
                          <Text className="text-xs text-slate-500">
                            {getWalletTypeLabel(wallet.type)}
                          </Text>
                          <Text className="text-xs text-slate-300">•</Text>
                          <Text className="text-xs font-medium text-slate-500">
                            {currency}
                          </Text>
                          {!wallet.includeInTotal ? (
                            <>
                              <Text className="text-xs text-slate-300">•</Text>
                              <Text className="text-[11px] font-medium text-amber-600">
                                {t('wallets.excluded')}
                              </Text>
                            </>
                          ) : null}
                        </View>
                      </View>
                    </View>

                    <Text
                      className={`text-base font-bold ${
                        wallet.balanceMinor < 0 ? 'text-expense' : 'text-slate-900'
                      }`}
                    >
                      {formatMoney(wallet.balanceMinor, currency, locale)}
                    </Text>
                  </View>

                  <View className="mt-3.5 flex-row gap-2 border-t border-slate-100 pt-3">
                    <Pressable
                      onPress={() => openAdjustModal(wallet)}
                      className="flex-1 flex-row items-center justify-center gap-1.5 rounded-xl bg-brand-50 py-2 active:bg-brand-100"
                    >
                      <Ionicons name="options-outline" size={15} color="#0F766E" />
                      <Text className="text-xs font-semibold text-brand-800">
                        {t('wallets.adjust')}
                      </Text>
                    </Pressable>

                    <Pressable
                      onPress={() => handleArchiveWallet(wallet)}
                      className="flex-row items-center justify-center gap-1.5 rounded-xl bg-slate-100 px-3.5 py-2 active:bg-slate-200"
                    >
                      <Ionicons name="archive-outline" size={15} color="#475569" />
                      <Text className="text-xs font-semibold text-slate-700">{t('wallets.archive')}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Add Wallet Modal */}
      <Modal
        visible={addModalOpen}
        animationType="slide"
        transparent
        onRequestClose={() => setAddModalOpen(false)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <View className="rounded-t-3xl bg-white px-5 pb-8 pt-5">
            <View className="mb-4 flex-row items-center justify-between">
              <Text className="text-lg font-bold text-slate-900">{t('wallets.newWallet')}</Text>
              <Pressable
                onPress={() => setAddModalOpen(false)}
                hitSlop={10}
                className="h-8 w-8 items-center justify-center rounded-full bg-slate-100"
              >
                <Ionicons name="close" size={18} color="#334155" />
              </Pressable>
            </View>

            <Text className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Wallet Name
            </Text>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="e.g., Vietcombank, MoMo, Travel USD"
              placeholderTextColor="#94A3B8"
              className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
            />

            <Text className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Wallet Type
            </Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} className="mt-2">
              <View className="flex-row gap-2">
                {WALLET_TYPE_OPTIONS.map((opt) => {
                  const active = newType === opt.type;
                  return (
                    <Pressable
                      key={opt.type}
                      onPress={() => setNewType(opt.type)}
                      className={`flex-row items-center gap-1.5 rounded-xl border px-3 py-2 ${
                        active
                          ? 'border-brand-600 bg-brand-50'
                          : 'border-slate-200 bg-white'
                      }`}
                    >
                      <Ionicons
                        name={resolveIoniconName(opt.icon, 'wallet-outline')}
                        size={15}
                        color={active ? '#0F766E' : opt.color}
                      />
                      <Text
                        className={`text-xs font-semibold ${
                          active ? 'text-brand-800' : 'text-slate-700'
                        }`}
                      >
                        {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>

            <Text className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Currency
            </Text>
            <View className="mt-2 flex-row gap-2">
              {CURRENCY_LIST.map((code) => {
                const active = newCurrency === code;
                const meta = CURRENCIES[code];
                return (
                  <Pressable
                    key={code}
                    onPress={() => setNewCurrency(code)}
                    className={`flex-1 items-center rounded-xl border py-2 ${
                      active
                        ? 'border-brand-600 bg-brand-50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <Text
                      className={`text-xs font-bold ${
                        active ? 'text-brand-800' : 'text-slate-700'
                      }`}
                    >
                      {code} ({meta.symbol})
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
              Initial Balance ({newCurrency})
            </Text>
            <TextInput
              value={newInitialInput}
              onChangeText={setNewInitialInput}
              keyboardType="decimal-pad"
              placeholder="0"
              placeholderTextColor="#94A3B8"
              className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900"
            />

            <View className="mt-4 flex-row items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2.5">
              <View className="flex-1 pr-3">
                <Text className="text-sm font-semibold text-slate-800">
                  Include in Total Balance
                </Text>
                <Text className="text-xs text-slate-500">
                  Count this wallet in Overview net balance
                </Text>
              </View>
              <Switch
                value={newIncludeInTotal}
                onValueChange={setNewIncludeInTotal}
                trackColor={{ false: '#CBD5E1', true: '#14B8A6' }}
                thumbColor="#FFFFFF"
              />
            </View>

            <Pressable
              onPress={() => void handleCreateWallet()}
              disabled={creatingWallet}
              className="mt-5 items-center rounded-2xl bg-brand-700 py-3.5 active:bg-brand-800"
            >
              {creatingWallet ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text className="text-sm font-bold text-white">{t('wallets.create')}</Text>
              )}
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Adjust Balance Modal */}
      <Modal
        visible={adjustWallet !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setAdjustWallet(null)}
      >
        <View className="flex-1 justify-end bg-black/40">
          <View className="rounded-t-3xl bg-white px-5 pb-8 pt-5">
            <View className="mb-4 flex-row items-center justify-between">
              <View>
                <Text className="text-lg font-bold text-slate-900">{t('wallets.adjust')}</Text>
                <Text className="text-xs text-slate-500">{adjustWallet?.name}</Text>
              </View>
              <Pressable
                onPress={() => setAdjustWallet(null)}
                hitSlop={10}
                className="h-8 w-8 items-center justify-center rounded-full bg-slate-100"
              >
                <Ionicons name="close" size={18} color="#334155" />
              </Pressable>
            </View>

            {adjustWallet ? (
              <>
                <View className="rounded-xl bg-slate-50 p-3">
                  <Text className="text-xs text-slate-500">Current Ledger Balance</Text>
                  <Text className="mt-0.5 text-lg font-bold text-slate-900">
                    {formatMoney(
                      adjustWallet.balanceMinor,
                      adjustWallet.currency as CurrencyCode,
                      locale,
                    )}
                  </Text>
                </View>

                <Text className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Actual / Target Balance ({adjustWallet.currency})
                </Text>
                <TextInput
                  value={targetBalanceInput}
                  onChangeText={setTargetBalanceInput}
                  keyboardType="decimal-pad"
                  placeholder="Enter actual balance"
                  placeholderTextColor="#94A3B8"
                  className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base font-bold text-slate-900"
                />

                {adjustDeltaMinor !== null && adjustDeltaMinor !== 0 ? (
                  <View className="mt-2.5 flex-row items-center justify-between rounded-xl bg-brand-50 px-3 py-2">
                    <Text className="text-xs font-medium text-brand-800">
                      Adjustment entry
                    </Text>
                    <Text
                      className={`text-xs font-bold ${
                        adjustDeltaMinor > 0 ? 'text-income' : 'text-expense'
                      }`}
                    >
                      {adjustDeltaMinor > 0 ? '+' : ''}
                      {formatMoney(
                        adjustDeltaMinor,
                        adjustWallet.currency as CurrencyCode,
                        locale,
                      )}
                    </Text>
                  </View>
                ) : null}

                <Text className="mt-4 text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Note (Optional)
                </Text>
                <TextInput
                  value={adjustNote}
                  onChangeText={setAdjustNote}
                  placeholder="e.g., Cash count reconciliation"
                  placeholderTextColor="#94A3B8"
                  className="mt-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
                />

                <Pressable
                  onPress={() => void handleConfirmAdjustment()}
                  disabled={adjusting}
                  className="mt-5 items-center rounded-2xl bg-brand-700 py-3.5 active:bg-brand-800"
                >
                  {adjusting ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-sm font-bold text-white">{t('wallets.saveAdjustment')}</Text>
                  )}
                </Pressable>
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
