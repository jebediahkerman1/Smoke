/* SMOKE AI v4 — tiny train-from-scratch CPU language model.
   A small causal neural next-word predictor. No pretrained weights, APIs, or server. */
(() => {
'use strict';
const DB='smoke-ai-local',STORE='brains',KEY='personal-brain-v4',H=24,WINDOW=2,MAX_VOCAB=500,MAX_TOKENS=2500;
const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").replace(/[–—]/g,'-').replace(/[^A-Za-z .,?!'\-:\n]/g,' ').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').trim();
const tokenize=s=>clean(s).toLowerCase().match(/[a-z]+|[.!?]/g)||[];
function open(){return new Promise((ok,no)=>{let q=indexedDB.open(DB,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE)};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})}
async function load(){let d=await open();return new Promise((ok,no)=>{let q=d.transaction(STORE).objectStore(STORE).get(KEY);q.onsuccess=()=>ok(q.result||fresh());q.onerror=()=>no(q.error)})}
async function save(b){let d=await open();return new Promise((ok,no)=>{let t=d.transaction(STORE,'readwrite');t.objectStore(STORE).put(b,KEY);t.oncomplete=()=>ok();t.onerror=()=>no(t.error)})}
async function reset(){let d=await open();return new Promise((ok,no)=>{let t=d.transaction(STORE,'readwrite');t.objectStore(STORE).delete(KEY);t.oncomplete=ok;t.onerror=()=>no(t.error)})}
function fresh(){return {version:4,vocab:[],emb:[],out:[],bias:[],counts:[],trainedTokens:0,steps:0,loss:0,corpusCount:0,history:[]}}
function rand(){return (Math.random()-.5)*.16}
function addWords(b,words){let added=0;for(const w of words){if(b.vocab.includes(w)||b.vocab.length>=MAX_VOCAB)continue;const n=b.vocab.length;b.vocab.push(w);b.emb.push(Array.from({length:H},rand));b.out.push(Array.from({length:H},rand));b.bias.push(0);b.counts.push(0);added++}return added}
const softmax=a=>{let m=Math.max(...a),e=a.map(x=>Math.exp(Math.max(-30,x-m))),z=e.reduce((x,y)=>x+y,0)||1;return e.map(x=>x/z)};
function train(b,text,epochs=4,rate=.045){let toks=tokenize(text).slice(0,MAX_TOKENS);if(toks.length<3)throw Error('Add at least three words so I can learn word patterns.');let added=addWords(b,toks);if(!Array.isArray(b.counts))b.counts=b.vocab.map(()=>1);while(b.counts.length<b.vocab.length)b.counts.push(0);let ids=toks.map(w=>b.vocab.indexOf(w)).filter(id=>id>=0),totalLoss=0,steps=0;for(let id of ids)b.counts[id]=(b.counts[id]||0)+1;
for(let ep=0;ep<epochs;ep++){for(let i=0;i<ids.length;i++){let target=ids[i],ctx=[];for(let j=Math.max(0,i-WINDOW);j<i;j++)ctx.push(ids[j]);if(!ctx.length)continue;
let h=Array(H).fill(0);for(let id of ctx)for(let k=0;k<H;k++)h[k]+=b.emb[id][k]/ctx.length;
let logits=b.out.map((row,v)=>row.reduce((s,w,k)=>s+w*h[k],b.bias[v]));let p=softmax(logits),pt=Math.max(1e-9,p[target]);totalLoss-=Math.log(pt);
let grad=p.slice();grad[target]-=1;let gh=Array(H).fill(0);
for(let v=0;v<b.vocab.length;v++){let g=grad[v];b.bias[v]-=rate*g;for(let k=0;k<H;k++){gh[k]+=g*b.out[v][k];b.out[v][k]-=rate*g*h[k]}}
for(let id of ctx)for(let k=0;k<H;k++)b.emb[id][k]-=rate*gh[k]/ctx.length;
steps++;
}}
b.trainedTokens+=toks.length;b.steps+=steps;b.loss=totalLoss/Math.max(1,steps);b.corpusCount++;b.history.unshift({date:Date.now(),tokens:toks.length,epochs,loss:b.loss});b.history=b.history.slice(0,20);
return {tokens:toks.length,unique:b.vocab.length,added,steps,loss:b.loss};}
function predict(b,context){let ids=tokenize(context).slice(-WINDOW).map(w=>b.vocab.indexOf(w)).filter(i=>i>=0);if(!ids.length||!b.vocab.length)return null;let h=Array(H).fill(0);for(let id of ids)for(let k=0;k<H;k++)h[k]+=b.emb[id][k]/ids.length;let p=softmax(b.out.map((row,v)=>row.reduce((s,w,k)=>s+w*h[k],b.bias[v])));return p.map((prob,id)=>({word:b.vocab[id],prob,id})).sort((a,c)=>c.prob-a.prob)}
function generate(b,prompt,max=36){
let promptWords=tokenize(prompt);if(!promptWords.length)throw Error('Type a prompt using Latin letters.');
if(!b.vocab.length)return {text:'I have no learned vocabulary to generate from yet.',trace:[],known:false,promptTokens:promptWords.length};
let known=promptWords.some(w=>b.vocab.includes(w)),words=promptWords.slice(),generated=[],trace=[];
if(!known){let candidates=b.vocab.map((word,id)=>({word,id,count:(b.counts&&b.counts[id])||1})).filter(x=>/^[a-z]+$/.test(x.word)).sort((a,c)=>c.count-a.count);let seed=candidates[Math.floor(Math.random()*Math.min(8,candidates.length))]||candidates[0];if(seed){words.push(seed.word);generated.push(seed.word);trace.push({context:'(unmatched prompt; vocabulary seed)',top:candidates.slice(0,3).map(x=>({word:x.word,prob:x.count/(candidates.reduce((s,y)=>s+y.count,0)||1)})),chosen:seed.word,confidence:0});}}
for(let n=0;n<max;n++){
let ranked=predict(b,words.join(' '));
if(!ranked){let fallback=b.vocab.filter(w=>/^[a-z]+$/.test(w));if(!fallback.length)break;let w=fallback[Math.floor(Math.random()*fallback.length)];generated.push(w);words.push(w);continue}
let recent=words.slice(-4),adjusted=ranked.map(x=>({...x,score:x.prob*(recent.includes(x.word)?0.06:1)}));
if(generated.length<5)adjusted=adjusted.filter(x=>!['.','?','!'].includes(x.word));
if(!adjusted.length)adjusted=ranked.filter(x=>/^[a-z]+$/.test(x.word));
adjusted.sort((a,c)=>c.score-a.score);
let pool=adjusted.slice(0,Math.min(8,adjusted.length)),sum=pool.reduce((s,x)=>s+x.score,0),r=Math.random()*(sum||1),chosen=pool[pool.length-1];
for(let x of pool){r-=x.score;if(r<=0){chosen=x;break}}
trace.push({context:words.slice(-WINDOW).join(' '),top:ranked.slice(0,3),chosen:chosen.word,confidence:chosen.prob});
if(['.','?','!'].includes(chosen.word)){if(generated.length>=5){generated.push(chosen.word);break}continue}
generated.push(chosen.word);words.push(chosen.word);
}
let text=generated.join(' ').replace(/\\s+([.!?])/g,'$1');
if(!text)text='I cannot form a sentence from these learned word patterns yet.';
return {text,trace,known,promptTokens:promptWords.length}
};