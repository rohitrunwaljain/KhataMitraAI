import Image from 'next/image';
import Link from 'next/link';
import { ArrowRight, CirclePlay, BookOpenText, HandCoins, Mic } from 'lucide-react';
import { Logo } from '@/components/logo';

const features = [
  { icon: Mic, tone: 'bg-[#D7F4EB] text-[#075E55]', title: 'Speak or type an entry', text: 'Use AI Munim in Hindi, Marathi, or English. Review the amount and entry type before saving.' },
  { icon: BookOpenText, tone: 'bg-sky-100 text-sky-900', title: 'See your daily hisaab', text: 'Review sales, expenses, and recent entries. Ask Your Khata a question or open the full business report.' },
  { icon: HandCoins, tone: 'bg-amber-100 text-amber-900', title: 'Follow up on Udhaar', text: 'Record repayments, check due dates, and copy a reminder when you’re ready to send it.' },
];

const openApp = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#08685F] px-4 py-2 text-sm font-semibold text-white hover:bg-[#064F49] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#08685F]';

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card">
        <nav aria-label="Main navigation" className="mx-auto flex max-w-6xl items-center justify-between gap-2 px-3 py-2 sm:px-6">
          <Link href="/" aria-label="KhataMitra AI home" className="inline-flex min-h-[44px] min-w-0 items-center">
            <Logo size="sm" showText />
          </Link>
          <div className="flex shrink-0 items-center gap-4">
            <a href="#features" className="hidden min-h-[44px] items-center text-sm font-medium text-navy underline-offset-4 hover:underline sm:inline-flex">Features</a>
            <Link href="/app" className={openApp + ' px-3'}>Open KhataMitra <ArrowRight aria-hidden="true" className="hidden h-4 w-4 sm:block" /></Link>
          </div>
        </nav>
      </header>

      <main>
        <section className="bg-gradient-to-br from-[#DDF5EF] via-[#F1F9FC] to-[#DCEFFC]">
          <div className="mx-auto grid max-w-6xl items-center gap-7 px-4 py-8 sm:px-6 sm:py-12 md:grid-cols-2">
            <div>
              <h1 className="max-w-xl text-3xl font-bold leading-tight tracking-tight text-navy sm:text-5xl">
                <span className="block">Dukaan Aap Sambhalo,</span>
                <span className="block text-[#08685F]">Hisaab KhataMitra Sambhale!</span>
              </h1>
              <p className="mt-3 max-w-lg text-base leading-relaxed text-muted-foreground sm:text-lg">
                Record sales, expenses, and Udhaar. See today’s numbers and which customers need a follow-up.
              </p>
              <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2">
                <Link href="/app" className={openApp}>Open KhataMitra <ArrowRight aria-hidden="true" className="h-4 w-4" /></Link>
                <a href="#how-it-works" className="inline-flex min-h-[44px] items-center gap-2 text-sm font-semibold text-navy underline underline-offset-4"><CirclePlay aria-hidden="true" className="h-4 w-4" />How it works</a>
              </div>
            </div>
            <figure className="mx-auto w-full max-w-[340px] rounded-2xl border border-sky-200 bg-white/80 p-3 shadow-lg">
              <figcaption className="mb-2 flex flex-wrap items-center justify-between gap-x-2 text-sm text-slate-700">
                <span>App screenshot · sample data</span>
                <Link href="/app" className="inline-flex min-h-[44px] items-center gap-1 font-semibold text-[#08685F] underline underline-offset-4">
                  Open live app <ArrowRight aria-hidden="true" className="h-4 w-4" />
                </Link>
              </figcaption>
              <Image src="/khata-home-demo.webp" width={390} height={592} priority
                alt="KhataMitra Home showing the AI Munim microphone, Manual Entry, and today’s sales and expenses with sample amounts"
                className="h-auto w-full rounded-xl border bg-card" />
            </figure>
          </div>
        </section>

        <section id="features" aria-labelledby="features-title" className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-12">
          <h2 id="features-title" className="mb-4 text-2xl font-semibold text-navy">Run your daily accounts</h2>
          <ul className="grid gap-3 md:grid-cols-3">
            {features.map(({ icon: Icon, tone, title, text }) => <li key={title} className="rounded-xl border bg-card p-4">
              <span className={'mb-2 inline-flex h-9 w-9 items-center justify-center rounded-lg ' + tone}><Icon aria-hidden="true" className="h-5 w-5" /></span>
              <h3 className="font-semibold text-navy">{title}</h3>
              <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{text}</p>
            </li>)}
          </ul>
        </section>

        <section id="how-it-works" aria-labelledby="how-title" className="border-y bg-card">
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
            <h2 id="how-title" className="mb-3 text-2xl font-semibold text-navy">How it works</h2>
            <ol className="list-decimal space-y-2 pl-5 text-sm text-foreground">
              <li>Open KhataMitra and tap the AI Munim microphone or Manual Entry.</li>
              <li>For a voice entry, try “Aaj ₹500 ki bikri hui.” Check the details before saving.</li>
              <li>See the entry in Today’s Summary or review it in Bahi Khata.</li>
            </ol>
          </div>
        </section>
      </main>
      <footer id="about" className="mx-auto flex max-w-6xl flex-wrap justify-between gap-3 px-4 py-6 text-sm text-muted-foreground sm:px-6">
        <p>KhataMitra AI · Built by Rohit Runwal Jain</p>
        <p>Ledger entries stay in this browser. Voice recognition may send audio to a speech provider.</p>
      </footer>
    </div>
  );
}
