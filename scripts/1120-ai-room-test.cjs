'use strict';
// Exercise the actual Worker router and browser AI callers; all D1/provider IO is mocked.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),read=file=>fs.readFileSync(path.join(root,file),'utf8');
const message='선생님이 알려 준 수업 코드로 들어와야 AI를 쓸 수 있어요.';
const checks=[];
async function check(name,fn){await fn();checks.push({name,pass:true});console.log('PASS '+name);}
const sse=content=>'data: '+JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n';
let upstreamCalls=0,rateCalls=0,queries=[],providerMode='game';
const db={prepare(sql){assert.match(sql,/^SELECT /);queries.push(sql);return {bind(code){return {async first(){
 if(sql.includes('classroom_code_aliases'))return code==='ABCDEF'?{new_code:'123456'}:null;
 assert.match(sql,/deleted_at IS NULL/);
 return ['123456','234567'].includes(code)?{code}:null;
}}}}}};
const sandbox={URL,URLSearchParams,Request,Response,Headers,TextEncoder,TextDecoder,AbortController,AbortSignal,
 crypto:require('node:crypto').webcrypto,DurableObject:class{},console,setTimeout,clearTimeout,
 fetch:async()=>{upstreamCalls++;return providerMode==='prompt'?Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({items:[{id:'1',request:'빨리 달리게 해 줘.'}]})}}]}):new Response(sse('공룡 달리기'));}};
