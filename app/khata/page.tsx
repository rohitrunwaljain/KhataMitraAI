'use client';

import { useState, useMemo } from 'react';
import { Search, Filter } from 'lucide-react';
import { useTransactions } from '@/hooks/use-transactions';
import { TransactionList } from '@/components/transaction-list';
import { Input } from '@/components/ui/input';
import { Card } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { filterTransactions } from '@/lib/calculations';
import type { TransactionType } from '@/lib/types';

export default function KhataPage() {
  const { transactions, loading } = useTransactions();
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);

  const filtered = useMemo(
    () =>
      filterTransactions(transactions, {
        search,
        type: typeFilter,
        fromDate,
        toDate,
      }),
    [transactions, search, typeFilter, fromDate, toDate],
  );

  return (
    <div className="min-h-screen gradient-mesh">
      <div className="md:pl-64">
        <div className="px-4 py-6 pb-28 md:pb-8 md:px-8 max-w-4xl mx-auto">
          <h1 className="text-xl md:text-2xl font-bold text-navy mb-1">Bahi Khata</h1>
          <p className="text-sm text-muted-foreground mb-6">Complete transaction history</p>

          {/* Filters */}
          <Card className="p-4 mb-4">
            <div className="space-y-3">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search transactions, parties, amounts..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <Select
                  value={typeFilter ?? 'all'}
                  onValueChange={(v) => setTypeFilter(v === 'all' ? null : v)}
                >
                  <SelectTrigger className="text-sm">
                    <SelectValue placeholder="All types" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All types</SelectItem>
                    <SelectItem value="sale">Sales</SelectItem>
                    <SelectItem value="purchase">Purchases</SelectItem>
                    <SelectItem value="expense">Expenses</SelectItem>
                    <SelectItem value="receipt">Receipts</SelectItem>
                    <SelectItem value="supplier_payment">Supplier Payments</SelectItem>
                    <SelectItem value="udhaar_given">Udhaar Given</SelectItem>
                    <SelectItem value="udhaar_repaid">Udhaar Repaid</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  type="date"
                  value={fromDate ?? ''}
                  onChange={(e) => setFromDate(e.target.value || null)}
                  className="text-sm"
                  aria-label="From date"
                />
                <Input
                  type="date"
                  value={toDate ?? ''}
                  onChange={(e) => setToDate(e.target.value || null)}
                  className="text-sm"
                  aria-label="To date"
                />
              </div>
              {(search || typeFilter || fromDate || toDate) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setSearch('');
                    setTypeFilter(null);
                    setFromDate(null);
                    setToDate(null);
                  }}
                  className="w-full text-xs"
                >
                  Clear filters
                </Button>
              )}
            </div>
          </Card>

          {/* Results count */}
          <p className="text-xs text-muted-foreground mb-3">
            {filtered.length} transaction{filtered.length !== 1 ? 's' : ''}
          </p>

          {/* Transaction list */}
          {loading ? (
            <div className="space-y-2">
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-16 rounded-xl bg-secondary animate-pulse" />
              ))}
            </div>
          ) : (
            <TransactionList
              transactions={filtered}
              showAll
              emptyMessage="No transactions found. Try adjusting filters or record a new entry."
            />
          )}
        </div>
      </div>
    </div>
  );
}
