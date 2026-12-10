import { normalizeParty, toPaise } from './calculations';
import { sameTransaction } from './ledger-restore';
import type { Transaction } from './types';

export function isUdhaarEntry(row: Transaction) {
  return row.type === 'udhaar_given' || row.type === 'udhaar_repaid';
}

export function udhaarBalancePaise(ledger: readonly Transaction[], key: string) {
  return ledger.reduce((sum, row) =>
    !row.udhaarVoid && isUdhaarEntry(row) && normalizeParty(row.partyName) === key
      ? sum + (row.type === 'udhaar_given' ? 1 : -1) * toPaise(row.amount)
      : sum, 0);
}

export function cleanCorrectionName(value: string) {
  const name = value.normalize('NFC').trim().replace(/\s+/gu, ' ');
  return name.length <= 100 && /\p{L}/u.test(name) && !/\p{C}/u.test(name) ? name : null;
}

export function previewNameCorrection(ledger: readonly Transaction[], id: string, input: string) {
  const original = ledger.find(row => row.id === id);
  const name = cleanCorrectionName(input);
  if (!original || original.udhaarVoid || !isUdhaarEntry(original) || !name || original.partyName === name) return null;
  const oldKey = normalizeParty(original.partyName);
  const newKey = normalizeParty(name);
  const keys = [...new Set([oldKey, newKey])];
  const balances = keys.map(key => {
    const before = udhaarBalancePaise(ledger, key);
    const moved = (original.type === 'udhaar_given' ? 1 : -1) * toPaise(original.amount);
    const after = oldKey === newKey ? before : before + (key === oldKey ? -moved : moved);
    return { key, label: key === newKey ? name : original.partyName ?? '', before, after };
  });
  return { original, name, balances };
}

export type NameCorrection = NonNullable<ReturnType<typeof previewNameCorrection>>;

export function sameCorrection(a: NameCorrection, b: NameCorrection) {
  return a.name === b.name && sameTransaction(a.original, b.original) &&
    a.balances.length === b.balances.length &&
    a.balances.every((row, index) => row.key === b.balances[index].key &&
      row.before === b.balances[index].before && row.after === b.balances[index].after);
}

export function applyNameCorrection(review: NameCorrection, editedAt: Date): Transaction {
  return {
    ...review.original,
    partyName: review.name,
    customerNameEdits: [...(review.original.customerNameEdits ?? []), {
      from: review.original.partyName ?? null, to: review.name, editedAt: editedAt.toISOString(),
    }],
  };
}
