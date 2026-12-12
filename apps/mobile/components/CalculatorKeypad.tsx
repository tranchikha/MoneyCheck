import React from 'react';
import { ActivityIndicator, Platform, Pressable, Text, Vibration, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export interface CalculatorKeypadProps {
  onToken: (token: string) => void;
  onClear: () => void;
  onBackspace: () => void;
  onEvaluate?: () => void;
  onSubmit: () => void;
  hasOperator?: boolean;
  submitLabel?: string;
  isSubmitting?: boolean;
  disabled?: boolean;
}

interface KeypadCell {
  label: string;
  token: string;
  isOperator?: boolean;
}

const KEYPAD_ROWS: readonly (readonly KeypadCell[])[] = [
  [
    { label: '7', token: '7' },
    { label: '8', token: '8' },
    { label: '9', token: '9' },
    { label: '÷', token: '/', isOperator: true },
  ],
  [
    { label: '4', token: '4' },
    { label: '5', token: '5' },
    { label: '6', token: '6' },
    { label: '×', token: '*', isOperator: true },
  ],
  [
    { label: '1', token: '1' },
    { label: '2', token: '2' },
    { label: '3', token: '3' },
    { label: '-', token: '-', isOperator: true },
  ],
  [
    { label: '000', token: '000' },
    { label: '0', token: '0' },
    { label: '.', token: '.' },
    { label: '+', token: '+', isOperator: true },
  ],
];

function triggerTactileFeedback() {
  if (Platform.OS !== 'web') {
    Vibration.vibrate(10);
  }
}

export function CalculatorKeypad({
  onToken,
  onClear,
  onBackspace,
  onEvaluate,
  onSubmit,
  hasOperator = false,
  submitLabel = 'Save',
  isSubmitting = false,
  disabled = false,
}: CalculatorKeypadProps) {
  const handleTokenPress = (token: string) => {
    triggerTactileFeedback();
    onToken(token);
  };

  const handleClearPress = () => {
    triggerTactileFeedback();
    onClear();
  };

  const handleBackspacePress = () => {
    triggerTactileFeedback();
    onBackspace();
  };

  const handlePrimaryPress = () => {
    if (isSubmitting) return;
    triggerTactileFeedback();
    if (hasOperator && onEvaluate) {
      onEvaluate();
    } else {
      onSubmit();
    }
  };

  return (
    <View className="border-t border-slate-200 bg-slate-100 px-2.5 pb-3 pt-2">
      {/* Action Bar: Clear, Backspace, and Primary = / Save CTA */}
      <View className="mb-2 flex-row gap-2">
        <Pressable
          onPress={handleClearPress}
          accessibilityRole="button"
          accessibilityLabel="Clear amount"
          className="h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white active:bg-slate-200"
        >
          <Text className="text-base font-bold text-slate-700">C</Text>
        </Pressable>

        <Pressable
          onPress={handleBackspacePress}
          accessibilityRole="button"
          accessibilityLabel="Backspace"
          className="h-11 flex-1 items-center justify-center rounded-xl border border-slate-200 bg-white active:bg-slate-200"
        >
          <Ionicons name="backspace-outline" size={20} color="#334155" />
        </Pressable>

        <Pressable
          onPress={handlePrimaryPress}
          disabled={isSubmitting || (!hasOperator && disabled)}
          accessibilityRole="button"
          accessibilityLabel={hasOperator ? 'Evaluate expression' : submitLabel}
          className={`h-11 flex-[2] flex-row items-center justify-center gap-1.5 rounded-xl ${
            isSubmitting || (!hasOperator && disabled)
              ? 'bg-emerald-600/50'
              : 'bg-emerald-600 active:bg-emerald-700'
          }`}
        >
          {isSubmitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : hasOperator ? (
            <Text className="text-xl font-bold text-white">=</Text>
          ) : (
            <>
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
              <Text className="text-base font-bold text-white">{submitLabel}</Text>
            </>
          )}
        </Pressable>
      </View>

      {/* 4x4 Calculator Grid */}
      <View className="gap-2">
        {KEYPAD_ROWS.map((row, rowIndex) => (
          <View key={rowIndex} className="flex-row gap-2">
            {row.map((cell) => (
              <Pressable
                key={cell.label}
                onPress={() => handleTokenPress(cell.token)}
                accessibilityRole="button"
                accessibilityLabel={cell.label}
                className={`h-12 flex-1 items-center justify-center rounded-xl border ${
                  cell.isOperator
                    ? 'border-brand-200 bg-brand-50 active:bg-brand-100'
                    : 'border-slate-200 bg-white active:bg-slate-200'
                }`}
              >
                <Text
                  className={`font-semibold ${
                    cell.isOperator
                      ? 'text-xl text-brand-700'
                      : cell.label === '000'
                        ? 'text-base text-slate-800'
                        : 'text-xl text-slate-900'
                  }`}
                >
                  {cell.label}
                </Text>
              </Pressable>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}
