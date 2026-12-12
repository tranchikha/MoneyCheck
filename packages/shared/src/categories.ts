export type CategoryType = 'expense' | 'income' | 'system';

export interface DefaultCategory {
  id: string;
  parentId: string | null;
  nameVi: string;
  nameEn: string;
  type: CategoryType;
  icon: string;
  color: string;
  isDefault: true;
}

/**
 * Deterministic default categories so multi-device sign-in never duplicates seeded categories.
 */
export const DEFAULT_CATEGORIES: readonly DefaultCategory[] = [
  // Expense categories
  {
    id: 'cat_exp_food',
    parentId: null,
    nameVi: 'Ăn uống',
    nameEn: 'Food & Dining',
    type: 'expense',
    icon: 'utensils',
    color: '#F97316',
    isDefault: true,
  },
  {
    id: 'cat_exp_transport',
    parentId: null,
    nameVi: 'Di chuyển',
    nameEn: 'Transport',
    type: 'expense',
    icon: 'car',
    color: '#3B82F6',
    isDefault: true,
  },
  {
    id: 'cat_exp_bills',
    parentId: null,
    nameVi: 'Hóa đơn & Tiện ích',
    nameEn: 'Bills & Utilities',
    type: 'expense',
    icon: 'receipt',
    color: '#EF4444',
    isDefault: true,
  },
  {
    id: 'cat_exp_shopping',
    parentId: null,
    nameVi: 'Mua sắm',
    nameEn: 'Shopping',
    type: 'expense',
    icon: 'shopping-bag',
    color: '#EC4899',
    isDefault: true,
  },
  {
    id: 'cat_exp_health',
    parentId: null,
    nameVi: 'Sức khỏe',
    nameEn: 'Health',
    type: 'expense',
    icon: 'heart-pulse',
    color: '#10B981',
    isDefault: true,
  },
  {
    id: 'cat_exp_entertainment',
    parentId: null,
    nameVi: 'Giải trí',
    nameEn: 'Entertainment',
    type: 'expense',
    icon: 'film',
    color: '#8B5CF6',
    isDefault: true,
  },
  {
    id: 'cat_exp_education',
    parentId: null,
    nameVi: 'Giáo dục',
    nameEn: 'Education',
    type: 'expense',
    icon: 'graduation-cap',
    color: '#06B6D4',
    isDefault: true,
  },
  {
    id: 'cat_exp_family',
    parentId: null,
    nameVi: 'Gia đình',
    nameEn: 'Family',
    type: 'expense',
    icon: 'home',
    color: '#F59E0B',
    isDefault: true,
  },

  // Income categories
  {
    id: 'cat_inc_salary',
    parentId: null,
    nameVi: 'Lương',
    nameEn: 'Salary',
    type: 'income',
    icon: 'briefcase',
    color: '#16A34A',
    isDefault: true,
  },
  {
    id: 'cat_inc_bonus',
    parentId: null,
    nameVi: 'Thưởng',
    nameEn: 'Bonus',
    type: 'income',
    icon: 'gift',
    color: '#22C55E',
    isDefault: true,
  },
  {
    id: 'cat_inc_freelance',
    parentId: null,
    nameVi: 'Thu nhập tự do',
    nameEn: 'Freelance',
    type: 'income',
    icon: 'laptop',
    color: '#14B8A6',
    isDefault: true,
  },
  {
    id: 'cat_inc_investment',
    parentId: null,
    nameVi: 'Đầu tư & Lãi',
    nameEn: 'Investment',
    type: 'income',
    icon: 'trending-up',
    color: '#0EA5E9',
    isDefault: true,
  },

  // System categories
  {
    id: 'cat_sys_transfer',
    parentId: null,
    nameVi: 'Chuyển khoản nội bộ',
    nameEn: 'Transfer',
    type: 'system',
    icon: 'arrow-left-right',
    color: '#64748B',
    isDefault: true,
  },
  {
    id: 'cat_sys_adjustment',
    parentId: null,
    nameVi: 'Điều chỉnh số dư',
    nameEn: 'Balance Adjustment',
    type: 'system',
    icon: 'sliders-horizontal',
    color: '#475569',
    isDefault: true,
  },
  {
    id: 'cat_sys_debt',
    parentId: null,
    nameVi: 'Vay & Cho vay',
    nameEn: 'Debt & Loan',
    type: 'system',
    icon: 'handshake',
    color: '#6366F1',
    isDefault: true,
  },
] as const;
