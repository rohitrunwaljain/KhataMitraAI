'use client';

import { useState, useMemo } from 'react';
import { Search } from 'lucide-react';
import { PdfDownloadButton } from '@/components/pdf-download-button';
import { bahiKhataPdf } from '@/lib/pdf-reports';
import { ledgerLabels } from '@/lib/i18n/ledger';
import { useSettings, useTransactions } from '@/hooks/use-transactions';
import { UdhaarDueDate } from '@/components/udhaar-due-date';
import { UdhaarVoid, VoidedEntryNote } from '@/components/udhaar-void';
import { UdhaarCorrection } from '@/components/udhaar-correction';
import { isUdhaarEntry } from '@/lib/udhaar-name-correction';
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
import { khataDates, khataPeriods, khataTypes, summarizeKhata, type KhataPeriod } from '@/lib/khata-summary';


export default function KhataPage() {
  const { ledger, loading, error, refresh } = useTransactions();
  const { settings: { language } } = useSettings();
  const c = ledgerLabels(language);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState<string | null>(null);
  const [toDate, setToDate] = useState<string | null>(null);

  const [period, setPeriod] = useState<KhataPeriod | null>(null);
  const invalidRange = !!(fromDate && toDate && fromDate > toDate);
  const filtered = useMemo(
    () =>
      filterTransactions(ledger, {
        search,
        type: typeFilter,
        fromDate,
        toDate,
      }),
    [ledger, search, typeFilter, fromDate, toDate],
  );

  const summary = useMemo(() => summarizeKhata(filtered), [filtered]);

  return (
    <main lang={language} className="min-h-screen gradient-mesh">
      <div className="md:pl-64">
        <div className="px-4 py-6 pb-28 md:pb-8 md:px-8 max-w-4xl mx-auto">
          <h1 className="text-xl md:text-2xl font-bold text-navy mb-1">{c.text('khata')}</h1>
          <p className="text-sm text-muted-foreground mb-6">{c.text('ledgerSubtitle')}</p>

          {/* Filters */}
          <Card className="p-4 mb-4">
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2" role="group" aria-label={c.text('shortcuts')}>
                {khataPeriods.map(({ key }) => (
                  <Button key={key} type="button" size="sm" variant="outline"
                    className={period === key ? 'bg-navy text-white hover:bg-navy hover:text-white' : undefined}
                    aria-pressed={period === key} onClick={() => {
                      const dates = khataDates(key, new Date());
                      setFromDate(dates.fromDate);
                      setToDate(dates.toDate);
                      setPeriod(key);
                    }}>
                    {c.text(key)}
                  </Button>
                ))}
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input
                  aria-label={c.text('search')}
                  placeholder={c.text('searchPlaceholder')}
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <Select
                  value={typeFilter ?? 'all'}
                  onValueChange={(v) => setTypeFilter(v === 'all' ? null : v)}
                >
                  <SelectTrigger aria-label={c.text('type')} className="col-span-2 text-sm sm:col-span-1">
                    <SelectValue placeholder={c.text('allTypes')} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{c.text('allTypes')}</SelectItem>
                    {khataTypes.map(({ key }) => <SelectItem key={key} value={key}>{c.type(key)}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Input
                  type="date"
                  value={fromDate ?? ''}
                  onChange={(e) => { setFromDate(e.target.value || null); setPeriod(null); }}
                  className="text-sm"
                  aria-label={c.text('from')}
                />
                <Input
                  type="date"
                  value={toDate ?? ''}
                  onChange={(e) => { setToDate(e.target.value || null); setPeriod(null); }}
                  className="text-sm"
                  aria-label={c.text('to')}
                />
              </div>
              {(search || typeFilter || fromDate || toDate) && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setPeriod(null);
                    setSearch('');
                    setTypeFilter(null);
                    setFromDate(null);
                    setToDate(null);
                  }}
                  className="w-full text-xs"
                >
                  {c.text('clear')}
                </Button>
              )}
            </div>
          </Card>

          {!loading && !error && !invalidRange && (
            <Card className="mb-4 space-y-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                <h2 className="font-semibold text-navy">{c.text('summary')}</h2>
                <p role="status" className="text-sm text-muted-foreground">
                  {c.count(summary.count)}
                </p>
              </div>
              {filtered.length > summary.count && <p className="text-xs text-muted-foreground">{c.text('voidExcluded')}</p>}
              {summary.count > 0 && <PdfDownloadButton language={language} size="compact"
                getDocument={() => bahiKhataPdf(filtered, { search, type: typeFilter, fromDate, toDate })} />}
              {summary.totals.length > 0 && <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {summary.totals.map(({ key, paise }) => <div key={key} className="min-w-0 break-words rounded-lg bg-secondary p-3">
                  <dt className="text-xs text-foreground">{c.type(key)}</dt>
                  <dd className="font-semibold tabular-nums">{c.money(paise / 100)}</dd>
                </div>)}
              </dl>}
            </Card>
          )}

          {/* Transaction list */}
          {loading ? (
            <div className="space-y-2" role="status" aria-label={c.text('loading')}>
              {[1, 2, 3, 4, 5].map((i) => (
                <div key={i} className="h-16 rounded-xl bg-secondary animate-pulse" />
              ))}
            </div>
          ) : error ? (
            <p role="alert">{c.text('ledgerError')}</p>
          ) : invalidRange ? (
            <p role="alert">{c.text('invalidRange')}</p>
          ) : (
            <TransactionList
              transactions={filtered}
              renderAction={entry => isUdhaarEntry(entry) ? (
                <div className="w-full space-y-2">
                  <UdhaarDueDate entry={entry} language={language} refresh={refresh} />
                  <VoidedEntryNote entry={entry} language={language} />
                  {!entry.udhaarVoid && <>
                    <UdhaarCorrection field="name" entry={entry} ledger={ledger} language={language} refresh={refresh} />
                    <UdhaarCorrection field="amount" entry={entry} ledger={ledger} language={language} refresh={refresh} />
                  </>}
                  <UdhaarVoid key={entry.udhaarVoid?.voidedAt ?? "active"} entry={entry} ledger={ledger} language={language} refresh={refresh} />
                </div>
              ) : null}
              language={language}
              showAll
              emptyMessage={c.text('noTransactions')}
            />
          )}
        </div>
      </div>
    </main>
  );
}
