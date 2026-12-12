import type { CurrencyCode } from './money';

export interface BankParserRule {
  id: string;
  bankName: string;
  packageNames: string[];
  currency: CurrencyCode;
  expensePattern: string;
  incomePattern?: string;
  defaultCategoryId: string;
}

const AMT = '(\\d{1,3}(?:[.,]\\d{3})+|\\d+)';
const CUR = '(?:VND|VNĐ|đ|d)(?![a-z0-9])';
const BANK_EXP = `(?:^|[^0-9])-\\s*(?:(?:VND|VNĐ)\\s*${AMT}|${AMT}\\s*${CUR})`;
const BANK_INC = `(?:^|[^0-9])\\+\\s*(?:(?:VND|VNĐ)\\s*${AMT}|${AMT}\\s*${CUR})`;
const WALLET_EXP = `(?:thanh toán|chuyển tiền|trả tiền|trừ|(?:^|[^0-9])-)\\s*(?:thành công\\s*)?${AMT}\\s*${CUR}`;
const WALLET_INC = `(?:nhận được|nhận tiền|nhận|cộng|(?:^|[^0-9])\\+)\\s*(?:thành công\\s*)?${AMT}\\s*${CUR}`;

export const DEFAULT_BANK_PARSER_RULES: readonly BankParserRule[] = [
  {
    id: 'vn_vcb',
    bankName: 'VCB',
    packageNames: ['com.VCB', 'com.vietcombank.digibank'],
    currency: 'VND',
    expensePattern: BANK_EXP,
    incomePattern: BANK_INC,
    defaultCategoryId: 'cat_exp_shopping',
  },
  {
    id: 'vn_tcb',
    bankName: 'TCB',
    packageNames: ['vn.com.techcombank.bb.app', 'com.techcombank.mobile'],
    currency: 'VND',
    expensePattern: BANK_EXP,
    incomePattern: BANK_INC,
    defaultCategoryId: 'cat_exp_shopping',
  },
  {
    id: 'vn_mbbank',
    bankName: 'MBBank',
    packageNames: ['com.mbmobile'],
    currency: 'VND',
    expensePattern: BANK_EXP,
    incomePattern: BANK_INC,
    defaultCategoryId: 'cat_exp_shopping',
  },
  {
    id: 'vn_acb',
    bankName: 'ACB',
    packageNames: ['mobile.acb.com.vn', 'vn.com.acb.one'],
    currency: 'VND',
    expensePattern: BANK_EXP,
    incomePattern: BANK_INC,
    defaultCategoryId: 'cat_exp_shopping',
  },
  {
    id: 'vn_momo',
    bankName: 'MoMo',
    packageNames: ['com.mservice.momotransfer'],
    currency: 'VND',
    expensePattern: WALLET_EXP,
    incomePattern: WALLET_INC,
    defaultCategoryId: 'cat_exp_food',
  },
  {
    id: 'vn_zalopay',
    bankName: 'ZaloPay',
    packageNames: ['vn.com.vng.zalopay'],
    currency: 'VND',
    expensePattern: WALLET_EXP,
    incomePattern: WALLET_INC,
    defaultCategoryId: 'cat_exp_food',
  },
] as const;
