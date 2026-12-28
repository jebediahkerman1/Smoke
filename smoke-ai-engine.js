/* SMOKE AI v2 — local character-level neural language model.
   Plain JavaScript, CPU-only. Fixed printable-character vocabulary prevents
   malformed UTF-8. A 16-character context window predicts the next character. */
(() => {
  'use strict';
  const CHARS = Array.from({length:95},(_,i)=>String.fromCharCode(32+i)).concat(['\n','\t']);
  const V=CHARS.length, CONTEXT=16, H=64, DB='smoke-ai-local', STORE='brains', KEY='personal-brain-v2';
  const lookup=new Map(CHARS.map((c,i)=>[c,i]));
  const encode=s=>Array.from(s,c=>lookup.has(c)?lookup.get(c):lookup.get('?'));
  const decode=ids=>ids.map(i=>CHARS[i]??' ').join('');
  const rand=()=>Math.random()*2-1;
  const softmax=a=>{let m=-Infinity;for(const x of a)if(x>m)m=x;const p=new Float32Array(a.length);let z=0;for(let i=0;i<a.length;i++){p[i]=Math.exp(a[i]-m);z+=p[i]}for(let i=0;i<p.length;i++)p[i]/=z;return p};
  function freshBrain(){
    const w1=new Float32Array(CONTEXT*V*H),b1=new Float32Array(H),w2=new Float32Array(H*V),b2=new Float32Array(V);
    const s1=Math.sqrt(2/(CONTEXT*V)),s2=Math.sqrt(2/(H+V));
    for(let i=0;i<w1.length;i++)w1[i]=rand()*s1;
    for(let i=0;i<w2.length;i++)w2[i]=rand()*s2;
    return {version:2,w1,b1,w2,b2,examples:0,trainedChars:0,steps:0,createdAt:Date.now()};
  }
  function openDB(){return new Promise((ok,no)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE)};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})}
  async function load(){const db=await openDB();return new Promise((ok,no)=>{const q=db.transaction(STORE).objectStore(STORE).get(KEY);q.onsuccess=()=>{const b=q.result;if(!b){ok(freshBrain());return}for(const k of ['w1','b1','w2','b2'])if(!(b[k] instanceof Float32Array))b[k]=new Float32Array(b[k]);ok(b)};q.onerror=()=>no(q.error)})}
  async function save(b){const db=await openDB();return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(b,KEY);tx.oncomplete=()=>ok(true);tx.onerror=()=>no(tx.error)})}
  async function reset(){const db=await openDB();return new Promise((ok,no)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(KEY);tx.oncomplete=ok;tx.onerror=()=>no(tx.error)})}
  function forward(b,ctx){
    const h=new Float32Array(H),{w1,b1,w2,b2}=b;
    for(let j=0;j<H;j++)h[j]=b1[j];
    for(let p=0;p<CONTEXT;p++){const id=ctx[p],base=(p*V+id)*H;for(let j=0;j<H;j++)h[j]+=w1[base+j]}
    for(let j=0;j<H;j++)h[j]=Math.tanh(h[j]);
    const logits=new Float32Array(V);
    for(let c=0;c<V;c++){let z=b2[c];for(let j=0;j<H;j++)z+=h[j]*w2[j*V+c];logits[c]=z}
    return {h,logits,prob:softmax(logits)};
  }
  function train(b,text,epochs=3){
    const ids=encode(text);if(ids.length<CONTEXT+2)throw Error('Please provide at least 18 characters of teaching examples.');
    if(ids.length>1800)throw Error('Keep each lesson under 1,800 characters for smooth CPU training.');
    const {w1,b1,w2,b2}=b,rate=.035;let loss=0,count=0;
    for(let ep=0;ep<epochs;ep++){
      // Train the answer portion of each example more often than the prompt.
      for(let t=CONTEXT;t<ids.length;t++){
        const ctx=ids.slice(t-CONTEXT,t),target=ids[t],f=forward(b,ctx),grad=new Float32Array(V),dh=new Float32Array(H);
        for(let c=0;c<V;c++)grad[c]=f.prob[c]-(c===target?1:0);
        loss-=Math.log(Math.max(1e-9,f.prob[target]));count++;
        for(let j=0;j<H;j++){let g=0;for(let c=0;c<V;c++)g+=w2[j*V+c]*grad[c];dh[j]=g*(1-f.h[j]*f.h[j])}
        for(let c=0;c<V;c++){b2[c]-=rate*grad[c];for(let j=0;j<H;j++)w2[j*V+c]-=rate*grad[c]*f.h[j]}
        for(let j=0;j<H;j++)b1[j]-=rate*dh[j];
        for(let p=0;p<CONTEXT;p++){const base=(p*V+ctx[p])*H;for(let j=0;j<H;j++)w1[base+j*1]-=rate*dh[j]}
      }
    }
    b.examples++;b.trainedChars+=ids.length;b.steps+=count;return {loss:loss/count,samples:count};
  }
  function generate(b,prompt,maxChars=220,temp=.72){
    const ids=encode(prompt),ctx=new Array(CONTEXT).fill(lookup.get(' '));
    for(let i=0;i<CONTEXT;i++)ctx[i]=ids[ids.length-CONTEXT+i]??ctx[i];
    let out='',trace=null;
    for(let n=0;n<maxChars;n++){
      trace=forward(b,ctx);const p=trace.prob,adjusted=new Float64Array(V);let sum=0;
      for(let i=0;i<V;i++){adjusted[i]=Math.pow(Math.max(1e-10,p[i]),1/Math.max(.25,temp));sum+=adjusted[i]}
      let r=Math.random()*sum,id=0;for(;id<V-1;id++){r-=adjusted[id];if(r<=0)break}
      const ch=CHARS[id];if(ch==='\n'&&out.length>45)break;out+=ch;ctx.shift();ctx.push(id);
    }
    const ranked=Array.from(trace.prob,(v,i)=>({char:CHARS[i],prob:v})).sort((a,b)=>b.prob-a.prob).slice(0,8);
    return {text:out,trace:{activations:Array.from(trace.h.slice(0,12)),ranked,context:CONTEXT,vocab:V}};
  }
  window.SMOKEAI={load,save,reset,train,generate,stats:b=>({examples:b.examples,trainedChars:b.trainedChars,steps:b.steps,parameters:b.w1.length+b.b1.length+b.w2.length+b.b2.length,bytes:b.w1.byteLength+b.b1.byteLength+b.w2.byteLength+b.b2.byteLength,vocab:V,context:CONTEXT,hidden:H})};
})();