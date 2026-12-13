import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Ionicons } from '@expo/vector-icons';
import {
  CURRENCIES,
  appendCalculatorToken,
  evaluateCalculatorExpression,
  formatMoney,
  fromMinorUnits,
  isValidCivilDate,
  toCivilDate,
  toMinorUnits,
  type CivilDate,
  type CurrencyCode,
} from '@moneycheck/shared';
import {
  createTransaction,
  getTransactionById,
  listCategories,
  listWallets,
  updateTransaction,
} from '../db';
import { CalculatorKeypad } from '../components/CalculatorKeypad';
import { resolveIoniconName } from '../components/iconMap';
import { useI18n } from '../hooks/useI18n';

type DraftTxType = 'expense' | 'income' | 'transfer';

function getYesterdayCivilDate(): CivilDate {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return toCivilDate(d);
}

function expressionHasOperator(expr: string): boolean {
  if (!expr) return false;
  // Ignore a leading minus sign if any
  const body = expr.startsWith('-') ? expr.slice(1) : expr;
  return /[+\-*/×÷]/.test(body);
}

function formatExpressionPreview(expr: string): string {
  return expr.replace(/\*/g, ' × ').replace(/\//g, ' ÷ ').replace(/\+/g, ' + ').replace(/-/g, ' - ');
}

function parsePositiveDecimal(raw: string): number | null {
  const cleaned = raw.replace(/[^0-9.]/g, '');
  if (!cleaned) return null;
  const parsed = Number.parseFloat(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
}

function firstParam(v?: string | string[]): string | undefined {
  return Array.isArray(v) ? v[0] : v;
}

export default function AddTransactionModal() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t, locale } = useI18n();
  const params = useLocalSearchParams<{
    id?: string | string[];
    type?: string | string[];
    amountMinor?: string | string[];
    currency?: string | string[];
    categoryId?: string | string[];
    occurredDate?: string | string[];
    note?: string | string[];
  }>();
  const editId = firstParam(params.id);
  const isEditing = Boolean(editId);

  const todayDate = useMemo(() => toCivilDate(new Date()), []);
  const yesterdayDate = useMemo(() => getYesterdayCivilDate(), []);

  const prefillType = firstParam(params.type);
  const prefillCurrency = (firstParam(params.currency) ?? 'VND') as CurrencyCode;
  const prefillAmountMinor = Number(firstParam(params.amountMinor) ?? '0');
  const prefillDate = firstParam(params.occurredDate);
  const initialType: DraftTxType =
    prefillType === 'income' || prefillType === 'transfer' ? prefillType : 'expense';
  const initialExpr =
    !isEditing && Number.isFinite(prefillAmountMinor) && prefillAmountMinor > 0
      ? String(fromMinorUnits(Math.round(prefillAmountMinor), prefillCurrency in CURRENCIES ? prefillCurrency : 'VND'))
      : '0';

  const [txType, setTxType] = useState<DraftTxType>(initialType);
  const [expression, setExpression] = useState<string>(initialExpr);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    !isEditing ? (firstParam(params.categoryId) ?? null) : null,
  );
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [selectedToWalletId, setSelectedToWalletId] = useState<string | null>(null);
  const [targetAmountInput, setTargetAmountInput] = useState<string>('');
  const [occurredDate, setOccurredDate] = useState<CivilDate>(
    !isEditing && prefillDate && isValidCivilDate(prefillDate) ? prefillDate : todayDate,
  );
  const [note, setNote] = useState<string>(!isEditing ? (firstParam(params.note) ?? '') : '');
  const [submitting, setSubmitting] = useState<boolean>(false);

  const hydratedEditRef = useRef<boolean>(false);

  // Sync prefill params (e.g. from Receipt OCR -> Open Quick Add) even if modal instance is reused
  useEffect(() => {
    if (isEditing || !(Number.isFinite(prefillAmountMinor) && prefillAmountMinor > 0)) return;
    setTxType(initialType);
    setExpression(initialExpr);
    if (firstParam(params.categoryId)) setSelectedCategoryId(firstParam(params.categoryId) ?? null);
    if (prefillDate && isValidCivilDate(prefillDate)) setOccurredDate(prefillDate);
    if (firstParam(params.note)) setNote(firstParam(params.note) ?? '');
  }, [isEditing, initialType, initialExpr, prefillAmountMinor, prefillDate, params.categoryId, params.note]);

  const walletsQuery = useQuery({
    queryKey: ['wallets'],
    queryFn: () => listWallets(false),
  });

  const categoriesQuery = useQuery({
    queryKey: ['categories', txType === 'income' ? 'income' : 'expense'],
    queryFn: () => listCategories(txType === 'income' ? 'income' : 'expense'),
    enabled: txType !== 'transfer',
  });

  const existingTxQuery = useQuery({
    queryKey: ['transaction', editId],
    queryFn: () => getTransactionById(editId!),
    enabled: Boolean(editId),
  });

  const wallets = walletsQuery.data ?? [];
  const categories = categoriesQuery.data ?? [];

  // Hydrate form when editing an existing transaction
  useEffect(() => {
    const existing = existingTxQuery.data;
    if (!existing || hydratedEditRef.current) return;
    hydratedEditRef.current = true;

    const draftType: DraftTxType =
      existing.type === 'income' || existing.type === 'transfer' ? existing.type : 'expense';
    setTxType(draftType);

    const txCurrency = (existing.currency || 'VND') as CurrencyCode;
    const major = fromMinorUnits(Math.abs(existing.amountMinor), txCurrency);
    setExpression(String(major));
    setSelectedCategoryId(existing.categoryId ?? null);
    setSelectedWalletId(existing.walletId);
    setSelectedToWalletId(existing.toWalletId ?? null);
    setOccurredDate(existing.occurredDate);
    setNote(existing.note ?? '');

    if (draftType === 'transfer' && existing.toAmountMinor != null && existing.toWalletId) {
      const destWallet = wallets.find((w) => w.id === existing.toWalletId);
      const destCurrency = (destWallet?.currency ?? txCurrency) as CurrencyCode;
      if (destCurrency !== txCurrency) {
        setTargetAmountInput(String(fromMinorUnits(Math.abs(existing.toAmountMinor), destCurrency)));
      }
    }
  }, [existingTxQuery.data, wallets]);

  // Auto-select default source wallet when creating (preferring prefill currency if provided)
  useEffect(() => {
    const firstWallet = wallets.find((w) => w.currency === prefillCurrency) ?? wallets[0];
    if (!firstWallet) return;
    if (!selectedWalletId) {
      setSelectedWalletId(firstWallet.id);
    }
  }, [wallets, selectedWalletId, prefillCurrency]);

  // Auto-select a destination wallet when switching to transfer
  useEffect(() => {
    if (txType !== 'transfer' || wallets.length < 2) return;
    if (!selectedToWalletId || selectedToWalletId === selectedWalletId) {
      const candidate = wallets.find((w) => w.id !== selectedWalletId);
      if (candidate) {
        setSelectedToWalletId(candidate.id);
      }
    }
  }, [txType, wallets, selectedWalletId, selectedToWalletId]);

  // Auto-select first category of the active type if current selection isn't in the list
  useEffect(() => {
    const firstCategory = categories[0];
    if (txType === 'transfer' || !firstCategory) return;
    const existsInList = categories.some((c) => c.id === selectedCategoryId);
    if (!existsInList) {
      setSelectedCategoryId(firstCategory.id);
    }
  }, [txType, categories, selectedCategoryId]);

  const sourceWallet = useMemo(
    () => wallets.find((w) => w.id === selectedWalletId) ?? wallets[0] ?? null,
    [wallets, selectedWalletId],
  );

  const destWallet = useMemo(
    () => wallets.find((w) => w.id === selectedToWalletId) ?? null,
    [wallets, selectedToWalletId],
  );

  const activeCurrency: CurrencyCode = (sourceWallet?.currency ?? 'VND') as CurrencyCode;
  const isCrossCurrencyTransfer =
    txType === 'transfer' &&
    sourceWallet !== null &&
    destWallet !== null &&
    sourceWallet.currency !== destWallet.currency;

  const evaluatedMajor = useMemo(() => {
    const val = evaluateCalculatorExpression(expression);
    if (val === null || !Number.isFinite(val) || val < 0) {
      return 0;
    }
    return val;
  }, [expression]);

  const previewMinor = useMemo(() => {
    try {
      return toMinorUnits(evaluatedMajor, activeCurrency);
    } catch {
      return 0;
    }
  }, [evaluatedMajor, activeCurrency]);

  const hasOperator = useMemo(() => expressionHasOperator(expression), [expression]);

  const parsedTargetMajor = useMemo(
    () => parsePositiveDecimal(targetAmountInput),
    [targetAmountInput],
  );

  const impliedExchangeRate = useMemo(() => {
    if (!isCrossCurrencyTransfer || evaluatedMajor <= 0 || !parsedTargetMajor) {
      return null;
    }
    return parsedTargetMajor / evaluatedMajor;
  }, [isCrossCurrencyTransfer, evaluatedMajor, parsedTargetMajor]);

  const handleToken = (token: string) => {
    setExpression((prev) => appendCalculatorToken(prev, token));
  };

  const handleClear = () => {
    setExpression((prev) => appendCalculatorToken(prev, 'C'));
  };

  const handleBackspace = () => {
    setExpression((prev) => appendCalculatorToken(prev, 'BS'));
  };

  const handleEvaluate = () => {
    const val = evaluateCalculatorExpression(expression);
    if (val !== null && Number.isFinite(val) && val >= 0) {
      const decimals = CURRENCIES[activeCurrency]?.decimals ?? 0;
      const rounded = decimals === 0 ? Math.round(val) : Number(val.toFixed(decimals));
      setExpression(String(rounded));
    }
  };

  const handleSave = async () => {
    if (submitting) return;

    const evaluated = evaluateCalculatorExpression(expression);
    if (evaluated === null || !Number.isFinite(evaluated) || evaluated <= 0) {
      Alert.alert('Invalid Amount', 'Please enter an amount greater than 0.');
      return;
    }

    if (!sourceWallet) {
      Alert.alert('No Wallet Selected', 'Please select a wallet first.');
      return;
    }

    if (!isValidCivilDate(occurredDate)) {
      Alert.alert('Invalid Date', 'Please enter a valid calendar date in YYYY-MM-DD format.');
      return;
    }

    if (txType === 'transfer') {
      if (!destWallet || destWallet.id === sourceWallet.id) {
        Alert.alert('Select Destination Wallet', 'Please choose a different destination wallet.');
        return;
      }
    }

    const amountMinor = toMinorUnits(evaluated, activeCurrency);
    if (amountMinor <= 0) {
      Alert.alert('Invalid Amount', 'Please enter an amount greater than 0.');
      return;
    }

    let toAmountMinor: number | null = null;
    let exchangeRate: number | null = null;

    if (txType === 'transfer' && destWallet) {
      if (destWallet.currency === sourceWallet.currency) {
        toAmountMinor = amountMinor;
        exchangeRate = 1;
      } else {
        const destCurrency = destWallet.currency as CurrencyCode;
        const targetMajor = parsedTargetMajor ?? evaluated;
        toAmountMinor = toMinorUnits(targetMajor, destCurrency);
        exchangeRate = evaluated > 0 ? targetMajor / evaluated : 1;
      }
    }

    setSubmitting(true);
    try {
      const payload = {
        type: txType,
        amountMinor,
        currency: activeCurrency,
        walletId: sourceWallet.id,
        toWalletId: txType === 'transfer' ? destWallet?.id ?? null : null,
        toAmountMinor: txType === 'transfer' ? toAmountMinor : null,
        exchangeRate: txType === 'transfer' ? exchangeRate : null,
        categoryId: txType === 'transfer' ? null : selectedCategoryId,
        occurredDate,
        note: note.trim() || null,
      };

      if (isEditing && editId) {
        await updateTransaction(editId, payload);
      } else {
        await createTransaction(payload);
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['transactions'] }),
        queryClient.invalidateQueries({ queryKey: ['wallets'] }),
      ]);

      router.back();
    } catch (err) {
      Alert.alert(
        'Could Not Save',
        err instanceof Error ? err.message : 'Please try again.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const amountColorClass =
    txType === 'income'
      ? 'text-income'
      : txType === 'transfer'
        ? 'text-brand-700'
        : 'text-expense';

  if (isEditing && existingTxQuery.isLoading) {
    return (
      <SafeAreaView className="flex-1 items-center justify-center bg-slate-50">
        <ActivityIndicator size="large" color="#0F766E" />
        <Text className="mt-2 text-sm text-slate-500">{t('common.loading')}</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView className="flex-1 bg-slate-50" edges={['top', 'bottom']}>
      {/* Modal Header */}
      <View className="flex-row items-center justify-between border-b border-slate-200 bg-white px-4 py-3">
        <Pressable
          onPress={() => router.back()}
          hitSlop={10}
          className="h-9 w-9 items-center justify-center rounded-full bg-slate-100 active:bg-slate-200"
          accessibilityLabel="Close modal"
        >
          <Ionicons name="close" size={20} color="#334155" />
        </Pressable>
        <Text className="text-base font-bold text-slate-900">
          {isEditing ? t('quickAdd.editTitle') : t('dashboard.quickAdd')}
        </Text>
        <View className="w-9" />
      </View>

      {/* Segmented Switch */}
      <View className="bg-white px-4 pb-3 pt-2.5">
        <View className="flex-row rounded-2xl bg-slate-100 p-1">
          {(
            [
              { key: 'expense', label: t('transactions.expense'), activeText: 'text-expense' },
              { key: 'income', label: t('transactions.income'), activeText: 'text-income' },
              { key: 'transfer', label: t('transactions.transfer'), activeText: 'text-brand-700' },
            ] as const
          ).map((item) => {
            const active = txType === item.key;
            return (
              <Pressable
                key={item.key}
                onPress={() => setTxType(item.key)}
                className={`flex-1 items-center rounded-xl py-2 ${
                  active ? 'bg-white border border-slate-200' : 'border border-transparent'
                }`}
              >
                <Text
                  className={`text-sm font-semibold ${
                    active ? item.activeText : 'text-slate-600'
                  }`}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Live Amount Display + Expression Preview */}
        <View className="mt-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
          <View className="flex-row items-center justify-between">
            <Text className="text-xs font-medium uppercase tracking-wider text-slate-500">
              {t('quickAdd.amount')} ({activeCurrency})
            </Text>
            {hasOperator ? (
              <Text className="text-xs font-medium text-slate-500" numberOfLines={1}>
                {formatExpressionPreview(expression)}
              </Text>
            ) : null}
          </View>
          <Text
            className={`mt-1 text-right text-3xl font-bold tracking-tight ${amountColorClass}`}
            numberOfLines={1}
            adjustsFontSizeToFit
          >
            {formatMoney(previewMinor, activeCurrency, locale)}
          </Text>
        </View>
      </View>

      {/* Scrollable Middle Form Area */}
      <ScrollView
        className="flex-1"
        contentContainerStyle={{ padding: 14, paddingBottom: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {/* 4-Column Category Grid (hidden on Transfer) */}
        {txType !== 'transfer' ? (
          <View className="mb-3 rounded-2xl border border-slate-200 bg-white p-3">
            <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
              {t('quickAdd.category')}
            </Text>
            {categoriesQuery.isLoading ? (
              <View className="py-4">
                <ActivityIndicator size="small" color="#0F766E" />
              </View>
            ) : (
              <View className="flex-row flex-wrap">
                {categories.map((cat) => {
                  const selected = cat.id === selectedCategoryId;
                  return (
                    <Pressable
                      key={cat.id}
                      onPress={() => setSelectedCategoryId(cat.id)}
                      className="w-1/4 items-center p-1"
                    >
                      <View
                        className={`w-full items-center rounded-xl border px-1 py-2 ${
                          selected
                            ? 'border-brand-600 bg-brand-50'
                            : 'border-transparent bg-slate-50'
                        }`}
                      >
                        <View
                          className="h-9 w-9 items-center justify-center rounded-full"
                          style={{ backgroundColor: `${cat.color}20` }}
                        >
                          <Ionicons
                            name={resolveIoniconName(cat.icon)}
                            size={18}
                            color={cat.color}
                          />
                        </View>
                        <Text
                          className={`mt-1 text-center text-[11px] font-medium ${
                            selected ? 'text-brand-800' : 'text-slate-700'
                          }`}
                          numberOfLines={1}
                        >
                          {cat.name}
                        </Text>
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}

        {/* Source Wallet Selector */}
        <View className="mb-3 rounded-2xl border border-slate-200 bg-white p-3">
          <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {txType === 'transfer' ? t('quickAdd.fromWallet') : t('quickAdd.wallet')}
          </Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View className="flex-row gap-2">
              {wallets.map((wallet) => {
                const selected = wallet.id === sourceWallet?.id;
                return (
                  <Pressable
                    key={wallet.id}
                    onPress={() => setSelectedWalletId(wallet.id)}
                    className={`flex-row items-center gap-2 rounded-xl border px-3 py-2 ${
                      selected
                        ? 'border-brand-600 bg-brand-50'
                        : 'border-slate-200 bg-slate-50'
                    }`}
                  >
                    <Ionicons
                      name={resolveIoniconName(wallet.icon, 'wallet-outline')}
                      size={16}
                      color={selected ? '#0F766E' : wallet.color}
                    />
                    <View>
                      <Text
                        className={`text-xs font-semibold ${
                          selected ? 'text-brand-800' : 'text-slate-800'
                        }`}
                      >
                        {wallet.name}
                      </Text>
                      <Text className="text-[11px] text-slate-500">
                        {formatMoney(wallet.balanceMinor, wallet.currency as CurrencyCode, locale)}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </ScrollView>

          {/* Destination Wallet (Transfer only) */}
          {txType === 'transfer' ? (
            <View className="mt-3 border-t border-slate-100 pt-3">
              <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
                {t('quickAdd.toWallet')}
              </Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                <View className="flex-row gap-2">
                  {wallets
                    .filter((w) => w.id !== sourceWallet?.id)
                    .map((wallet) => {
                      const selected = wallet.id === destWallet?.id;
                      return (
                        <Pressable
                          key={wallet.id}
                          onPress={() => setSelectedToWalletId(wallet.id)}
                          className={`flex-row items-center gap-2 rounded-xl border px-3 py-2 ${
                            selected
                              ? 'border-brand-600 bg-brand-50'
                              : 'border-slate-200 bg-slate-50'
                          }`}
                        >
                          <Ionicons
                            name={resolveIoniconName(wallet.icon, 'wallet-outline')}
                            size={16}
                            color={selected ? '#0F766E' : wallet.color}
                          />
                          <View>
                            <Text
                              className={`text-xs font-semibold ${
                                selected ? 'text-brand-800' : 'text-slate-800'
                              }`}
                            >
                              {wallet.name}
                            </Text>
                            <Text className="text-[11px] text-slate-500">
                              {formatMoney(wallet.balanceMinor, wallet.currency as CurrencyCode, locale)}
                            </Text>
                          </View>
                        </Pressable>
                      );
                    })}
                </View>
              </ScrollView>

              {/* Cross-Currency Destination Amount & Implied Rate */}
              {isCrossCurrencyTransfer && destWallet ? (
                <View className="mt-3 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                  <View className="flex-row items-center justify-between">
                    <Text className="text-xs font-semibold text-amber-900">
                      {t('quickAdd.receivedAmount')} ({destWallet.currency})
                    </Text>
                    {impliedExchangeRate !== null ? (
                      <Text className="text-[11px] font-medium text-amber-800">
                        1 {sourceWallet?.currency} ≈ {impliedExchangeRate.toFixed(4)}{' '}
                        {destWallet.currency}
                      </Text>
                    ) : null}
                  </View>
                  <TextInput
                    value={targetAmountInput}
                    onChangeText={setTargetAmountInput}
                    keyboardType="decimal-pad"
                    placeholder={`Enter amount in ${destWallet.currency}`}
                    placeholderTextColor="#94A3B8"
                    className="mt-2 rounded-lg border border-amber-200 bg-white px-3 py-2 text-sm font-semibold text-slate-900"
                  />
                </View>
              ) : null}
            </View>
          ) : null}
        </View>

        {/* Date Quick-Chips + Editable Civil Date */}
        <View className="mb-3 rounded-2xl border border-slate-200 bg-white p-3">
          <Text className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">
            {t('quickAdd.date')}
          </Text>
          <View className="flex-row items-center gap-2">
            <Pressable
              onPress={() => setOccurredDate(todayDate)}
              className={`rounded-xl border px-3 py-2 ${
                occurredDate === todayDate
                  ? 'border-brand-600 bg-brand-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  occurredDate === todayDate ? 'text-brand-800' : 'text-slate-700'
                }`}
              >
                {t('transactions.today')}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setOccurredDate(yesterdayDate)}
              className={`rounded-xl border px-3 py-2 ${
                occurredDate === yesterdayDate
                  ? 'border-brand-600 bg-brand-50'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <Text
                className={`text-xs font-semibold ${
                  occurredDate === yesterdayDate ? 'text-brand-800' : 'text-slate-700'
                }`}
              >
                {t('transactions.yesterday')}
              </Text>
            </Pressable>

            <View className="flex-1 flex-row items-center rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5">
              <Ionicons name="calendar-outline" size={14} color="#64748B" />
              <TextInput
                value={occurredDate}
                onChangeText={setOccurredDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor="#94A3B8"
                maxLength={10}
                className="ml-1.5 flex-1 text-xs font-semibold text-slate-800"
              />
            </View>
          </View>
        </View>

        {/* Note Input */}
        <View className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5">
          <View className="flex-row items-center gap-2">
            <Ionicons name="create-outline" size={16} color="#64748B" />
            <TextInput
              value={note}
              onChangeText={setNote}
              placeholder={t('quickAdd.notePlaceholder')}
              placeholderTextColor="#94A3B8"
              maxLength={200}
              className="flex-1 text-sm text-slate-900"
            />
          </View>
        </View>
      </ScrollView>

      {/* Docked Calculator Keypad */}
      <CalculatorKeypad
        onToken={handleToken}
        onClear={handleClear}
        onBackspace={handleBackspace}
        onEvaluate={handleEvaluate}
        onSubmit={() => void handleSave()}
        hasOperator={hasOperator}
        submitLabel={isEditing ? t('quickAdd.update') : t('common.save')}
        isSubmitting={submitting}
        disabled={previewMinor <= 0}
      />
    </SafeAreaView>
  );
}
