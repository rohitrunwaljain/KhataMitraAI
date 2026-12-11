import { Check, Mic, RotateCcw, X } from 'lucide-react';
import { demoSaleTranscript } from '@/lib/demo-ledger';
import { ledgerLabels } from '@/lib/i18n/ledger';
import type { Transaction } from '@/lib/types';

export type WalkthroughStep = 'idle' | 'review' | 'cancelled' | 'saved';

const action = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold';
const primary = action + ' bg-[#08685F] text-white hover:bg-[#064F49]';
const outline = action + ' border border-slate-300 bg-white text-navy hover:bg-slate-50';

export function DemoVoiceWalkthrough({ step, onStep, sampleSale, todaySales }: {
  step: WalkthroughStep;
  onStep: (step: WalkthroughStep) => void;
  sampleSale?: Transaction;
  todaySales?: string;
}) {
  const sales = ledgerLabels('en');
  return <section aria-labelledby="demo-voice-title" className="space-y-3 rounded-2xl border border-[#CFE4DF] bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#D7F4EB] text-[#075E55]">
          <Mic aria-hidden="true" className="h-5 w-5" />
        </span>
        <div>
          <h2 id="demo-voice-title" className="font-semibold">AI Munim voice walkthrough</h2>
          <p className="text-sm text-slate-700">Simulation using a sample phrase. No microphone needed.</p>
        </div>
      </div>
      <dl className="rounded-lg bg-[#E6F6F2] px-3 py-2 text-[#075E55]" aria-live="polite">
        <dt className="text-xs">Today’s demo sales</dt>
        <dd className="text-lg font-bold tabular-nums">{todaySales}</dd>
      </dl>
    </div>

    {(step === 'review' || step === 'saved') && sampleSale && <div className="space-y-2 rounded-xl border bg-slate-50 p-3 text-sm">
      <p><span className="font-semibold">Sample transcript</span> · <span lang="hi-Latn">“{demoSaleTranscript}”</span></p>
      <p><span className="font-semibold">Sale</span> · {sales.money(sampleSale.amount)}</p>
      {step === 'review' && <div className="flex flex-wrap gap-2">
        <button type="button" className={primary} onClick={() => onStep('saved')}>
          <Check aria-hidden="true" className="h-4 w-4" />Confirm sale
        </button>
        <button type="button" className={outline} onClick={() => onStep('cancelled')}>
          <X aria-hidden="true" className="h-4 w-4" />Cancel
        </button>
      </div>}
    </div>}
    <p role="status" className="text-sm text-slate-700 empty:hidden">
      {step === 'review' ? 'Review the amount before confirming.' : step === 'saved' ? 'Sale added to the fictional ledger.' :
        step === 'cancelled' ? 'Sale cancelled. The fictional ledger is unchanged.' : ''}
    </p>
    {step === 'saved' ? <button type="button" className={outline} onClick={() => onStep('idle')}>
      <RotateCcw aria-hidden="true" className="h-4 w-4" />Reset walkthrough
    </button> : step !== 'review' && <button type="button" className={primary} disabled={!sampleSale} onClick={() => onStep('review')}>
      Try a sample voice entry
    </button>}
  </section>;
}
