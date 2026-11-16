'use strict';
// Actual Worker routes + disposable SQLite + separate teacher/student Chromium contexts.
// All external network and paid AI calls are blocked. --live uses only a newly created test room.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'..'),out=path.resolve(root,'../../outputs/stage-tools-unlock-20261116');
const {chromium}=require(path.resolve(root,'../../70_검수/node_modules/playwright'));
const live=process.argv.includes('--live'),label=live?'production':'local';
fs.mkdirSync(out,{recursive:true});
const report={checks:[],errors:[],aiCalls:0,deleted:false};
const check=name=>{report.checks.push({name,pass:true});console.log('PASS '+name)};
let fixture,server,base,browser,teacher,student,code;
async function api(endpoint,method='GET',data){const r=await teacher.request.fetch(base+endpoint,{method,headers:{Origin:base},...(data?{data}:{})});assert(r.ok(),endpoint+' HTTP '+r.status());return r.json()}
async function draw(f){await f.getByRole('button',{name:'직접 그리기',exact:true}).last().click();const c=f.locator('.grade1-pixel-editor canvas');await c.focus();await c.press('Space');await f.locator('.pixel-apply').click();await f.locator('.grade1-pixel-editor').waitFor({state:'detached'});}
async function localServer(){
 const helper=fs.readFileSync(path.join(__dirname,'modular-phase6-board-server-test.cjs'),'utf8').split('(async()=>{')[0];
 fixture=new Function('require','__dirname',helper+'\nreturn {context,env,classroom,artworks,createHash};')(require,__dirname);
 const {classroom,createHash}=fixture;
 classroom.sqlite.exec('ALTER TABLE classrooms ADD COLUMN open_mask INTEGER DEFAULT 63; ALTER TABLE classrooms ADD COLUMN created_at INTEGER DEFAULT 1; ALTER TABLE classrooms ADD COLUMN revision INTEGER DEFAULT 1; CREATE TABLE classroom_sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER);');
 const token='d'.repeat(64);classroom.sqlite.prepare('INSERT INTO classroom_sessions VALUES(?,?)').run(createHash('sha256').update(token).digest('hex'),Date.now()+3600000);
 server=http.createServer(async(req,res)=>{try{
  const url=new URL(req.url,base);
  if(url.pathname.startsWith('/api/')){const chunks=[];for await(const c of req)chunks.push(c);const body=Buffer.concat(chunks);const r=await fixture.context.worker.fetch(new Request(url,{method:req.method,headers:req.headers,...(body.length?{body}:{})}),fixture.env);res.writeHead(r.status,Object.fromEntries(r.headers));return res.end(Buffer.from(await r.arrayBuffer()))}
  const rel=url.pathname==='/lesson'?'lesson.html':url.pathname.slice(1)||'index.html',file=path.resolve(root,'assets',rel);
  if(!file.startsWith(path.join(root,'assets')+path.sep)){res.writeHead(403);return res.end()}
  res.setHeader('Content-Type',({'.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.json':'application/json; charset=utf-8','.css':'text/css'})[path.extname(file)]||'application/octet-stream');res.end(fs.readFileSync(file));
 }catch(e){res.writeHead(500);res.end(e.message)}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));base='http://127.0.0.1:'+server.address().port;
 await teacher.addCookies([{name:'lounge_teacher',value:token,url:base}]);
}
(async()=>{try{
 browser=await chromium.launch({headless:true,channel:'chrome'});teacher=await browser.newContext({viewport:{width:1280,height:900}});student=await browser.newContext({viewport:{width:800,height:1280},hasTouch:true});
 if(live){base='https://ai-sherpa-dino-grade1.yoon2566.workers.dev';assert(process.env.STAGE_TEST_TEACHER_PASSWORD,'교사 비밀번호 환경변수 누락');await api('/api/classroom/login','POST',{password:process.env.STAGE_TEST_TEACHER_PASSWORD})}else await localServer();
 for(const ctx of [teacher,student]){ctx.on('page',p=>p.on('pageerror',e=>report.errors.push(e.message)));await ctx.route('**/*',r=>{const u=new URL(r.request().url());if(u.pathname==='/api/game'){report.aiCalls++;return r.abort()}return u.origin===base||['data:','blob:','about:'].includes(u.protocol)?r.continue():r.abort()})}
 const room=await api('/api/classroom','POST',{name:'TEST_단계도구_20261116'+(live?'':'_LOCAL')});code=room.code;report.testCode=code;assert.deepEqual(room.openStages,[1,2,3,4,5,6,7,8,9]);assert.deepEqual(room.openPages,[1,2,3,4,5,6]);check('새 수업 응답: 9단계·6쪽 전체 열림');
 const t=await teacher.newPage(),s=await student.newPage();
 for(const [p,role]of [[t,'&role=teacher'],[s,'']]){await p.goto(base+'/lesson?room='+code+role,{waitUntil:'domcontentloaded'});await p.waitForFunction(()=>openStages.length===9);for(let i=0;i<4;i++)await p.locator('#next').click()}
 await t.waitForFunction(()=>teacher===true);assert.deepEqual(await t.locator('#stage-lock-tools button[data-open]').allTextContents(),Array.from({length:9},(_,i)=>(i+1)+'단계 잠그기'));check('교사 기본 버튼 1~9단계 잠그기 표시');
 const f=await(await s.locator('#practice').elementHandle()).contentFrame();await f.getByRole('button',{name:'직접 그리기',exact:true}).waitFor();
 const choose=f.getByLabel('고칠 단계'),note=f.locator('#stage-lock-note'),undo=f.getByRole('button',{name:'이전 게임으로 되돌리기',exact:true}),reset=f.getByRole('button',{name:'새로 만들기',exact:true});
 const next=()=>f.locator('.character-result-actions,.stage-result-actions').last().getByRole('button',{name:'다음 단계 →',exact:true});
 async function stage(n,open){await t.getByRole('button',{name:n+'단계 '+(open?'열기':'잠그기'),exact:true}).click();await t.getByRole('button',{name:n+'단계 '+(open?'잠그기':'열기'),exact:true}).waitFor();await f.waitForFunction(({n,open})=>openStages.includes(n)===open,{n,open});}
 await draw(f);await stage(2,false);await next().click();await note.waitFor({state:'visible'});assert.equal(await f.evaluate(()=>pendingStage),2);assert(await choose.isEnabled());assert(await undo.isDisabled());assert(await reset.isDisabled());assert.equal(await f.locator('#stage-tools').evaluate(e=>e.inert),false);await choose.focus();assert(await choose.evaluate(e=>e===document.activeElement));
 await f.evaluate(()=>updateStageTools());assert(await choose.isEnabled());assert(await undo.isDisabled());assert(await reset.isDisabled());await s.screenshot({path:path.join(out,label+'-locked.png')});check('잠긴 다음 단계 안내 중 select 포커스 가능·도구 재생성 후에도 되돌리기/새로 만들기 차단');
 await choose.selectOption('0');await note.waitFor({state:'hidden'});assert.equal(await f.evaluate(()=>pendingStage),null);assert.equal(await f.evaluate(()=>step),0);assert(await reset.isEnabled());assert(await f.getByRole('button',{name:'직접 그리기',exact:true}).last().isEnabled());assert.equal(await f.locator('[data-stage-was-disabled]').count(),0);check('열린 앞 단계 선택으로 pendingStage 해제·안내 제거·대화 버튼 복원');
 await draw(f);await next().click();await note.waitFor({state:'visible'});await stage(2,true);await note.waitFor({state:'hidden'});assert(await next().isEnabled());await next().click();assert.equal(await f.evaluate(()=>step),1);check('다시 잠긴 다음 단계 시도 후 교사가 열면 새로고침 없이 기존 버튼으로 2단계 이동');
 await stage(2,false);await note.waitFor({state:'visible'});assert(await choose.isEnabled());assert(await choose.locator('option[value="1"]').evaluate(e=>e.disabled));assert(!(await choose.locator('option[value="0"]').evaluate(e=>e.disabled)));await choose.selectOption('0');await note.waitFor({state:'hidden'});assert.equal(await f.evaluate(()=>step),0);check('현재 단계 자체가 잠겨도 열린 단계 선택 가능·잠긴 option disabled');
 if(!live){
  await stage(2,true);await choose.selectOption('1');await f.evaluate(()=>{window.__slotAI=SherpaSlotAI;window.SherpaSlotAI={...__slotAI,prepare:()=>new Promise(resolve=>window.__finishStageTest=()=>resolve({project:modularProject}))}});
  await f.getByRole('button',{name:'숲속',exact:true}).last().click();await f.waitForFunction(()=>working);assert(await choose.isDisabled());assert(await reset.isDisabled());
  await stage(2,false);await stage(2,true);assert(await choose.isDisabled());await f.evaluate(()=>__finishStageTest());await f.waitForFunction(()=>!working);assert(await choose.isEnabled());assert(await next().isEnabled());await f.evaluate(()=>window.SherpaSlotAI=__slotAI);check('실제 생성 대기 중 select 차단·교사 잠금/해제 후 결과 버튼 정상 복원');
 }
 if(!await t.getByRole('button',{name:'2단계 잠그기',exact:true}).count())await stage(2,true);
 // A real result on a later stage must allow returning to an earlier open stage.
 // Seed only progress; speed configuration and subsequent navigation use normal UI handlers.
 await f.evaluate(()=>{step=3;furthestStage=3;next()});await f.locator('#speed-range').last().fill('5');await f.getByRole('button',{name:'이걸로 정하기 ✓',exact:true}).last().click();await f.waitForFunction(()=>!working);
 await stage(5,false);await next().click();await note.waitFor({state:'visible'});assert.equal(await f.evaluate(()=>pendingStage),5);assert.equal(await f.evaluate(()=>step),3);await choose.selectOption('0');await note.waitFor({state:'hidden'});assert.equal(await f.evaluate(()=>step),0);assert.equal(await f.evaluate(()=>pendingStage),null);assert(await f.getByRole('button',{name:'직접 그리기',exact:true}).last().isEnabled());check('4단계 완료→5단계 잠김→단계 선택으로 열린 앞의 1단계 실제 이동');
 await choose.selectOption('3');await f.getByRole('button',{name:'이걸로 정하기 ✓',exact:true}).last().click();await f.waitForFunction(()=>!working);await next().click();await note.waitFor({state:'visible'});await stage(5,true);await note.waitFor({state:'hidden'});assert(await next().isEnabled());await next().click();assert.equal(await f.evaluate(()=>step),4);check('앞 단계로 복귀한 뒤 재시도·교사 5단계 열기 후 새로고침 없이 이어가기');
 // Exercise the free/legacy whole-stage editor branch without calling a model.
 await f.evaluate(()=>{freeMode=true;step=1;pendingStage=2;furthestStage=1;updateStageTools();refreshStageLock()});await stage(2,false);await choose.selectOption('0');await note.waitFor({state:'hidden'});assert.equal(await f.evaluate(()=>pendingStage),null);assert(await f.locator('.whole-stage-editor button:enabled').count());check('자유수정 전체 단계 편집 경로도 pendingStage 해제·열린 단계로 복귀');
 await f.evaluate(()=>{working=true;updateStageTools();refreshStageLock()});assert(await choose.isDisabled());const stepBefore=await f.evaluate(()=>step);await choose.evaluate(e=>{e.value='1';e.onchange()});assert.equal(await f.evaluate(()=>step),stepBefore);await f.evaluate(()=>{working=false;updateStageTools();refreshStageLock()});assert(await choose.isEnabled());check('working 중 select 비활성·직접 핸들러 호출도 이동 차단·완료 후 복원');
 await stage(2,true);await t.locator('#page-lock').click();await s.locator('#waiting').waitFor({state:'visible'});await t.locator('#page-lock').click();await s.locator('#practice').waitFor({state:'visible'});check('교사 페이지 잠금·열기 기능 유지');
 await s.screenshot({path:path.join(out,label+'-recovered.png')});assert.deepEqual(report.errors,[]);assert.equal(report.aiCalls,0);report.ok=true;
 }catch(e){report.failure=e.message;console.error(e);process.exitCode=1}finally{
  if(code&&teacher){try{const deleted=await api('/api/classroom/'+code,'DELETE');assert.equal(deleted.deleted,true);assert.equal((await student.request.get(base+'/api/classroom/'+code)).status(),404);report.deleted=true;check('확인용 수업 삭제·학생 조회 404')}catch(e){report.cleanupError=e.message;process.exitCode=1}}
  if(browser)await browser.close();if(server)await new Promise(r=>server.close(r));if(fixture){fixture.classroom.close();fixture.artworks.close()}
  fs.writeFileSync(path.join(out,label+'-results.json'),JSON.stringify(report,null,2));
 }
})();
