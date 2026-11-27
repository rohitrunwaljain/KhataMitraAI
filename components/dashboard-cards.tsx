'use client';

import { ShoppingCart, PackageCheck, Wallet, Receipt, HandCoins, TrendingUp, TrendingDown, ArrowUpRight } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import type { DashboardStats } from '@/lib/calculations';

interface StatCardProps {
  label: string;
  value: number;
  icon: React.ComponentType<{ className?: string }>;
  variant: 'primary' | 'teal' | 'orange' | 'navy' | 'destructive';
  subtitle?: string;
}

const variantStyles: Record<StatCardProps['variant'], string> = {
  primary: 'text-primary bg-primary/10',
  teal: 'text-teal bg-teal/10',
  orange: 'text-orange bg-orange/10',
  navy: 'text-navy bg-navy/10',
  destructive: 'text-destructive bg-destructive/10',
};

function StatCard({ label, value, icon: Icon, variant, subtitle }: StatCardProps) {
  return (
    <Card className="p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start justify-between">
        <div className="min-w-0">
          <p className="text-xs font-medium text-muted-foreground mb-1">{label}</p>
          <p className="text-xl font-bold text-navy tabular-nums">
            ₹{value.toLocaleString('en-IN')}
          </p>
          {subtitle && (
            <p className="text-[10px] text-muted-foreground mt-0.5">{subtitle}</p>
          )}
        </div>
        <div className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', variantStyles[variant])}>
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </Card>
  );
}

interface DashboardCardsProps {
  stats: DashboardStats;
}

export function DashboardCards({ stats }: DashboardCardsProps) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
      <StatCard
        label="Aaj ki Bikri"
        value={stats.todaySales}
        icon={ShoppingCart}
        variant="primary"
        subtitle="Today's sales"
      />
      <StatCard
        label="Aaj ka Kharcha"
        value={stats.todayExpenses}
        icon={Wallet}
        variant="orange"
        subtitle="Today's expenses"
      />
      <StatCard
        label="Receipts"
        value={stats.todayReceipts}
        icon={Receipt}
        variant="teal"
        subtitle="Today's receipts"
      />
      <StatCard
        label="Purchases"
        value={stats.todayPurchases}
        icon={PackageCheck}
        variant="navy"
        subtitle="Today's purchases"
      />
      <StatCard
        label="Supplier Payments"
        value={stats.todaySupplierPayments}
        icon={ArrowUpRight}
        variant="orange"
        subtitle="Today's payments"
      />
      <StatCard
        label="Total Udhaar"
        value={stats.totalUdhaarOutstanding}
        icon={HandCoins}
        variant="destructive"
        subtitle="Outstanding balance"
      />
    </div>
  );
}
