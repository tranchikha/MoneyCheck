import type { Ionicons } from '@expo/vector-icons';

export type IoniconName = keyof typeof Ionicons.glyphMap;

const ICON_MAP: Record<string, IoniconName> = {
  // Expense categories
  utensils: 'restaurant-outline',
  car: 'car-outline',
  receipt: 'receipt-outline',
  'shopping-bag': 'bag-handle-outline',
  'heart-pulse': 'heart-outline',
  film: 'film-outline',
  'graduation-cap': 'school-outline',
  home: 'home-outline',
  coffee: 'cafe-outline',
  zap: 'flash-outline',

  // Income categories
  briefcase: 'briefcase-outline',
  gift: 'gift-outline',
  laptop: 'laptop-outline',
  'trending-up': 'trending-up-outline',

  // System categories
  'arrow-left-right': 'swap-horizontal-outline',
  'sliders-horizontal': 'options-outline',
  handshake: 'people-outline',

  // Wallets
  wallet: 'wallet-outline',
  landmark: 'business-outline',
  ewallet: 'phone-portrait-outline',
  smartphone: 'phone-portrait-outline',
  'credit-card': 'card-outline',
  'piggy-bank': 'cash-outline',
  bank: 'business-outline',
  cash: 'cash-outline',
  savings: 'shield-checkmark-outline',
};

export function resolveIoniconName(
  icon: string | null | undefined,
  fallback: IoniconName = 'pricetag-outline',
): IoniconName {
  if (!icon) return fallback;
  return ICON_MAP[icon] ?? fallback;
}
