import type { AppSettings, TransactionType } from '../types';

export type LedgerLanguage = AppSettings['language'];

const copy = {
  khata: ['Bahi Khata', 'बही खाता', 'हिशोब वही'],
  ledgerSubtitle: ['Complete transaction history', 'लेन-देन का पूरा इतिहास', 'व्यवहारांचा संपूर्ण इतिहास'],
  shortcuts: ['Date shortcuts', 'तारीख के आसान विकल्प', 'तारखेचे झटपट पर्याय'],
  today: ['Today', 'आज', 'आज'],
  yesterday: ['Yesterday', 'कल', 'काल'],
  week: ['This Week', 'इस हफ्ते', 'या आठवड्यात'],
  month: ['This Month', 'इस महीने', 'या महिन्यात'],
  search: ['Search transactions', 'लेन-देन खोजें', 'व्यवहार शोधा'],
  searchPlaceholder: ['Search transactions, parties, amounts…', 'लेन-देन, नाम या राशि खोजें…', 'व्यवहार, नाव किंवा रक्कम शोधा…'],
  type: ['Transaction type', 'लेन-देन का प्रकार', 'व्यवहाराचा प्रकार'],
  allTypes: ['All types', 'सभी प्रकार', 'सर्व प्रकार'],
  from: ['From date', 'शुरू की तारीख', 'सुरुवातीची तारीख'],
  to: ['To date', 'आखिरी तारीख', 'शेवटची तारीख'],
  clear: ['Clear filters', 'फ़िल्टर हटाएँ', 'फिल्टर काढा'],
  voidExcluded: ['Voided entries are shown below and excluded from totals.', 'रद्द एंट्री नीचे दिखती हैं और कुल में शामिल नहीं हैं।', 'रद्द केलेल्या नोंदी खाली दिसतात आणि एकूण रकमेपासून वगळल्या आहेत.'],
  summary: ['Filtered Summary', 'चुने गए लेन-देन का सारांश', 'निवडलेल्या व्यवहारांचा सारांश'],
  invalidRange: ['From date must be on or before To date.', 'शुरू की तारीख आखिरी तारीख या उससे पहले की होनी चाहिए।', 'सुरुवातीची तारीख शेवटच्या तारखेला किंवा त्याआधीची असावी.'],
  noTransactions: ['No transactions found. Try adjusting filters or record a new entry.', 'कोई लेन-देन नहीं मिला। फ़िल्टर बदलें या नई एंट्री दर्ज करें।', 'व्यवहार सापडले नाहीत. फिल्टर बदला किंवा नवीन नोंद करा.'],
  loading: ['Reading transactions…', 'लेन-देन पढ़ रहे हैं…', 'व्यवहार वाचत आहोत…'],
  ledgerError: ['Could not read the ledger. Reload the page to try again.', 'खाता नहीं खुला। पेज फिर से खोलकर कोशिश करें।', 'खाते वाचता आले नाही. पृष्ठ पुन्हा उघडून प्रयत्न करा.'],
  udhaar: ['Udhaar Management', 'उधार का हिसाब', 'उधारीचा हिशोब'],
  udhaarSubtitle: ['Customer balances and repayment history', 'ग्राहकों का बकाया और भुगतान का इतिहास', 'ग्राहकांची बाकी रक्कम आणि परतफेडीचा इतिहास'],
  outstanding: ['Outstanding', 'बकाया राशि', 'बाकी रक्कम'],
  totalOutstanding: ['Total Outstanding Udhaar', 'कुल बकाया उधार', 'एकूण बाकी उधारी'],
  given: ['Total credit given', 'कुल दिया गया उधार', 'दिलेली एकूण उधारी'],
  repaid: ['Total repaid', 'कुल वापस मिला', 'एकूण परत मिळाले'],
  history: ['Udhaar history', 'उधार का इतिहास', 'उधारीचा इतिहास'],
  creditEntry: ['Credit given', 'उधार दिया', 'उधारी दिली'],
  repayment: ['Repayment', 'उधार का भुगतान', 'उधारीची परतफेड'],
  unknownDate: ['Date unavailable', 'तारीख उपलब्ध नहीं', 'तारीख उपलब्ध नाही'],
  customerSearch: ['Search customer by name', 'ग्राहक का नाम खोजें', 'ग्राहकाचे नाव शोधा'],
  noCustomers: ['No customers match your search.', 'इस नाम का कोई ग्राहक नहीं मिला।', 'या नावाचा ग्राहक सापडला नाही.'],
  noNamed: ['No named customer Udhaar entries yet.', 'अभी ग्राहक के नाम से कोई उधार दर्ज नहीं है।', 'अजून ग्राहकाच्या नावाने उधारी नोंदवलेली नाही.'],
  checkEntries: ['Check the customer name and the entries below.', 'ग्राहक का नाम और नीचे की एंट्री जाँचें।', 'ग्राहकाचे नाव आणि खालील नोंदी तपासा.'],
  recorded: ['Repayment recorded.', 'भुगतान दर्ज हो गया।', 'परतफेड नोंदवली.'],
  record: ['Record Repayment', 'भुगतान दर्ज करें', 'परतफेड नोंदवा'],
  before: ['Outstanding before repayment', 'भुगतान से पहले का बकाया', 'परतफेडीपूर्वीची बाकी'],
  after: ['Outstanding after repayment', 'भुगतान के बाद का बकाया', 'परतफेडीनंतरची बाकी'],
  saving: ['Saving…', 'सेव हो रहा है…', 'जतन करत आहोत…'],
  confirm: ['Confirm repayment', 'भुगतान की पुष्टि करें', 'परतफेड निश्चित करा'],
  edit: ['Change amount', 'राशि बदलें', 'रक्कम बदला'],
  cancel: ['Cancel', 'रद्द करें', 'रद्द करा'],
  current: ['Current outstanding', 'मौजूदा बकाया', 'सध्याची बाकी'],
  amount: ['Repayment amount in rupees', 'भुगतान की राशि रुपये में', 'परतफेडीची रक्कम रुपयांत'],
  review: ['Review repayment', 'भुगतान की जानकारी देखें', 'परतफेडीचा तपशील पहा'],
  changed: ['The balance changed. Review the latest amount before saving.', 'बकाया बदल गया है। सेव करने से पहले नई राशि देखें।', 'बाकी बदलली आहे. जतन करण्यापूर्वी नवीन रक्कम तपासा.'],
  saveFailed: ['Could not save the repayment. Please try again.', 'भुगतान दर्ज नहीं हुआ। फिर कोशिश करें।', 'परतफेड नोंदवता आली नाही. पुन्हा प्रयत्न करा.'],
  invalidAmount: ['Enter a positive amount with up to two decimal places.', 'शून्य से बड़ी राशि दर्ज करें। दशमलव के बाद अधिकतम दो अंक रखें।', 'शून्यापेक्षा मोठी रक्कम लिहा. दशांशानंतर जास्तीत जास्त दोन अंक वापरा.'],
  noBalance: ['This customer has no outstanding Udhaar.', 'इस ग्राहक का कोई उधार बाकी नहीं है।', 'या ग्राहकाची उधारी बाकी नाही.'],
} as const;

