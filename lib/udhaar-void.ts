import { normalizeParty, toPaise } from './calculations';
import { sameTransaction } from './ledger-restore';
import { isUdhaarEntry, udhaarBalancePaise } from './udhaar-name-correction';
import type { Transaction } from './types';

export function previewUdhaarVoid(ledger: readonly Transaction[], id: string, input: string) {
  const original = ledger.find(row => row.id === id);
  const reason = input.trim();
  if (!original || original.udhaarVoid || !isUdhaarEntry(original) || !reason || reason.length > 200) return null;
  const before = udhaarBalancePaise(ledger, normalizeParty(original.partyName));
  const impact = (original.type === 'udhaar_given' ? 1 : -1) * toPaise(original.amount);
  return { original, reason, before, after: before - impact };
}

export type UdhaarVoidReview = NonNullable<ReturnType<typeof previewUdhaarVoid>>;

export function sameUdhaarVoid(a: UdhaarVoidReview, b: UdhaarVoidReview) {
  return sameTransaction(a.original, b.original) && a.reason === b.reason && a.before === b.before && a.after === b.after;
}

export function applyUdhaarVoid(review: UdhaarVoidReview, now: Date): Transaction {
  return { ...review.original, udhaarVoid: { reason: review.reason, voidedAt: now.toISOString() } };
}
