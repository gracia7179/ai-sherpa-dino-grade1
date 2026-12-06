'use strict';
// Disposable local Wrangler fixture only. Blocks every external browser request.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {chromium}=require(path.resolve(__dirname,'../../../70_검수/node_modules/playwright'));
const base='http://127.0.0.1:19120',room='112020';
const out=process.env.CAPTURE_DIR||path.resolve(__dirname,'../../../85_공룡3_모듈화/수정_1120_코드필수_글꼴/캡처');
fs.mkdirSync(out,{recursive:true});
const report={scope:'Local Wrangler/D1 with mocked upstream; no production requests',viewportCaptures:[],checks:[],measurements:[],aiRequests:[],errors:[],blockedExternal:[],fontRequests:[]};
const check=(name,details)=>{report.checks.push({name,pass:true,...(details?{details}:{})});console.log('PASS '+name)};
async function shot(page,name){await page.screenshot({path:path.join(out,name)});report.viewportCaptures.push(name)}
async function settled(f){await f.evaluate(()=>new Promise(resolve=>{let n=0;function tick(){if(++n>12)return resolve();requestAnimationFrame(tick)}requestAnimationFrame(tick)}))}
async function measure(page,label){
 const frames=[];
 for(const f of page.frames()){
  if(!f.url().startsWith(base)&&!f.url().startsWith('about:'))continue;
  const m=await f.evaluate(()=>({url:location.href,width:innerWidth,documentWidth:document.documentElement.scrollWidth,font:getComputedStyle(document.body).fontFamily,buttons:[...document.querySelectorAll('button')].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(e).visibility!=='hidden'}).map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),range=document.createRange();range.selectNodeContents(e);const t=range.getBoundingClientRect();return {id:e.id,text:e.innerText.trim(),width:r.width,height:r.height,whiteSpace:s.whiteSpace,font:s.fontFamily,fontSize:s.fontSize,scrollOverflow:e.scrollWidth>e.clientWidth+1,textOutside:t.left<r.left-1||t.right>r.right+1}})})).catch(()=>null);
  if(m)frames.push(m);
 }
 report.measurements.push({label,frames});
}
async function contextFor(browser,width,height,teacher=false){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true,acceptDownloads:true});
 if(teacher)await ctx.addCookies([{name:'lounge_teacher',value:'a'.repeat(64),domain:'127.0.0.1',path:'/api/classroom',expires:Date.now()/1000+86400,httpOnly:true,sameSite:'Strict'}]);
 await ctx.route('**/*',route=>{const u=new URL(route.request().url());if(['data:','blob:','about:','file:'].includes(u.protocol)||u.origin===base)return route.continue();report.blockedExternal.push(u.origin+u.pathname);return route.abort()});
 ctx.on('request',req=>{const u=new URL(req.url());if(/lesson-font\.(woff2|ttf)/.test(u.pathname))report.fontRequests.push(req.url());if(u.pathname==='/api/game'||u.pathname==='/api/prompt')report.aiRequests.push({url:req.url(),mode:req.postDataJSON()?.mode||'html',room:req.headers()['x-classroom-code']||'',context:width+'x'+height,method:req.method()})});
 ctx.on('page',p=>p.on('pageerror',e=>report.errors.push(e.message)));
 return ctx;
}
async function practice(page,code=room,teacher=false){
 await page.goto(base+'/lesson'+(code?'?room='+code+(teacher?'&role=teacher':''):''),{waitUntil:'networkidle'});
 await page.waitForFunction(()=>typeof openPages!=='undefined'&&openPages.length>0);
 await page.evaluate(()=>{page=5;savePage();render()});
 await page.locator('#practice').waitFor({state:'visible'});
 const f=await(await page.locator('#practice').elementHandle()).contentFrame();
 await f.waitForLoadState('networkidle');
 await f.waitForFunction(()=>typeof html==='string'&&html.length>0&&document.querySelector('#conversation article'));
 return f;
}
async function renderStage(f,n){await f.evaluate(n=>{working=false;freeMode=false;practiceCompleted=false;step=n;furthestStage=Math.max(furthestStage,n);$('conversation').replaceChildren();next()},n);await settled(f)}
async function localPatch(teacher,data){const r=await teacher.request.patch(base+'/api/classroom/'+room,{headers:{Origin:base},data});assert(r.ok(),'fixture PATCH '+r.status());return r.json()}
async function requestAllClients(f,label){
 const before=report.aiRequests.length;
 const result=await f.evaluate(async()=>{
  const modular=await SherpaSlotAI.receive({mode:'route',request:'속도를 조금 바꿔 줘'},new AbortController().signal);
  const title=await requestClassroomGameTitle('캐릭터: 공룡','공룡');
  const legacy=await receiveGameHtml({prompt:'게임을 그대로 돌려줘',baseHtml:html},new AbortController().signal);
  return {modular:!!modular.raw,title,legacy:legacy.html.includes('<html')};
 });
 const calls=report.aiRequests.slice(before);assert.equal(calls.length,3);assert(calls.every(v=>v.room===room));assert(result.modular&&result.legacy);check(label+' 3개 AI 클라이언트 room 헤더 유지',calls);
}
async function main(){
 let browser,student,teacher,portrait,anon;
 try{
  browser=await chromium.launch({headless:true,channel:'chrome'});
  teacher=await contextFor(browser,1280,648,true);student=await contextFor(browser,1280,648);
  await localPatch(teacher,{maxPage:6,openAllStages:true});
  const p=await student.newPage();await p.goto(base,{waitUntil:'networkidle'});await shot(p,'1120-1280x648-입장.png');await measure(p,'입장 1280x648');
  let f=await practice(p);
  for(let n=0;n<9;n++){await renderStage(f,n);await shot(p,'1120-1280x648-'+String(n+1).padStart(2,'0')+'단계.png');await measure(p,(n+1)+'단계 1280x648')}
  check('1280x648 실제 렌더 함수로 1~9단계 캡처(진행 상태만 테스트에서 설정)');
  await requestAllClients(f,'학생');
  await p.reload({waitUntil:'networkidle'});f=await(await p.locator('#practice').elementHandle()).contentFrame();await f.waitForFunction(()=>typeof html==='string'&&!!html);await requestAllClients(f,'학생 새로고침');
  await renderStage(f,1);await localPatch(teacher,{stage:2,open:false});await f.waitForFunction(()=>!openStages.includes(2));assert(await f.locator('#stage-lock-note').isVisible());await shot(p,'1120-1280x648-단계잠금.png');await localPatch(teacher,{stage:2,open:true});await f.waitForFunction(()=>openStages.includes(2));await requestAllClients(f,'교사 단계 잠금 해제 뒤 학생');check('단계 잠금·해제 후 room 보존');
  await renderStage(f,6);await f.getByRole('button',{name:'잠깐 무적',exact:true}).last().click();await f.waitForFunction(()=>!working);if(await f.locator('#preview-tab').isVisible())await f.locator('#preview-tab').click();await settled(f);await shot(p,'1120-1280x648-게임조작버튼.png');await measure(p,'게임 조작 버튼');
  const game=await(await f.locator('#game').elementHandle()).contentFrame();await game.waitForFunction(()=>document.querySelector('canvas'));
  await f.locator('#jump').click();await game.waitForFunction(()=>document.getElementById('status')?.textContent.includes('진행 중'));
  await f.waitForFunction(()=>!document.getElementById('special').disabled);await f.locator('#special').click();await f.waitForFunction(()=>document.getElementById('special').dataset.state==='active');
  await f.locator('#duck').dispatchEvent('pointerdown',{pointerId:1,pointerType:'touch',button:0,bubbles:true});await f.locator('#duck').dispatchEvent('pointerup',{pointerId:1,pointerType:'touch',button:0,bubbles:true});check('시작/점프·특수 실제 게임 반응, 숙이기 입력 핸들러');
  await f.locator('#expand-game').click();await f.waitForFunction(()=>document.getElementById('preview-panel').classList.contains('expanded-game'));await shot(p,'1120-1280x648-게임크게보기.png');await f.locator('#expand-game').click();check('실습 게임 크게 보기·복귀');
  const [download]=await Promise.all([p.waitForEvent('download'),f.locator('#download').click()]);const exported=path.join(out,'1120-내려받은게임.html');await download.saveAs(exported);const saved=await f.evaluate(()=>html);assert.equal(fs.readFileSync(exported,'utf8'),saved);const solo=await student.newPage();await solo.goto(pathToFileURL(exported).href);await solo.waitForFunction(()=>document.querySelector('canvas'));await shot(solo,'1120-1280x648-다운로드단독실행.png');await solo.close();check('내려받은 HTML 동일성·file 단독 실행');
  const published=await f.evaluate(()=>autoPublishClassroomGame(html,{summary:'캐릭터: 공룡',characterName:'공룡'}));assert(published?.item?.id);report.localWorkId=published.item.id;
  const board=await student.newPage();await board.goto(base+'/board?room='+room+'&work='+published.item.id,{waitUntil:'networkidle'});await board.locator('#play iframe').waitFor();const boardGame=await(await board.locator('#play iframe').elementHandle()).contentFrame();await boardGame.waitForFunction(()=>document.querySelector('canvas'));await shot(board,'1120-1280x648-게시판게임.png');await measure(board,'게시판 1280x648');await board.locator('#expand-game').click();await shot(board,'1120-1280x648-게시판크게보기.png');check('로컬 D1 게시·게시판 게임 해보기·확대');await board.close();
  const t=await teacher.newPage();const tf=await practice(t,room,true);await t.waitForFunction(()=>teacher===true);await requestAllClients(tf,'교사 role=teacher');await t.locator('#show-room-qr').click();await t.waitForFunction(()=>document.querySelector('#room-qr-image svg'));assert.equal(await t.evaluate(()=>code),room);await shot(t,'1120-1280x648-교사QR.png');await t.locator('#close-room-qr').click();check('교사 QR 생성과 room 포함 입장 주소');
  portrait=await contextFor(browser,768,1024);const tablet=await portrait.newPage();const pf=await practice(tablet);await requestAllClients(pf,'새 태블릿 컨텍스트');await shot(tablet,'1120-768x1024-수업.png');await measure(tablet,'수업 768x1024');await renderStage(pf,6);await pf.getByRole('button',{name:'잠깐 무적',exact:true}).last().click();if(await pf.locator('#preview-tab').isVisible())await pf.locator('#preview-tab').click();await shot(tablet,'1120-768x1024-게임조작버튼.png');await measure(tablet,'게임 조작 768x1024');
  anon=await contextFor(browser,1280,648);const a=await anon.newPage();const af=await practice(a,'');const before=report.aiRequests.length;await af.getByRole('button',{name:'고양이',exact:true}).last().click();await af.waitForFunction(()=>!working);await af.getByText('선생님이 알려 준 수업 코드로 들어와야 AI를 쓸 수 있어요.',{exact:false}).last().waitFor();await shot(a,'1120-1280x648-코드없는AI403.png');check('코드 없는 둘러보기 유지·AI 버튼 403 안내 표시',report.aiRequests.slice(before));
  assert.equal(report.fontRequests.length,0);check('브라우저 글꼴 파일 요청 0건');
  const overflows=report.measurements.flatMap(m=>m.frames.flatMap(f=>f.buttons.filter(b=>b.scrollOverflow||b.textOutside).map(b=>({label:m.label,url:f.url,...b}))));report.buttonOverflows=overflows;
  check('버튼 폭 측정 완료',{overflowCount:overflows.length});assert.equal(report.errors.length,0,JSON.stringify(report.errors));assert.equal(report.blockedExternal.length,0,JSON.stringify(report.blockedExternal));report.ok=true;
 }catch(error){report.ok=false;report.failure={message:error.message,stack:error.stack};console.error(error);process.exitCode=1}
 finally{for(const ctx of [anon,portrait,student,teacher])await ctx?.close().catch(()=>{});await browser?.close();fs.writeFileSync(path.join(out,'ui-results.json'),JSON.stringify(report,null,2));}
}
main();
