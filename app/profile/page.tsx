'use client';

import { useState, useEffect } from 'react';
import { Store, User, Languages, Mic2, Download, Trash2, Volume2, Check } from 'lucide-react';
import { useSettings, useTransactions } from '@/hooks/use-transactions';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Slider } from '@/components/ui/slider';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { isSpeechRecognitionSupported } from '@/lib/voice/speechRecognition';
import { VoiceSpeaker, isSpeechSynthesisSupported, type VoiceInfo } from '@/lib/voice/speechSynthesis';
import { getPartyNames } from '@/lib/calculations';
import { SpeechEngineSettings } from '@/components/speech-engine-settings';
import { SarvamSpeechTest } from '@/components/sarvam-speech-test';
import { NativeSpeechTest } from '@/components/native-speech-test';
import { IndianAmountTest } from '@/components/indian-amount-test';
import { CustomerNameTest } from '@/components/customer-name-test';
import { Logo } from '@/components/logo';

export default function ProfilePage() {
  const { settings, update } = useSettings();
  const { transactions, clearAll } = useTransactions();
  const [micSupported] = useState(isSpeechRecognitionSupported());
  const [ttsSupported] = useState(isSpeechSynthesisSupported());
  const [testStatus, setTestStatus] = useState<'idle' | 'playing' | 'done'>('idle');
  const [sarvamTestActive, setSarvamTestActive] = useState(false);
  const [nativeTestActive, setNativeTestActive] = useState(false);
  const [amountTestActive, setAmountTestActive] = useState(false);
  const [nameTestActive, setNameTestActive] = useState(false);
  const [availableVoices, setAvailableVoices] = useState<VoiceInfo[]>([]);

  useEffect(() => {
    if (!ttsSupported) return;
    const speaker = new VoiceSpeaker();
    // Voices may load asynchronously
    const loadVoices = () => {
      const voices = speaker.getAvailableVoices();
      // Filter to Hindi/English voices for relevance
      const relevant = voices.filter(
        (v) => v.lang.startsWith('hi') || v.lang.startsWith('en') || v.lang.startsWith('mr'),
      );
      setAvailableVoices(relevant.length > 0 ? relevant : voices);
    };
    loadVoices();
    // Retry after a delay since voices load async in Chrome
    const timer = setTimeout(loadVoices, 1000);
    return () => clearTimeout(timer);
  }, [ttsSupported]);

  const handleTestVoice = () => {
    if (!ttsSupported) return;
    setTestStatus('playing');
    const speaker = new VoiceSpeaker();
    speaker.speak(
      'नमस्ते, मित्र! मैं आपका एआई मुनिम हूँ। बोलिये, आज का हिसाब लिख देते हैं।',
      {
        onEnd: () => setTestStatus('done'),
        onError: () => setTestStatus('idle'),
      },
      {
        lang: settings.language === 'hi' ? 'hi-IN' : settings.language === 'mr' ? 'mr-IN' : 'en-IN',
        rate: settings.voiceRate,
        pitch: settings.voicePitch,
        volume: settings.voiceVolume,
        voiceId: settings.voiceId,
      },
    );
  };

  const handleExport = () => {
    const data = JSON.stringify(transactions, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `khatamitra-export-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleReset = () => {
    if (confirm('Are you sure? This will delete ALL transactions. This cannot be undone.')) {
      clearAll();
    }
  };

  return (
    <div className="min-h-screen gradient-mesh">
      <div className="md:pl-64">
        <div className="px-4 py-6 pb-28 md:pb-8 md:px-8 max-w-2xl mx-auto">
          <h1 className="text-xl md:text-2xl font-bold text-navy mb-1">Profile & Settings</h1>
          <p className="text-sm text-muted-foreground mb-6">Manage your shop and voice preferences</p>

          {/* Business Info */}
          <Card className="p-5 mb-4">
            <div className="flex items-center gap-2 mb-4">
              <Store className="h-4 w-4 text-primary" />
              <h2 className="text-sm font-semibold text-navy">Business Information</h2>
            </div>
            <div className="space-y-3">
              <div>
                <Label className="text-xs">Shop Name</Label>
                <Input
                  value={settings.shopName}
                  onChange={(e) => update({ shopName: e.target.value })}
                  placeholder="Enter shop name"
                  className="mt-1"
                />
              </div>
              <div>
                <Label className="text-xs">Merchant Name</Label>
                <Input
                  value={settings.merchantName}
                  onChange={(e) => update({ merchantName: e.target.value })}
                  placeholder="Enter your name"
                  className="mt-1"
                />
              </div>
            </div>
          </Card>

          {/* Language */}
          <Card className="p-5 mb-4">
            <div className="flex items-center gap-2 mb-4">
              <Languages className="h-4 w-4 text-teal" />
              <h2 className="text-sm font-semibold text-navy">Language</h2>
            </div>
            <Select
              value={settings.language}
              onValueChange={(v) => update({ language: v as 'hi' | 'en' | 'mr' })}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="hi">Hindi (हिन्दी)</SelectItem>
                <SelectItem value="en">English</SelectItem>
                <SelectItem value="mr">Marathi (मराठी) — best effort</SelectItem>
              </SelectContent>
            </Select>
          </Card>

          {/* Voice Settings */}
          <Card className="p-5 mb-4">
            <div className="flex items-center gap-2 mb-4">
              <Mic2 className="h-4 w-4 text-orange" />
              <h2 className="text-sm font-semibold text-navy">Voice Settings</h2>
            </div>
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm">Voice Assistant</Label>
                  <p className="text-xs text-muted-foreground">Enable voice responses</p>
                </div>
                <Switch
                  checked={settings.voiceEnabled}
                  onCheckedChange={(checked) => update({ voiceEnabled: checked })}
                />
              </div>

              {/* Voice Selection */}
              {ttsSupported && availableVoices.length > 0 && (
                <div>
                  <Label className="text-xs mb-2 block">Voice Selection</Label>
                  <Select
                    value={settings.voiceId || 'auto'}
                    onValueChange={(v) => update({ voiceId: v === 'auto' ? undefined : v })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="auto">Auto (recommended)</SelectItem>
                      {availableVoices.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.name} ({v.lang})
                          {v.gender !== 'unknown' ? ` — ${v.gender}` : ''}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground mt-1">
                    Choose a male or female voice if available on your device
                  </p>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs">Speech Rate</Label>
                  <span className="text-xs text-muted-foreground">{settings.voiceRate.toFixed(1)}x</span>
                </div>
                <Slider
                  value={[settings.voiceRate]}
                  min={0.5}
                  max={1.5}
                  step={0.1}
                  onValueChange={(v) => update({ voiceRate: v[0] })}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs">Pitch</Label>
                  <span className="text-xs text-muted-foreground">{settings.voicePitch.toFixed(1)}</span>
                </div>
                <Slider
                  value={[settings.voicePitch]}
                  min={0.5}
                  max={2.0}
                  step={0.1}
                  onValueChange={(v) => update({ voicePitch: v[0] })}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <Label className="text-xs">Volume</Label>
                  <span className="text-xs text-muted-foreground">{Math.round(settings.voiceVolume * 100)}%</span>
                </div>
                <Slider
                  value={[settings.voiceVolume]}
                  min={0}
                  max={1}
                  step={0.1}
                  onValueChange={(v) => update({ voiceVolume: v[0] })}
                />
              </div>

              {/* Voice test */}
              <div className="pt-2 border-t border-border">
                <div className="flex items-center justify-between mb-2">
                  <div>
                    <Label className="text-xs">Voice Test</Label>
                    <p className="text-xs text-muted-foreground">
                      {ttsSupported ? 'Tap to hear your voice' : 'Requires Chrome/Edge'}
                    </p>
                  </div>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleTestVoice}
                  disabled={!ttsSupported || testStatus === 'playing' || nameTestActive || amountTestActive || nativeTestActive || sarvamTestActive}
                  className="w-full"
                >
                  {testStatus === 'playing' ? (
                    <Volume2 className="h-4 w-4 mr-2 animate-pulse" />
                  ) : testStatus === 'done' ? (
                    <Check className="h-4 w-4 mr-2 text-teal" />
                  ) : (
                    <Volume2 className="h-4 w-4 mr-2" />
                  )}
                  {testStatus === 'playing' ? 'Playing...' : testStatus === 'done' ? 'Played! Test again' : 'Test Voice'}
                </Button>
              </div>
            </div>
          </Card>

          <SpeechEngineSettings engine={settings.speechEngine ?? 'auto'} onChange={(speechEngine) => void update({ speechEngine })} />

          <CustomerNameTest
            knownNames={getPartyNames(transactions)}
            voicePlaying={testStatus === 'playing' || amountTestActive || nativeTestActive || sarvamTestActive}
            onActiveChange={setNameTestActive}
          />

          <IndianAmountTest
            locale={{ hi: 'hi-IN', en: 'en-IN', mr: 'mr-IN' }[settings.language]}
            onActiveChange={setAmountTestActive}
            blocked={nameTestActive || nativeTestActive || testStatus === 'playing' || sarvamTestActive}
          />

          <NativeSpeechTest
            blocked={nameTestActive || amountTestActive || testStatus === 'playing' || sarvamTestActive}
            onActiveChange={setNativeTestActive}
          />

          <SarvamSpeechTest
            blocked={nameTestActive || amountTestActive || nativeTestActive || testStatus === 'playing'}
            onActiveChange={setSarvamTestActive}
          />

          {/* Data Management */}
          <Card className="p-5 mb-4">
            <div className="flex items-center gap-2 mb-4">
              <Download className="h-4 w-4 text-navy" />
              <h2 className="text-sm font-semibold text-navy">Data Management</h2>
            </div>
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium">Export Data</p>
                  <p className="text-xs text-muted-foreground">{transactions.length} transactions saved locally</p>
                </div>
                <Button variant="outline" size="sm" onClick={handleExport} disabled={transactions.length === 0}>
                  <Download className="h-4 w-4 mr-1.5" />
                  Export
                </Button>
              </div>
              <div className="flex items-center justify-between pt-3 border-t border-border">
                <div>
                  <p className="text-sm font-medium text-destructive">Reset All Data</p>
                  <p className="text-xs text-muted-foreground">Delete all transactions permanently</p>
                </div>
                <Button variant="outline" size="sm" onClick={handleReset} disabled={transactions.length === 0} className="text-destructive border-destructive/30 hover:bg-destructive/5">
                  <Trash2 className="h-4 w-4 mr-1.5" />
                  Reset
                </Button>
              </div>
            </div>
          </Card>

          {/* About */}
          <Card className="p-5">
            <div className="flex flex-col items-center text-center">
              <Logo size="md" showText={false} className="mb-3" />
              <h2 className="text-sm font-bold text-navy">KhataMitra AI</h2>
              <p className="text-xs text-muted-foreground mt-1">India&apos;s Voice-First Khata Book</p>
              <p className="text-[10px] text-muted-foreground mt-2">
                Dukaan Aap Sambhalo, Hisaab KhataMitra Sambhale!
              </p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
