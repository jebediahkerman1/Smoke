/* SMOKE AI v16 — local, CPU-only developmental language learner.
   Learns from user-provided text. No pretrained model, remote inference, or AI API.
   The semantic layer stores explicit subject/relation/object experiences; the language
   layer learns word transitions. Neither is human-level understanding. */
(() => {
'use strict';
const DB='smoke-ai-local',STORE='brains',KEY='child-learner-v6',MAX_WORDS=3000,MAX_SENTENCES=3000,MAX_FACTS=12000;
const clean=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[’‘]/g,"'").replace(/[–—]/g,'-').replace(/[^A-Za-z .,?!'\-:\n]/g,' ').replace(/[ \t]+/g,' ').replace(/ *\n */g,'\n').trim();
const tokens=s=>clean(s).toLowerCase().match(/[a-z]+|[.!?]/g)||[];
const words=s=>tokens(s).filter(x=>/^[a-z]+$/.test(x));
const stop=new Set(['the','a','an','is','are','was','were','do','does','did','what','why','how','who','where','when','which','can','could','would','should','you','your','i','we','they','he','she','it','of','to','in','on','at','for','and','or','but','because','be','am','this','that','these','those','my','our','their','with','from','like']);
const auxiliaries=new Set(['can','could','will','would','should','do','does','did','is','are','was','were','have','has']);
function fresh(){return {version:7,words:{},next1:{},next2:{},starts:{},sentences:[],facts:[],totalWords:0,totalSentences:0,exposures:0,answers:0,history:[],createdAt:Date.now()}}
function normalizeBrain(b){if(!b||typeof b!=='object')b=fresh();for(const k of ['words','next1','next2','starts'])if(!b[k]||typeof b[k]!=='object')b[k]={};for(const k of ['sentences','facts','history'])if(!Array.isArray(b[k]))b[k]=[];for(const k of ['totalWords','totalSentences','exposures','answers'])if(!Number.isFinite(b[k]))b[k]=0;if(!b.semanticMigrated){for(const sentence of b.sentences)extractFacts(b,sentence);b.semanticMigrated=true}b.version=7;return b}
function open(){return new Promise((ok,no)=>{let q=indexedDB.open(DB,1);q.onupgradeneeded=()=>{if(!q.result.objectStoreNames.contains(STORE))q.result.createObjectStore(STORE)};q.onsuccess=()=>ok(q.result);q.onerror=()=>no(q.error)})}
async function load(){let d=await open();return new Promise((ok,no)=>{let q=d.transaction(STORE).objectStore(STORE).get(KEY);q.onsuccess=()=>ok(normalizeBrain(q.result||fresh()));q.onerror=()=>no(q.error)})}
async function save(b){let d=await open();return new Promise((ok,no)=>{let t=d.transaction(STORE,'readwrite');t.objectStore(STORE).put(normalizeBrain(b),KEY);t.oncomplete=ok;t.onerror=()=>no(t.error)})}
async function reset(){let d=await open();return new Promise((ok,no)=>{let t=d.transaction(STORE,'readwrite');t.objectStore(STORE).delete(KEY);t.oncomplete=ok;t.onerror=()=>no(t.error)})}
function inc(map,key,word){if(!map[key])map[key]={};map[key][word]=(map[key][word]||0)+1}
function splitSentences(text){return clean(text).split(/(?<=[.!?])|\n+/).map(x=>tokens(x)).filter(x=>x.some(t=>/^[a-z]+$/.test(t)))}
function addFact(b,subject,relation,object,sentence,negative=false){
 subject=words(subject).join(' ').replace(/^(the|a|an) /,'');object=words(object).join(' ');if(!subject||!object)return;
 const key=f=>f.subject===subject&&f.relation===relation&&f.object===object&&!!f.negative===negative;
 if(b.facts.some(key))return;
 // Explicit corrections remove the exact positive fact they negate.
 if(negative)b.facts=b.facts.filter(f=>!(f.subject===subject&&f.relation===relation&&f.object===object&&!f.negative));
 b.facts.push({subject,relation,object,sentence:clean(sentence).replace(/[.!?]*$/,'')+'.',negative,source:'user',createdAt:Date.now()});
 if(b.facts.length>MAX_FACTS)b.facts.splice(0,b.facts.length-MAX_FACTS);
}
function extractFacts(b,sentence){
 const s=clean(sentence).toLowerCase().replace(/[.!?]+$/,'').trim();let m;
 // Explicit negative type correction.
 if((m=s.match(/^(.+?) is not (?:a|an) (.+)$/))){addFact(b,m[1],'is_a',m[2],s,true);return}
 // Definitions and properties.
 if((m=s.match(/^(.+?) (?:is|are) (?:a|an) (.+)$/))){addFact(b,m[1],'is_a',m[2],s);return}
 if((m=s.match(/^(.+?) (?:is|are) (.+)$/)) && !/\b(?:not|very|really)\b/.test(m[2])){addFact(b,m[1],'is',m[2],s);return}
 // Possession and quantities: object may contain a number and multiple words.
 if((m=s.match(/^(.+?) (?:has|have) (.+)$/))){addFact(b,m[1],'has',m[2],s);return}
 // Modal abilities.
 if((m=s.match(/^(.+?) (can|cannot|can't|could|will|should) (.+)$/))){addFact(b,m[1],m[2].replace("can't",'cannot'),m[3],s);return}
 // Sensory and other useful verb relations.
 for(const [verb,rel] of [['taste','tastes'],['tastes','tastes'],['smell','smells'],['smells','smells'],['feel','feels'],['feels','feels'],['look','looks'],['looks','looks'],['say','says'],['says','says'],['eat','eats'],['eats','eats'],['live','lives'],['lives','lives']]){
  const re=new RegExp('^(.+?) '+verb+' (.+)$');if((m=s.match(re))){addFact(b,m[1],rel,m[2],s);return}
 }
 // General subject-action statements. A small verb lexicon prevents adjectives
 // (for example "quick" in "the quick fox jumps") being mistaken for verbs.
 const actionVerbs=new Set(('help helps helped helping laugh laughs laughed play plays played playing talk talks talked walk walks walked run runs ran running jump jumps jumped jumping fly flies flew flying eat eats ate eating drink drinks drank drinking sleep sleeps slept sleeping see sees saw seeing hear hears heard hearing make makes made making build builds built building read reads reading write writes wrote writing sing sings sang singing dance dances danced dancing work works worked working cook cooks cooked cooking chase chases chased chasing catch catches caught catching find finds found finding give gives gave giving take takes took taking love loves loved loving like likes liked liking need needs needed needing want wants wanted wanting think thinks thought thinking learn learns learned learning teach teaches taught teaching say says said saying go goes went going come comes came coming move moves moved moving swim swims swam swimming bark barks barked meow meows fly flies').split(' '));
 const parts=s.split(/\s+/);
 for(let i=1;i<parts.length;i++){
  const verb=parts[i];if(!actionVerbs.has(verb))continue;
  const subject=parts.slice(0,i).join(' '),object=parts.slice(i+1).join(' ');
  if(subject&&object){addFact(b,subject,'action',verb+' '+object,s);return}
 }
}
function learn(b,text){
 normalizeBrain(b);let parts=splitSentences(text);if(!parts.length)throw Error('Give me a few English words or sentences first.');let seen=0;
 for(let s of parts){let plain=s.filter(x=>/^[a-z]+$/.test(x)).join(' ');if(plain)extractFacts(b,plain);
  if(b.totalWords>=200000)break;
  for(let i=0;i<s.length;i++){let w=s[i];if(!/^[a-z]+$/.test(w)&&!['.','?','!'].includes(w))continue;if(/^[a-z]+$/.test(w)){if(!b.words[w]&&Object.keys(b.words).length<MAX_WORDS)b.words[w]=0;if(b.words[w]!==undefined)b.words[w]++;b.totalWords++;seen++}
   let prev=s[i-1]||'^',prev2=s[i-2]||'^';if(i===0)inc(b.starts,'^',w);inc(b.next1,prev,w);inc(b.next2,prev2+' '+prev,w);
  }
  if(b.sentences.length<MAX_SENTENCES)b.sentences.push(s.join(' '));b.totalSentences++;
 }
 b.exposures++;b.history.unshift({time:Date.now(),sentences:parts.length,words:seen,facts:b.facts.length});b.history=b.history.slice(0,50);
 return {sentences:parts.length,words:seen,vocabulary:Object.keys(b.words).length,facts:b.facts.length};
}
function ranked(map,key){let row=map[key];if(!row)return [];let sum=Object.values(row).reduce((a,x)=>a+x,0)||1;return Object.entries(row).map(([word,count])=>({word,count,prob:count/sum})).sort((a,b)=>b.count-a.count)}
function choose(list,avoid=[]){let opts=list.filter(x=>!avoid.includes(x.word));if(!opts.length)opts=list;if(!opts.length)return null;let top=opts.slice(0,Math.min(5,opts.length)),weights=top.map(x=>x.count),total=weights.reduce((a,x)=>a+x,0),r=Math.random()*total;for(let i=0;i<top.length;i++){r-=weights[i];if(r<=0)return top[i]}return top[0]}
function generate(b,prompt,max=32){let seed=words(prompt),out=[],trace=[],context=seed.slice(-2),used=[];if(!Object.keys(b.words).length)return {text:'I do not know any English words yet. Teach me some.',trace,known:false};let recognized=seed.some(w=>b.words[w]);if(!recognized){let start=choose(ranked(b.starts,'^'));if(start){out.push(start.word);context=[start.word];trace.push({context:'start',top:ranked(b.starts,'^').slice(0,3),chosen:start.word})}}
 for(let i=0;i<max;i++){let key=context.slice(-2).join(' '),candidates=ranked(b.next2,key),source='two-word transition';if(!candidates.length&&context.length){candidates=ranked(b.next1,context.at(-1));source='one-word transition'}if(!candidates.length){candidates=ranked(b.starts,'^');source='sentence beginning'}if(!candidates.length)break;let pick=choose(candidates,used.slice(-2));if(!pick)break;trace.push({context:key||'(start)',source,top:candidates.slice(0,3),chosen:pick.word});if(['.','?','!'].includes(pick.word)){if(out.length>=3){out.push(pick.word);break}continue}out.push(pick.word);context.push(pick.word);used.push(pick.word);if(context.length>2)context.shift()}
 let text=out.join(' ').replace(/\s+([.!?])/g,'$1');if(text&&!/[.!?]$/.test(text))text+='.';return {text:text||'I am still learning how these words fit together.',trace,known:recognized}}
function factAnswer(b,subject,relations){
 const s=words(subject).join(' ');let found=b.facts.filter(f=>!f.negative&&f.subject===s&&relations.includes(f.relation));
 // Prefer a useful, complete relation over fragments and one-word objects.
 found.sort((a,c)=>words(c.object).length-words(a.object).length);
 return found;
}
function sentenceMatches(b,subject){
 const target=words(subject);if(!target.length)return [];
 return b.sentences.map(sentence=>({sentence,ws:words(sentence)})).filter(x=>{
  for(let i=0;i<=x.ws.length-target.length;i++)if(x.ws.slice(i,i+target.length).join(' ')===target.join(' '))return true;
  return false;
 }).filter(x=>x.ws.length>=target.length+2);
}
function resultKnown(answer,relation,confidence=1){return {known:true,confidence,answer,matches:[{sentence:answer,score:confidence,hits:[],relation:true}],fact:true,relation}}
function answer(b,question){
 normalizeBrain(b);const lower=clean(question).toLowerCase().replace(/[?!.]+$/,'').trim();let m;
 // Exact greeting is handled by respond; question handlers below use explicit relations.
 if((m=lower.match(/^what is (.+)$/))|| (m=lower.match(/^who is (.+)$/))){
  const facts=factAnswer(b,m[1],['is_a','is']);if(facts.length){b.answers++;return resultKnown(facts[0].sentence,'definition')}
  b.answers++;return {known:false,confidence:0,answer:'I have not learned what '+m[1]+' is yet. Teach me a sentence defining it.',matches:[],guess:false,relation:'definition'}
 }
 if((m=lower.match(/^what can (.+?) do$/))||(m=lower.match(/^what does (.+?) do$/))){
  const subject=m[1].replace(/^(the|a|an) /,'');let facts=factAnswer(b,subject,['can','does','action']);
  if(!facts.length)facts=sentenceMatches(b,subject).map(x=>({sentence:x.sentence,object:'',relation:'sentence'}));
  if(facts.length){b.answers++;let chosen=facts.slice(0,3).map(x=>x.sentence);return resultKnown(chosen.join(' '),'action')}
  b.answers++;return {known:false,confidence:0,answer:'I have not learned what '+subject+' do yet. Teach me a complete sentence about them.',matches:[],guess:false,relation:'action'}
 }
 if((m=lower.match(/^what do (.+?) do$/))||(m=lower.match(/^what does (.+?) do$/))||(m=lower.match(/^what did (.+?) do$/))){
  const subject=m[1].replace(/^(the|a|an) /,'');let facts=factAnswer(b,subject,['action','can','does','do']);
  // A stored sentence is useful only when it contains the exact subject and a real predicate.
  if(!facts.length)facts=sentenceMatches(b,subject).filter(x=>!auxiliaries.has(x.ws[words(subject).length])).map(x=>({sentence:x.sentence,relation:'sentence'}));
  if(facts.length){b.answers++;let lines=[...new Set(facts.slice(0,3).map(x=>x.sentence))];return resultKnown(lines.join(' '),'action')}
  b.answers++;return {known:false,confidence:0,answer:'I have not learned what '+subject+' do yet. Teach me a complete sentence about them.',matches:[],guess:false,relation:'action'}
 }
 if((m=lower.match(/^how many (.+?) do (.+?) have$/))||(m=lower.match(/^how many (.+?) does (.+?) have$/))){
  const wanted=words(m[1]),subject=m[2].replace(/^(the|a|an) /,'');let facts=factAnswer(b,subject,['has']);
  const found=facts.find(f=>{const obj=words(f.object);return wanted.some(w=>obj.includes(w)||obj.includes(w.replace(/s$/,'')))&&obj.some(w=>/^(zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|dozen|hundred|thousand|[0-9]+)$/.test(w))});
  b.answers++;return found?resultKnown(found.sentence,'quantity'):{known:false,confidence:0,answer:'I have not learned that quantity yet. Teach me how many '+m[1]+' '+subject+' have.',matches:[],guess:false,relation:'quantity'}
 }
 if((m=lower.match(/^what does (.+?) taste like$/))||(m=lower.match(/^what do (.+?) taste like$/))){
  const facts=factAnswer(b,m[1],['tastes']);b.answers++;return facts.length?resultKnown(facts[0].sentence,'taste'):{known:false,confidence:0,answer:'I have not learned what '+m[1]+' tastes like yet.',matches:[],guess:false,relation:'taste'}
 }
 if((m=lower.match(/^what does (.+?) have$/))||(m=lower.match(/^what do (.+?) have$/))){
  const facts=factAnswer(b,m[1],['has']);b.answers++;return facts.length?resultKnown(facts[0].sentence,'has'):{known:false,confidence:0,answer:'I have not learned what '+m[1]+' have yet.',matches:[],guess:false,relation:'has'}
 }
 // Generic retrieval is intentionally conservative: exact subject + relation only.
 const query=words(lower).filter(w=>!stop.has(w)),matches=b.sentences.map(sentence=>{const ws=words(sentence),hits=query.filter(w=>ws.includes(w));return {sentence,score:query.length?hits.length/query.length:0,hits}}).filter(x=>x.score>=.8&&x.hits.length>=2).sort((a,c)=>c.score-a.score);
 if(matches.length&&query.length>=2){b.answers++;return {known:true,confidence:matches[0].score,answer:matches[0].sentence,matches:matches.slice(0,3)}}
 b.answers++;return {known:false,confidence:0,answer:'I have not learned that yet. Can you teach me?',matches:matches.slice(0,3),guess:false}
}
let recentTopic='';
function respondCore(b,message){
 normalizeBrain(b);const t=clean(message),w=words(t),phrase=t.toLowerCase().replace(/[.!?]+$/,'').trim();
 if(/^answer me(?: [a-z]+)?$/.test(phrase))return {known:false,confidence:0,answer:"I'm listening. Ask me a question and I'll use what I have learned.",mode:'prompt',trace:[{context:'answer request',source:'conversation control',top:[],chosen:'invite question'}]};
 if(/^(hello|hi|hey|good morning|good afternoon|good evening)$/.test(phrase))return {known:true,confidence:1,answer:phrase.startsWith('good ')?'Good day to you!':'Hello! Nice to talk to you.',mode:'greeting',trace:[{context:'greeting',source:'social language pattern',top:[],chosen:'friendly greeting'}]};
 const question=/\?\s*$/.test(t)||/^(why|what|who|where|when|how|is|are|can|do|does|did)\b/i.test(t);
 if(question){let a=answer(b,t);return {...a,mode:'answer'}}
 if(w.length>=2){let learned=learn(b,t);return {known:true,confidence:1,answer:'I heard you. I am learning from that sentence.',mode:'learn',learned}}
 const g=generate(b,t,22);return {known:false,confidence:0,answer:g.text,mode:'generate',trace:g.trace}
}
function processView(b,message,result){
 const input=words(message),known=input.filter(w=>b.words[w]),memory=(result?.matches||[]).slice(0,5),transitions=(result?.trace||[]).slice(0,6),output=words(result?.answer||'');
 const mk=items=>items.slice(0,8).map(x=>typeof x==='string'?{label:x,value:1}:x);
 return {layers:[
  {name:'INPUT',nodes:mk(input.map(w=>({label:w,value:b.words[w]?0.95:0.12})))},
  {name:'RECOGNITION',nodes:mk([{label:'known',value:input.length?known.length/input.length:0},{label:'new',value:input.length?(input.length-known.length)/input.length:0}])},
  {name:'FACT MEMORY',nodes:mk(memory.length?memory.map(x=>({label:x.sentence.slice(0,18),value:Math.max(0,Math.min(1,x.score))})):[{label:'no exact fact',value:.08}])},
  {name:'PATTERN LEARNING',nodes:mk(transitions.length?transitions.map(x=>({label:x.chosen||'pattern',value:x.top?.[0]?.prob||.15})):[{label:result?.mode==='learn'?'relations updated':'no strong pattern',value:result?.mode==='learn'?0.9:0.08}])},
  {name:'RESPONSE',nodes:mk(output.map(w=>({label:w,value:1})))}
 ],summary:{recognized:known.length,total:input.length,matches:memory.length,patterns:transitions.length,facts:b.facts.length,mode:result?.mode||'inspect'}}
}
function respond(b,message){const result=respondCore(b,message);result.brain=processView(b,message,result);return result}
function stats(b){normalizeBrain(b);return {vocabulary:Object.keys(b.words).length,words:b.totalWords,sentences:b.totalSentences,exposures:b.exposures,answers:b.answers,facts:b.facts.length}}
function exportData(b){return {format:'SMOKE-CHILD-LEARNER',version:7,brain:normalizeBrain(b)}}
function importData(d){if(d?.format!=='SMOKE-CHILD-LEARNER'||![6,7].includes(d.version)||!d.brain?.words||!d.brain?.next1||!d.brain?.sentences)throw Error('Not a compatible SMOKE learner backup.');return normalizeBrain(d.brain)}
window.SMOKEAI={clean,tokens,load,save,reset,learn,generate,answer,respond,processView,stats,exportData,importData};
})();