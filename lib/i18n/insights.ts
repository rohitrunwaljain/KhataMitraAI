import {labels,type Language} from './business-health';
import type {Insight,Availability} from '../insights';
import type {reportingPeriods} from '../reporting-periods';

export function insightCopy(language:Language){
 const c=labels(language);
 const {t}=c;
 const states:Record<Availability,string>={
 loading:c.loading,error:c.error,
 empty:t('No entries yet. Record your first transaction.','अभी कोई एंट्री नहीं। पहला लेनदेन दर्ज करें।','अजून नोंदी नाहीत. पहिला व्यवहार नोंदवा.'),
 short:t('More history is needed for weekly comparisons.','साप्ताहिक तुलना के लिए और एंट्री चाहिए।','साप्ताहिक तुलनेसाठी आणखी नोंदी हव्यात.'),
 missing:t('No matching sales or expense entries across both weeks.','दोनों हफ्तों में बिक्री या खर्च की तुलनीय एंट्री नहीं हैं।','दोन्ही आठवड्यांत विक्री किंवा खर्चाच्या तुलनीय नोंदी नाहीत.'),
 clear:t('No significant changes detected in the available entries.','उपलब्ध एंट्री में कोई बड़ा बदलाव नहीं दिखा।','उपलब्ध नोंदींमध्ये मोठा बदल दिसला नाही.'),
 hidden:t('All current insights are dismissed.','सभी मौजूदा सूचनाएँ छिपी हैं।','सर्व सध्याच्या सूचना लपवल्या आहेत.')
 };
 return {...c,states,
 heading:t('Smart Business Insights','कारोबार की खास बातें','व्यवसायातील महत्त्वाच्या सूचना'),
 viewAll:t('View All Insights','सभी सूचनाएँ देखें','सर्व सूचना पहा'),
 hello:t('Hello, Mitra!','नमस्ते मित्र!','नमस्कार मित्रा!'),
 priorities:[t('All','सभी','सर्व'),t('High priority','उच्च प्राथमिकता','उच्च प्राधान्य'),t('Needs review','जाँचें','तपासा'),t('Positive','सकारात्मक','सकारात्मक'),t('Information','जानकारी','माहिती')],
 restore:t('Restore dismissed','छिपी सूचनाएँ वापस लाएँ','लपवलेल्या सूचना परत आणा'),
 dismiss:t('Dismiss','छिपाएँ','लपवा'),why:t('Why this appears','यह क्यों दिखा','हे का दिसते'),
 review:t('Review entries','एंट्री देखें','नोंदी पहा'),
 };
}

