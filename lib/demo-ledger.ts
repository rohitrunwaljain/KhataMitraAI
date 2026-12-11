import { parseCommand } from './parser/parseCommand';
import type { Transaction, TransactionType } from './types';

// A fixed, local calendar date keeps the walkthrough consistent on every visit.
export function createDemoLedger() {
  const now = new Date(2026, 5, 18, 17);
  const rows: [day: number, type: TransactionType, amount: number, description: string, party?: string, due?: string][] = [
    [4, 'sale', 3400, 'Shop sales'],
    [9, 'sale', 4200, 'Shop sales'],
    [10, 'expense', 850, 'Shop supplies'],
    [11, 'sale', 4800, 'Shop sales'],
    [12, 'udhaar_given', 2000, 'Groceries on credit', 'Ramesh', '2026-06-16'],
    [13, 'udhaar_given', 900, 'Groceries on credit', 'Meena', '2026-06-18'],
    [14, 'sale', 5300, 'Shop sales'],
    [15, 'sale', 6200, 'Shop sales'],
    [15, 'expense', 1100, 'Transport and supplies'],
    [16, 'sale', 5400, 'Shop sales'],
    [16, 'udhaar_given', 650, 'Groceries on credit', 'Asha', '2026-06-22'],
    [17, 'sale', 7100, 'Shop sales'],
    [17, 'udhaar_repaid', 500, 'Partial repayment', 'Ramesh'],
    [18, 'sale', 5500, 'Shop sales'],
    [18, 'expense', 300, 'Shop supplies'],
  ];
  const transactions: Transaction[] = rows.map(([day, type, amount, description, partyName, udhaarDueDate], index) => {
    const date = new Date(2026, 5, day, 11, index);
    return { id: `demo-${index}`, date: date.toISOString(), createdAt: +date, type, amount, description, partyName, udhaarDueDate };
  });
  return { now, transactions };
}

export const demoSaleTranscript = 'Aaj ₹500 ki bikri hui.';

export function createDemoSampleSale(now: Date): Transaction | undefined {
  const result = parseCommand(demoSaleTranscript);
  const sale = result.transaction;
  if (result.intent !== 'record' || sale?.type !== 'sale' || sale.amountAmbiguous) return;
  return {
    id: 'demo-sample-sale',
    type: sale.type,
    amount: sale.amount,
    description: sale.description,
    date: now.toISOString(),
    createdAt: +now,
  };
}
