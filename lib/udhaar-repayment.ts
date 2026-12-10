import { toPaise } from './calculations';
import { parseTarget } from './goals';
import { convertDevanagariDigits } from './parser/numbers';
import type { PendingTransaction } from './voice/conversation';

export function reviewRepayment(text: string, partyName: string, balance: number) {
  const paise = parseTarget(convertDevanagariDigits(text));
  if (paise === null) return null;
  const balancePaise = toPaise(balance);
  const entry: PendingTransaction = {
    type: 'udhaar_repaid',
    partyName,
    amount: paise / 100,
    description: 'Udhaar repayment',
  };
  return {
    entry,
    balancePaise,
    remaining: Math.max(0, balancePaise - paise) / 100,
    excess: Math.max(0, paise - balancePaise) / 100,
  };
}

export type RepaymentReview = NonNullable<ReturnType<typeof reviewRepayment>>;
