import { normalizeParty, toPaise } from './calculations';
import { sameTransaction } from './ledger-restore';
import { parseTarget } from './goals';
import { convertDevanagariDigits } from './parser/numbers';
import { isUdhaarEntry, udhaarBalancePaise } from './udhaar-name-correction';
import type { Transaction } from './types';

export function previewAmountCorrection(ledger: readonly Transaction[], id: string, input: string) {
  const original = ledger.find(row => row.id === id);
  const paise = parseTarget(convertDevanagariDigits(input));
  if (!original || original.udhaarVoid || !isUdhaarEntry(original) || paise === null || paise === toPaise(original.amount)) return null;
  const key = normalizeParty(original.partyName);
  const before = udhaarBalancePaise(ledger, key);
  const after = before + (original.type === 'udhaar_given' ? 1 : -1) * (paise - toPaise(original.amount));
  return {
    original, amount: paise / 100,
    balances: [{ key, label: original.partyName ?? '', before, after }],
  };
}

export type AmountCorrection = NonNullable<ReturnType<typeof previewAmountCorrection>>;

export function sameAmountCorrection(a: AmountCorrection, b: AmountCorrection) {
  return a.amount === b.amount && sameTransaction(a.original, b.original) &&
    a.balances[0].before === b.balances[0].before && a.balances[0].after === b.balances[0].after;
}

export function applyAmountCorrection(review: AmountCorrection, editedAt: Date): Transaction {
  return {
    ...review.original,
    amount: review.amount,
    udhaarAmountEdits: [...(review.original.udhaarAmountEdits ?? []), {
      from: review.original.amount, to: review.amount, editedAt: editedAt.toISOString(),
    }],
  };
}
