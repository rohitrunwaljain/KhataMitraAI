import { useState } from 'react';
import { answerKhata, copy } from '@/lib/khata';
import type { AppSettings } from '@/lib/types';

export function AskKhata({ language, answer, ask }: {
  language: AppSettings['language'];
  answer: ReturnType<typeof answerKhata> | null;
  ask: (question: string) => boolean;
}) {
  const [input, setInput] = useState('');
  const [error, setError] = useState(false);
  const c = copy[language];
  function submit(question: string) {
    setInput(question);
    setError(!ask(question));
  }
  return (
    <section lang={language} className="space-y-3 pt-3">
      <h2 className="font-semibold text-navy">Ask Your Khata</h2>
      <form className="flex gap-2" onSubmit={event => { event.preventDefault(); submit(input); }}>
        <input className="min-h-[44px] min-w-0 flex-1 border rounded-lg px-3 text-sm" aria-label={c.hint}
          placeholder={c.hint} value={input} onChange={event => setInput(event.target.value)} />
        <button className="min-h-[44px] rounded-lg bg-navy px-4 py-2 text-white" disabled={!input.trim()}>{c.ask}</button>
      </form>
      <div className="flex flex-wrap gap-2">
        {c.suggestions.map(q => <button key={q} className="min-h-[44px] rounded-full bg-muted px-3 py-2 text-sm hover:bg-primary/10"
          onClick={() => submit(q)}>{q}</button>)}
      </div>
      {error && !answer && <p role="alert" className="text-sm">{c.unknown}</p>}
      <div role="status">
        {answer && <article className="rounded-xl bg-primary/5 p-4 space-y-2 text-sm break-words">
          <h3 className="font-semibold">{answer.title}</h3>
          <p className="text-xs text-muted-foreground">{answer.dates}</p>
          {answer.count === 0 && <p>{c.empty}</p>}
          {[answer.rows, answer.top].map((group, index) => group.length > 0 && <div key={index}>
            {index === 1 && <h4 className="font-semibold pt-2">{c.top}</h4>}
            <dl>{group.map(([label, value]) => <div key={label} className="flex justify-between gap-3 py-1">
              <dt className="min-w-0">{label}</dt><dd className="font-semibold tabular-nums">{value}</dd>
            </div>)}</dl>
          </div>)}
        </article>}
      </div>
    </section>
  );
}
