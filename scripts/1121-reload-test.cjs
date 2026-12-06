'use strict';
// 수업 코드 모드에서 새로고침해도 쪽·단계·고른 주인공이 이어지는지 로컬 Wrangler(모의 D1·모의 AI)로 확인한다.
// 외부 요청은 모두 막는다. 운영 사이트에는 요청하지 않는다.
const path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.resolve(__dirname,'../../../70_검수/node_modules/playwright'));
const base=process.env.BASE||'http://127.0.0.1:19120',room='112020',otherRoom='112022';
const key=code=>'sherpa-room-'+code+':sherpa-grade1-practice-v1';
let passed=0;const pass=name=>{passed++;console.log('PASS '+name)};
async function context(browser,teacher=false){
 const ctx=await browser.newContext({viewport:{width:1280,height:648},hasTouch:true});
 if(teacher)await ctx.addCookies([{name:'lounge_teacher',value:'a'.repeat(64),domain:'127.0.0.1',path:'/api/classroom',expires:Date.now()/1000+86400,httpOnly:true,sameSite:'Strict'}]);
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());return ['data:','blob:','about:'].includes(u.protocol)||u.origin===base?r.continue():r.abort()});
 return ctx;
}
async function practiceFrame(p){
 await p.locator('#practice').waitFor({state:'visible'});
 const f=await(await p.locator('#practice').elementHandle()).contentFrame();
 await f.waitForLoadState('networkidle');
 await f.waitForFunction(()=>typeof html==='string'&&html.length>0&&document.querySelector('#conversation article'));
 return f;
}
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});const errors=[];
 try{
  const teacher=await context(browser,true);
  const r=await teacher.request.patch(base+'/api/classroom/'+room,{headers:{Origin:base},data:{maxPage:6,openAllStages:true}});assert(r.ok(),'fixture PATCH '+r.status());
  const ctx=await context(browser);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
  const p=await ctx.newPage();
  await p.goto(base+'/lesson?room='+room,{waitUntil:'networkidle'});
  await p.waitForFunction(()=>typeof openPages!=='undefined'&&openPages.length>0);
  await p.evaluate(()=>{page=5;savePage();render()});
  let f=await practiceFrame(p);
  assert.equal(await f.evaluate(()=>step),0);
  // 실제 진행 경로(advanceStage → next → rememberPractice)로 3단계까지 간다.
  await f.evaluate(()=>{selectedChoices.hero='로봇';advanceStage();advanceStage()});
  const saved=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(room));
  assert.equal(saved.version,1);assert.equal(saved.step,2);assert.equal(saved.choices.hero,'로봇');
  pass('수업 코드별 브라우저 저장소에 단계·주인공 저장 ('+key(room)+')');

  await p.reload({waitUntil:'networkidle'});
  await p.waitForFunction(()=>typeof openPages!=='undefined'&&openPages.length>0);
  assert.equal(await p.evaluate(()=>page),5);pass('새로고침 후 수업 5쪽(실습)으로 돌아옴');
  f=await practiceFrame(p);
  const resumed=await f.evaluate(()=>({step,hero:selectedChoices.hero,progress:$('progress').textContent,furthestStage}));
  assert.deepEqual(resumed,{step:2,hero:'로봇',progress:'3 / 9 단계',furthestStage:2});
  pass('새로고침 후 3단계·주인공(로봇) 그대로 이어짐');

  // 다른 수업 코드는 섞이지 않는다.
  const other=await ctx.newPage();await other.goto(base+'/practice/index.html?course=1&room='+otherRoom,{waitUntil:'networkidle'});
  await other.waitForFunction(()=>typeof html==='string'&&html.length>0&&document.querySelector('#conversation article'));
  // 새 수업 화면은 열자마자 자기 코드 칸에 1단계 상태를 저장한다. 원래 수업 칸은 그대로여야 한다.
  assert.deepEqual(await other.evaluate(([mine,theirs])=>{const a=JSON.parse(localStorage.getItem(mine)),b=JSON.parse(localStorage.getItem(theirs));return {step,hero:selectedChoices.hero??null,mine:[a.step,a.choices.hero??null],theirs:[b.step,b.choices.hero]}},[key(otherRoom),key(room)]),{step:0,hero:null,mine:[0,null],theirs:[2,'로봇']});
  pass('다른 수업 코드('+otherRoom+')는 처음부터, 저장이 섞이지 않음');

  // 깨진 저장·버전 불일치는 조용히 처음부터.
  for(const [label,value] of [['깨진 JSON','{bad'],['버전 불일치',JSON.stringify({...saved,version:2})]]){
   await other.evaluate(([k,v])=>localStorage.setItem(k,v),[key(room),value]);
   await other.goto(base+'/practice/index.html?course=1&room='+room,{waitUntil:'networkidle'});
   await other.waitForFunction(()=>typeof html==='string'&&html.length>0&&document.querySelector('#conversation article'));
   assert.equal(await other.evaluate(()=>step),0);pass(label+' 저장은 오류 없이 1단계부터');
  }
  await other.close();

  // 기존 '새로 만들기'는 저장도 1단계로 덮어쓴다.
  await p.evaluate(([k,v])=>localStorage.setItem(k,v),[key(room),JSON.stringify(saved)]);
  await p.reload({waitUntil:'networkidle'});await p.waitForFunction(()=>typeof openPages!=='undefined'&&openPages.length>0);
  f=await practiceFrame(p);assert.equal(await f.evaluate(()=>step),2);
  await f.getByRole('button',{name:'새로 만들기'}).click();
  await f.getByRole('button',{name:'현재 게임 보관하고 새로 시작'}).click();
  await f.waitForFunction(()=>step===0&&$('progress').textContent==='1 / 9 단계');
  const reset=await p.evaluate(k=>JSON.parse(localStorage.getItem(k)),key(room));
  assert.equal(reset.step,0);assert.equal(reset.choices.hero,undefined);
  await p.reload({waitUntil:'networkidle'});await p.waitForFunction(()=>typeof openPages!=='undefined'&&openPages.length>0);
  f=await practiceFrame(p);assert.equal(await f.evaluate(()=>step),0);
  pass("'새로 만들기' 후에는 저장도 1단계로 바뀌고 새로고침해도 1단계");
  assert.deepEqual(errors,[]);pass('브라우저 오류 0건');
  console.log(passed+' checks passed (local only).');
 }catch(e){console.error(e);process.exitCode=1}finally{await browser.close()}
})();
