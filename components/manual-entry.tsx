'use client';

import { useId, useState } from 'react';
import { Plus, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import type { AppSettings, TransactionType, PaymentMethod } from '@/lib/types';
import { TRANSACTION_TYPE_LABELS } from '@/lib/types';
import { copy } from '@/lib/khata';
import type { PendingTransaction } from '@/lib/voice/conversation';

interface ManualEntryProps {
  language: AppSettings['language'];
  onSave: (tx: PendingTransaction) => Promise<string>;
}

export function ManualEntry({ onSave, language }: ManualEntryProps) {
  const id = useId();
  const t = (en: string, hi: string, mr: string) => ({ en, hi, mr })[language];
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [type, setType] = useState<TransactionType>('sale');
  const [amount, setAmount] = useState('');
  const [partyName, setPartyName] = useState('');
  const [description, setDescription] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');

  const handleSave = async () => {
    const amt = parseInt(amount, 10);
    if (isNaN(amt) || amt <= 0) return;

    setSaving(true);
    try {
      await onSave({
        type,
        amount: amt,
        description: description || TRANSACTION_TYPE_LABELS[type].en,
        partyName: partyName || undefined,
        paymentMethod,
      });
      // Reset form
      setAmount('');
      setPartyName('');
      setDescription('');
      setOpen(false);
    } finally {
      setSaving(false);
    }
  };

  if (!open) {
    return (
      <Button
        variant="outline"
        onClick={() => setOpen(true)}
        className="min-h-[44px] w-full border-slate-300 bg-card text-navy hover:bg-slate-100 hover:text-slate-950"
      >
        <Plus className="h-4 w-4 mr-2" />
        {t('Manual Entry', 'हाथ से एंट्री करें', 'हाताने नोंद करा')}
      </Button>
    );
  }

  return (
    <Card className="p-3 sm:p-4" lang={language}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-sm font-semibold text-navy">{t('Add Transaction', 'लेन-देन जोड़ें', 'व्यवहार जोडा')}</h3>
        <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
          {t('Cancel', 'रद्द करें', 'रद्द करा')}
        </Button>
      </div>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor={id + '-type'} className="text-sm">{t('Type', 'प्रकार', 'प्रकार')}</Label>
            <Select value={type} onValueChange={(v) => setType(v as TransactionType)}>
              <SelectTrigger id={id + '-type'} className="min-h-[44px] text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {Object.entries(TRANSACTION_TYPE_LABELS).map(([key, labels]) => (
                  <SelectItem key={key} value={key}>
                    {language === 'mr' ? copy.mr[key as TransactionType] : labels[language]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label htmlFor={id + '-amount'} className="text-sm">{t('Amount (₹)', 'राशि (₹)', 'रक्कम (₹)')}</Label>
            <Input
              id={id + '-amount'}
              type="number"
              inputMode="numeric"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0"
              className="min-h-[44px]"
            />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label htmlFor={id + '-party'} className="text-sm">{t('Party Name', 'नाम', 'नाव')}</Label>
            <Input
              id={id + '-party'}
              value={partyName}
              onChange={(e) => setPartyName(e.target.value)}
              placeholder={t('Optional', 'वैकल्पिक', 'ऐच्छिक')}
              className="min-h-[44px]"
            />
          </div>
          <div>
            <Label htmlFor={id + '-payment'} className="text-sm">{t('Payment Method', 'भुगतान का तरीका', 'पेमेंट पद्धत')}</Label>
            <Select value={paymentMethod} onValueChange={(v) => setPaymentMethod(v as PaymentMethod)}>
              <SelectTrigger id={id + '-payment'} className="min-h-[44px] text-sm">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="cash">{t('Cash', 'नकद', 'रोख')}</SelectItem>
                <SelectItem value="upi">UPI</SelectItem>
                <SelectItem value="card">{t('Card', 'कार्ड', 'कार्ड')}</SelectItem>
                <SelectItem value="cheque">{t('Cheque', 'चेक', 'धनादेश')}</SelectItem>
                <SelectItem value="credit">{t('Credit', 'उधार', 'उधारी')}</SelectItem>
                <SelectItem value="other">{t('Other', 'अन्य', 'इतर')}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor={id + '-description'} className="text-sm">{t('Description', 'विवरण', 'तपशील')}</Label>
          <Input
            id={id + '-description'}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={t('Optional notes', 'वैकल्पिक टिप्पणी', 'ऐच्छिक टिपण')}
            className="min-h-[44px]"
          />
        </div>
        <Button
          onClick={handleSave}
          disabled={saving || !amount}
          className="min-h-[44px] w-full bg-[#08685F] text-white hover:bg-[#064F49]"
        >
          {saving ? (
            <Loader2 className="h-4 w-4 mr-2 animate-spin" />
          ) : (
            <Plus className="h-4 w-4 mr-2" />
          )}
          {t('Save Transaction', 'लेन-देन सेव करें', 'व्यवहार जतन करा')}
        </Button>
      </div>
    </Card>
  );
}