const types: Record<TransactionType, readonly [string, string, string]> = {
  sale: ['Sales', 'बिक्री', 'विक्री'],
  purchase: ['Purchases', 'खरीद', 'खरेदी'],
  expense: ['Expenses', 'खर्च', 'खर्च'],
  receipt: ['Receipts', 'प्राप्त राशि', 'प्राप्त रक्कम'],
  supplier_payment: ['Supplier Payments', 'सप्लायर भुगतान', 'पुरवठादारांना दिलेली रक्कम'],
  udhaar_given: ['Udhaar Given', 'दिया गया उधार', 'दिलेली उधारी'],
  udhaar_repaid: ['Udhaar Repaid', 'वापस मिला उधार', 'परत मिळालेली उधारी'],
};

export function ledgerLabels(language: LedgerLanguage) {
  const index = { en: 0, hi: 1, mr: 2 }[language];
  const locale = language + '-IN';
  const currency = new Intl.NumberFormat(locale, { style: 'currency', currency: 'INR', minimumFractionDigits: 0 });
  const numeric = new Intl.NumberFormat(locale);
  const text = (key: keyof typeof copy) => copy[key][index];
  return {
    locale, text, type: (type: TransactionType) => types[type][index],
    money: (value: number) => currency.format(value),
    count: (count: number) => [
      numeric.format(count) + ' matching ' + (count === 1 ? 'transaction' : 'transactions'),
      numeric.format(count) + ' लेन-देन मिले', numeric.format(count) + ' जुळणारे व्यवहार',
    ][index],
    confirmAmount: (name: string, value: number) => [
      'Confirm ' + currency.format(value) + ' repayment from ' + name + '.',
      name + ' से मिले ' + currency.format(value) + ' के भुगतान की पुष्टि करें।',
      name + ' यांच्याकडून मिळालेल्या ' + currency.format(value) + ' परतफेडीची पुष्टी करा.',
    ][index],
    excessHistory: (value: number) => [
      'Recorded repayments exceed recorded credit by ' + currency.format(value) + '.',
      'दर्ज उधार से ' + currency.format(value) + ' अधिक भुगतान दर्ज है।',
      'नोंदलेल्या उधारीपेक्षा ' + currency.format(value) + ' जास्त परतफेड नोंदवली आहे.',
    ][index],
    excess: (value: number) => [
      'Repayment exceeds the recorded outstanding amount by ' + currency.format(value) + '.',
      'दर्ज बकाया राशि से ' + currency.format(value) + ' अधिक भुगतान है।',
      'नोंदलेल्या बाकीपेक्षा ' + currency.format(value) + ' जास्त परतफेड आहे.',
    ][index],
  };
}
