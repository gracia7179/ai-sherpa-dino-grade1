'use strict';
// AI에게 보내는 글칸(9단계 직접 적기, 자유 고치기, 단계 다시 고치기) 아래 개인정보 안내 한 줄이
// 1280x648과 768x1024(채팅/미리보기 탭) 화면에서 겹치지 않고 보이는지 로컬 Wrangler로 확인한다.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.resolve(__dirname,'../../../70_검수/node_modules/playwright'));
const base=process.env.BASE||'http://127.0.0.1:19120',room='112020',out=process.env.CAPTURE_DIR||'';
const text='이름·전화번호 같은 내 정보는 쓰지 마세요.';
let passed=0;const pass=name=>{passed++;console.log('PASS '+name)};
async function context(browser,width,height,teacher=false){
 const ctx=await browser.newContext({viewport:{width,height},hasTouch:true});
 if(teacher)await ctx.addCookies([{name:'lounge_teacher',value:'a'.repeat(64),domain:'127.0.0.1',path:'/api/classroom',expires:Date.now()/1000+86400,httpOnly:true,sameSite:'Strict'}]);
 await ctx.route('**/*',r=>{const u=new URL(r.request().url());return ['data:','blob:','about:'].includes(u.protocol)||u.origin===base?r.continue():r.abort()});
 return ctx;
}
async function practice(p){
 await p.goto(base+'/lesson?room='+room,{waitUntil:'networkidle'});
 await p.waitForFunction(()=>typeof openPages!=='undefined'&&openPages.length>0);
 await p.evaluate(()=>{page=5;savePage();render()});
 await p.locator('#practice').waitFor({state:'visible'});
 const f=await(await p.locator('#practice').elementHandle()).contentFrame();
 await f.waitForLoadState('networkidle');
 await f.waitForFunction(()=>typeof html==='string'&&html.length>0&&document.querySelector('#conversation article'));
 await f.waitForFunction(()=>openStages.length===9);
 return f;
}
const forms={
 '9단계 직접 적기':()=>{working=false;step=8;furthestStage=8;$('conversation').replaceChildren();customForm('✏️','직접 적기',categories[8][2])},
 '자유 고치기':()=>{working=false;step=8;furthestStage=8;$('conversation').replaceChildren();customForm('✏️','직접 적기',categories[8][2],true)},
 '단계 다시 고치기':()=>{working=false;stageReturn=null;step=8;furthestStage=8;$('conversation').replaceChildren();openWholeStageEditor(0)},
};
async function inspect(f){
 // 대화창은 자체 스크롤 영역이라, 기존 reveal()의 부드러운 스크롤이 끝난 뒤 안내 줄을 대화창 가운데로 옮겨 잰다.
 await f.waitForTimeout(900);
 return f.evaluate(async expected=>{
  const a=[...document.querySelectorAll('#conversation article')].at(-1),note=a.querySelector('.privacy-note');
  if(!note)return {missing:true};
  note.scrollIntoView({block:'center',behavior:'instant'});await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
  const r=e=>e.getBoundingClientRect(),input=a.querySelector('textarea'),help=note.nextElementSibling,buttons=[...a.querySelectorAll('.actions button')];
  const n=r(note),i=r(input),h=r(help),ar=r(a),center=document.elementFromPoint(n.left+Math.min(20,n.width/2),n.top+n.height/2);
  const style=getComputedStyle(note),helpStyle=getComputedStyle(help);
  return {text:note.textContent===expected,count:a.querySelectorAll('.privacy-note').length,
   belowInput:n.top>=i.bottom-0.5,aboveHelp:h.top>=n.bottom-0.5,buttonsBelow:buttons.every(b=>r(b).top>=n.bottom-0.5),
   inside:n.left>=ar.left-0.5&&n.right<=ar.right+0.5,height:n.height,oneLine:n.height<=parseFloat(style.lineHeight)*2+1,
   visible:center===note||note.contains(center),hit:center?center.tagName+'.'+center.className:null,fontSize:style.fontSize,color:style.color,mutedColor:helpStyle.color,
   noHorizontalScroll:document.documentElement.scrollWidth<=innerWidth};
 },text);
}
(async()=>{
 const browser=await chromium.launch({headless:true,channel:'chrome'});const errors=[];
 try{
  const teacher=await context(browser,1280,648,true);
  const r=await teacher.request.patch(base+'/api/classroom/'+room,{headers:{Origin:base},data:{maxPage:6,openAllStages:true}});assert(r.ok(),'fixture PATCH '+r.status());
  for(const [width,height] of [[1280,648],[768,1024]]){
   const ctx=await context(browser,width,height);ctx.on('page',p=>p.on('pageerror',e=>errors.push(e.message)));
   const p=await ctx.newPage(),f=await practice(p);
   for(const [name,open] of Object.entries(forms)){
    await f.evaluate(open);await f.waitForTimeout(200);
    const m=await inspect(f);
    assert(!m.missing,name+' note missing');
    for(const k of ['text','belowInput','aboveHelp','buttonsBelow','inside','oneLine','visible','noHorizontalScroll'])assert(m[k],width+'x'+height+' '+name+' '+k+' '+JSON.stringify(m));
    assert.equal(m.count,1);assert.equal(m.fontSize,'14px');assert.equal(m.color,m.mutedColor);
    if(out){fs.mkdirSync(out,{recursive:true});await p.screenshot({path:path.join(out,'1121-'+width+'x'+height+'-'+name.replaceAll(' ','')+'.png')})}
    pass(width+'x'+height+' '+name+': 글칸 아래 한 줄, 겹침·가로 넘침 없음');
   }
   if(width===768){
    // 태블릿 탭: 미리보기로 바꿨다가 채팅으로 돌아와도 그대로 보인다.
    await f.click('#preview-tab');await f.click('#chat-tab');await f.waitForTimeout(200);
    const m=await inspect(f);assert(m.visible&&m.noHorizontalScroll,JSON.stringify(m));pass('768x1024 미리보기→채팅 탭 전환 후에도 안내 보임');
   }
   await ctx.close();
  }
  assert.deepEqual(errors,[]);pass('브라우저 오류 0건');
  console.log(passed+' checks passed (local only).');
 }catch(e){console.error(e);process.exitCode=1}finally{await browser.close()}
})();
