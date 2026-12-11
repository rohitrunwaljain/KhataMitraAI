import { useId } from 'react';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  variant?: 'light' | 'dark';
}

const sizes = {
  sm: { box: 'h-8 w-8', text: 'text-sm', icon: 18 },
  md: { box: 'h-10 w-10', text: 'text-base', icon: 22 },
  lg: { box: 'h-14 w-14', text: 'text-xl', icon: 30 },
};

/**
 * KhataMitra AI brand icon — a minimalist combination of:
 *   - A ledger book (Bahi Khata) base
 *   - A microphone (voice-first interaction)
 *   - A checkmark shield (trust and financial accuracy)
 *
 * Rendered as inline SVG for crisp rendering at any size and
 * consistent use across header, footer, and application.
 */
function LogoIcon({ size }: { size: number }) {
  const gradient = useId();
  return (
    <svg
      aria-hidden="true"
      className="shrink-0"
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gradient} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#0284C7" />
        </linearGradient>
      </defs>
      {/* Rounded square background */}
      <rect width="32" height="32" rx="8" fill={`url(#${gradient}) #0D9488`} />

      {/* Ledger book base */}
      <path
        d="M8 10C8 9.45 8.45 9 9 9H22C22.55 9 23 9.45 23 10V23C23 23.55 22.55 24 22 24H10C8.9 24 8 23.1 8 22V10Z"
        fill="white"
        opacity="0.15"
      />
      {/* Book spine line */}
      <line x1="11" y1="9" x2="11" y2="24" stroke="white" strokeWidth="1" opacity="0.3" />

      {/* Microphone — central element */}
      <rect x="14" y="7" width="4" height="9" rx="2" fill="white" />
      <path
        d="M12 14C12 17.31 14.69 20 18 20M18 20C21.31 20 24 17.31 24 14M18 20V22.5"
        stroke="white"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        opacity="0.85"
      />
      {/* Mic base line */}
      <line x1="15" y1="23.5" x2="21" y2="23.5" stroke="white" strokeWidth="1.5" strokeLinecap="round" opacity="0.85" />

      {/* Trust checkmark — bottom right */}
      <circle cx="23" cy="23" r="4.5" fill="white" />
      <path
        d="M21 23L22.2 24.2L25 21.5"
        stroke="#0D9488"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo({ className, size = 'md', showText = true, variant = 'dark' }: LogoProps) {
  const s = sizes[size];
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <LogoIcon size={size === 'sm' ? 32 : size === 'md' ? 40 : 56} />
      {showText && (
        <div className="leading-tight">
          <h2 className={cn('font-bold', s.text, variant === 'dark' ? 'text-navy' : 'text-white')}>
            KhataMitra AI
          </h2>
          <p className="text-[10px] text-muted-foreground leading-tight">
            Voice-First Khata Book
          </p>
        </div>
      )}
    </div>
  );
}
