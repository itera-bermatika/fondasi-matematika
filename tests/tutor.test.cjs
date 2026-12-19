const {test}=require('node:test');
const assert=require('node:assert/strict');
const Tutor=require('../dist/tutor.js');
function client(){
 const messages=[];const last={setAttribute(){},append(){}};
 const c=Object.assign(Object.create(Tutor.prototype),{profile:'foundation',workerUrl:'https://tutor.example',chapterTitle:'Bilangan',chapterContext:'Garis bilangan',history:[],isLoading:false,requestSerial:0,timeoutMs:1000,abortController:null,chatContainer:{lastElementChild:last},inputElement:{value:'',focus(){}}});
 c.appendMessage=(role,text)=>messages.push({role,text});c.setLoading=function(v){this.isLoading=v};c.updateHeaderStatus=()=>{};c.saveHistory=()=>{};c.renderWelcomeMessage=()=>{};c.messages=messages;return c;
}
const reply=()=>Response.json({mode:'hint',reply:'Coba bergerak ke kanan.'});
test('history handles malformed data, caps pairs, and preserves intent',()=>{
 assert.deepEqual(Tutor.cleanHistory({bad:1}),[]);
 const pairs=Array.from({length:30},(_,i)=>[{role:'user',parts:[{text:String(i)}],intent:'Cek'},{role:'model',parts:[{text:'Petunjuk'}],mode:'hint'}]).flat();const h=Tutor.cleanHistory(pairs);assert.equal(h.length,8);assert.equal(h[0].parts[0].text,'26');assert.equal(h[0].intent,'Cek');
});
test('math delimiters survive Markdown and HTML is escaped',()=>{
 const html=Tutor.prototype.formatTextWithMathProtection('**Coba** $x < 2$ dan \\(\\frac{1}{2}\\) <img src=x onerror=alert(1)>');
 assert.match(html,/data-tutor-tex/);assert.match(html,/&lt;img/);assert.ok(!html.includes('<img'));assert.ok(!html.includes('@@MATH_TOKEN_'));
});

test('AI code-span mathematics and JSON-damaged intersection reach MathJax without guessing powers',()=>{
 const text='Karena `xy−1` berada di `H` dan `K`, maka `H\bigcapK`. Benar: $xy^{-1}\\in H\\cap K$.';
 const html=Tutor.prototype.formatTextWithMathProtection(text);
 assert.match(html,/data-tutor-tex="H\\bigcap K"/);
 assert.match(html,/data-tutor-tex="xy−1"/);
 assert.match(html,/data-tutor-tex="xy\^\{-1\}\\in H\\cap K"/);
 assert.ok(!html.includes('\u0008'));assert.ok(!html.includes('<code>H'));
 assert.equal(Tutor.normalizeMath('\\\\mathbb{Z}'), '\\mathbb{Z}');
 assert.equal(Tutor.normalizeMath('\frac{1}{2}'), '\\frac{1}{2}');
 assert.match(Tutor.prototype.formatTextWithMathProtection('`fetch()` dan `contoh biasa`'), /<code>fetch\(\)<\/code>/);
 assert.ok(!Tutor.prototype.formatTextWithMathProtection('`<img src=x onerror=alert(1)>`').includes('<img'));
});
test('sends profile and intent, and persists only validated successful exchanges',async t=>{
 const c=client();t.mock.method(globalThis,'fetch',async(_,opts)=>{const b=JSON.parse(opts.body);assert.equal(b.profile,'foundation');assert.match(b.message,/Fokus: Evaluasi/);return reply()});await c.handleSend('2 - (-3)','Evaluasi');assert.equal(c.history.length,2);assert.match(c.history[0].parts[0].text,/Fokus/);assert.equal(c.isLoading,false);
});
test('review without a written step asks for it locally, without API use',()=>{
 const c=client();c.requestReview();assert.equal(c.messages.length,1);assert.match(c.messages[0].text,/belum melihat isian/);assert.equal(c.history.length,0);
});
test('old request completion after reset cannot clear or pollute a new request',async t=>{
 const c=client(),pending=[];t.mock.method(globalThis,'fetch',()=>new Promise(resolve=>pending.push(resolve)));
 const old=c.handleSend('old');c.resetSession();const current=c.handleSend('new'),controller=c.abortController;
 pending[0](reply());await old;assert.equal(c.isLoading,true);assert.equal(c.abortController,controller);assert.equal(c.history.length,0);
 pending[1](reply());await current;assert.equal(c.history[0].parts[0].text,'new');assert.equal(c.isLoading,false);
});
test('browser timeout ends loading and keeps the failed message out of history',async t=>{
 const c=client();c.timeoutMs=5;
 const previous=globalThis.document;globalThis.document={createElement:()=>({addEventListener(){}})};t.after(()=>{if(previous===undefined)delete globalThis.document;else globalThis.document=previous});
 t.mock.method(globalThis,'fetch',(_,opts)=>new Promise((resolve,reject)=>opts.signal.addEventListener('abort',()=>reject(new DOMException('Aborted','AbortError')))));
 await c.handleSend('test');assert.equal(c.isLoading,false);assert.equal(c.history.length,0);assert.match(c.messages.at(-1).text,/batas waktu/);
});

