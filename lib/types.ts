export type TransactionType =
  | 'sale'
  | 'purchase'
  | 'expense'
  | 'receipt'
  | 'supplier_payment'
  | 'udhaar_given'
  | 'udhaar_repaid';

export type PaymentMethod = 'cash' | 'upi' | 'card' | 'cheque' | 'credit' | 'other';

export interface CustomerNameEdit {
  from: string | null;
  to: string;
  editedAt: string;
}

export interface UdhaarAmountEdit {
  from: number;
  to: number;
  editedAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  description: string;
  partyName?: string;
  paymentMethod?: PaymentMethod;
  category?: string;
  date: string;
  createdAt: number;
  customerNameEdits?: CustomerNameEdit[];
  udhaarAmountEdits?: UdhaarAmountEdit[];
  udhaarRestorations?: { reason: string; voidedAt: string; restoreReason: string; restoredAt: string }[];
  udhaarDueDate?: string;
  udhaarVoid?: { reason: string; voidedAt: string };
}

export interface Party {
  id: string;
  name: string;
  balance: number;
  createdAt: number;
}

export type SpeechEngine = 'auto' | 'sarvam' | 'browser';

export interface AppSettings {
  shopName: string;
  merchantName: string;
  language: 'hi' | 'en' | 'mr';
  voiceEnabled: boolean;
  speechEngine?: SpeechEngine;
  voiceRate: number;
  voicePitch: number;
  voiceVolume: number;
  voiceId?: string;
}

export const DEFAULT_SETTINGS: AppSettings = {
  shopName: 'Meri Dukaan',
  merchantName: '',
  language: 'hi',
  voiceEnabled: true,
  speechEngine: 'auto',
  voiceRate: 0.9,
  voicePitch: 1.0,
  voiceVolume: 1.0,
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, { hi: string; en: string; abbr: string }> = {
  sale: { hi: 'बिक्री', en: 'Sale', abbr: 'Sale' },
  purchase: { hi: 'खरीद', en: 'Purchase', abbr: 'Purch' },
  expense: { hi: 'खर्च', en: 'Expense', abbr: 'Exp' },
  receipt: { hi: 'रसीद', en: 'Receipt', abbr: 'Rec' },
  supplier_payment: { hi: 'सप्लायर भुगतान', en: 'Supplier Payment', abbr: 'Pay' },
  udhaar_given: { hi: 'उधार दिया', en: 'Udhaar Given', abbr: 'Udhaar' },
  udhaar_repaid: { hi: 'उधार वापस', en: 'Udhaar Repaid', abbr: 'Repaid' },
};

export const TRANSACTION_TYPE_ICONS: Record<TransactionType, string> = {
  sale: 'ShoppingCart',
  purchase: 'PackageCheck',
  expense: 'Wallet',
  receipt: 'Receipt',
  supplier_payment: 'Truck',
  udhaar_given: 'HandCoins',
  udhaar_repaid: 'CircleDollarSign',
};
