'use strict';
// 저장 공간 수정(A: 예전 수업 큰 칸 정리, B: 브라우저 저장 실패해도 게시) 검증.
// 순수 함수는 node에서, 실제 화면은 로컬 Chromium + 메모리 모의 API로만 확인한다. 외부 요청·운영 DB 쓰기 0건.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const cleanup=require('../assets/room-storage-cleanup.js');
const assets=path.resolve(__dirname,'../assets'),out=path.resolve(__dirname,'../.tmp/storage-cleanup'),port=19497;
fs.mkdirSync(out,{recursive:true});
const report={checks:[],errors:[],external:[],productionWrites:0};
const check=name=>{report.checks.push(name);console.log('PASS '+name)};
const big=code=>'sherpa-room-'+code+':sherpa-grade1-practice-v1';
const NOTICE='이 기기에 저장할 자리가 부족해요. 새로고침하면 고치기가 안 될 수 있어요.';
function memoryStorage(entries={},fail=()=>false){
 const map=new Map(Object.entries(entries));
 return {map,get length(){return map.size},key(i){return [...map.keys()][i]??null},getItem(k){return map.has(k)?map.get(k):null},
  setItem(k,v){if(fail(k))throw Object.assign(Error('quota'),{name:'QuotaExceededError'});map.set(k,String(v))},removeItem(k){map.delete(k)}};
}
function smallKeys(code){return {['sherpa-room-'+code+':sherpa-board-work-v1']:'{"version":1}',['sherpa-room-'+code+':sherpa-grade1-best-v1']:'77',['grade1-lesson-page:'+code]:'5',['grade1-lesson-page:'+code+':teacher']:'3'}}
const fixedKeys={'sherpa-board-heart-client-v1':'c','sherpa-board-heart-change-v1':'1','scout-runner-best-v2':'999','sherpa-room-preview:sherpa-grade1-best-v1':'5','sherpa-room-preview:sherpa-grade1-practice-v1':'{}','sherpa-room-:sherpa-grade1-practice-v1':'{}','other-app-key':'x'};
function pureTests(){
 const codes=['111111','222222','333333','444444','555555'];
 // 1·2: 수업 5개 → 지금 수업 + 최근 2개만 큰 칸 유지, 작은 칸은 전부 유지
 let entries={...fixedKeys};for(const c of codes)Object.assign(entries,{[big(c)]:'GAME-'+c},smallKeys(c));
 let visits={'111111':1000,'222222':5000,'333333':4000,'444444':3000,'555555':2000};
 let storage=memoryStorage({...entries,'sherpa-room-visits-v1':JSON.stringify(visits)});
 let removed=cleanup.clean('111111',[],storage,9000);
 assert.deepEqual(removed.sort(),[big('444444'),big('555555')]);
 for(const c of ['111111','222222','333333'])assert.equal(storage.getItem(big(c)),'GAME-'+c);
 for(const c of ['444444','555555'])assert.equal(storage.getItem(big(c)),null);
 check('1. 수업 5개 중 지금 수업 + 최근 2개 큰 칸만 남고 나머지 큰 칸만 지움');
 for(const c of codes)for(const [k,v]of Object.entries(smallKeys(c)))assert.equal(storage.getItem(k),v,k);
 for(const [k,v]of Object.entries(fixedKeys))assert.equal(storage.getItem(k),v,k);
 assert.equal(JSON.parse(storage.getItem('sherpa-room-visits-v1'))['111111'],9000);
 check('2. 지워진 수업의 board-work·쪽 번호·최고점·하트·예제 최고점 등 작은 칸은 그대로');
 // 3: 방문 시각 없는 수업은 가장 오래된 것으로
 removed=cleanup.staleRoomKeys(Object.keys(entries),{'222222':10,'333333':20},'111111');
 assert.deepEqual(removed.sort(),[big('444444'),big('555555')]);
 removed=cleanup.staleRoomKeys(Object.keys(entries),{'444444':1},'111111');
 assert(!removed.includes(big('444444'))&&!removed.includes(big('111111'))&&removed.length===2);
 check('3. 방문 시각 없는 수업은 시각 0(가장 오래됨)으로 먼저 지움');
 // 4: 지금 수업은 방문 기록이 없거나 기록 쓰기가 실패해도 안 지워짐
 assert(!cleanup.staleRoomKeys(Object.keys(entries),{'222222':9,'333333':8,'444444':7,'555555':6},'111111').includes(big('111111')));
 storage=memoryStorage({...entries,'sherpa-room-visits-v1':JSON.stringify({'222222':9,'333333':8,'444444':7})},k=>k==='sherpa-room-visits-v1');
 removed=cleanup.clean('555555',[],storage,100);
 assert.equal(storage.getItem(big('555555')),'GAME-555555');assert.deepEqual(removed.sort(),[big('111111'),big('444444')]);
 storage=memoryStorage({...entries,'sherpa-room-visits-v1':'{깨진 JSON'},()=>true);
 removed=cleanup.clean('333333',[],storage,100);assert.equal(storage.getItem(big('333333')),'GAME-333333');assert.equal(removed.length,2);
 check('4. 지금 수업은 방문 기록 없음·기록 쓰기 실패·깨진 기록에도 안 지워짐');
 // 5: 튕겼다 같은 코드로 재입장 → 자료 그대로
 storage=memoryStorage({...entries,'sherpa-room-visits-v1':JSON.stringify(visits)});
 cleanup.clean('333333',[],storage,10000);const snapshot=JSON.stringify([...storage.map].filter(([k])=>k!=='sherpa-room-visits-v1'));
 assert.equal(cleanup.clean('333333',[],storage,10001).length,0);assert.equal(cleanup.clean('333333',[],storage,10002).length,0);
 assert.equal(JSON.stringify([...storage.map].filter(([k])=>k!=='sherpa-room-visits-v1')),snapshot);assert.equal(storage.getItem(big('333333')),'GAME-333333');
 check('5. 같은 코드로 다시 들어와도 지금 수업 자료·남긴 수업 그대로(순수 함수)');
 // 6: 코드 없는 입장·형식 틀린 코드는 아무것도 안 지움, 코드 없는 키는 안 지움
 for(const code of ['',null,undefined,'preview','12345','1234567','abc123','ABC-12'])assert.deepEqual(cleanup.staleRoomKeys(Object.keys(entries),{},code),[]);
 storage=memoryStorage({...entries});assert.deepEqual(cleanup.clean('',[],storage),[]);assert.equal(storage.map.size,Object.keys(entries).length);assert.equal(storage.getItem('sherpa-room-visits-v1'),null);
 removed=cleanup.staleRoomKeys(Object.keys(entries),{},'999999');
 assert(removed.every(k=>/^sherpa-room-[0-9]{6}:sherpa-grade1-practice-v1$/.test(k)));
 check('6. 코드 없는/틀린 입장은 정리 안 함, 코드 없는 키(preview·하트·예제)는 대상 아님');
 // 7: 코드 이전으로 묶인 옛/새 코드는 같은 수업
 const migrated={...entries,[big('ABCDEF')]:'OLD','sherpa-room-111111:code-migrated-from-ABCDEF':'1'};
 removed=cleanup.staleRoomKeys(Object.keys(migrated),{'222222':50,'333333':40,'444444':30,'555555':20},'111111');
 assert(!removed.includes(big('ABCDEF'))&&!removed.includes(big('111111')));
 removed=cleanup.staleRoomKeys(Object.keys(migrated),{'222222':50,'333333':40},'ABCDEF');
 assert(!removed.includes(big('111111'))&&!removed.includes(big('ABCDEF')));
 removed=cleanup.staleRoomKeys(Object.keys(migrated),{'222222':10,'ABCDEF':99,'333333':40,'444444':30},'555555');
 assert(!removed.includes(big('111111'))&&!removed.includes(big('ABCDEF'))&&!removed.includes(big('333333'))&&removed.includes(big('222222'))&&removed.includes(big('444444')));
 const noMarker={...entries,[big('ABCDEF')]:'OLD'};
 removed=cleanup.staleRoomKeys(Object.keys(noMarker),{'222222':50,'333333':40,'444444':30,'555555':20},'111111',['ABCDEF']);
 assert(!removed.includes(big('ABCDEF')));
 check('7. 코드 이전 표시(또는 서버가 알려 준 옛 코드)로 묶인 옛/새 코드는 함께 남고 최근 3개 계산에서 한 묶음');
 // 방문 기록은 30개까지만
 const many={};for(let i=0;i<40;i++)many[String(100000+i)]=i;
 const trimmed=cleanup.trimVisits(many);assert.equal(Object.keys(trimmed).length,30);assert(!('100000' in trimmed)&&'100039' in trimmed);
 storage=memoryStorage({'sherpa-room-visits-v1':JSON.stringify(many)});cleanup.clean('999999',[],storage,1e6);
 const saved=JSON.parse(storage.getItem('sherpa-room-visits-v1'));assert.equal(Object.keys(saved).length,30);assert.equal(saved['999999'],1e6);
 check('방문 기록은 최신 30개만 유지(지금 수업 포함)');
}

