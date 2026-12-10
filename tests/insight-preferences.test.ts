import {test} from 'node:test';
import assert from 'node:assert/strict';
import {active,dismissal,readMarks,writeMarks,preferenceKey} from '../lib/insight-preferences';
import type {Insight} from '../lib/insights';

const item:Insight={priority:2,rule:'salesDown',score:1.1,values:[123456,99999],period:'2026-01-05'};
test('reactivation on priority, period and severity band, no resurfacing for small changes',()=>{
 const marks=[dismissal(item)];
 assert.ok(!active(item,marks));
 assert.ok(!active({...item,score:1.99},marks));
 assert.ok(active({...item,score:2},marks));
 assert.ok(active({...item,priority:1},marks));
 assert.ok(active({...item,period:'2026-01-12'},marks));
 assert.ok(active(item,[]));
});
test('minimal persistent marks, invalid and old values, session fallback and restore',()=>{
 let raw='';
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
 getItem:()=>raw,setItem:(key:string,value:string)=>{assert.equal(key,preferenceKey);raw=value;}
 }});
 try{
 const marks=[dismissal(item)];
 writeMarks(marks);
 assert.deepEqual(readMarks(),marks);
 assert.ok(!raw.includes('123456'));
 assert.deepEqual(Object.keys(JSON.parse(raw)[0]).sort(),['at','band','period','priority','rule']);
 for(raw of ['bad','{}','[null]',JSON.stringify([dismissal(item,1)]),'[{"rule":"invalid"}]'])assert.deepEqual(readMarks(),[]);
 }finally{Reflect.deleteProperty(globalThis,'localStorage');}
 writeMarks([dismissal(item)]);
 assert.equal(readMarks().length,1);
 writeMarks([]);
 assert.equal(readMarks().length,0);
});