vm.createContext(sandbox);
vm.runInContext(read('modules/entry.js').replace(/^import .*;\r?\n/gm,'').replace(/export \{[\s\S]*?\};/,''),sandbox);
const worker=vm.runInContext('classroom_worker_default',sandbox);
const env={CLASSROOM_DB:db,SHERPA_OPENROUTER_KEY:'test-only-key',GAME_RATE_LIMIT:{idFromName:()=>1,get:()=>({fetch:async()=>{rateCalls++;return Response.json({ok:true})}})},ASSETS:{fetch:async()=>new Response('<!doctype html><html>preview</html>',{headers:{'Content-Type':'text/html'}})}};
const modes={default:{prompt:'공룡 게임을 만들어 줘.'},slot:{mode:'slot',slot:'hero',request:'공룡을 그려 줘.'},route:{mode:'route',request:'배경을 파랗게 해 줘.'},pixel:{mode:'pixel',slot:'hero',request:'공룡을 그려 줘.'},title:{mode:'title',summary:'캐릭터: 공룡'}};
async function request(payload,code,options={}){
 const endpoint=options.endpoint||'/api/game',headers={'Origin':'https://lesson.test','Content-Type':'application/json',...options.headers};
 if(code!==undefined)headers['X-Classroom-Code']=code;
 return worker.fetch(new Request('https://lesson.test'+endpoint,{method:'POST',headers,body:JSON.stringify(payload)}),options.env||env);
}
function browser(search){
 let calls=[],responder=()=>Response.json({error:message,code:'AI_ROOM_REQUIRED'},{status:403});
 const context={URL,URLSearchParams,TextEncoder,TextDecoder,Response,AbortController,AbortSignal,DOMException,console:{...console,error(){}},
  location:{search,origin:'https://lesson.test',protocol:'https:'},localStorage:{getItem:()=>null},
  document:{createElement:()=>({}),head:{append(){}}},classroomWorkClient:{enabled:true,current:()=>null},
  fetch:async(url,init)=>{calls.push({url,headers:init.headers,payload:JSON.parse(init.body)});return responder();}};
 context.window=context;vm.createContext(context);
 for(const file of ['game-api.js','modular/ai.js','game-sharing.js'])vm.runInContext(read('assets/practice/'+file),context);
 return {context,calls,setResponse:fn=>responder=fn};
}
(async()=>{
 for(const [name,payload] of Object.entries(modes)){
  for(const code of [undefined,'','12345','not-a-room','123456,234567','999999','345678']){
   await check(`${name}: missing, malformed, absent or deleted room ${String(code)}`,async()=>{
    const before=[upstreamCalls,rateCalls],r=await request(payload,code);assert.equal(r.status,403);assert.equal((await r.json()).error,message);assert.deepEqual([upstreamCalls,rateCalls],before);
   });
  }
  await check(`${name}: valid student reaches provider`,async()=>{const before=upstreamCalls,r=await request(payload,'123456');assert.equal(r.status,200);await r.text();assert.equal(upstreamCalls,before+1)});
  await check(`${name}: teacher room and legacy alias stay usable`,async()=>{for(const code of ['234567','abcdef']){const r=await request(payload,code,{endpoint:'/api/game?role=teacher'});assert.equal(r.status,200);await r.text()}});
 }
 await check('role=teacher alone never bypasses room check',async()=>{assert.equal((await request(modes.default,undefined,{endpoint:'/api/game?role=teacher'})).status,403)});
 await check('missing room is 403 even when AI is not configured',async()=>{assert.equal((await request(modes.default,undefined,{env:{CLASSROOM_DB:db}})).status,403)});
 await check('cross-site requests fail before D1/provider calls',async()=>{const before=[queries.length,upstreamCalls],r=await request(modes.default,'123456',{headers:{Origin:'https://elsewhere.test'}});assert.equal(r.status,403);assert.deepEqual([queries.length,upstreamCalls],before)});
 await check('prompt AI also requires a valid room',async()=>{
  const payload={mode:'rules',items:[{id:'1',text:'빨리 달려요',context:''}]};
  assert.equal((await request(payload,undefined,{endpoint:'/api/prompt'})).status,403);
  providerMode='prompt';const r=await request(payload,'123456',{endpoint:'/api/prompt'});assert.equal(r.status,200);await r.text();providerMode='game';
 });
 await check('code-free lesson/practice/board browsing is preserved',async()=>{for(const endpoint of ['/lesson','/practice/index.html','/board']){const r=await worker.fetch(new Request('https://lesson.test'+endpoint),env);assert.equal(r.status,200)}});
 for(const search of ['?room=123456','?room=123456&role=teacher','?room=234567','']){
  await check('all browser AI callers send URL room and preserve 403: '+(search||'preview'),async()=>{
   const b=browser(search),signal=new AbortController().signal,expected=new URLSearchParams(search).get('room')||'';
   for(const call of [()=>b.context.receiveGameHtml(modes.default,signal),()=>b.context.SherpaSlotAI.receive(modes.slot,signal),()=>b.context.requestClassroomGameTitle('공룡','공룡')]){
    await assert.rejects(call(),e=>e.status===403&&e.message===message);
   }
   assert.equal(b.calls.length,3);for(const call of b.calls)assert.equal(call.headers['X-Classroom-Code'],expected);
  });
 }
 await check('code draft 403 is not retried or replaced by generic error',async()=>{
  const b=browser('?room=123456'),project={slots:{hero:{code:''}}};
  await assert.rejects(b.context.SherpaSlotAI.prepare(project,{mode:'slot',slot:'hero',request:'공룡'},new AbortController().signal),e=>e.status===403&&e.message===message);
  assert.equal(b.calls.length,1);
 });
 await check('9th-stage route 403 never falls back to a full game AI call',async()=>{
  let wholeCalls=0;const p={textContent:''},element={append(){},remove(){},querySelector:()=>p};
  const context={AbortController,DOMException,setTimeout,clearTimeout,console:{error(){}},working:false,
   stagePermitted:()=>true,lock(){},updateStageTools(){},speech:null,$:()=>element,node:()=>element,say:()=>element,btn:()=>element,bottom(){},requireEditableProject(){},
   modularProject:{authoringVersion:3},freeMode:false,freeEditsUsed:0,refreshStageLock(){},reveal(){},
   generateClassroomEdit:async()=>{wholeCalls++;throw Error('should not fall back')},
   SherpaSlotAI:{prepare:async()=>{throw Object.assign(Error(message),{status:403,code:'AI_ROOM_REQUIRED'})}},showGameErrorReport(){}};
  context.window=context;vm.createContext(context);const source=read('assets/practice/chat.js');
  vm.runInContext(source.slice(source.indexOf('async function generateChange('),source.indexOf('function reviewPixelDraft(')),context);
  await context.generateChange('배경을 바꿔 줘.','요청',element,()=>{},null,null,{mode:'route'});
  assert.equal(wholeCalls,0);assert.equal(p.textContent,message);assert.equal(context.working,false);
 });
 await check('URL remains source after reload, another tablet and lock/unlock messages',async()=>{
  for(const ignoredState of ['before-lock','locked','unlocked']){
   const b=browser('?room=123456');b.context.openStages=ignoredState==='locked'?[]:[1,2,3,4,5,6,7,8,9];
   await assert.rejects(b.context.SherpaSlotAI.receive(modes.slot,new AbortController().signal));assert.equal(b.calls[0].headers['X-Classroom-Code'],'123456');
  }
 });
 await check('헤더 없으면 같은 출처 Referer에 유효 room이 있어도 403, 외부·DB 호출 없음',async()=>{
  for(const referer of ['https://lesson.test/practice/index.html?course=1&room=123456','https://lesson.test/lesson?room=234567','https://lesson.test/practice/index.html?room=abcdef']){
   const before=[upstreamCalls,rateCalls],r=await request(modes.default,undefined,{headers:{Referer:referer}});assert.equal(r.status,403,referer);assert.deepEqual([upstreamCalls,rateCalls],before);
  }
 });
 const report={checks:checks.length,passed:true,actualAiCalls:0,productionDbCalls:0,scope:'actual Worker router + browser callers in VM with SELECT-only D1 mock and provider mock',results:checks};
 if(process.env.MODULAR_CAPTURE_DIR){fs.mkdirSync(process.env.MODULAR_CAPTURE_DIR,{recursive:true});fs.writeFileSync(path.join(process.env.MODULAR_CAPTURE_DIR,'1120-ai-room-unit.json'),JSON.stringify(report,null,2));}
 console.log(`${checks.length} checks passed; no network or production data access.`);
})().catch(error=>{console.error(error);process.exitCode=1});
