import {test} from 'node:test';
import assert from 'node:assert/strict';
import {memoryDb} from './helpers/tutor-db.mjs';
import {claimQuota,readQuota,refundQuota,quotaDay,browserKey,handleRequest} from '../workers/tutor-worker.mjs';
const day=Date.parse('2026-12-14T01:00:00Z');
const request=(clientId,body={})=>new Request('https://tutor.example',{method:'POST',headers:{Origin:'https://itera-bermatika.github.io','Content-Type':'application/json'},body:JSON.stringify({clientId,message:'test',...body})});
const answer=()=>Response.json({candidates:[{finishReason:'STOP',content:{parts:[{text:JSON.stringify({mode:'hint',reply:'Coba contoh sederhana.'})}]}}]});
test('50 shared claims across chapters, 51st denied, other browser independent and midnight WIB resets',async()=>{
 const db=memoryDb(),key=await browserKey(crypto.randomUUID());
 for(let i=0;i<50;i++)assert((await claimQuota(db,key,50,day+i*15001)).accepted);
 const full=await claimQuota(db,key,50,day+50*15001);assert(!full.accepted);assert.equal(full.usage.remaining,0);
 assert((await claimQuota(db,'different-browser',50,day)).accepted);
 const next=Date.parse('2026-12-14T17:00:00Z');assert.equal(quotaDay(next-1).day,'2026-12-14');assert.equal(quotaDay(next).day,'2026-12-15');assert((await claimQuota(db,key,50,next)).accepted);
});
test('parallel tabs cannot race counters; 15-second cooldown survives reload and refunds only failed claim',async()=>{
 const db=memoryDb();const claims=await Promise.all(Array.from({length:12},()=>claimQuota(db,'one',50,day)));
 assert.equal(claims.filter(c=>c.accepted).length,1);assert.equal((await readQuota(db,'one',50,day)).used,1);
 await refundQuota(db,'one',quotaDay(day).day);assert.equal((await readQuota(db,'one',50,day)).used,0);assert(!(await claimQuota(db,'one',50,day+1000)).accepted);
 assert((await claimQuota(db,'one',50,day+15000)).accepted);
});
test('quota status calls no Gemini; invalid client, missing storage and exhausted quota fail before upstream',async()=>{
 const db=memoryDb(),env={GEMINI_API_KEY:'test',TUTOR_USAGE:db},id=crypto.randomUUID();let calls=0;
 const upstream=async()=>{calls++;return answer()};
 const status=await handleRequest(request(id,{action:'usage',message:undefined}),env,upstream);assert.equal(status.status,200);assert.equal((await status.json()).usage.remaining,50);assert.equal(calls,0);
 assert.equal((await handleRequest(request('invalid'),env,upstream)).status,400);
 assert.equal((await handleRequest(request(id),{GEMINI_API_KEY:'test'},upstream)).status,503);
 const key=await browserKey(id);db.sqlite.prepare('INSERT INTO tutor_usage(day,client_hash,used,last_sent) VALUES(?,?,50,0)').run(quotaDay().day,key);
 const denied=await handleRequest(request(id),env,upstream);assert.equal(denied.status,429);assert.equal((await denied.json()).code,'DAILY_LIMIT');assert.equal(calls,0);
});
test('valid answer costs one allowance even through model fallback; failed provider response refunds',async()=>{
 const db=memoryDb(),env={GEMINI_API_KEY:'test',TUTOR_USAGE:db},id=crypto.randomUUID();let calls=0;
 const response=await handleRequest(request(id,{profile:'group'}),env,async()=>{calls++;return calls===1?Response.json({error:{}},{status:429}):answer()});
 assert.equal(response.status,200);assert.equal((await response.json()).usage.used,1);assert.equal(calls,2);
 const failedId=crypto.randomUUID();const failed=await handleRequest(request(failedId),env,async()=>Response.json({error:{}},{status:429}));assert.equal(failed.status,429);assert.equal((await failed.json()).usage.used,0);
});
test('storage retains only anonymous digest and counters, expires old counters',async()=>{
 const db=memoryDb(),id=crypto.randomUUID(),hash=await browserKey(id);assert.equal(hash.length,64);assert(!hash.includes(id));
 await claimQuota(db,hash,50,day-9*86400000);await claimQuota(db,hash,50,day);
 assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM tutor_usage').get().n,1);
 assert.deepEqual(db.sqlite.prepare('PRAGMA table_info(tutor_usage)').all().map(c=>c.name),['day','client_hash','used','last_sent']);
});
