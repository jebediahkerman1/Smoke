/* SMOKE AI — tiny character-level neural language model.
   Original CPU-only JavaScript implementation. No remote model/API.
   Each browser profile owns its own model in IndexedDB. */
(() => {
  'use strict';
  const V = 256, CONTEXT = 4, H = 48, DB = 'smoke-ai-local', STORE = 'brains', KEY = 'personal-brain-v1';
  const rand = () => (Math.random() * 2 - 1);
  const sigmoid = x => 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, x))));
  const softmax = logits => {
    let m = -Infinity; for (const x of logits) if (x > m) m = x;
    const out = new Float32Array(logits.length); let sum = 0;
    for (let i=0;i<logits.length;i++){out[i]=Math.exp(logits[i]-m);sum+=out[i]}
    for(let i=0;i<out.length;i++)out[i]/=sum;
    return out;
  };
  function freshBrain(){
    const w1=new Float32Array(V*CONTEXT*H), b1=new Float32Array(H), w2=new Float32Array(H*V), b2=new Float32Array(V);
    const s1=Math.sqrt(2/(CONTEXT*H)),s2=Math.sqrt(2/(H+V));
    for(let i=0;i<w1.length;i++)w1[i]=rand()*s1;
    for(let i=0;i<w2.length;i++)w2[i]=rand()*s2;
    return {version:1,w1,b1,w2,b2,examples:0,trainedChars:0,steps:0,createdAt:Date.now()};
  }
  function dbOpen(){
    return new Promise((resolve,reject)=>{
      const req=indexedDB.open(DB,1);
      req.onupgradeneeded=()=>{if(!req.result.objectStoreNames.contains(STORE))req.result.createObjectStore(STORE)};
      req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error);
    });
  }
  async function load(){
    const db=await dbOpen();
    return new Promise((resolve,reject)=>{
      const r=db.transaction(STORE,'readonly').objectStore(STORE).get(KEY);
      r.onsuccess=()=>{const x=r.result;resolve(x?hydrate(x):freshBrain())};r.onerror=()=>reject(r.error);
    });
  }
  function hydrate(x){
    for(const k of ['w1','b1','w2','b2']) if(!(x[k] instanceof Float32Array))x[k]=new Float32Array(x[k]||[]);
    return x;
  }
  async function save(brain){
    const db=await dbOpen();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(brain,KEY);
      tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error);
    });
  }
  async function reset(){const db=await dbOpen();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
  function forward(brain, context, trace=false){
    const {w1,b1,w2,b2}=brain, h=new Float32Array(H);
    for(let j=0;j<H;j++)h[j]=b1[j];
    for(let p=0;p<CONTEXT;p++){
      const id=context[p]||0,base=(p*V+id)*H;
      for(let j=0;j<H;j++)h[j]+=w1[base+j];
    }
    for(let j=0;j<H;j++)h[j]=Math.tanh(h[j]);
    const logits=new Float32Array(V);
    for(let c=0;c<V;c++){let z=b2[c],base=c;for(let j=0;j<H;j++)z+=h[j]*w2[j*V+c];logits[c]=z}
    return trace?{h,logits,prob:softmax(logits)}:softmax(logits);
  }
  function train(brain,text,epochs=2,progress=()=>{}){
    const data=Array.from(new TextEncoder().encode(text));
    if(data.length<3)throw new Error('Add at least 3 characters of teaching text.');
    if(data.length>2500)throw new Error('Teaching text is limited to 2,500 UTF-8 bytes per lesson so training stays manageable on a CPU.');
    const start=CONTEXT, end=data.length, samples=end-start;
    const rate=.025, w1=brain.w1,b1=brain.b1,w2=brain.w2,b2=brain.b2;
    let totalLoss=0,total=0;
    for(let ep=0;ep<epochs;ep++){
      for(let t=start;t<end;t++){
        const ctx=[data[t-4]||0,data[t-3]||0,data[t-2]||0,data[t-1]||0], target=data[t];
        const f=forward(brain,ctx,true), probs=f.prob, dh=new Float32Array(H);
        const grad=new Float32Array(V);
        for(let c=0;c<V;c++){grad[c]=probs[c]-(c===target?1:0)}
        totalLoss-=Math.log(Math.max(1e-9,probs[target]));total++;
        for(let j=0;j<H;j++){
          let g=0;for(let c=0;c<V;c++)g+=w2[j*V+c]*grad[c];
          dh[j]=g*(1-f.h[j]*f.h[j]);
        }
        for(let c=0;c<V;c++){b2[c]-=rate*grad[c];for(let j=0;j<H;j++)w2[j*V+c]-=rate*grad[c]*f.h[j]}
        for(let j=0;j<H;j++)b1[j]-=rate*dh[j];
        for(let p=0;p<CONTEXT;p++){const base=(p*V+ctx[p])*H;for(let j=0;j<H;j++)w1[base+j]-=rate*dh[j]}
      }
      progress({epoch:ep+1,epochs,loss:totalLoss/total,samples});
    }
    brain.examples++;brain.trainedChars+=data.length;brain.steps+=samples*epochs;
    return {loss:totalLoss/total,samples:samples*epochs};
  }
  function generate(brain,prompt,maxChars=320,temperature=.85){
    const bytes=Array.from(new TextEncoder().encode(prompt)).slice(-CONTEXT);
    while(bytes.length<CONTEXT)bytes.unshift(0);
    let out='',lastTrace=null;
    for(let n=0;n<maxChars;n++){
      const f=forward(brain,bytes,true);lastTrace=f;
      const probs=f.prob, temp=Math.max(.15,temperature);
      let sum=0;const adjusted=new Float64Array(V);
      for(let i=0;i<V;i++){adjusted[i]=Math.pow(Math.max(1e-12,probs[i]),1/temp);sum+=adjusted[i]}
      let r=Math.random()*sum,id=0;
      for(;id<V-1;id++){r-=adjusted[id];if(r<=0)break}
      if(id===10 && out.length>80)break;
      out+=String.fromCharCode(id);bytes.push(id);bytes.shift();
    }
    return {text:new TextDecoder().decode(new TextEncoder().encode(out)),trace:lastTrace};
  }
  window.SMOKEAI={load,save,reset,train,generate,stats:b=>({examples:b.examples,trainedChars:b.trainedChars,steps:b.steps,parameters:b.w1.length+b.b1.length+b.w2.length+b.b2.length,bytes:(b.w1.byteLength+b.b1.byteLength+b.w2.byteLength+b.b2.byteLength)})};
})();