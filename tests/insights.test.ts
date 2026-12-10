import {test} from 'node:test';
import assert from 'node:assert/strict';
import {insights,rank,type Rule} from '../lib/insights';
import {describe,insightCopy,spoken} from '../lib/i18n/insights';
import {parseCommand} from '../lib/parser/parseCommand';
import {ConversationMachine} from '../lib/voice/conversation';
import type {Transaction} from '../lib/types';

const now=new Date(2026,0,8,12); // Thursday
function tx(type:Transaction['type'],amount:number,offset=0,partyName='Sample',hour=10):Transaction{
 const date=new Date(2026,0,8-offset,hour);
 return {type,amount,id:[type,amount,offset,partyName,hour].join('-'),description:'',date:date.toISOString(),createdAt:+date,partyName};
}
const find=(rule:Rule,...rows:Transaction[])=>insights(rows,now).items.find(i=>i.rule===rule);
for(const [rule,type,prior,current,priority] of [
 ['salesDown','sale',2500,2000,1],['salesDown','sale',2000,1800,2],
 ['salesDown','sale',2000,1800.01,undefined],['salesDown','sale',1000,800.01,undefined],
 ['salesDown','sale',2500,2000.01,2],['salesUp','sale',2500,3000,3],
 ['salesUp','sale',2000,2499.99,undefined],['expenseUp','expense',2000,2600,1],
 ['expenseUp','expense',1000,1500,1],['expenseUp','expense',2000,2300,2],
 ['expenseUp','expense',1000,1200,2],['expenseUp','expense',2000,2299.99,undefined],
 ['expenseDown','expense',2500,2000,3],['expenseDown','expense',2500,2000.01,undefined],
] as const)test(rule+' '+prior+' → '+current,()=>{
 const result=insights([tx(type,prior,7),tx(type,current)],now).items.filter(i=>i.rule===rule);
 assert.equal(result.length,priority?1:0);
 assert.equal(result[0]?.priority,priority);
});
test('empty, future-only, short, missing category comparison and stable history differ',()=>{
 assert.equal(insights([],now).status,'empty');
 assert.equal(insights([tx('sale',100,0,'A',13)],now).status,'empty');
 assert.equal(insights([tx('sale',100)],now).status,'short');
 const sparse=insights([tx('receipt',500,7),tx('sale',5000),tx('sale',300,7,'A',13)],now);
 assert.equal(sparse.status,'missing');
 assert.equal(sparse.items.length,0);
 assert.equal(insights([tx('sale',100),tx('sale',100,7)],now).status,'clear');
 assert.ok(!find('salesUp',tx('sale',0,7),tx('sale',5000)));
});
test('completed days require prior activity and a distinct, material peak',()=>{
 const history=[tx('sale',200,4),tx('sale',300,6)];
 assert.ok(find('quiet',...history));
 assert.ok(!find('quiet',history[0]));
 assert.ok(!find('quiet',...history,tx('sale',1,3)));
 assert.ok(find('best',...history,tx('sale',500,1)));
 assert.ok(!find('best',...history,tx('sale',500,1),tx('sale',500,2)));
});
test('rolling median excludes the candidate, equal and later times, and records over 30 days old',()=>{
 const samples=[100,200,500,600,900].map((n,i)=>tx('expense',n,i+2));
 const candidate=tx('expense',1000,1);
 assert.equal(find('large',candidate,...samples,tx('expense',4000))?.date?.getDate(),8);
 assert.deepEqual(find('large',...samples,candidate,tx('expense',999))?.values,[100000,50000]);
 assert.ok(!find('large',...samples.slice(1),candidate,tx('expense',2000,1),tx('expense',1,32)));
 assert.ok(!find('large',...samples,tx('expense',999.99,1)));
 assert.ok(!find('large',...samples,tx('expense',700,8),candidate));
});
test('expenses exceeding sales require evidence of both',()=>{
 assert.ok(find('over',tx('sale',99.99),tx('expense',100)));
 assert.ok(!find('over',tx('expense',100)));
});
const given=(n:number,days=10,name='A')=>tx('udhaar_given',n,days,name);
const paid=(n:number,name='A')=>tx('udhaar_repaid',n,0,name);
test('signed movements require a nonzero opening and both materiality gates',()=>{
 assert.equal(find('creditUp',given(4000),given(1000,0))?.priority,1);
 assert.equal(find('creditUp',given(5000),given(500,0))?.priority,2);
 assert.ok(!find('creditUp',given(5000),given(499.99,0)));
 assert.ok(!find('creditUp',given(8000,0)));
 assert.equal(find('creditDown',given(2500),paid(500))?.priority,3);
 assert.ok(!find('recovery',given(2500),paid(500)));
 assert.ok(find('recovery',given(2000),paid(600)));
 assert.ok(!find('recovery',given(1000),paid(499.99)));
});
test('concentration requires three named parties and ₹2000; no identities in evidence',()=>{
 const rows=[given(800),given(600,10,'B'),given(600,10,'Fictional')];
 assert.deepEqual(find('concentration',...rows)?.values,[80000,200000,40]);
 assert.ok(!JSON.stringify(insights(rows,now)).includes('Fictional'));
 assert.ok(!find('concentration',given(1400),rows[1]));
 assert.ok(!find('concentration',...rows,paid(0.01)));
 assert.ok(!find('concentration',...rows,given(1,0,'B')));
});
test('inactivity requires opening exposure before seven whole days, resolved by repayment',()=>{
 assert.ok(find('inactive',given(900,8)));
 assert.ok(!find('inactive',given(900,7)));
 assert.ok(!find('inactive',given(900),paid(1)));
 assert.ok(!find('inactive',given(900),tx('udhaar_repaid',100,6,'A')));
});
test('unnamed or unmatched balances suppress every dependent credit insight',()=>{
 for(const uncertain of [paid(100,'Unknown'),given(10,0,'')]){
  const report=insights([given(2000),given(1200,0,'B'),given(1000,0,'C'),uncertain],now);
  assert.deepEqual(report.items.map(i=>i.rule),['uncertain']);
 }
});
test('stable rank, normalized exceedance, deduplication, read-only and resolved alerts',()=>{
 const rows=[tx('expense',2000),tx('expense',1000,7),tx('sale',2500,7),tx('sale',2000)];
 const before=structuredClone(rows);
 const {items}=insights(rows,now);
 assert.equal(items[0].rule,'expenseUp');
 assert.deepEqual(rank([...items,...items].reverse()),items);
 assert.deepEqual(insights([...rows].reverse(),now).items,items);
 assert.deepEqual(rows,before);
 assert.ok(!find('salesDown',...rows,tx('sale',500)));
});
test('three languages, no more than three spoken items, distinct storage error and empty ledger',()=>{
 const r=insights([tx('sale',2000,7),tx('sale',500)],now);
 for(const lang of ['hi','en','mr'] as const){
  const c=insightCopy(lang),card=describe(r.items[0],r.dates,lang);
  assert.ok(card.title.includes(c.pct(75)));
  assert.notEqual(c.states.error,c.states.empty);
  assert.ok(!spoken([card,card,card,{...card,title:'fourth'}],'').includes('fourth'));
  assert.equal(spoken([],c.states.error),c.states.error);
 }
});
const questions=['What needs my attention today?','Show my business alerts.','Give me business insights.',
 'आज मुझे किस बात पर ध्यान देना चाहिए?','मेरे कारोबार की जरूरी जानकारी बताओ।','Munim, aaj koi business alert hai kya?',
 'आज मला कशाकडे लक्ष द्यायला हवे?','माझ्या व्यवसायातील महत्त्वाच्या सूचना सांगा.'];
test('insight intent preserves voice and typed drafts including pending names and confirmations',async()=>{
 for(const q of questions){
  assert.equal(parseCommand(q).query?.type,'business_insights',q);
  for(const input of ['handleTextInput','handleTranscript'] as const){
   for(const draft of ['','Aaj paanch hazaar udhaar diye','Aaj 500 rupaye ki bikri hui','aaj bikri hui']){
    const calls:string[]=[];
    const machine=new ConversationMachine({
     onSpeak(_,done){done();},async onSave(){calls.push('write');return 'unexpected';},
     async onQuery(value){calls.push(value.type);return {text:'summary',speech:'summary'};}
    });
    if(draft)machine.handleTranscript(draft);
    const before=structuredClone(machine.getPending());
    if(draft)assert.ok(before);
    machine[input](q);
    await Promise.resolve();
    assert.deepEqual(calls,['business_insights']);
    assert.deepEqual(machine.getPending(),before);
   }
  }
 }
 assert.equal(parseCommand('Monthly summary').query?.insight?.topic,'summary');
 assert.equal(parseCommand('Show my business health report').query?.type,'business_health');
});
