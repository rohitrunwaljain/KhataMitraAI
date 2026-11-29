'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Mic, BookText, HandCoins, BarChart3, Languages, CheckCircle2, ArrowRight,
  Menu, X, Sparkles, Volume2, PenLine, Store, ShoppingCart, PackageCheck,
  Wallet, TrendingUp, ShieldCheck, ChevronRight,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Logo } from '@/components/logo';

/* ─── Navbar ──────────────────────────────────────────────── */

function Navbar() {
  const [open, setOpen] = useState(false);
  const links = [
    { href: '#features', label: 'Features' },
    { href: '#how-it-works', label: 'How It Works' },
    { href: '#who-its-for', label: "Who It's For" },
    { href: '#about', label: 'About' },
  ];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-white/90 backdrop-blur-lg border-b border-border/60">
      <nav className="max-w-7xl mx-auto px-4 md:px-8 h-16 flex items-center justify-between">
        <Link href="/"><Logo size="sm" showText={true} /></Link>
        <div className="hidden md:flex items-center gap-8">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="text-sm font-medium text-muted-foreground hover:text-navy transition-colors">{l.label}</a>
          ))}
          <Link href="/app" className="flex items-center gap-1.5 rounded-xl gradient-teal text-white text-sm font-semibold px-5 py-2.5 shadow-sm hover:shadow-md transition-all hover:scale-[1.02]">
            Launch App <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        <button onClick={() => setOpen(!open)} className="md:hidden flex items-center justify-center h-9 w-9 rounded-lg hover:bg-secondary" aria-label="Toggle menu">
          {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </nav>
      {open && (
        <div className="md:hidden border-t border-border bg-white animate-fade-in">
          <div className="px-4 py-4 space-y-3">
            {links.map((l) => (
              <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="block text-sm font-medium text-muted-foreground hover:text-navy py-1">{l.label}</a>
            ))}
            <Link href="/app" onClick={() => setOpen(false)} className="flex items-center justify-center gap-1.5 rounded-xl gradient-teal text-white text-sm font-semibold px-5 py-2.5">
              Launch App <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

/* ─── Shopkeeper Illustration (SVG) ───────────────────────── */

function ShopkeeperIllustration() {
  return (
    <svg viewBox="0 0 200 180" className="w-full max-w-[260px]" fill="none" xmlns="http://www.w3.org/2000/svg">
      {/* Shop background */}
      <rect x="20" y="40" width="160" height="120" rx="6" fill="#0B192F" opacity="0.08" />
      {/* Shelves with items */}
      <rect x="30" y="55" width="65" height="8" rx="2" fill="#0D9488" opacity="0.2" />
      <rect x="30" y="70" width="65" height="8" rx="2" fill="#0D9488" opacity="0.15" />
      <circle cx="38" cy="59" r="3" fill="#0D9488" opacity="0.4" />
      <circle cx="48" cy="59" r="3" fill="#0D9488" opacity="0.4" />
      <circle cx="58" cy="59" r="3" fill="#0D9488" opacity="0.4" />
      <rect x="35" y="72" width="6" height="5" rx="1" fill="#0284C7" opacity="0.3" />
      <rect x="45" y="72" width="6" height="5" rx="1" fill="#0284C7" opacity="0.3" />
      <rect x="55" y="72" width="6" height="5" rx="1" fill="#0284C7" opacity="0.3" />

      {/* Shopkeeper body (simplified, stylized) */}
      {/* Shoulders/torso */}
      <path d="M110 120 Q110 100 125 95 Q140 100 140 120 L140 160 L110 160 Z" fill="#0D9488" opacity="0.85" />
      {/* Head */}
      <circle cx="125" cy="78" r="14" fill="#E8B88A" />
      {/* Hair */}
      <path d="M112 73 Q112 64 125 62 Q138 64 138 73 Q138 69 125 67 Q112 69 112 73" fill="#3D2817" />
      {/* Glasses */}
      <circle cx="120" cy="78" r="4" stroke="#0B192F" strokeWidth="1.5" fill="none" />
      <circle cx="130" cy="78" r="4" stroke="#0B192F" strokeWidth="1.5" fill="none" />
      <line x1="124" y1="78" x2="126" y2="78" stroke="#0B192F" strokeWidth="1" />
      {/* Smile */}
      <path d="M120 84 Q125 87 130 84" stroke="#0B192F" strokeWidth="1" fill="none" strokeLinecap="round" />

      {/* Arm holding phone */}
      <path d="M140 110 Q155 105 160 95" stroke="#E8B88A" strokeWidth="6" fill="none" strokeLinecap="round" />
      {/* Phone */}
      <rect x="153" y="80" width="18" height="30" rx="3" fill="#0B192F" />
      <rect x="155" y="83" width="14" height="24" rx="1" fill="#0D9488" opacity="0.3" />
      {/* Voice waves from phone */}
      <path d="M175 88 Q180 88 180 92" stroke="#0D9488" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.6" />
      <path d="M178 84 Q186 86 186 92" stroke="#0D9488" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.4" />
      <path d="M181 80 Q192 84 192 92" stroke="#0D9488" strokeWidth="1.5" fill="none" strokeLinecap="round" opacity="0.3" />

      {/* Counter */}
      <rect x="20" y="140" width="100" height="25" rx="3" fill="#0B192F" opacity="0.12" />
      {/* Items on counter */}
      <rect x="35" y="130" width="12" height="12" rx="2" fill="#0D9488" opacity="0.3" />
      <rect x="52" y="128" width="10" height="14" rx="2" fill="#0284C7" opacity="0.25" />
      <circle cx="75" cy="135" r="6" fill="#F97316" opacity="0.2" />

      {/* Ground */}
      <rect x="0" y="160" width="200" height="20" fill="#0B192F" opacity="0.05" />
    </svg>
  );
}

/* ─── Hero ────────────────────────────────────────────────── */

function Hero() {
  return (
    <section className="relative pt-24 pb-12 md:pt-32 md:pb-16 overflow-hidden gradient-mesh">
      <div className="max-w-7xl mx-auto px-4 md:px-8 grid md:grid-cols-2 gap-8 items-center">
        <div className="text-center md:text-left">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal/10 text-teal text-xs font-semibold px-3 py-1 mb-4">
            <Sparkles className="h-3 w-3" /> BUILT FOR BHARAT
          </span>
          <h1 className="text-3xl md:text-5xl font-bold text-navy leading-tight mb-3">
            India&apos;s Voice-First<br />Khata Book
          </h1>
          <p className="text-lg md:text-xl font-semibold text-teal mb-3">
            Ab Hisaab Likhna Nahi, Bas Bolna Hai!
          </p>
          <p className="text-sm md:text-base text-muted-foreground mb-6 max-w-lg md:mx-0 mx-auto leading-relaxed">
            Meet your personal AI Munim. Record sales, expenses, purchases, payments and Udhaar simply by speaking in your everyday language.
          </p>
          <div className="flex flex-col sm:flex-row gap-3 justify-center md:justify-start">
            <Link href="/app" className="flex items-center justify-center gap-1.5 rounded-xl gradient-teal text-white text-sm font-semibold px-6 py-3 shadow-lg hover:shadow-xl transition-all hover:scale-[1.02]">
              <Mic className="h-4 w-4" /> Try KhataMitra AI
            </Link>
            <a href="#how-it-works" className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-white text-navy text-sm font-semibold px-6 py-3 hover:bg-secondary transition-colors">
              See How It Works <ChevronRight className="h-4 w-4" />
            </a>
          </div>
          <p className="text-xs text-muted-foreground mt-3">No signup required for the prototype</p>
        </div>

        {/* Right: Shopkeeper + phone mockup composite */}
        <div className="flex justify-center items-center gap-2 md:gap-4">
          <div className="hidden sm:block">
            <ShopkeeperIllustration />
          </div>
          <PhoneMockupAI />
        </div>
      </div>
    </section>
  );
}

/* ─── Reusable phone mockups ──────────────────────────────── */

function PhoneFrame({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('relative bg-navy rounded-[1.5rem] p-2.5 shadow-2xl', className ?? 'w-[240px]')}>
      <div className="bg-white rounded-[1.2rem] overflow-hidden">{children}</div>
    </div>
  );
}

function PhoneMockupAI() {
  return (
    <div className="relative">
      <PhoneFrame className="w-[220px]">
        <div className="gradient-teal px-3 py-2 text-center">
          <div className="flex items-center justify-center gap-1">
            <Sparkles className="h-2.5 w-2.5 text-white" />
            <span className="text-[9px] font-semibold text-white uppercase tracking-wide">AI Munim</span>
          </div>
        </div>
        <div className="flex flex-col items-center py-4 px-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-full gradient-teal text-white shadow-lg animate-mic-pulse">
            <Mic className="h-5 w-5" />
          </div>
          <div className="flex items-center justify-center gap-0.5 h-6 mt-3">
            {[0,1,2,3,4,5,6,7,8].map((i) => (
              <div key={i} className="w-1 rounded-full bg-teal animate-wave-pulse" style={{ animationDelay: `${i*60}ms`, height: '4px' }} />
            ))}
          </div>
          <p className="text-[10px] text-muted-foreground mt-2 text-center italic">&ldquo;Aaj dhai hazaar rupaye ki bikri hui.&rdquo;</p>
          <div className="w-full mt-3 rounded-lg border-2 border-teal/30 bg-teal/5 p-2">
            <div className="flex items-center justify-between mb-1">
              <span className="text-[8px] font-semibold text-teal uppercase">Confirm Entry</span>
              <span className="text-[8px] text-muted-foreground">Bikri</span>
            </div>
            <p className="text-base font-bold text-navy">₹2,500</p>
            <p className="text-[7px] text-muted-foreground italic mt-0.5">Illustrative example</p>
            <div className="flex gap-1 mt-1.5">
              <div className="flex-1 text-[8px] text-center text-white bg-teal rounded py-0.5 font-medium">Save</div>
              <div className="flex-1 text-[8px] text-center text-navy border border-border rounded py-0.5">Edit</div>
              <div className="flex-1 text-[8px] text-center text-destructive border border-destructive/30 rounded py-0.5">Cancel</div>
            </div>
          </div>
        </div>
      </PhoneFrame>
      {/* Floating badges */}
      <div className="absolute -top-3 -right-2 bg-white rounded-lg shadow-lg px-2 py-1.5 border border-border hidden md:block">
        <div className="flex items-center gap-1">
          <TrendingUp className="h-3 w-3 text-teal" />
          <div><p className="text-[8px] font-bold text-navy">Sales</p><p className="text-[10px] font-bold text-teal">₹5,500</p></div>
        </div>
      </div>
      <div className="absolute bottom-12 -left-2 bg-white rounded-lg shadow-lg px-2 py-1.5 border border-border hidden md:block">
        <div className="flex items-center gap-1">
          <HandCoins className="h-3 w-3 text-orange" />
          <div><p className="text-[8px] font-bold text-navy">Udhaar</p><p className="text-[10px] font-bold text-orange">₹800</p></div>
        </div>
      </div>
    </div>
  );
}

function PhoneMockupDashboard() {
  const cards = [
    { label: 'Bikri', value: '₹5,500', color: 'text-teal' },
    { label: 'Kharid', value: '₹2,000', color: 'text-primary' },
    { label: 'Kharcha', value: '₹300', color: 'text-orange' },
    { label: 'Rasid', value: '₹700', color: 'text-teal' },
    { label: 'Supplier', value: '₹0', color: 'text-muted-foreground' },
    { label: 'Udhaar', value: '₹800', color: 'text-destructive' },
  ];
  return (
    <PhoneFrame className="w-[200px]">
      <div className="px-3 py-2 border-b border-border">
        <p className="text-[10px] font-bold text-navy">Today&apos;s Summary</p>
        <p className="text-[8px] text-muted-foreground">Demo data</p>
      </div>
      <div className="p-2.5 grid grid-cols-2 gap-1.5">
        {cards.map((c) => (
          <div key={c.label} className="rounded-lg bg-secondary/50 p-1.5">
            <p className="text-[7px] text-muted-foreground">{c.label}</p>
            <p className={cn('text-[10px] font-bold', c.color)}>{c.value}</p>
          </div>
        ))}
      </div>
      <div className="px-2.5 pb-2.5">
        <div className="rounded-lg bg-secondary/30 p-1.5">
          <div className="flex items-end justify-between h-12 gap-1">
            {[40, 60, 30, 80, 50, 70, 45].map((h, i) => (
              <div key={i} className="flex-1 rounded-t bg-teal/40" style={{ height: `${h}%` }} />
            ))}
          </div>
          <p className="text-[7px] text-muted-foreground mt-1 text-center">Weekly sales chart</p>
        </div>
      </div>
    </PhoneFrame>
  );
}

function PhoneMockupKhata() {
  const items = [
    { type: 'Bikri', amount: '₹5,500', time: '10:30 AM', color: 'text-teal' },
    { type: 'Kharcha', amount: '₹300', time: '11:15 AM', color: 'text-orange' },
    { type: 'Kharid', amount: '₹2,000', time: '1:00 PM', color: 'text-primary' },
    { type: 'Rasid', amount: '₹700', time: '3:45 PM', color: 'text-teal' },
    { type: 'Udhaar', amount: '₹800', time: '5:20 PM', color: 'text-destructive' },
  ];
  return (
    <PhoneFrame className="w-[200px]">
      <div className="px-3 py-2 border-b border-border">
        <p className="text-[10px] font-bold text-navy">Bahi Khata</p>
        <p className="text-[8px] text-muted-foreground">Demo transactions</p>
      </div>
      <div className="py-1">
        {items.map((item, i) => (
          <div key={i} className="flex items-center justify-between px-3 py-1.5 border-b border-border/40">
            <div>
              <p className="text-[9px] font-medium text-navy">{item.type}</p>
              <p className="text-[7px] text-muted-foreground">{item.time}</p>
            </div>
            <p className={cn('text-[10px] font-bold', item.color)}>{item.amount}</p>
          </div>
        ))}
      </div>
    </PhoneFrame>
  );
}

function PhoneMockupUdhaar() {
  const parties = [
    { name: 'Ramesh', balance: '₹800', initial: 'R' },
    { name: 'Suresh', balance: '₹500', initial: 'S' },
    { name: 'Amit', balance: '₹300', initial: 'A' },
  ];
  return (
    <PhoneFrame className="w-[200px]">
      <div className="px-3 py-2 border-b border-border">
        <p className="text-[10px] font-bold text-navy">Udhaar Management</p>
        <p className="text-[8px] text-muted-foreground">Demo data</p>
      </div>
      <div className="p-2.5">
        <div className="rounded-lg bg-destructive/5 p-2 mb-2 border border-destructive/20">
          <p className="text-[7px] text-muted-foreground">Total Outstanding</p>
          <p className="text-sm font-bold text-destructive">₹1,600</p>
        </div>
        {parties.map((p) => (
          <div key={p.name} className="flex items-center gap-1.5 py-1.5 border-b border-border/30">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-destructive/10 text-destructive text-[9px] font-semibold">{p.initial}</div>
            <div className="flex-1">
              <p className="text-[9px] font-medium text-navy">{p.name}</p>
              <p className="text-[7px] text-muted-foreground">Outstanding</p>
            </div>
            <p className="text-[10px] font-bold text-destructive">{p.balance}</p>
          </div>
        ))}
      </div>
    </PhoneFrame>
  );
}

/* ─── Problem ─────────────────────────────────────────────── */

function Problem() {
  const problems = [
    { icon: PenLine, title: 'Handwritten Bahi Khata', desc: 'Time-consuming and prone to errors.' },
    { icon: X, title: 'Forgotten Entries', desc: 'Transactions missed while serving customers.' },
    { icon: Mic, title: 'Typing is Hard', desc: 'Difficult to type while managing the shop.' },
    { icon: HandCoins, title: 'Udhaar Tracking', desc: 'Hard to track who owes how much.' },
    { icon: BookText, title: 'Complex Software', desc: 'Traditional apps are too complicated.' },
    { icon: TrendingUp, title: 'No Clear Picture', desc: 'No instant view of daily business.' },
  ];
  return (
    <section className="py-12 md:py-16 bg-secondary/30">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <h2 className="text-xl md:text-3xl font-bold text-navy text-center mb-2">Running a Dukaan Is Hard Enough.</h2>
        <p className="text-sm md:text-base text-muted-foreground text-center mb-8">Managing Hisaab Shouldn&apos;t Be.</p>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {problems.map((p) => (
            <div key={p.title} className="rounded-xl border border-border bg-card p-3 md:p-4 hover:shadow-md transition-shadow">
              <div className="flex h-8 w-8 md:h-10 md:w-10 items-center justify-center rounded-lg bg-destructive/10 mb-2">
                <p.icon className="h-4 w-4 md:h-5 md:w-5 text-destructive" />
              </div>
              <h3 className="text-xs md:text-sm font-semibold text-navy mb-0.5">{p.title}</h3>
              <p className="text-[11px] md:text-xs text-muted-foreground">{p.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Solution ────────────────────────────────────────────── */

function Solution() {
  return (
    <section className="py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 md:px-8 grid md:grid-cols-2 gap-8 items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal/10 text-teal text-xs font-semibold px-3 py-1 mb-3">THE SOLUTION</span>
          <h2 className="text-xl md:text-3xl font-bold text-navy mb-3">Meet Your Personal AI Munim</h2>
          <p className="text-sm text-muted-foreground mb-5 leading-relaxed">
            KhataMitra AI transforms everyday spoken commands into digital financial records through a two-way voice conversation. Just speak naturally — Mitra understands, confirms, and saves your hisaab instantly.
          </p>
          <div className="space-y-2.5">
            {[
              { icon: Mic, text: 'Speak naturally in Hindi, Hinglish or English' },
              { icon: CheckCircle2, text: 'Mitra confirms before saving anything' },
              { icon: BookText, text: 'Digital Bahi Khata — always organized, always accessible' },
            ].map((item) => (
              <div key={item.text} className="flex items-center gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal/10 shrink-0">
                  <item.icon className="h-4 w-4 text-teal" />
                </div>
                <p className="text-sm text-foreground">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
        <div className="flex justify-center">
          <div className="w-full max-w-sm rounded-2xl border border-border bg-card p-4 shadow-lg">
            <div className="space-y-2.5">
              <div className="flex justify-end">
                <div className="rounded-2xl rounded-tr-sm bg-primary text-white px-3 py-2 max-w-[80%]">
                  <p className="text-xs">Aaj dhai hazaar rupaye ki bikri hui.</p>
                </div>
              </div>
              <div className="flex justify-start gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full gradient-teal text-white shrink-0">
                  <Sparkles className="h-3.5 w-3.5" />
                </div>
                <div className="rounded-2xl rounded-tl-sm bg-secondary px-3 py-2 max-w-[80%]">
                  <p className="text-xs text-foreground">Mitra, 2500 rupaye ki bikri. Save kar doon?</p>
                </div>
              </div>
              <div className="flex justify-end">
                <div className="rounded-2xl rounded-tr-sm bg-primary text-white px-3 py-2 max-w-[80%]">
                  <p className="text-xs">Haan, save karo.</p>
                </div>
              </div>
              <div className="flex justify-start gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-full gradient-teal text-white shrink-0">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                </div>
                <div className="rounded-2xl rounded-tl-sm bg-teal/10 px-3 py-2 max-w-[80%]">
                  <p className="text-xs text-navy">Ho gaya, Mitra! 2500 rupaye ki bikri save ho gayi.</p>
                </div>
              </div>
              <p className="text-[10px] text-muted-foreground text-center italic mt-2">Illustrative conversation example</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

/* ─── How It Works — 5 Steps ──────────────────────────────── */

function HowItWorks() {
  const steps = [
    { num: 1, title: 'Tap the Microphone', desc: 'Start your voice conversation with one tap.', icon: Mic, visual: 'mic' },
    { num: 2, title: 'Speak Naturally', desc: 'Tell Mitra about your transaction.', example: '“Aaj dhai hazaar rupaye ki bikri hui.”', icon: Volume2, visual: 'speak' },
    { num: 3, title: 'AI Understands Your Hisaab', desc: 'Your words become structured financial data.', display: { type: 'Sales', amount: '₹2,500' }, icon: Sparkles, visual: 'parse' },
    { num: 4, title: 'Confirm or Correct by Voice', desc: 'Mitra asks for confirmation before saving.', conversation: { mitra: 'Mitra, 2500 rupaye ki bikri. Save kar doon?', merchant: 'Haan, save karo.' }, icon: CheckCircle2, visual: 'confirm' },
    { num: 5, title: 'Your Hisaab Is Saved', desc: 'Transaction recorded, dashboard updates.', success: 'Ho gaya, Mitra! 2500 rupaye ki bikri save ho gayi.', icon: TrendingUp, visual: 'success' },
  ];

  return (
    <section id="how-it-works" className="py-12 md:py-16 bg-navy text-white relative overflow-hidden">
      <div className="absolute inset-0 gradient-mesh opacity-20" />
      <div className="relative max-w-7xl mx-auto px-4 md:px-8">
        <div className="text-center mb-8 md:mb-10">
          <h2 className="text-xl md:text-3xl font-bold mb-2">From Voice to Digital Khata in 5 Simple Steps</h2>
          <p className="text-xs md:text-sm text-white/70">No typing. No complicated forms. Just speak.</p>
        </div>

        {/* Desktop: horizontal */}
        <div className="hidden lg:flex items-start justify-between gap-1">
          {steps.map((step, i) => (
            <div key={step.num} className="flex items-start flex-1">
              <div className="flex-1"><StepCard step={step} dark /></div>
              {i < steps.length - 1 && <div className="flex items-center pt-6 px-0.5"><ArrowRight className="h-4 w-4 text-teal/60" /></div>}
            </div>
          ))}
        </div>

        {/* Mobile: vertical */}
        <div className="lg:hidden space-y-2.5">
          {steps.map((step, i) => (
            <div key={step.num}>
              <StepCard step={step} dark />
              {i < steps.length - 1 && <div className="flex justify-center py-1"><ArrowRight className="h-4 w-4 text-teal/60 rotate-90" /></div>}
            </div>
          ))}
        </div>

        <div className="text-center mt-8">
          <Link href="/app" className="inline-flex items-center gap-1.5 rounded-xl gradient-teal text-white text-sm font-semibold px-6 py-3 shadow-lg hover:shadow-xl transition-all hover:scale-[1.02]">
            Try It Yourself <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

function StepCard({ step, dark }: { step: any; dark?: boolean }) {
  return (
    <div className={cn('rounded-xl p-3 md:p-4 border transition-all hover:scale-[1.02]', dark ? 'bg-white/10 border-white/15 hover:bg-white/15' : 'bg-card border-border hover:shadow-md')}>
      <div className="flex items-center gap-2 mb-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg gradient-teal text-white font-bold text-xs shrink-0">{step.num}</div>
        <step.icon className={cn('h-4 w-4', dark ? 'text-teal' : 'text-primary')} />
      </div>
      <h3 className={cn('text-xs md:text-sm font-semibold mb-1', dark ? 'text-white' : 'text-navy')}>{step.title}</h3>
      <p className={cn('text-[11px] mb-2', dark ? 'text-white/60' : 'text-muted-foreground')}>{step.desc}</p>

      {step.visual === 'mic' && (
        <div className={cn('mt-2 rounded-lg p-2.5 flex justify-center', dark ? 'bg-white/5' : 'bg-secondary')}>
          <div className="flex h-8 w-8 items-center justify-center rounded-full gradient-teal text-white shadow-md">
            <Mic className="h-4 w-4" />
          </div>
        </div>
      )}
      {step.visual === 'speak' && (
        <div className={cn('mt-2 rounded-lg p-2.5 flex flex-col items-center gap-1.5', dark ? 'bg-white/5' : 'bg-secondary')}>
          <div className="flex items-center justify-center gap-0.5 h-4">
            {[0,1,2,3,4,5,6].map((i) => (
              <div key={i} className="w-0.5 rounded-full bg-teal animate-wave-pulse" style={{ animationDelay: `${i*50}ms`, height: '3px' }} />
            ))}
          </div>
          <p className={cn('text-[10px] italic', dark ? 'text-white/70' : 'text-muted-foreground')}>{step.example}</p>
        </div>
      )}
      {step.visual === 'parse' && (
        <div className={cn('mt-2 rounded-lg p-2 space-y-1', dark ? 'bg-white/5' : 'bg-secondary')}>
          <div className="flex justify-between text-[10px]">
            <span className={dark ? 'text-white/60' : 'text-muted-foreground'}>Transaction Type</span>
            <span className={dark ? 'text-white font-medium' : 'text-navy font-medium'}>{step.display.type}</span>
          </div>
          <div className="flex justify-between text-[10px]">
            <span className={dark ? 'text-white/60' : 'text-muted-foreground'}>Amount</span>
            <span className="text-teal font-bold">{step.display.amount}</span>
          </div>
        </div>
      )}
      {step.visual === 'confirm' && (
        <div className="mt-2 space-y-1">
          <div className={cn('rounded-lg rounded-tr-sm px-2 py-1 text-[10px]', dark ? 'bg-white/10 text-white/90' : 'bg-primary/10 text-foreground')}>
            <span className={cn('font-medium', dark ? 'text-teal' : 'text-primary')}>Mitra: </span>{step.conversation.mitra}
          </div>
          <div className={cn('rounded-lg rounded-tl-sm px-2 py-1 text-[10px]', dark ? 'bg-white/10 text-white/90' : 'bg-secondary text-foreground')}>
            <span className="font-medium text-navy">You: </span>{step.conversation.merchant}
          </div>
          <div className="flex gap-1 mt-1">
            <div className={cn('flex-1 text-[8px] text-center rounded py-0.5 font-medium', dark ? 'bg-teal text-white' : 'bg-teal text-white')}>Save</div>
            <div className={cn('flex-1 text-[8px] text-center rounded py-0.5', dark ? 'bg-white/10 text-white/70' : 'border border-border text-navy')}>Edit</div>
            <div className={cn('flex-1 text-[8px] text-center rounded py-0.5', dark ? 'bg-destructive/20 text-white/70' : 'border border-destructive/30 text-destructive')}>Cancel</div>
          </div>
        </div>
      )}
      {step.visual === 'success' && (
        <div className={cn('mt-2 rounded-lg p-2 flex items-center gap-1.5', dark ? 'bg-teal/20' : 'bg-teal/10')}>
          <CheckCircle2 className="h-3.5 w-3.5 text-teal shrink-0" />
          <p className={cn('text-[10px]', dark ? 'text-white' : 'text-navy')}>{step.success}</p>
        </div>
      )}
    </div>
  );
}

/* ─── Features ────────────────────────────────────────────── */

function Features() {
  const features = [
    { icon: Mic, title: 'Voice-First Accounting', desc: 'Record transactions by speaking. No typing needed.' },
    { icon: BookText, title: 'Digital Bahi Khata', desc: 'All your transactions organized in one digital ledger.' },
    { icon: HandCoins, title: 'Customer-wise Udhaar', desc: 'Track who owes you and how much, customer by customer.' },
    { icon: BarChart3, title: 'Daily Business Summary', desc: 'Get instant summaries of sales, expenses and Udhaar.' },
    { icon: Languages, title: 'Hindi, Hinglish & English', desc: 'Speak naturally in your everyday language.' },
    { icon: CheckCircle2, title: 'Voice Confirmation', desc: 'Review and confirm every voice entry before saving.' },
  ];
  return (
    <section id="features" className="py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="text-center mb-8">
          <h2 className="text-xl md:text-3xl font-bold text-navy mb-2">Product Features</h2>
          <p className="text-xs md:text-sm text-muted-foreground">Everything you need to manage your dukaan&apos;s hisaab</p>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
          {features.map((f) => (
            <div key={f.title} className="group rounded-xl border border-border bg-card p-3 md:p-5 hover:shadow-lg hover:border-teal/30 transition-all">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl gradient-teal text-white mb-3 group-hover:scale-110 transition-transform">
                <f.icon className="h-5 w-5" />
              </div>
              <h3 className="text-xs md:text-base font-semibold text-navy mb-1">{f.title}</h3>
              <p className="text-[11px] md:text-sm text-muted-foreground">{f.desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── What Can You Say ────────────────────────────────────── */

function Examples() {
  const examples = [
    { text: 'Aaj 5000 rupaye ki bikri hui.', type: 'Sales' },
    { text: '300 rupaye ka kharcha hua.', type: 'Expense' },
    { text: '2000 rupaye ka maal kharida.', type: 'Purchase' },
    { text: 'Customer se 700 rupaye mile.', type: 'Receipt' },
    { text: 'Ramesh ko 800 rupaye ka udhaar diya.', type: 'Udhaar' },
    { text: 'Aaj ka poora hisaab batao.', type: 'Summary' },
  ];
  return (
    <section className="py-12 md:py-16 bg-secondary/30">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="text-center mb-8">
          <h2 className="text-xl md:text-3xl font-bold text-navy mb-2">What Can You Say?</h2>
          <p className="text-xs md:text-sm text-muted-foreground">Just speak naturally. Mitra understands.</p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {examples.map((ex) => (
            <div key={ex.text} className="flex items-start gap-2.5 rounded-xl border border-border bg-card p-3 md:p-4 hover:shadow-md transition-shadow">
              <div className="flex h-8 w-8 md:h-10 md:w-10 items-center justify-center rounded-full bg-primary/10 shrink-0">
                <Mic className="h-4 w-4 md:h-5 md:w-5 text-primary" />
              </div>
              <div>
                <p className="text-xs md:text-sm text-foreground font-medium italic">&ldquo;{ex.text}&rdquo;</p>
                <span className="inline-block mt-1 text-[10px] font-semibold text-teal bg-teal/10 rounded-full px-2 py-0.5">{ex.type}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Who Is It For ───────────────────────────────────────── */

function WhoFor() {
  const categories = [
    { icon: Store, label: 'Kirana Stores' },
    { icon: ShoppingCart, label: 'Small Retailers' },
    { icon: PackageCheck, label: 'General Stores' },
    { icon: Wallet, label: 'Local Merchants' },
    { icon: TrendingUp, label: 'Small Business Owners' },
  ];
  return (
    <section id="who-its-for" className="py-12 md:py-16">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="text-center mb-8">
          <h2 className="text-xl md:text-3xl font-bold text-navy mb-2">Who Is It For?</h2>
          <p className="text-xs md:text-sm text-muted-foreground">Designed for India&apos;s small businesses</p>
        </div>
        <div className="flex flex-wrap justify-center gap-2.5 md:gap-4">
          {categories.map((cat) => (
            <div key={cat.label} className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 hover:shadow-md hover:border-teal/30 transition-all">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-teal/10">
                <cat.icon className="h-4 w-4 text-teal" />
              </div>
              <span className="text-xs md:text-sm font-medium text-navy">{cat.label}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ─── Product Preview — 4 phone mockups ───────────────────── */

function Preview() {
  const previews = [
    { title: 'AI Munim', desc: 'Voice-first transaction recording', mockup: <PhoneMockupAI /> },
    { title: 'Business Dashboard', desc: 'Daily sales, expenses & summary', mockup: <PhoneMockupDashboard /> },
    { title: 'Digital Bahi Khata', desc: 'Complete transaction history', mockup: <PhoneMockupKhata /> },
    { title: 'Udhaar Management', desc: 'Customer-wise outstanding balances', mockup: <PhoneMockupUdhaar /> },
  ];
  return (
    <section className="py-12 md:py-16 bg-navy text-white relative overflow-hidden">
      <div className="absolute inset-0 gradient-mesh opacity-20" />
      <div className="relative max-w-7xl mx-auto px-4 md:px-8">
        <div className="text-center mb-8">
          <h2 className="text-xl md:text-3xl font-bold mb-2">Product Preview</h2>
          <p className="text-xs md:text-sm text-white/70">Accurate previews of the actual application — demo data shown</p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
          {previews.map((p) => (
            <div key={p.title} className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-sm flex flex-col items-center">
              <div className="mb-3">{p.mockup}</div>
              <h3 className="text-sm font-semibold text-center mb-1">{p.title}</h3>
              <p className="text-[11px] text-white/60 text-center">{p.desc}</p>
            </div>
          ))}
        </div>
        <div className="text-center mt-8">
          <Link href="/app" className="inline-flex items-center gap-1.5 rounded-xl gradient-teal text-white text-sm font-semibold px-6 py-3 shadow-lg hover:shadow-xl transition-all hover:scale-[1.02]">
            Open the App <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    </section>
  );
}

/* ─── Vision + Founder ────────────────────────────────────── */

function Vision() {
  return (
    <section id="about" className="py-12 md:py-16">
      <div className="max-w-4xl mx-auto px-4 md:px-8 text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-orange/10 text-orange text-xs font-semibold px-3 py-1 mb-4">
          <ShieldCheck className="h-3 w-3" /> OUR VISION
        </span>
        <h2 className="text-xl md:text-3xl font-bold text-navy mb-3">Empowering Small Businesses. Building Atmanirbhar Bharat.</h2>
        <p className="text-sm text-muted-foreground mb-8 leading-relaxed">
          We envision a future where every Indian small business owner can manage their accounts effortlessly through natural voice interactions — no typing, no complex software, no barriers. Just speak, and KhataMitra AI handles the rest.
        </p>
        <div className="flex flex-col items-center gap-2">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl gradient-teal text-white text-lg font-bold">R</div>
          <h3 className="text-base font-semibold text-navy">Rohit Runwal Jain</h3>
          <p className="text-xs text-muted-foreground">Founder & Creator, KhataMitra AI</p>
        </div>
      </div>
    </section>
  );
}

/* ─── Final CTA ───────────────────────────────────────────── */

function FinalCTA() {
  return (
    <section className="py-12 md:py-16 bg-navy text-white relative overflow-hidden">
      <div className="absolute inset-0 gradient-mesh opacity-30" />
      <div className="relative max-w-4xl mx-auto px-4 md:px-8 text-center">
        <h2 className="text-xl md:text-3xl font-bold mb-3">Dukaan Aap Sambhalo, Hisaab KhataMitra Sambhale!</h2>
        <p className="text-sm text-white/70 mb-6">Experience a simpler way to manage your daily business accounts.</p>
        <Link href="/app" className="inline-flex items-center gap-1.5 rounded-xl gradient-teal text-white text-base font-semibold px-8 py-4 shadow-xl hover:shadow-2xl transition-all hover:scale-[1.03]">
          Launch KhataMitra AI <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}

/* ─── Footer ──────────────────────────────────────────────── */

function Footer() {
  return (
    <footer className="bg-navy-dark border-t border-white/10 py-8">
      <div className="max-w-7xl mx-auto px-4 md:px-8">
        <div className="grid md:grid-cols-3 gap-6 mb-6">
          <div>
            <Logo size="md" showText={true} variant="light" />
            <p className="text-xs text-white/50 mt-2">Ab Hisaab Likhna Nahi, Bas Bolna Hai!</p>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-white/70 uppercase mb-3">Navigation</h4>
            <div className="space-y-1.5">
              <a href="#features" className="block text-xs text-white/50 hover:text-white transition-colors">Features</a>
              <a href="#how-it-works" className="block text-xs text-white/50 hover:text-white transition-colors">How It Works</a>
              <a href="#who-its-for" className="block text-xs text-white/50 hover:text-white transition-colors">Who It&apos;s For</a>
              <a href="#about" className="block text-xs text-white/50 hover:text-white transition-colors">About</a>
              <Link href="/app" className="block text-xs text-teal hover:text-teal/80 transition-colors font-medium">Launch App</Link>
            </div>
          </div>
          <div>
            <h4 className="text-xs font-semibold text-white/70 uppercase mb-3">About</h4>
            <div className="space-y-1.5">
              <p className="text-xs text-white/50">Built for Scaler × Wispr Flow — Build Out Loud Hackathon</p>
              <p className="text-xs text-white/50">This is a prototype. Transaction data is stored locally in your browser only.</p>
            </div>
          </div>
        </div>
        <div className="border-t border-white/10 pt-4 flex flex-col md:flex-row justify-between items-center gap-2">
          <p className="text-xs text-white/40">© 2026 KhataMitra AI. Prototype — not a finished product.</p>
          <p className="text-xs text-white/40">Ledger entries are stored in this browser. Your browser may send audio to its speech recognition provider.</p>
        </div>
      </div>
    </footer>
  );
}

/* ─── Main ────────────────────────────────────────────────── */

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <main>
        <Hero />
        <Problem />
        <Solution />
        <HowItWorks />
        <Features />
        <Examples />
        <WhoFor />
        <Preview />
        <Vision />
        <FinalCTA />
      </main>
      <Footer />
    </div>
  );
}
