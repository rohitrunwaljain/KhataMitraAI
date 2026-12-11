import Image from 'next/image';
import { cn } from '@/lib/utils';

interface LogoProps {
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  showText?: boolean;
  variant?: 'light' | 'dark';
}

const sizes = {
  sm: { icon: 32, text: 'text-sm' },
  md: { icon: 40, text: 'text-base' },
  lg: { icon: 56, text: 'text-xl' },
};

export function Logo({ className, size = 'md', showText = true, variant = 'dark' }: LogoProps) {
  const s = sizes[size];
  return (
    <div className={cn('flex items-center gap-2.5', className)}>
      <Image src="/khatamitra-icon.png" width={s.icon} height={s.icon} alt="" className="shrink-0" />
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