const mime={'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css; charset=utf-8','.ttf':'font/ttf','.png':'image/png','.webp':'image/webp','.gif':'image/gif'};
const server=http.createServer((req,res)=>{const url=new URL(req.url,'http://localhost');let rel=decodeURIComponent(url.pathname).replace(/^\//,'');if(rel==='lesson'||rel==='board')rel+='.html';if(!rel||rel.endsWith('/'))rel+='index.html';const file=path.resolve(assets,rel);if(!file.startsWith(assets+path.sep)){res.writeHead(403);return res.end()}try{res.setHeader('Content-Type',mime[path.extname(file)]||'application/octet-stream');res.setHeader('Cache-Control','no-store');res.end(fs.readFileSync(file))}catch{res.writeHead(404);res.end()}});
const sse=raw=>'data: '+JSON.stringify({choices:[{delta:{content:raw},finish_reason:'stop'}]})+'\n\ndata: [DONE]\n\n';
async function setup(browser,query='room=999999'){
 const context=await browser.newContext({viewport:{width:1280,height:900}});
 const mock={writes:[],attempts:[],item:null,owner:null,failPublish:false,deleted:new Set(),nextId:1};
 await context.route('**/*',async route=>{
  const request=route.request(),url=new URL(request.url()),p=url.pathname,method=request.method();
  if(['data:','blob:','about:'].includes(url.protocol))return route.continue();
  if(url.hostname!=='127.0.0.1'||Number(url.port)!==port){report.external.push(url.origin+p);return route.abort()}
  const json=(data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
  if(p==='/api/classroom/999999')return json({name:'저장 공간 검증',code:'999999',openPages:[1,2,3,4,5,6],canManage:false,boardVisibility:'class'});
  if(p==='/api/classroom/config')return json({authenticated:false});
  if(p==='/api/game'){const body=request.postDataJSON();if(body.mode==='title')return route.fulfill({contentType:'text/event-stream',body:sse('우주를 달리는 공룡')});return json({error:'no ai in test'},503)}
  if(p==='/api/board/session'){const body=request.postDataJSON();if(body.workId&&mock.deleted.has(body.workId))return json({code:'WORK_DELETED'},410);if(mock.item&&body.workId&&(body.workId!==mock.item.id||body.editSecret!==mock.owner.editSecret))return json({code:'ALREADY_POSTED'},403);return json({registered:!!mock.item&&!!body.workId,...(mock.item&&body.workId?{item:mock.item}:{})})}
  if(p==='/api/board/hearts')return json({items:[]});
  if(p==='/api/board'&&method==='GET')return json({items:mock.item?[mock.item]:[],nextCursor:null});
  if(p==='/api/board'&&method==='POST'||/^\/api\/board\/[a-f0-9]{32}$/.test(p)&&method==='PATCH'){
   const body=request.postDataJSON();mock.attempts.push({method,title:body.title});
   if(mock.failPublish)return json({error:'모의 저장 실패. 다시 눌러 주세요.'},503);
   if(method==='POST'){if(mock.item)return json({code:'ALREADY_POSTED'},403);mock.owner={workKey:body.workKey,editSecret:body.editSecret};mock.item={id:String.fromCharCode(96+mock.nextId++).repeat(32),revision:1,title:body.title,html:body.html,author:'가상 학생'};mock.writes.push({method,title:body.title});return json({item:mock.item})}
   if(!mock.item||p!=='/api/board/'+mock.item.id||body.editSecret!==mock.owner.editSecret)return json({error:'ownership'},403);
   if(body.expectedRevision!==mock.item.revision&&!(mock.item.title===body.title&&mock.item.html===body.html))return json({item:mock.item},409);
   Object.assign(mock.item,{title:body.title,html:body.html,revision:mock.item.revision+1});mock.writes.push({method,title:body.title});return json({item:mock.item,updated:true});
  }
  if(p.startsWith('/api/'))return json({error:'unhandled '+p},503);
  return route.continue();
 });
 context.on('page',page=>page.on('pageerror',error=>report.errors.push(error.message)));
 const page=await context.newPage();await page.goto(`http://127.0.0.1:${port}/lesson?${query}`);
 return {context,page,mock,f:await toPractice(page)};
}
async function toPractice(page){
 await page.waitForFunction(()=>document.getElementById('next')&&!document.getElementById('next').disabled);
 for(let i=0;i<4&&await page.locator('.practice-sheet').isHidden();i++)await page.locator('#next').click();
 const f=await(await page.locator('#practice').elementHandle()).contentFrame();
 await f.waitForFunction(()=>typeof html==='string'&&html.length>0&&document.querySelector('#conversation article'));return f;
}
const ready=async f=>{await f.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));await f.waitForFunction(()=>typeof working!=='undefined'&&!working)};
async function complete(f){await f.evaluate(()=>{step=8;next()});await f.getByRole('button',{name:'이대로 완성하기 ✓',exact:true}).last().click();await f.locator('.free-edit-message').last().waitFor();await ready(f)}
const form=f=>f.locator('.free-edit-message,.free-edit-finished').last();
async function resave(f){await form(f).locator('.free-resave-button').click();await ready(f);return form(f).locator('.free-save-status').textContent()}
// 이 수업(999999) 키에 대한 setItem만 QuotaExceededError로 실패시킨다. match는 프레임 안에서 평가한다.
async function quota(f,source){await f.evaluate(source=>{const original=Storage.prototype.setItem;window.__quota={match:new Function('key','count',source),counts:{}};Storage.prototype.setItem=function(key,value){const counts=window.__quota.counts;counts[key]=(counts[key]||0)+1;if(window.__quota.match(key,counts[key]))throw new DOMException('quota','QuotaExceededError');return original.call(this,key,value)}},source)}
const lastNote=f=>f.evaluate(()=>[...document.querySelectorAll('#conversation article')].map(a=>a.textContent).filter(t=>t.includes('게시판에 올렸어요')).at(-1)||'');
async function shareUpdate(f,title){
 await f.locator('.completion-actions button.primary').last().click();const dialog=f.locator('dialog.game-share-dialog');await dialog.waitFor();
 await f.waitForFunction(()=>!document.querySelector('dialog.game-share-dialog button[type=submit]').disabled);
 await dialog.locator('input[name=title]').fill(title);await dialog.locator('button[type=submit]').click();
 await f.waitForFunction(()=>/했어요! 🎉|못했어요|바뀌었어요|멈췄어요/.test(document.querySelector('dialog.game-share-dialog h2').textContent+document.querySelector('dialog.game-share-dialog [role=status]').textContent)&&!document.querySelector('dialog.game-share-dialog button[type=submit]'));
 const result={heading:await dialog.locator('h2').textContent(),status:await dialog.locator('[role=status]').textContent()};
 await dialog.getByRole('button',{name:'닫기'}).click();return result;
}
const boardKey='sherpa-room-999999:sherpa-board-work-v1',practiceKey=big('999999');

async function browserCleanup(browser){
 const {context,page,f}=await setup(browser);
 try{
  const current=await page.evaluate(k=>localStorage.getItem(k),practiceKey);assert(current&&JSON.parse(current).html.includes('<html'),'지금 수업 저장 자료 없음');
  const codes={'111111':1000,'222222':3000,'333333':2000,'444444':null};
  await page.evaluate(({codes,current,big})=>{const visits=JSON.parse(localStorage.getItem('sherpa-room-visits-v1'));for(const [c,t]of Object.entries(codes)){localStorage.setItem('sherpa-room-'+c+':sherpa-grade1-practice-v1',current);localStorage.setItem('sherpa-room-'+c+':sherpa-board-work-v1','{"version":1,"active":null,"draft":null}');localStorage.setItem('sherpa-room-'+c+':sherpa-grade1-best-v1','12');localStorage.setItem('grade1-lesson-page:'+c,'5');if(t!==null)visits[c]=t}localStorage.setItem('sherpa-room-visits-v1',JSON.stringify(visits));localStorage.setItem('scout-runner-best-v2','4321');localStorage.setItem('sherpa-room-preview:sherpa-grade1-best-v1','9')},{codes,current});
  const savedHtml=await f.evaluate(()=>html);
  await page.reload();const f2=await toPractice(page);
  const keys=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,localStorage.getItem(k)])));
  assert.equal(keys[practiceKey],current);assert.equal(keys[big('222222')],current);assert.equal(keys[big('333333')],current);
  assert.equal(keys[big('111111')],undefined);assert.equal(keys[big('444444')],undefined);
  for(const c of Object.keys(codes)){assert.equal(keys['sherpa-room-'+c+':sherpa-grade1-best-v1'],'12');assert.equal(keys['grade1-lesson-page:'+c],'5');assert(keys['sherpa-room-'+c+':sherpa-board-work-v1'])}
  assert.equal(keys['scout-runner-best-v2'],'4321');assert.equal(keys['sherpa-room-preview:sherpa-grade1-best-v1'],'9');
  assert.equal(await f2.evaluate(()=>html),savedHtml);
  check('화면: /lesson 입장 시 오래된 수업 2개 큰 칸만 지움·작은 칸 유지·지금 수업 복원 그대로');
  await page.reload();const f3=await toPractice(page);
  assert.equal(await page.evaluate(k=>localStorage.getItem(k),practiceKey),current);assert.equal(await f3.evaluate(()=>html),savedHtml);
  assert.equal(await page.evaluate(()=>Object.keys(localStorage).filter(k=>k.endsWith(':sherpa-grade1-practice-v1')).length),3);
  check('5. 화면: 같은 코드로 재입장·새로고침해도 지금 수업 자료와 복원 그대로');
  await page.evaluate(current=>{localStorage.setItem('sherpa-room-555555:sherpa-grade1-practice-v1',current);localStorage.setItem('sherpa-room-666666:sherpa-grade1-practice-v1',current)},current);
  const before=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).filter(k=>k.startsWith('sherpa-room-')||k.startsWith('grade1-lesson-page:')||k==='scout-runner-best-v2').map(k=>[k,localStorage.getItem(k)])));
  await page.goto(`http://127.0.0.1:${port}/lesson?preview=1`);await page.waitForFunction(()=>document.getElementById('next')&&!document.getElementById('next').disabled);
  for(let i=0;i<4;i++)await page.locator('#next').click();await (await(await page.locator('#practice').elementHandle()).contentFrame()).waitForFunction(()=>typeof html==='string'&&html.length>0);
  const after=await page.evaluate(keys=>Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)])),Object.keys(before));
  assert.deepEqual(after,before);assert.equal(Object.keys(before).filter(k=>k.endsWith(':sherpa-grade1-practice-v1')).length,5);check('6. 화면: 코드 없이 둘러보기로 들어가면 수업 키를 하나도 지우거나 바꾸지 않음');
 }finally{await context.close()}
}
async function quotaPublish(browser){
 const {context,f,mock}=await setup(browser);
 try{
  await quota(f,"return key.startsWith('sherpa-room-999999:')");
  await complete(f);
  assert.equal(mock.writes.length,1);assert.equal(mock.writes[0].method,'POST');
  const note=await lastNote(f);assert(note.startsWith('게시판에 올렸어요! 제목: 우주를 달리는 공룡'),note);assert(note.endsWith(NOTICE),note);
  assert.equal(await f.evaluate(()=>[...document.querySelectorAll('#conversation article.error')].length),0);
  assert.equal(await f.evaluate(k=>localStorage.getItem(k),boardKey),null);
  assert.deepEqual(await f.evaluate(()=>[classroomWorkClient.current()?.id,classroomWorkClient.storageFailed]),[mock.item.id,true]);
  check('8. QuotaExceededError 상황에서 완성 → 서버 POST 나감·성공 문구 + 안내 한 줄(오류 스타일 아님)·소유권은 메모리');
  const id=mock.item.id;let status=await resave(f);
  assert.equal(status,'기존 게시물에 다시 저장했어요.'+NOTICE);assert.equal(mock.writes.at(-1).method,'PATCH');assert.equal(mock.item.id,id);
  assert.equal(await form(f).locator('.free-save-status.error').count(),0);
  check('8. 같은 탭에서 다시 저장하기 → 같은 게시물 PATCH 성공 + 안내 한 줄');
  const result=await shareUpdate(f,'새 제목 공룡');
  assert.equal(result.heading,'수정 내용을 업데이트했어요! 🎉');assert.equal(result.status,'6페이지 게시판에서도 내 게임을 확인할 수 있어요.'+NOTICE);
  assert.equal(mock.item.title,'새 제목 공룡');assert.equal(mock.item.id,id);assert.equal(mock.writes.at(-1).method,'PATCH');
  check('8. 같은 탭에서 수정 내용 업데이트 창 → PATCH 성공 + 안내 한 줄');
  // 교사가 지운 뒤에도 같은 탭 메모리 소유권으로 재등록
  mock.deleted.add(id);mock.item=null;mock.owner=null;status=await resave(f);
  assert.equal(mock.writes.at(-1).method,'POST');assert.notEqual(mock.item.id,id);assert(status.endsWith(NOTICE),status);
  check('8. 저장 실패 중 교사 삭제 뒤 다시 저장 → 새 게시물로 재등록');
 }finally{await context.close()}
 const failed=await setup(browser);
 try{
  await quota(failed.f,"return key.startsWith('sherpa-room-999999:')");failed.mock.failPublish=true;await complete(failed.f);
  const text=await failed.f.evaluate(()=>[...document.querySelectorAll('#conversation article.error')].at(-1)?.textContent||'');
  assert(text.startsWith('모의 저장 실패. 다시 눌러 주세요.'),text);assert(!text.includes(NOTICE));assert.equal(failed.mock.item,null);
  check('8. 저장 실패 + 서버 게시 실패 → 기존 오류 문구 그대로, 안내 줄 없음');
 }finally{await failed.context.close()}
 const retry=await setup(browser);
 try{
  // 소유권 초안 쓰기만 1번 실패 → 서버 응답 뒤 다시 저장 성공 → 안내 줄 없음
  await quota(retry.f,"return key==='sherpa-room-999999:sherpa-board-work-v1'&&count===1");await complete(retry.f);
  assert.equal(retry.mock.writes.length,1);const note=await lastNote(retry.f);assert(!note.includes(NOTICE),note);
  const stored=JSON.parse(await retry.f.evaluate(k=>localStorage.getItem(k),boardKey));assert.equal(stored.active.id,retry.mock.item.id);
  assert.equal(await retry.f.evaluate(()=>classroomWorkClient.storageFailed),false);
  check('8. 소유권 초안 저장 실패 → 메모리로 게시 → 서버 응답 뒤 재저장 성공이면 안내 줄 없음');
 }finally{await retry.context.close()}
}
async function normalFlow(browser){
 const {context,f,mock}=await setup(browser);
 try{
  await complete(f);assert.equal(mock.writes.length,1);const note=await lastNote(f);assert.equal(note,'게시판에 올렸어요! 제목: 우주를 달리는 공룡');
  const stored=JSON.parse(await f.evaluate(k=>localStorage.getItem(k),boardKey));assert.equal(stored.active.id,mock.item.id);
  assert.equal(JSON.parse(await f.evaluate(k=>localStorage.getItem(k),practiceKey)).complete,true);
  assert.equal(await resave(f),'기존 게시물에 다시 저장했어요.');assert.equal(mock.writes.at(-1).method,'PATCH');
  const result=await shareUpdate(f,'정상 제목');assert.equal(result.status,'6페이지 게시판에서도 내 게임을 확인할 수 있어요.');assert.equal(mock.item.title,'정상 제목');
  const id=mock.item.id;mock.deleted.add(id);mock.item=null;mock.owner=null;
  assert.equal(await resave(f),'게시판에 저장했어요.');assert.notEqual(mock.item.id,id);assert.equal(mock.writes.at(-1).method,'POST');
  assert.equal(await f.evaluate(()=>classroomWorkClient.storageFailed),false);
  check('9. 저장 정상: 게시·다시 저장·업데이트·교사 삭제 뒤 재등록 문구와 요청이 기존과 같음(안내 줄 없음)');
 }finally{await context.close()}
}
(async()=>{
 pureTests();
 const {chromium}=require(path.resolve(__dirname,'../../../86_공룡2_QR크게보기/node_modules/playwright'));
 await new Promise(r=>server.listen(port,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{await browserCleanup(browser);await quotaPublish(browser);await normalFlow(browser);assert.deepEqual(report.external,[]);assert.deepEqual(report.errors,[]);check('브라우저 예외·외부 요청 0건');report.ok=true}
 finally{fs.writeFileSync(path.join(out,'results.json'),JSON.stringify(report,null,2));await browser.close();await new Promise(r=>server.close(r))}
})().catch(error=>{console.error(error);process.exitCode=1});
