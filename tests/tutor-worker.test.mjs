import {test} from 'node:test';
import {memoryDb} from './helpers/tutor-db.mjs';
import assert from 'node:assert/strict';
import worker,{handleRequest,cleanHistory,parseReply,PROFILES,rateLimitReply} from '../workers/tutor-worker.mjs';
const origin='https://itera-bermatika.github.io';
const env={GEMINI_API_KEY:'test-only-key',TUTOR_USAGE:memoryDb()};
const req=body=>new Request('https://tutor.example/',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify({clientId:crypto.randomUUID(),...body})});
const candidate=(reply={mode:'hint',reply:'Contoh sederhana: \\(2+3=5\\).'},finishReason='STOP')=>({candidates:[{finishReason,content:{parts:[{text:JSON.stringify(reply)}]}}]});
const pair=i=>[{role:'user',parts:[{text:'Soal '+i}]},{role:'model',parts:[{text:'Petunjuk '+i}]}];
test('foundation profile helps before demanding formal proof and group has a separate conceptual profile',()=>{
 assert.deepEqual(Object.keys(PROFILES),['foundation','group','ring']); assert.match(PROFILES.foundation,/contoh terselesaikan/);assert.match(PROFILES.foundation,/belum melihat|tidak dikirim/);
});
test('bounded history preserves complete pairs and rejects malformed or oversized turns',()=>{
 const h=cleanHistory([null,{role:'model',parts:[{text:'orphan'}]},...Array.from({length:20},(_,i)=>pair(i)).flat()]);
 assert.equal(h.length,8);assert.equal(h[0].parts[0].text,'Soal 16');
 assert.deepEqual(cleanHistory([...pair(1),{role:'user',parts:[{text:'x'.repeat(2001)}]},{role:'model',parts:[{text:'ok'}]}]),pair(1));
});
test('request uses MINIMAL, bounded context, structured JSON, and secret header instead of URL',async()=>{
 let calls=0;
 const r=await handleRequest(req({message:'Mengapa -5 lebih kecil?',chapterTitle:'Bilangan dan Garis Bilangan',history:pair(1)}),env,async(url,opts)=>{
  calls++;assert.ok(url.includes('gemini-3.5-flash-lite:'));assert.ok(!url.includes('test-only-key'));assert.equal(opts.headers['x-goog-api-key'],'test-only-key');
  const b=JSON.parse(opts.body);assert.deepEqual(b.generationConfig.thinkingConfig,{thinkingLevel:'MINIMAL'});assert.equal(b.contents.length,3);assert.equal(b.generationConfig.maxOutputTokens,2048);assert.match(b.systemInstruction.parts[0].text,/mahasiswa yang dasar/);
  return Response.json(candidate());
 });
 assert.equal(calls,1);assert.equal(r.status,200);assert.ok(r.headers.get('Server-Timing'));assert.equal(r.headers.get('Cache-Control'),'no-store');assert.equal((await r.json()).mode,'hint');
});
test('preflight caches CORS without calling Gemini',async()=>{
 const r=await handleRequest(new Request('https://tutor.example/',{method:'OPTIONS',headers:{Origin:origin}}),env,()=>{throw Error('unexpected')});
 assert.equal(r.status,204);assert.equal(r.headers.get('Access-Control-Max-Age'),'86400');
});
test('bad input, profile and disallowed origins never reach Gemini',async()=>{
 for(const [body,status] of [[{},400],[{message:34},400],[{message:'a'.repeat(2001)},400],[{message:'hi',profile:'algebra'},400]]){
  const r=await handleRequest(req(body),env,()=>{throw Error('unexpected')});assert.equal(r.status,status);
 }
 const r=await handleRequest(new Request('https://tutor.example/',{method:'POST',headers:{Origin:'https://elsewhere.example'}}),env);assert.equal(r.status,403);
});
test('truncated, empty, invalid mode and broken JSON are never recovered as mathematics',async()=>{
 for(const data of [candidate(undefined,'MAX_TOKENS'),candidate({mode:'other',reply:'ok'}),candidate({mode:'hint',reply:''}),{candidates:[{finishReason:'STOP',content:{parts:[{text:'{"mode":"hint","reply":"partial'}]}}]}]){
  assert.throws(()=>parseReply(data));const r=await handleRequest(req({message:'test'}),env,async()=>Response.json(data));assert.equal(r.status,502);assert.equal((await r.json()).code,'INCOMPLETE');
 }
});
test('upstream failure is redacted and rate limits retained',async()=>{
 const r=await handleRequest(req({message:'test'}),env,async()=>Response.json({error:{message:'private provider diagnostic'}},{status:429}));assert.equal(r.status,429);assert.ok(!(await r.text()).includes('private provider'));
});
test('Worker deadline aborts the provider request',async()=>{
 const r=await handleRequest(req({message:'test'}),env,(_,opts)=>new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')))),5);
 assert.equal(r.status,504);assert.equal((await r.json()).code,'TIMEOUT');
});
test('Cloudflare entrypoint accepts execution context as its third argument',async()=>{
 const r=await worker.fetch(new Request('https://tutor.example/',{method:'OPTIONS',headers:{Origin:origin}}),env,{});assert.equal(r.status,204);
});

test('roots use stronger reasoning and distinguish principal root from distance',async()=>{
 const r=await handleRequest(req({message:'Akar x kuadrat?',chapterTitle:'Pangkat dan Akar'}),env,async(url,opts)=>{
  assert.ok(url.includes('gemini-3.5-flash:'));const b=JSON.parse(opts.body);assert.equal(b.generationConfig.thinkingConfig.thinkingLevel,'LOW');assert.match(b.systemInstruction.parts[0].text,/BUKAN jarak A/);return Response.json(candidate());
 });assert.equal(r.status,200);
});

test('diagnostic header reports the provider model version when an alias changes',async()=>{
 const data=candidate();data.modelVersion='gemini-3.6-flash';
 const r=await handleRequest(req({message:'test',chapterTitle:'Pangkat dan Akar'}),env,async()=>Response.json(data));
 assert.equal(r.headers.get('X-Tutor-Model'),'gemini-3.6-flash');assert.match(r.headers.get('Access-Control-Expose-Headers'),/X-Tutor-Model/);
});


test('group profile uses conceptual proof guidance and never the foundation prompt',async()=>{
 let payload;
 const r=await handleRequest(req({profile:'group',chapterTitle:'Bab 10: Subgrup Normal dan Grup Kuosien',chapterContext:'Koset dan operasi wakil.',message:'Mengapa harus normal?'}),env,async(url,opts)=>{payload=JSON.parse(opts.body);assert.match(url,/gemini-3.5-flash:/);return Response.json(candidate());});
 assert.equal(r.status,200);
 const prompt=payload.systemInstruction.parts[0].text;
 for(const concept of [/contoh penyangkal/,/kuantor/,/subgrup normal/,/pemahaman konseptual/,/tanpa bantuan baru/])assert.match(prompt,concept);
 assert.doesNotMatch(prompt,/Jangan mengawali dengan aksioma/);
 assert.equal(payload.generationConfig.thinkingConfig.thinkingLevel,'LOW');
});

test('ring profile follows book conventions without importing foundation root guidance',async()=>{
 let payload;
 const r=await handleRequest(req({profile:'ring',chapterTitle:'Ekstensi lapangan: menambahkan akar',message:'Apakah homomorfisme harus mempertahankan satuan?'}),env,async(url,opts)=>{payload=JSON.parse(opts.body);return Response.json(candidate());});
 assert.equal(r.status,200);
 const prompt=payload.systemInstruction.parts[0].text;
 for(const concept of [/Struktur Aljabar II/,/tidak wajib melestarikan satuan/,/ideal dua sisi/,/derajat 4 ke atas/,/dimensi ruang vektor/,/tanpa bantuan baru/])assert.match(prompt,concept);
 assert.doesNotMatch(prompt,/Akar kuadrat utama dari A|D_4 berarti/);
});

test('quota refusal fails over once, preserving group prompt and history within the overall deadline',async()=>{
 const calls=[];
 const r=await handleRequest(req({profile:'group',chapterTitle:'Bab 3: Subgrup',message:'Mengapa harus tak kosong?',history:pair(1)}),env,async(url,opts)=>{
  calls.push({url,opts,payload:JSON.parse(opts.body)});
  return calls.length===1?Response.json({error:{message:'daily quota'}},{status:429}):Response.json({...candidate(),modelVersion:'gemini-3.5-flash-lite'});
 });
 assert.equal(r.status,200);assert.equal(calls.length,2);assert.match(calls[0].url,/gemini-3.5-flash:/);assert.match(calls[1].url,/gemini-3.5-flash-lite:/);
 assert.deepEqual(calls[0].payload,calls[1].payload);assert.ok(calls[0].opts.signal instanceof AbortSignal);assert.ok(calls[1].opts.signal instanceof AbortSignal);assert.match(calls[1].payload.systemInstruction.parts[0].text,/Teori Grup/);
 assert.equal(r.headers.get('X-Tutor-Model'),'gemini-3.5-flash-lite');
});
test('failover is bounded, never retries Lite itself, and respects custom model or explicit disable',async()=>{
 for(const config of [env,{...env,GEMINI_MODEL:'chosen-model'},{...env,GEMINI_FALLBACK_MODEL:'none'}]){
  let calls=0;const r=await handleRequest(req({message:'test'}),config,async()=>{calls++;return Response.json({error:{message:'quota'}},{status:429});});
  assert.equal(r.status,429);assert.equal(calls,config===env?2:1);
 }
 let calls=0;await handleRequest(req({message:'test',chapterTitle:'Bilangan dan Garis Bilangan'}),env,async()=>{calls++;return Response.json({error:{}},{status:429});});assert.equal(calls,1);
});
test('syntax errors, malformed answers and success never cause model failover',async()=>{
 for(const [status,data] of [[400,{error:{message:'bad input'}}],[200,candidate()],[200,candidate(undefined,'MAX_TOKENS')]]){
  let calls=0;await handleRequest(req({message:'test'}),env,async()=>{calls++;return Response.json(data,{status});});assert.equal(calls,1);
 }
});
test('quota guidance distinguishes daily exhaustion and retry delay without exposing provider details',()=>{
 const detail={error:{message:'private project identifier',details:[{'@type':'type.googleapis.com/google.rpc.QuotaFailure',violations:[{quotaId:'GenerateRequestsPerDayPerProjectPerModel-FreeTier'}]},{'@type':'type.googleapis.com/google.rpc.RetryInfo',retryDelay:'42.1s'}]}};
 const daily=rateLimitReply(detail);assert.equal(daily.limitType,'daily');assert.equal(daily.retryAfterSeconds,43);assert.match(daily.error,/Kuota harian/);assert(!JSON.stringify(daily).includes('private'));
 const minute=rateLimitReply({error:{details:[{'@type':'type.googleapis.com/google.rpc.RetryInfo',retryDelay:'6s'}]}});assert.match(minute.error,/6 detik/);assert.equal(minute.limitType,'unspecified');
});

test('stalled primary is aborted early and fallback answers with the same group or ring profile',async()=>{
 for(const profile of ['group','ring']){
  const calls=[];const r=await handleRequest(req({profile,message:'Jelaskan definisi.'}),{...env,GEMINI_PRIMARY_TIMEOUT_MS:5},async(url,opts)=>{
   calls.push({url,opts,payload:JSON.parse(opts.body)});
   if(calls.length===1)return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))));
   return Response.json({...candidate(),modelVersion:'gemini-3.5-flash-lite'});
  },200);
  assert.equal(r.status,200);assert.equal(calls.length,2);assert(calls[0].opts.signal.aborted);assert(!calls[1].opts.signal.aborted);assert.deepEqual(calls[0].payload,calls[1].payload);assert.equal(r.headers.get('X-Tutor-Fallback'),'primary_timeout');assert.equal((await r.json()).usage.used,1);
 }
});
test('temporary service failures use one fallback, while overall deadline still aborts the fallback',async()=>{
 for(const status of [500,502,503,504]){
  let calls=0;const r=await handleRequest(req({message:'test'}),env,async()=>++calls===1?Response.json({error:{}},{status}):Response.json(candidate()));assert.equal(r.status,200);assert.equal(calls,2);
 }
 let calls=0;const r=await handleRequest(req({message:'test'}),{...env,GEMINI_PRIMARY_TIMEOUT_MS:3},async(_,opts)=>{
  calls++;return new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError'))));
 },25);
 assert.equal(r.status,504);assert.equal(calls,2);assert.equal((await r.json()).usage.used,0);
});
