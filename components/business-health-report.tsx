import { PdfDownloadButton } from '@/components/pdf-download-button';
import { businessHealthPdf } from '@/lib/pdf-reports';
import { Sparkles } from 'lucide-react';
import { businessHealth, categories, type Health } from '@/lib/business-health';
import { labels, analysis, type Language } from '@/lib/i18n/business-health';
import type { Period } from '@/lib/reporting-periods';
import type { Transaction } from '@/lib/types';

const card = 'rounded-2xl bg-card border shadow-sm p-4 space-y-3 min-w-0';
function Metrics({ rows }: { rows: [string, string | number][] }) {
  return (
    <dl className="text-sm divide-y">
      {rows.map(([label, value]) => (
        <div key={label} className="flex flex-wrap justify-between gap-x-3 py-2">
          <dt>{label}</dt>
          <dd className="font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

// One shared scale. Visible values and dates keep every bar accessible without hover.
function Trend({ report, language }: { report: Health; language: Language }) {
  const c = labels(language);
  const max = Math.max(1, ...report.days.flatMap((d) => [d.sale, d.expense]));
  return (
    <figure className={card}>
      <figcaption className="font-semibold">
        {c.t('Daily trend', 'दैनिक रुझान', 'दैनिक कल')} · {c.sale} / {c.expense}
      </figcaption>
      <div tabIndex={0} className="max-h-72 overflow-auto space-y-3 text-xs">
        {report.days.map((day) => (
          <div key={+day.date} className="grid gap-1 sm:grid-cols-[8rem_1fr]">
            <span className="font-medium">{c.date(day.date)}</span>
            <div>
              {(['sale', 'expense'] as const).map((key) => (
                <div key={key} className="grid grid-cols-[25%_1fr_32%] items-center gap-1 py-1">
                  <span>{c[key]}</span>
                  <div aria-hidden className="bg-muted rounded-full">
                    <div
                      className={'h-2 rounded-full ' + (key === 'sale' ? 'bg-teal' : 'bg-orange')}
                      style={{ width: (day[key] * 100) / max + '%' }}
                    />
                  </div>
                  <span className="text-right tabular-nums">{c.money(day[key])}</span>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>
    </figure>
  );
}

export function BusinessHealthReport({
  transactions,
  period,
  language,
  now,
  allowDownload = true,
}: {
  transactions: Transaction[];
  period: Period;
  language: Language;
  now?: Date;
  allowDownload?: boolean;
}) {
  const r = businessHealth(transactions, period, now);
  const c = labels(language);
  const { stamp, money, pct, t } = c;
  const d = r.dates;
  return (
    <>
      <div className="text-sm space-y-1" aria-live="polite">
        <p className="font-semibold">
          {stamp(d.start)} – {stamp(d.end)}
        </p>
        <p>
          {c.prior} · {stamp(d.previousStart)} – {stamp(d.previousEnd)}
        </p>
        {d.shortMonth && (
          <p>
            {t(
              'Previous month ended earlier. Comparison uses its full month.',
              'पिछला महीना छोटा था। तुलना पूरे पिछले महीने से है।',
              'मागील महिना लहान होता. तुलना संपूर्ण मागील महिन्याशी आहे.',
            )}
          </p>
        )}
        {!r.hasHistory && <p className={card}>{c.noHistory}</p>}
        {allowDownload && r.hasHistory && <PdfDownloadButton language={language} getDocument={() => businessHealthPdf(r, language)} />}
      </div>
      {r.hasHistory && (
        <>
          <section className="bg-navy text-white rounded-2xl p-5 space-y-2 text-sm">
            <h2 className="font-semibold flex gap-2 items-center">
              <Sparkles size={18} />
              AI Munim · {c[period]}
            </h2>
            {analysis(r, language).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </section>
          <section className="grid grid-cols-2 lg:grid-cols-3 gap-2">
            {([...categories, 'balance', 'count'] as const).map((k) => (
              <div key={k} className="bg-card border rounded-xl p-3">
                <h2 className="text-sm">{c[k]}</h2>
                <p className="text-lg font-bold tabular-nums">
                  {k === 'count' ? r.count : money(k === 'balance' ? r.closing : r.current[k])}
                </p>
              </div>
            ))}
          </section>
          <div className="grid lg:grid-cols-2 gap-3">
            {(['sale', 'expense'] as const).map((key) => {
              const m = r[key];
              const extra: [string, string | number][] =
                key === 'sale'
                  ? [
                      [c.perSale, money(r.averageSale)],
                      [c.salesCount, r.salesCount],
                    ]
                  : [[c.expenseRatio, pct(r.expenseRatio)]];
              return (
                <section key={key} className={card}>
                  <h2 className="font-bold">
                    {c[key]} · {money(m.total)}
                  </h2>
                  <p className="text-sm font-medium">
                    {!r.count
                      ? c.noPeriod
                      : !r.priorCount
                        ? c.noPrior
                        : [c.direction(m.delta), pct(m.growth), c.prior + ' ' + money(m.previous)].join(' · ')}
                  </p>
                  <Metrics
                    rows={[
                      [c.daily, money(m.daily)],
                      [c.peak, m.best ? c.date(m.best.date) + ' · ' + money(m.best[key]) : '—'],
                      ...extra,
                    ]}
                  />
                </section>
              );
            })}
          </div>
          <Trend report={r} language={language} />
          <section id="credit" className={card}>
            <h2 className="font-bold">{c.udhaar}</h2>
            <Metrics
              rows={[
                [c.opening, money(r.opening)],
                [c.udhaar_given, money(r.current.udhaar_given)],
                [c.udhaar_repaid, money(r.current.udhaar_repaid)],
                [c.balance, money(r.closing)],
                [c.movement, c.direction(r.movement) + ' · ' + money(Math.abs(r.movement))],
                [c.named, r.customers.length],
                [c.recovery, pct(r.recovery)],
              ]}
            />
            {r.uncertain && <p className="text-sm">{c.uncertain}</p>}
            {!!r.customers.length && (
              <details>
                <summary className="cursor-pointer py-2 font-semibold">{c.top}</summary>
                <Metrics rows={r.customers.slice(0, 5).map((x) => [x.name, money(x.amount)])} />
              </details>
            )}
          </section>
          <p className="text-xs">
            {t(
              'Daily averages include days without entries. A dash indicates missing data or an undefined ratio.',
              'दैनिक औसत में बिना एंट्री के दिन शामिल हैं। डैश का अर्थ है अपर्याप्त डेटा या अनुपलब्ध अनुपात।',
              'दैनिक सरासरीत नोंद नसलेले दिवस धरले आहेत. डॅश म्हणजे अपुरी माहिती किंवा अनुपलब्ध गुणोत्तर.',
            )}
          </p>
        </>
      )}
    </>
  );
}
