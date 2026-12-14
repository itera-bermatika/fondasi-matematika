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
