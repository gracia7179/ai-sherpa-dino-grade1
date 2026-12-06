'use strict';
// 운영 UI 변경(옆 화살표, 1~9 단계 번호 줄)이 살아 있는지와 헤더 없는 요청이 Referer가 있어도 403인지 로컬에서 확인한다.
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {chromium}=require(path.resolve(__dirname,'../../../70_검수/node_modules/playwright'));
const base='http://127.0.0.1:19120',room='112020',out=process.env.CAPTURE_DIR;fs.mkdirSync(out,{recursive:true});
(async()=>{const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const ctx=await browser.newContext({viewport:{width:1280,height:648},hasTouch:true});
  await ctx.route('**/*',r=>{const u=new URL(r.request().url());return ['data:','blob:','about:'].includes(u.protocol)||u.origin===base?r.continue():r.abort()});
  const aiHeaders=[];ctx.on('request',q=>{if(new URL(q.url()).pathname==='/api/game')aiHeaders.push({room:q.headers()['x-classroom-code'],referer:q.headers()['referer']})});
  const p=await ctx.newPage();await p.goto(base+'/lesson?room='+room,{waitUntil:'networkidle'});
  await p.waitForFunction(()=>typeof openPages!=='undefined'&&openPages.length>0);
  const side=await p.evaluate(()=>({view:document.body.classList.contains('student-view'),prev:getComputedStyle(document.getElementById('side-previous')).display,next:getComputedStyle(document.getElementById('side-next')).display,header:getComputedStyle(document.querySelector('.classroom-header')).display,paging:getComputedStyle(document.querySelector('.paging')).display}));
  assert(side.view&&side.prev==='grid'&&side.next==='grid'&&side.header==='none'&&side.paging==='none',JSON.stringify(side));
  await p.screenshot({path:path.join(out,'보완-1280x648-옆화살표.png')});console.log('PASS 학생 옆 화살표 표시, 위·아래 줄 숨김');
  const before=await p.evaluate(()=>page);await p.click('#side-next');const after=await p.evaluate(()=>page);assert.notEqual(before,after);console.log('PASS 옆 화살표로 쪽 이동 '+before+'->'+after);
  await p.evaluate(()=>{page=5;savePage();render()});await p.locator('#practice').waitFor({state:'visible'});
  const f=await(await p.locator('#practice').elementHandle()).contentFrame();await f.waitForLoadState('networkidle');await f.waitForFunction(()=>typeof html==='string'&&html.length>0);await f.evaluate(()=>{furthestStage=Math.max(furthestStage,3);updateStageTools()});await f.waitForSelector('#stage-tools .stage-step');
  const steps=await f.evaluate(()=>[...document.querySelectorAll('#stage-tools .stage-step')].map(b=>b.textContent));assert.deepEqual(steps,['1','2','3','4','5','6','7','8','9']);
  await f.evaluate(()=>{step=3;furthestStage=3;updateStageTools()});await p.waitForTimeout(300);await p.screenshot({path:path.join(out,'보완-1280x648-단계번호줄.png')});console.log('PASS 1~9 단계 번호 줄');
  assert.equal(await f.evaluate(()=>document.querySelectorAll('#stage-tools select').length),0);
  // 헤더 없이 iframe 문서에서 보낸 요청은 Referer에 room이 있어도 403
  const res=await f.evaluate(async()=>{const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'title',summary:'호환 확인'})});await r.text();return r.status});
  assert.equal(res,403);const last=aiHeaders.at(-1);assert(!last.room&&last.referer.includes('room='+room),JSON.stringify(last));console.log('PASS 헤더 없는 요청은 iframe Referer(room)가 있어도 403 (실제 브라우저)');
  const anon=await ctx.newPage();await anon.goto(base+'/lesson',{waitUntil:'networkidle'});const r2=await anon.evaluate(async()=>{const r=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'title',summary:'x'})});await r.text();return r.status});assert.equal(r2,403);console.log('PASS 수업 코드 없는 화면의 헤더 없는 요청은 403');
 }catch(e){console.error(e);process.exitCode=1}finally{await browser.close()}})();
