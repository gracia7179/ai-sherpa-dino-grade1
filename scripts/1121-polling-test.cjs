'use strict';
// 수업 화면의 수업 상태 확인 간격(학생 1.5초·선생님 5초)과 화면 숨김 시 멈춤·다시 보일 때 즉시 확인을 로컬 Wrangler로 확인한다.
const path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.resolve(__dirname,'../../../70_검수/node_modules/playwright'));
const base=process.env.BASE||'http://127.0.0.1:19120',room='112020';
let passed=0;const pass=name=>{passed++;console.log('PASS '+name)};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function open(browser,teacher){
 const ctx=await browser.newContext({viewport:{width:1280,height:648}});
 if(teacher)await ctx.addCookies([{name:'lounge_teacher',value:'a'.repeat(64),domain:'127.0.0.1',path:'/api/classroom',expires:Date.now()/1000+86400,httpOnly:true,sameSite:'Strict'}]);
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());return ['data:','blob:','about:'].includes(u.protocol)||u.origin===base?r.continue():r.abort()});
 const polls=[];ctx.on('request',q=>{const u=new URL(q.url());if(q.method()==='GET'&&u.pathname==='/api/classroom/'+room)polls.push(Date.now())});
 const p=await ctx.newPage();
 // 숨김 상태를 바꿔 볼 수 있게 document.hidden을 덮어쓴다.
 await p.addInitScript(()=>{let hidden=false;Object.defineProperty(document,'hidden',{configurable:true,get:()=>hidden});window.__setHidden=value=>{hidden=value;document.dispatchEvent(new Event('visibilitychange'))}});
 await p.goto(base+'/lesson?room='+room+(teacher?'&role=teacher':''),{waitUntil:'domcontentloaded'});
 await p.waitForFunction(()=>typeof openPages!=='undefined'&&openPages.length>0);
 return {ctx,p,polls};
}
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const s=await open(browser,false);
  let start=s.polls.length;await wait(3300);
  const studentCount=s.polls.length-start;assert(studentCount>=2&&studentCount<=3,'student polls in 3.3s: '+studentCount);
  pass('학생 화면 1.5초 간격 유지 (3.3초 동안 '+studentCount+'번)');
  await s.p.evaluate(()=>window.__setHidden(true));start=s.polls.length;await wait(3500);
  assert.equal(s.polls.length-start,0);pass('화면이 숨겨지면 3.5초 동안 0번');
  const shownAt=Date.now();await s.p.evaluate(()=>window.__setHidden(false));
  await s.p.waitForFunction(()=>true);await wait(400);
  assert(s.polls.some(t=>t>=shownAt),'no immediate poll after shown');pass('다시 보이면 바로 1번 확인');
  start=s.polls.length;await wait(3300);assert(s.polls.length-start>=2,'polling not resumed');pass('다시 보인 뒤 1.5초 간격 재개');
  await s.ctx.close();

  const t=await open(browser,true);
  await t.p.waitForFunction(()=>teacher===true);
  const first=t.polls.length;await wait(4300);
  assert.equal(t.polls.length,first,'teacher polled before 5s: '+(t.polls.length-first));
  await wait(1500);assert(t.polls.length>first,'teacher did not poll by ~5.8s');
  pass('선생님 화면 5초 간격');
  // 선생님이 바꾸면 기다리지 않고 바로 다시 읽는다(changePages → refresh).
  const before=t.polls.length;await t.p.click('#open-all');await t.p.waitForFunction(()=>document.getElementById('teacher-status').textContent==='학생 화면에 반영했어요.');
  assert(t.polls.length>before);pass('선생님 변경 직후 바로 다시 읽음');
  await t.ctx.close();
  console.log(passed+' checks passed (local only).');
 }catch(e){console.error(e);process.exitCode=1}finally{await browser.close()}
})();