test('switching chapters detaches old handlers and keeps separate session histories',async t=>{
 class Target{constructor(){this.listeners=new Map();this.style={};this.value=''} addEventListener(k,f){if(!this.listeners.has(k))this.listeners.set(k,new Set());this.listeners.get(k).add(f)} removeEventListener(k,f){this.listeners.get(k)?.delete(f)} setAttribute(){} focus(){}}
 const input=new Target(),cancel=new Target(),chat=new Target(),doc=new Target(),store=new Map();
 doc.getElementById=id=>({'chat-input':input,'chat-messages':chat,'tutor-cancel-btn':cancel}[id]||null);doc.querySelector=()=>null;
 const old={document:globalThis.document,window:globalThis.window,sessionStorage:globalThis.sessionStorage};
 Object.assign(globalThis,{document:doc,window:{location:{pathname:'/pengayaan-buku.html'}},sessionStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)}});
 t.after(()=>{for(const k of Object.keys(old)){if(old[k]===undefined)delete globalThis[k];else globalThis[k]=old[k]}});
 class SimpleTutor extends Tutor{renderWelcomeMessage(){} restoreConversation(){} setLoading(v){this.isLoading=v} typesetMath(){}}
 const a=new SimpleTutor({storageId:'pengayaan-buku.html#bab-1'});
 a.history=[{role:'user',parts:[{text:'Pertanyaan A'}]},{role:'model',parts:[{text:'Jawaban A'}]}];a.saveHistory();
 assert.equal(input.listeners.get('keydown').size,1);a.destroy();assert.equal(input.listeners.get('keydown').size,0);assert.equal(cancel.listeners.get('click').size,0);
 const b=new SimpleTutor({storageId:'pengayaan-buku.html#bab-2'});assert.equal(b.history.length,0);assert.equal(input.listeners.get('keydown').size,1);
 let sends=0;b.handleSend=()=>{sends++};for(const fn of input.listeners.get('keydown'))fn({key:'Enter',shiftKey:false,isComposing:false,preventDefault(){}});assert.equal(sends,1);b.destroy();
 const restored=new SimpleTutor({storageId:'pengayaan-buku.html#bab-1'});assert.equal(restored.history[0].parts[0].text,'Pertanyaan A');restored.destroy();
});


test('local exhausted quota and cooldown block sends; Reset conversation preserves allowance and identity',async t=>{
 const c=client();c.clientId='test-id';c.usage={remaining:0,limit:50,resetAt:new Date(Date.now()+3600000).toISOString()};
 t.mock.method(globalThis,'fetch',async()=>{throw Error('must not call')});
 await c.handleSend('test');assert.match(c.messages.at(-1).text,/Jatah/);assert.equal(c.history.length,0);
 const quota=c.usage;c.resetSession();assert.equal(c.usage,quota);assert.equal(c.clientId,'test-id');
 c.usage={remaining:49,limit:50,resetAt:new Date(Date.now()+3600000).toISOString(),cooldownUntil:Date.now()+10000};await c.handleSend('test');assert.match(c.messages.at(-1).text,/Tunggu/);
});
test('one persistent browser identity is shared across topic instances and quota refresh sends no prompt',async t=>{
 const store=new Map(),oldId=Tutor.clientId,oldStorage=globalThis.localStorage,oldDoc=globalThis.document;
 delete Tutor.clientId;globalThis.localStorage={getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v)};
 const status={textContent:''};globalThis.document={getElementById:id=>id==='tutor-usage'?status:null};
 t.after(()=>{Tutor.clientId=oldId;if(oldStorage===undefined)delete globalThis.localStorage;else globalThis.localStorage=oldStorage;if(oldDoc===undefined)delete globalThis.document;else globalThis.document=oldDoc;});
 const first=Tutor.getClientId();delete Tutor.clientId;assert.equal(Tutor.getClientId(),first);
 const c=client();c.clientId=first;c.usageReadSerial=0;
 t.mock.method(globalThis,'fetch',async(_,opts)=>{const body=JSON.parse(opts.body);assert.equal(body.action,'usage');assert.equal(body.clientId,first);assert.equal(body.message,undefined);return Response.json({usage:{limit:50,remaining:43,used:7,resetAt:new Date(Date.now()+3600000).toISOString(),cooldownSeconds:0}});});
 await c.refreshUsage();assert.equal(c.usage.remaining,43);assert.match(status.textContent,/43\/50/);assert.equal(c.history.length,0);
});
