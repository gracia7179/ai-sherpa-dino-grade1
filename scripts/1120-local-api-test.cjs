'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const base='http://127.0.0.1:19120',out=process.env.CAPTURE_DIR||path.resolve(__dirname,'../../../85_공룡3_모듈화/수정_1120_코드필수_글꼴/캡처');
const report={scope:'Wrangler dev --local, real Worker routes and local D1; fake AI provider and rate limiter, no production DB or external AI',checks:[],headers:[]};
const check=(name,details)=>{report.checks.push({name,pass:true,...details});console.log('PASS '+name)};
const modes=[{prompt:'공룡 게임을 만들어 줘'}, {mode:'slot',slot:'hero',request:'파란 공룡'}, {mode:'route',request:'더 빠르게'}, {mode:'pixel',slot:'hero',request:'파란 공룡'}, {mode:'title',summary:'파란 공룡 달리기'}];
async function post(endpoint,payload,code,extra={}){return fetch(base+endpoint,{method:'POST',headers:{Origin:base,'Content-Type':'application/json',...(code!==undefined?{'X-Classroom-Code':code}:{}),...extra},body:JSON.stringify(payload)})}
(async()=>{try{
 for(const [label,code,expected] of [['student','112020',200],['missing',undefined,403],['unknown','999998',403],['deleted','112021',403],['malformed','x',403],['legacy-alias','ABC123',200]]){
  for(const payload of modes){const response=await post('/api/game',payload,code),body=await response.text();assert.equal(response.status,expected,label+' '+(payload.mode||'default')+' '+body);if(expected===403){const data=JSON.parse(body);assert.equal(data.code,'AI_ROOM_REQUIRED');assert.equal(data.error,'선생님이 알려 준 수업 코드로 들어와야 AI를 쓸 수 있어요.')}else{assert(body.includes('data: [DONE]'));if(payload.mode==='title')assert(response.headers.get('X-Sherpa-Title-Proof'))}check(label+' '+(payload.mode||'default'),{status:response.status});}
 }
 for(const code of [undefined,'112020']){const response=await post('/api/prompt',{mode:'rules',items:[{id:'1',text:'목숨 3개',context:''}]},code);const body=await response.json();assert.equal(response.status,code?200:403,JSON.stringify(body));check('prompt '+(code?'valid':'missing'),{status:response.status})}
 for(const code of [undefined,'112020']){const response=await post('/api/game?role=teacher',{prompt:'공룡'},code);assert.equal(response.status,code?200:403);await response.text();check('teacher role '+(code?'valid':'missing'),{status:response.status})}
 const locked=await post('/api/game',{mode:'title',summary:'잠긴 수업의 교사 시연'},'112022');assert.equal(locked.status,200);await locked.text();check('existing classroom page/stage locks keep teacher demo available',{status:200});
 for(const [label,extra] of [['referer 있어도 헤더 없으면 403',{Referer:base+'/practice/index.html?course=1&room=112020'}],['referer 옛 별칭도 403',{Referer:base+'/lesson?room=ABC123'}],['referer 없음 403',{}]]){const response=await post('/api/game',{mode:'title',summary:'확인'},undefined,extra);await response.text();assert.equal(response.status,403,label);check(label,{status:response.status})}
 for(const [name,headers] of [['foreign-origin',{Origin:'https://foreign.test'}],['cross-site',{'Sec-Fetch-Site':'cross-site'}]]){const response=await post('/api/game',{prompt:'공룡'},'112020',headers);assert.equal(response.status,403);await response.text();check(name,{status:403})}
 for(const file of ['/','/lesson','/board','/lesson.css','/practice/chat.js','/practice/lesson-data.json','/lesson-cover.png','/dinosaur-atlas.webp','/lesson-chromeDino.gif','/practice/assets/haiku-characters/cat.png','/lesson-font.woff2','/lesson-font.ttf']){
  const response=await fetch(base+file),cache=response.headers.get('Cache-Control');await response.arrayBuffer();report.headers.push({file,status:response.status,cache});
  if(/lesson-font/.test(file))assert.equal(response.status,404);else{assert.equal(response.status,200,file);if(/\.(png|webp|gif)$/.test(file))assert.equal(cache,'public, max-age=86400',file);else assert(!/immutable|max-age=31536000/.test(cache||''),file)}
 }
 check('static cache, HTML browsing, removed fonts',{responses:report.headers.length});report.fixture=await(await fetch(base+'/__fixture')).json();assert.equal(report.fixture.externalCalls,0);report.ok=true;
}catch(error){report.error=error.stack;process.exitCode=1;console.error(error)}finally{fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'1120-local-api.json'),JSON.stringify(report,null,2));}})();
