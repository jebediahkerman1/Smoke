/* SMOKE AI v3 — local associative learning engine.
   It learns user-taught question/answer pairs and recalls them by similarity.
   Latin alphabet only. No API, server, pretrained model, or external library. */
(() => {
  'use strict';
  const DB='smoke-ai-local', STORE='brains', KEY='personal-brain-v3';
  const allowed=/[^A-Za-z .,?!'\-:\n]/g;
  function clean(value){
    return String(value??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'')
      .replace(/[’‘]/g,"'").replace(/[–—]/g,'-').replace(allowed,' ')
      .replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').trim();
  }
  function normalize(value){return clean(value).toLowerCase().replace(/[^a-z ]/g,' ').replace(/\s+/g,' ').trim()}
  function tokens(value){return normalize(value).split(' ').filter(Boolean)}
  function openDB(){return new Promise((resolve,reject)=>{const q=indexedDB.open(DB,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE)};q.onsuccess=()=>resolve(q.result);q.onerror=()=>reject(q.error)})}
  async function load(){const db=await openDB();return new Promise((resolve,reject)=>{const q=db.transaction(STORE,'readonly').objectStore(STORE).get(KEY);q.onsuccess=()=>resolve(q.result||{version:3,examples:[],createdAt:Date.now(),lookups:0});q.onerror=()=>reject(q.error)})}
  async function save(brain){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).put(brain,KEY);tx.oncomplete=()=>resolve(true);tx.onerror=()=>reject(tx.error)})}
  async function reset(){const db=await openDB();return new Promise((resolve,reject)=>{const tx=db.transaction(STORE,'readwrite');tx.objectStore(STORE).delete(KEY);tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)})}
  function similarity(a,b){
    if(a===b)return 1;
    const aa=tokens(a),bb=tokens(b);if(!aa.length||!bb.length)return 0;
    const A=new Set(aa),B=new Set(bb);let common=0;for(const t of A)if(B.has(t))common++;
    const jaccard=common/(A.size+B.size-common);
    const bigrams=s=>{const out=new Set();for(let i=0;i<s.length-1;i++)out.add(s.slice(i,i+2));return out};
    const x=bigrams(a),y=bigrams(b);let bi=0;for(const v of x)if(y.has(v))bi++;
    const dice=(2*bi)/(x.size+y.size||1);
    return .62*jaccard+.38*dice;
  }
  function learn(brain,question,answer){
    const q=clean(question),a=clean(answer),key=normalize(q);
    if(!key||!normalize(a))throw Error('Please provide a question and an answer using Latin letters.');
    const old=brain.examples.find(x=>x.key===key);
    if(old){old.question=q;old.answer=a;old.updatedAt=Date.now();old.timesTaught=(old.timesTaught||1)+1;return {updated:true,example:old}}
    const item={id:'m'+Date.now().toString(36)+Math.random().toString(36).slice(2,7),key,question:q,answer:a,createdAt:Date.now(),timesTaught:1};
    brain.examples.unshift(item);return {updated:false,example:item};
  }
  function think(brain,query){
    const input=clean(query),key=normalize(input),parts=tokens(input);
    const candidates=brain.examples.map(item=>({item,score:similarity(key,item.key)})).sort((a,b)=>b.score-a.score).slice(0,5);
    const best=candidates[0],threshold=.48;
    brain.lookups=(brain.lookups||0)+1;
    if(best&&best.score>=.999)return {input,key,parts,candidates,match:best.item,score:best.score,method:'EXACT MEMORY MATCH'};
    if(best&&best.score>=threshold)return {input,key,parts,candidates,match:best.item,score:best.score,method:'SIMILARITY MEMORY MATCH'};
    return {input,key,parts,candidates,match:null,score:best?.score||0,method:'NO CONFIDENT MATCH'};
  }
  function stats(brain){return {memories:brain.examples.length,lookups:brain.lookups||0,characters:brain.examples.reduce((n,x)=>n+x.question.length+x.answer.length,0),reinforced:brain.examples.reduce((n,x)=>n+(x.timesTaught||1)-1,0)}}
  function remove(brain,id){brain.examples=brain.examples.filter(x=>x.id!==id)}
  function exportData(brain){return {format:'SMOKE-LOCAL-BRAIN',version:3,brain}}
  function importData(data){if(data?.format!=='SMOKE-LOCAL-BRAIN'||data.version!==3||!Array.isArray(data.brain?.examples))throw Error('This is not a compatible SMOKE brain backup.');const b=data.brain;b.examples=b.examples.map(x=>({id:String(x.id),question:clean(x.question),answer:clean(x.answer),key:normalize(x.question),createdAt:x.createdAt||Date.now(),timesTaught:x.timesTaught||1}));b.version=3;return b}
  window.SMOKEAI={load,save,reset,clean,normalize,learn,think,stats,remove,exportData,importData};
})();