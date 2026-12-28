/* SMOKE AI v6 — developmental English learner.
   Learns vocabulary, word transitions, sentence patterns and facts from exposure.
   It is intentionally small and imperfect: no pretrained model, API, or server. */
(() => {
'use strict';
const DB='smoke-ai-local',STORE='brains',KEY='child-learner-v6',MAX_WORDS=3000,MAX_SENTENCES=1200;
const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").replace(/[–—]/g,'-').replace(/[^A-Za-z .,?!'\-:\n]/g,' ').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').trim();
const tokens=s=>clean(s).toLowerCase().match(/[a-z]+|[.!?]/g)||[];
const stop=new Set(['the','a','an','is','are','was','were','do','does','did','what','why','how','who','where','when','which','can','could','would','should','you','your','i','we','they','he','she','it','of','to','in','on','at','for','and','or','but','because','be','am','this','that','these','those','my','our','their','with','from']);
function fresh(){return {version:6,words:{},next1:{},next2:{},starts:{},sentences:[],facts:[],totalWords:0,totalSentences:0,exposures:0,answers:0,history:[]}}
function open(){return new Promise((ok,no)=>{let q=indexedDB.open(DB,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE)};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})}
async function load(){let d=await open();return new Promise((ok,no)=>{let q=d.transaction(STORE).objectStore(STORE).get(KEY);q.onsuccess=()=>ok(q.result||fresh());q.onerror=()=>no(q.error)})}
async function save(b){let d=await open();return new Promise((ok,no)=>{let t=d.transaction(STORE,'readwrite');t.objectStore(STORE).put(b,KEY);t.oncomplete=ok;t.onerror=()=>no(t.error)})}
async function reset(){let d=await open();return new Promise((ok,no)=>{let t=d.transaction(STORE,'readwrite');t.objectStore(STORE).delete(KEY);t.oncomplete=ok;t.onerror=()=>no(t.error)})}
function inc(map,key,word){if(!map[key])map[key]={};map[key][word]=(map[key][word]||0)+1}
function splitSentences(text){return clean(text).split(/(?<=[.!?])|\n+/).map(x=>tokens(x)).filter(x=>x.some(t=>/^[a-z]+$/.test(t)))}
function extractFact(sentence){
 const s=clean(sentence).toLowerCase().replace(/[.!?]+$/,'').trim();let m;
 if((m=s.match(/^([a-z]+) is (?:a|an) ([a-z]+)$/)))return {subject:m[1],relation:'is_a',object:m[2],sentence:s+'.'};
 if((m=s.match(/^([a-z]+) has (.+)$/)))return {subject:m[1],relation:'has',object:m[2],sentence:s+'.'};
 if((m=s.match(/^([a-z]+) have (.+)$/)))return {subject:m[1],relation:'has',object:m[2],sentence:s+'.'};
 if((m=s.match(/^([a-z]+) can ([a-z]+)$/)))return {subject:m[1],relation:'can',object:m[2],sentence:s+'.'};
 if((m=s.match(/^([a-z]+) cannot ([a-z]+)$/)))return {subject:m[1],relation:'cannot',object:m[2],sentence:s+'.'};
 return null;
}
function learn(b,text){if(!Array.isArray(b.facts))b.facts=[];let parts=splitSentences(text);if(!parts.length)throw Error('Give me a few English words or sentences first.');let seen=0;
for(let s of parts){const fact=extractFact(s.join(' '));if(fact&&!b.facts.some(f=>f.subject===fact.subject&&f.relation===fact.relation&&f.object===fact.object))b.facts.push(fact);if(b.totalWords>=200000)break;for(let i=0;i<s.length;i++){let w=s[i];if(!/^[a-z]+$/.test(w)&&!['.','?','!'].includes(w))continue;if(/^[a-z]+$/.test(w)){if(!b.words[w]&&Object.keys(b.words).length<MAX_WORDS)b.words[w]=0;if(b.words[w]!==undefined)b.words[w]++;b.totalWords++;seen++;}
let prev=s[i-1]||'^',prev2=s[i-2]||'^';if(i===0)inc(b.starts,'^',w);inc(b.next1,prev,w);inc(b.next2,prev2+' '+prev,w);
}
if(b.sentences.length<MAX_SENTENCES)b.sentences.push(s.join(' '));b.totalSentences++;
}
b.exposures++;b.history.unshift({time:Date.now(),sentences:parts.length,words:seen});b.history=b.history.slice(0,30);
return {sentences:parts.length,words:seen,vocabulary:Object.keys(b.words).length};}
function ranked(map,key){let row=map[key];if(!row)return [];let sum=Object.values(row).reduce((a,x)=>a+x,0)||1;return Object.entries(row).map(([word,count])=>({word,count,prob:count/sum})).sort((a,b)=>b.count-a.count)}
function choose(list,avoid=[]){let opts=list.filter(x=>!avoid.includes(x.word));if(!opts.length)opts=list;if(!opts.length)return null;let top=opts.slice(0,Math.min(5,opts.length));let weights=top.map(x=>x.count/(1+avoid.filter(w=>w===x.word).length*10));let total=weights.reduce((a,x)=>a+x,0),r=Math.random()*total;for(let i=0;i<top.length;i++){r-=weights[i];if(r<=0)return top[i]}return top[0]}
function generate(b,prompt,max=32){let seed=tokens(prompt).filter(w=>/^[a-z]+$/.test(w));let out=[],trace=[],context=seed.slice(-2);let used=[];if(!Object.keys(b.words).length)return {text:'I do not know any English words yet. I need to hear and read some first.',trace,known:false};
let recognized=seed.some(w=>b.words[w]);if(!recognized){let start=choose(ranked(b.starts,'^'));if(start){out.push(start.word);context=[start.word];trace.push({context:'starting a thought',top:ranked(b.starts,'^').slice(0,3),chosen:start.word});}}
for(let i=0;i<max;i++){let key=context.slice(-2).join(' ');let candidates=ranked(b.next2,key);let source='two-word pattern';if(!candidates.length&&context.length){candidates=ranked(b.next1,context[context.length-1]);source='one-word pattern'}if(!candidates.length){candidates=ranked(b.starts,'^');source='learned sentence beginnings'}if(!candidates.length)break;
let pick=choose(candidates,used.slice(-2));if(!pick)break;trace.push({context:key||'(start)',source,top:candidates.slice(0,3),chosen:pick.word});if(['.','?','!'].includes(pick.word)){if(out.length>=4){out.push(pick.word);break}continue;}out.push(pick.word);context.push(pick.word);used.push(pick.word);if(context.length>2)context.shift();
}
let text=out.join(' ').replace(/\s+([.!?])/g,'$1');if(text&&!/[.!?]$/.test(text))text+='.';return {text:text||'I am still learning how these words go together.',trace,known:recognized};}
let recentTopic='';
function answer(b,question){if(!Array.isArray(b.facts))b.facts=[];const raw=tokens(question).filter(w=>/^[a-z]+$/.test(w));let q=raw.filter(w=>!stop.has(w));const lower=clean(question).toLowerCase();const ability=/\\bwhat\\s+(can|does)\\b/.test(lower)&&/\\b(do|does)\\s*\\??$/.test(lower);const definition=/\\bwhat\\s+is\\b/.test(lower)||/^who\\s+is\\b/.test(lower);const hasPronoun=raw.some(w=>['it','they','he','she','this','that'].includes(w));if(!q.length&&hasPronoun&&recentTopic)q=[recentTopic];if(!q.length)return {known:false,confidence:0,answer:'I am not sure what you are asking yet.',matches:[]};const topic=q[q.length-1];if(!hasPronoun)recentTopic=topic;
 const normalized=lower.replace(/[?!.]+$/,'').trim();
 // "What did [subject] do?" requires an action memory about that subject.
 // Quantity questions must match a stored "subject have/has number noun" fact.
 let quantityQuestion=normalized.match(/^how many ([a-z]+) do ([a-z]+) have$/)||normalized.match(/^how many ([a-z]+) does ([a-z]+) have$/);
 if(quantityQuestion){
  const wanted=quantityQuestion[1],subject=quantityQuestion[2];
  const numberWords=new Set(['zero','one','two','three','four','five','six','seven','eight','nine','ten','eleven','twelve','dozen','hundred','thousand']);
  const fact=b.facts.find(f=>{
   if(f.subject!==subject||f.relation!=='has')return false;
   const object=tokens(f.object).filter(w=>/^[a-z]+$/.test(w));
   return object.some(w=>w===wanted||w===wanted.replace(/s$/,'')||w+'s'===wanted) && object.some(w=>numberWords.has(w));
  });
  if(fact){b.answers++;return {known:true,confidence:1,answer:fact.sentence,matches:[{sentence:fact.sentence,score:1,hits:[subject,wanted],relation:true}],fact:true,relation:'quantity'};}
  b.answers++;
  return {known:false,confidence:0,answer:"I have not learned that quantity yet. Teach me how many "+wanted+" "+subject+" have.",matches:[],guess:false,relation:'quantity'};
 }
 let actionQuestion=normalized.match(/^what did (.+) do$/)||normalized.match(/^what does (.+) do$/)||normalized.match(/^what do (.+) do$/);
 if(actionQuestion){
  const subjectText=actionQuestion[1].replace(/^(the|a|an) /,'').trim();
  const subject=tokens(subjectText).filter(w=>/^[a-z]+$/.test(w));
  const memories=b.sentences.map(sentence=>({sentence,words:tokens(sentence)})).filter(item=>{
   const words=item.words.filter(w=>/^[a-z]+$/.test(w));
   if(words.length<4||!/[.!?]$/.test(item.sentence))return false;
   for(let i=0;i<=words.length-subject.length;i++){
    if(words.slice(i,i+subject.length).join(' ')!==subject.join(' '))continue;
    const next=words[i+subject.length];
    if(!next)return false;
    // Reject incomplete auxiliaries such as "friends can".
    if(['can','could','will','would','should','do','does','did','is','are','was','were','have','has'].includes(next)){
     const after=words[i+subject.length+1];
     if(!after||['.','?','!'].includes(after))return false;
    }
    return true;
   }
   return false;
  });
  if(memories.length){
   const found=memories[memories.length-1];
   b.answers++;
   return {known:true,confidence:1,answer:found.sentence,matches:[{sentence:found.sentence,score:1,hits:subject,relation:true}],fact:true,relation:'action'};
  }
  b.answers++;
  return {known:false,confidence:0,answer:"I have not learned what friends do yet. Teach me a complete sentence about friends.",matches:[],guess:false,relation:'action'};
 }
 if(actionQuestion){
  const subject=actionQuestion[1].replace(/^(the|a|an) /,'').trim().split(/\\s+/);
  const actionMemories=b.sentences.map(sentence=>({sentence,words:tokens(sentence).filter(w=>/^[a-z]+$/.test(w))}))
   .filter(item=>{
    const words=item.words;
    for(let i=0;i<=words.length-subject.length;i++){
     const candidate=words.slice(i,i+subject.length);
     if(candidate.join(' ')===subject.join(' ')){
      const next=words[i+subject.length];
      return !!next&&!stop.has(next);
     }
    }
    return false;
   });
  if(actionMemories.length){
   const found=actionMemories[actionMemories.length-1];
   b.answers++;
   return {known:true,confidence:1,answer:found.sentence,matches:[{sentence:found.sentence,score:1,hits:subject,relation:true}],fact:true,relation:'action'};
  }
  b.answers++;
  return {known:false,confidence:0,answer:"I have not learned what that subject did yet. Teach me a sentence about it.",matches:[],guess:false,relation:'action'};
 }
 let m=normalized.match(/^what is ([a-z]+)$/);
 if(m){const fact=b.facts.find(f=>f.subject===m[1]&&f.relation==='is_a');if(fact){b.answers++;return {known:true,confidence:1,answer:fact.sentence,matches:[{sentence:fact.sentence,score:1,hits:[m[1]],relation:true}],fact:true};}}
 m=normalized.match(/^what can ([a-z]+) do$/);
 if(m){const fact=b.facts.find(f=>f.subject===m[1]&&f.relation==='can');if(fact){b.answers++;return {known:true,confidence:1,answer:fact.sentence,matches:[{sentence:fact.sentence,score:1,hits:[m[1]],relation:true}],fact:true};}}

let matches=b.sentences.map(sentence=>{const ws=tokens(sentence).filter(w=>/^[a-z]+$/.test(w));const unique=[...new Set(ws)];const hits=q.filter(w=>unique.includes(w));const hasTopic=hits.length>0;const text=' '+ws.join(' ')+' ';let relation=true;if(ability){const canAction=/\\b(can|could|does|do)\\s+[a-z]+\\b/.test(text);relation=hasTopic&&canAction;}else if(definition){relation=hasTopic&&/\\b(is|are|was|were)\\b/.test(text);}const precision=hits.length/q.length;const coverage=hits.length/Math.max(1,unique.length);const score=precision*.82+coverage*.18;return {sentence,score,hits,relation};}).filter(x=>x.hits.length>0&&x.relation).sort((a,c)=>c.score-a.score);
const best=matches[0];if(best&&best.score>=.35){b.answers++;return {known:true,confidence:best.score,answer:best.sentence,matches:matches.slice(0,3)}}
b.answers++;
// Avoid presenting unrelated word patterns as factual answers.
return {known:false,confidence:0,answer:'I have not learned that relationship yet. Can you teach me?',matches:matches.slice(0,3),guess:false};}

function respondCore(b,message){let t=clean(message);let w=tokens(t).filter(x=>/^[a-z]+$/.test(x));const phrase=t.toLowerCase().replace(/[.!?]+$/,'').trim();
 // A direct "answer me" command is conversation control, not training text.
 if(/^answer me(?: [a-z]+)?$/.test(phrase)){
  return {known:false,confidence:0,answer:"I'm here. Ask me a question, and I'll try to answer.",mode:'prompt',trace:[{context:'answer request',source:'conversation rule',top:[],chosen:'invite a question'}]};
 }
 // Greetings are a conversational act, not a prompt for random next-word generation.
 if(/^(hello|hi|hey|good morning|good afternoon|good evening)$/.test(phrase)){
  const greetingFact=Array.isArray(b.facts)&&b.facts.some(f=>f.subject===phrase.split(' ')[0]&&f.relation==='is_a'&&f.object==='greeting');
  return {known:true,confidence:1,answer:phrase.startsWith('good ')?'Good day to you!':'Hello! Nice to talk to you.',mode:'greeting',fact:greetingFact,trace:[{context:'greeting detected',source:'conversation rule',top:[{word:'greeting',count:1,prob:1}],chosen:'friendly greeting'}]};
 }
 let looksQuestion=/\?\s*$/.test(t)||/^(why|what|who|where|when|how|is|are|can|do|does)\b/i.test(t);
if(looksQuestion){let a=answer(b,t);return {...a,mode:'answer'};}
if(w.length>=2){let result=learn(b,t);return {known:true,confidence:1,answer:'I heard you. I am learning those words.',mode:'learn',learned:result};}
let g=generate(b,t,22);return {known:false,confidence:0,answer:g.text,mode:'generate',trace:g.trace};}

function processView(b,message,result){
 const input=tokens(message).filter(w=>/^[a-z]+$/.test(w));
 const known=input.filter(w=>b.words[w]);
 const memory=(result?.matches||[]).slice(0,5);
 const transitions=(result?.trace||[]).slice(0,6);
 const output=tokens(result?.answer||'').filter(w=>/^[a-z]+$/.test(w));
 const make=(items)=>items.slice(0,8).map(x=>typeof x==='string'?({label:x,value:1}):x);
 const inputNodes=make(input.map(w=>({label:w,value:b.words[w]?0.95:0.12})));
 const recognitionNodes=make([
  {label:'known',value:input.length?known.length/input.length:0},
  {label:'new',value:input.length?(input.length-known.length)/input.length:0},
  {label:'vocabulary',value:Math.min(1,Object.keys(b.words).length/500)}
 ]);
 const memoryNodes=make(memory.length?memory.map(x=>({label:x.sentence.slice(0,18),value:Math.max(0,Math.min(1,x.score))})):[{label:'no close match',value:0.08}]);
 const patternNodes=make(transitions.length?transitions.map(x=>({label:x.chosen||'pattern',value:Math.max(0,Math.min(1,x.top?.[0]?.prob||0.15))})):[{label:result?.mode==='learn'?'word links updated':'no strong pattern',value:result?.mode==='learn'?0.9:0.08}]);
 const outputNodes=make(output.map(w=>({label:w,value:1})));
 return {layers:[
  {name:'INPUT',nodes:inputNodes.length?inputNodes:[{label:'waiting',value:0.05}]},
  {name:'WORD RECOGNITION',nodes:recognitionNodes},
  {name:'MEMORY SEARCH',nodes:memoryNodes},
  {name:'WORD PATTERNS',nodes:patternNodes},
  {name:'RESPONSE',nodes:outputNodes.length?outputNodes:[{label:'learning',value:0.1}]}
 ],summary:{recognized:known.length,total:input.length,matches:memory.length,patterns:transitions.length,mode:result?.mode||'inspect'}};
}
function respond(b,message){const result=respondCore(b,message);result.brain=processView(b,message,result);return result;}
function stats(b){return {vocabulary:Object.keys(b.words).length,words:b.totalWords,sentences:b.totalSentences,exposures:b.exposures,answers:b.answers}}
function exportData(b){return {format:'SMOKE-CHILD-LEARNER',version:6,brain:b}}
function importData(d){if(d?.format!=='SMOKE-CHILD-LEARNER'||d.version!==6||!d.brain?.words||!d.brain?.next1||!d.brain?.sentences)throw Error('Not a compatible SMOKE v6 learner backup.');return d.brain}
window.SMOKEAI={clean,tokens,load,save,reset,learn,generate,answer,respond,processView,stats,exportData,importData};
})();