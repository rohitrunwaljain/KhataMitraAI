'use client';

import Link from 'next/link';
import { useState } from 'react';
import { endOfMonth, endOfWeek } from 'date-fns';
import { goalStart, parseTarget, type GoalPeriod, type GoalProgress } from '@/lib/goals';
import { goalCopy, goalSummary } from '@/lib/i18n/goals';
import type { Language } from '@/lib/i18n/business-health';
import type { useGoals } from '@/hooks/use-goals';

type Model = ReturnType<typeof useGoals>;
type Copy = ReturnType<typeof goalCopy>;

function Progress({ period, progress, copy }: { period: GoalPeriod; progress: GoalProgress | null; copy: Copy }) {
  return <>
    <p className="text-sm">{goalSummary(period, progress, copy)}</p>
    {progress && <progress className="block w-full accent-teal" max={100} value={Math.min(100, progress.percent)}
      aria-label={copy[period] + ' · ' + copy.recorded} />}
  </>;
}

function TargetForm({ model, period, copy }: { model: Model; period: GoalPeriod; copy: Copy }) {
  const goal = model.progress[period];
  const start = goalStart(period, model.now);
  const end = period === 'week' ? endOfWeek(model.now, { weekStartsOn: 1 }) : endOfMonth(model.now);
  const [text, setText] = useState(goal ? String(goal.target / 100) : '');
  const [message, setMessage] = useState<'saved' | 'failed' | 'rollover' | 'invalid' | null>(null);
  return <article className="rounded-2xl border bg-card p-4 space-y-3 min-w-0">
    <h2 className="font-semibold">{copy[period]}</h2>
    <p className="text-xs">{copy.date(new Date(start + 'T00:00:00'))} – {copy.date(end)}</p>
    <Progress period={period} progress={goal} copy={copy} />
    <form className="space-y-2" onSubmit={event => {
      event.preventDefault();
      const target = parseTarget(text.replace(/[०-९]/g, digit => String(digit.charCodeAt(0) - 0x966)));
      setMessage(target === null ? 'invalid' : model.save(period, target, start));
    }}>
      <label className="block text-sm font-medium" htmlFor={'target-' + period}>{copy.target}</label>
      <input id={'target-' + period} value={text} onChange={event => { setText(event.target.value); setMessage(null); }}
        inputMode="decimal" maxLength={12} className="block w-full rounded-lg border bg-background px-3 py-2" aria-invalid={message === 'invalid'} />
      <button className="rounded-lg bg-navy px-4 py-2 text-sm font-semibold text-white">{copy.save}</button>
      {message && <p className="text-sm" role={message === 'saved' ? 'status' : 'alert'}>{copy[message]}</p>}
    </form>
  </article>;
}

export function SalesGoals({ model, language, preview = false }: { model: Model; language: Language; preview?: boolean }) {
  const copy = goalCopy(language);
  const Heading = preview ? 'h2' : 'h1';
  return <section lang={language} id="sales-goals" className={preview
    ? 'mb-6 rounded-2xl border bg-card p-4 text-navy space-y-3 break-words'
    : 'text-navy space-y-4 break-words'}>
    <Heading className={preview ? 'font-bold' : 'text-2xl font-bold'}>{copy.heading}</Heading>
    {model.status === 'loading' ? <p role="status">{copy.loading}</p> : model.status === 'error' ?
      <p role="alert">{copy.unavailable}</p> : preview ?
        model.goalPeriods.map(period => <Progress key={period} period={period} progress={model.progress[period]} copy={copy} />) :
        <>
          <p className="text-sm">{copy.calendar}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {model.goalPeriods.map(period => <TargetForm key={period + goalStart(period, model.now)}
              period={period} model={model} copy={copy} />)}
          </div>
        </>}
    {preview && <Link href="/goals" className="inline-block py-2 underline font-semibold">{copy.manage} →</Link>}
  </section>;
}