type Dates=ReturnType<typeof reportingPeriods>;
export function describe(i:Insight,d:Dates,language:Language){
 const {t,money:m,pct:p,date,stamp,week,prior}=labels(language);
 const [a,b,v]=i.values;
 const weekly=stamp(d.start)+' – '+stamp(d.end);
 const compare=weekly+' · '+prior+' '+stamp(d.previousStart)+' – '+stamp(d.previousEnd);
 const report='/business-health?period=week',ledger='/khata',credit='/udhaar';
 const sales=t('Review daily sales entries.','रोज़ की बिक्री जाँचें।','रोजच्या विक्रीच्या नोंदी तपासा.');
 const expenses=t('Check the recorded expense details.','खर्च का विवरण जाँचें।','खर्चाच्या नोंदी तपासा.');
 const balances=t('Review balances by customer.','ग्राहकों का बकाया जाँचें।','ग्राहकांची शिल्लक तपासा.');
 function card(title:string,action:string,evidence:string,href=report){return {title,action,evidence,href};}
 function change(title:string,action:string,percent:number,amount:number,isCredit=false){
  return card(week+' · '+title+' '+p(v),action,
  [isCredit?weekly:compare,m(a)+' → '+m(b),'Δ '+m(Math.abs(b-a))+' · '+t('Minimum','न्यूनतम','किमान')+' '+p(percent)+' + '+m(amount)].join(' · '),isCredit?credit:report);
 }
 switch(i.rule){
 case 'salesDown':return change(t('Recorded sales fell','दर्ज बिक्री घटी','नोंदलेली विक्री घटली'),sales,i.priority===1?20:10,i.priority===1?50000:20000);
 case 'salesUp':return change(t('Recorded sales rose','दर्ज बिक्री बढ़ी','नोंदलेली विक्री वाढली'),sales,20,50000);
 case 'expenseUp':return change(t('Recorded expenses rose','दर्ज खर्च बढ़ा','नोंदलेला खर्च वाढला'),expenses,i.priority===1?30:15,i.priority===1?50000:20000);
 case 'expenseDown':return change(t('Recorded expenses fell','दर्ज खर्च घटा','नोंदलेला खर्च घटला'),expenses,20,50000);
 case 'creditUp':return change(t('Outstanding credit rose','बकाया बढ़ा','थकबाकी वाढली'),balances,i.priority===1?25:10,i.priority===1?100000:50000,true);
 case 'creditDown':return change(t('Outstanding credit fell','बकाया घटा','थकबाकी घटली'),balances,20,50000,true);
 case 'over':return card(week+' · '+t('Recorded expenses exceed recorded sales','दर्ज खर्च बिक्री से अधिक है','नोंदलेला खर्च विक्रीपेक्षा जास्त आहे'),expenses,weekly+' · '+m(a)+' > '+m(b));
 case 'large':return card(t('Expense above usual range','सामान्य से बड़ा खर्च','नेहमीपेक्षा मोठा खर्च')+' · '+m(a),expenses,date(i.date!)+' · '+t('At least twice the preceding 30-day median and ₹500 higher. Median','पिछले 30 दिनों की मध्यिका से कम से कम दोगुना और ₹500 अधिक। मध्यिका','मागील ३० दिवसांच्या मध्यकाच्या किमान दुप्पट आणि ₹५०० जास्त. मध्यक')+' '+m(b),ledger);
 case 'best':return card(t('Highest recorded sales day','सबसे अधिक दर्ज बिक्री','सर्वाधिक नोंदलेली विक्री')+' · '+date(i.date!)+' · '+m(a),sales,t('Last seven complete days, at least 10% above the next highest day.','पिछले सात पूरे दिनों में दूसरे सबसे बड़े दिन से कम से कम 10% अधिक।','मागील सात पूर्ण दिवसांत दुसऱ्या क्रमांकाच्या दिवसापेक्षा किमान १०% जास्त.'),ledger);
 case 'quiet':return card(t('No sales recorded for three completed days','तीन पूरे दिनों की बिक्री दर्ज नहीं है','तीन पूर्ण दिवसांची विक्री नोंदलेली नाही'),sales,date(i.date!)+' · '+t('Sales were recorded on at least two days in the week before that.','उससे पहले के सात दिनों में कम से कम दो दिन बिक्री दर्ज थी।','त्याआधीच्या सात दिवसांत किमान दोन दिवस विक्री नोंदली होती.'),ledger);
 case 'inactive':return card(t('No repayments recorded in seven completed days','सात पूरे दिनों में वसूली दर्ज नहीं हुई','सात पूर्ण दिवसांत वसुली नोंदलेली नाही'),balances,date(i.date!)+' · '+t('Credit was already outstanding. Current balance','पहले से बकाया था। अभी बाकी','आधीपासून शिल्लक होती. सध्याची शिल्लक')+' '+m(a),credit);
 case 'concentration':return card(p(v)+' · '+t('of outstanding credit belongs to one customer','बकाया एक ग्राहक का है','थकबाकी एका ग्राहकाची आहे'),balances,m(a)+' / '+m(b)+' · ≥ 40%',credit);
 case 'recovery':return card(week+' · '+t('Credit recovered','वसूली हुई','वसुली झाली')+' '+p(v),t('Check the repayment breakdown.','वसूली का विवरण देखें।','वसुलीचा तपशील पहा.'),weekly+' · '+m(a)+' / '+m(b)+' · '+labels(language).recovery,report+'#credit');
 case 'uncertain':return card(t('Credit insights paused','उधार विश्लेषण रुका है','उधारीचे विश्लेषण थांबले आहे'),balances,labels(language).uncertain,credit);
 }
}
export function spoken(cards:ReturnType<typeof describe>[],fallback:string){
 return cards.slice(0,3).map(c=>c.title+'. '+c.action).join(' ')||fallback;
}
