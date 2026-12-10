import { labels, type Language } from './business-health';
import type { GoalPeriod, GoalProgress } from '../goals';

export function goalCopy(language: Language) {
  const c = labels(language);
  const { t } = c;
  return {
    ...c,
    heading: t('Sales Goals', 'बिक्री के लक्ष्य', 'विक्रीची उद्दिष्टे'),
    manage: t('Manage sales goals', 'बिक्री के लक्ष्य तय करें', 'विक्रीची उद्दिष्टे ठरवा'),
    recorded: t('Recorded sales', 'दर्ज बिक्री', 'नोंदलेली विक्री'),
    target: t('Sales target in rupees', 'बिक्री का लक्ष्य रुपये में', 'विक्रीचे उद्दिष्ट रुपयांत'),
    remaining: t('Remaining', 'लक्ष्य तक बाकी', 'उद्दिष्टासाठी बाकी'),
    above: t('Above target', 'लक्ष्य से ज्यादा', 'उद्दिष्टापेक्षा जास्त'),
    reached: t('Goal reached', 'लक्ष्य पूरा', 'उद्दिष्ट पूर्ण'),
    noGoal: t('No sales target set for this period.', 'इस अवधि के लिए बिक्री का लक्ष्य तय नहीं है।', 'या कालावधीसाठी विक्रीचे उद्दिष्ट ठरवलेले नाही.'),
    calendar: t('Set a new target at the start of each week or month.', 'हर हफ्ते या महीने की शुरुआत में नया लक्ष्य तय करें।', 'प्रत्येक आठवड्याच्या किंवा महिन्याच्या सुरुवातीला नवीन उद्दिष्ट ठरवा.'),
    save: t('Save target', 'लक्ष्य सेव करें', 'उद्दिष्ट जतन करा'),
    saved: t('Target saved.', 'लक्ष्य सेव हुआ।', 'उद्दिष्ट जतन झाले.'),
    invalid: t('Enter a positive rupee amount with up to two decimal places.', 'रुपये में शून्य से बड़ी राशि दर्ज करें, दशमलव के बाद अधिकतम दो अंक।', 'शून्यापेक्षा जास्त रक्कम लिहा. दशांशानंतर जास्तीत जास्त दोन अंक वापरा.'),
    failed: t('Could not save the target on this device.', 'इस डिवाइस पर लक्ष्य सेव नहीं हो सका।', 'या उपकरणावर उद्दिष्ट जतन करता आले नाही.'),
    rollover: t('A new period started. Review the dates and try again.', 'नई अवधि शुरू हो गई है। तारीख देखकर फिर कोशिश करें।', 'नवीन कालावधी सुरू झाला आहे. तारखा तपासून पुन्हा प्रयत्न करा.'),
    unavailable: t('Sales goals or ledger data could not be read. Check browser storage and reload.', 'लक्ष्य या खाता नहीं पढ़ सके। ब्राउज़र स्टोरेज जाँचकर पेज फिर खोलें।', 'उद्दिष्टे किंवा खाते वाचता आले नाही. ब्राउझर स्टोरेज तपासून पृष्ठ पुन्हा उघडा.'),
  };
}

export function goalSummary(period: GoalPeriod, progress: GoalProgress | null, c: ReturnType<typeof goalCopy>) {
  if (!progress) return c[period] + ' · ' + c.noGoal;
  const {sales, target, remaining, above, percent} = progress;
  const amountLeft = remaining ? c.remaining + ' ' + c.money(remaining) : c.reached + ' · ' + c.above + ' ' + c.money(above);
  return [c[period], c.recorded + ' ' + c.money(sales), c.target + ' ' + c.money(target), c.pct(percent), amountLeft].join(' · ');
}
