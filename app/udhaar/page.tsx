'use client';

import { useMemo } from 'react';
import { HandCoins, AlertCircle } from 'lucide-react';
import { useTransactions } from '@/hooks/use-transactions';
import { Card } from '@/components/ui/card';
import { getPartyNames, calculatePartyBalance } from '@/lib/calculations';

export default function UdhaarPage() {
  const { transactions, loading } = useTransactions();

  const parties = useMemo(() => {
    const names = getPartyNames(transactions);
    return names
      .map((name) => ({
        name,
        balance: calculatePartyBalance(transactions, name),
      }))
      .filter((p) => p.balance > 0)
      .sort((a, b) => b.balance - a.balance);
  }, [transactions]);

  const totalOutstanding = parties.reduce((sum, p) => sum + p.balance, 0);

  return (
    <div className="min-h-screen gradient-mesh">
      <div className="md:pl-64">
        <div className="px-4 py-6 pb-28 md:pb-8 md:px-8 max-w-4xl mx-auto">
          <h1 className="text-xl md:text-2xl font-bold text-navy mb-1">Udhaar Management</h1>
          <p className="text-sm text-muted-foreground mb-6">Customer credit balances</p>

          {/* Total outstanding */}
          <Card className="p-5 mb-4 border-destructive/20 bg-destructive/5">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs font-medium text-muted-foreground mb-1">Total Outstanding Udhaar</p>
                <p className="text-2xl font-bold text-destructive tabular-nums">
                  ₹{totalOutstanding.toLocaleString('en-IN')}
                </p>
              </div>
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10">
                <HandCoins className="h-6 w-6 text-destructive" />
              </div>
            </div>
          </Card>

          {/* Party list */}
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-xl bg-secondary animate-pulse" />
              ))}
            </div>
          ) : parties.length === 0 ? (
            <Card className="p-8 text-center">
              <AlertCircle className="h-8 w-8 text-muted-foreground mx-auto mb-3" />
              <p className="text-sm font-medium text-foreground mb-1">No outstanding Udhaar</p>
              <p className="text-xs text-muted-foreground">
                All customer balances are settled. Record an Udhaar transaction from the Home page to see it here.
              </p>
            </Card>
          ) : (
            <div className="space-y-2">
              {parties.map((party) => (
                <Card key={party.name} className="p-4 flex items-center justify-between hover:shadow-sm transition-shadow">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-full bg-destructive/10 text-destructive font-semibold text-sm">
                      {party.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-foreground">{party.name}</p>
                      <p className="text-xs text-muted-foreground">Outstanding balance</p>
                    </div>
                  </div>
                  <p className="text-lg font-bold text-destructive tabular-nums">
                    ₹{party.balance.toLocaleString('en-IN')}
                  </p>
                </Card>
              ))}
            </div>
          )}

          {/* Planned feature notice */}
          <div className="mt-6">
            <Card className="p-4 border-dashed">
              <p className="text-xs text-muted-foreground text-center">
                Voice-based Udhaar repayment recording is available on the Home page.
                Advanced customer management features are planned for the next phase.
              </p>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
