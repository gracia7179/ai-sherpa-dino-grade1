'use strict';
const fs=require('node:fs'),path=require('node:path');
// Reuse the existing local-only fixture: no production network or data.
const helper=fs.readFileSync(path.join(__dirname,'free-edit-resave-test.cjs'),'utf8').split('(async()=>{await new Promise(resolve=>server.listen')[0];
const run=String.raw`
(async()=>{
 await new Promise(r=>server.listen(port,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const {context,page,f,mock}=await setup(browser);await complete(f);
  const initial=await state(f);
  await f.getByLabel('고칠 단계').selectOption('4');
  await f.locator('#lives-range').fill('7');await f.getByRole('button',{name:'이걸로 정하기 ✓',exact:true}).last().click();await ready(f);
  assert.equal(await f.evaluate(()=>modularProject.config.initialLives),7);
  assert.equal(await f.evaluate(()=>modularProject.config.speedMultiplier),1);
  await f.getByLabel('고칠 단계').selectOption('4');assert.equal(await f.locator('#lives-range').last().inputValue(),'7');
  await f.locator('#lives-range').last().fill('7');await f.getByRole('button',{name:'이걸로 정하기 ✓',exact:true}).last().click();await ready(f);await f.getByRole('button',{name:'다음 단계 →',exact:true}).last().click();
  assert.equal(await f.evaluate(()=>step),8);assert.equal(await f.evaluate(()=>practiceCompleted),true);
  check('완성 후 목숨 단계만 수정하고 속도·나머지 단계 유지, 완료 화면 복귀');
  await f.getByRole('button',{name:'이전 게임으로 되돌리기',exact:true}).click();
  assert.equal((await state(f)).html,initial.html);check('직전 게임 복구');
  await f.getByRole('button',{name:'새로 만들기',exact:true}).click();await f.getByRole('button',{name:'현재 게임 보관하고 새로 시작',exact:true}).click();
  assert.equal((await state(f)).practiceCompleted,false);assert.equal(await f.evaluate(()=>step),0);
  await f.getByRole('button',{name:'이전 게임으로 되돌리기',exact:true}).click();assert.equal((await state(f)).html,initial.html);check('새로 시작과 즉시 되돌리기');
  // Save the newest state while quota fails, then verify explicit retry persists metadata too.
  await f.evaluate(()=>{window.__setItem=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k.endsWith(':sherpa-grade1-practice-v1'))throw new DOMException('quota','QuotaExceededError');return window.__setItem.call(this,k,v)};html=html.replace('</body>','<span hidden>최신 저장</span></body>');freeMode=true;freeEditsUsed=3;customRequests=['최신 요청'];rememberPractice();Storage.prototype.setItem=window.__setItem;});
  const newest=(await state(f)).html;await f.evaluate(()=>window.resaveClassroomGame(html));
  const restored=await f.evaluate(()=>window.restoreClassroomPractice());assert.equal(restored.html,newest);assert.equal(restored.freeEditsUsed,3);assert.equal(restored.freeMode,true);assert.deepEqual(restored.requests,['최신 요청']);check('저장 공간 회복 뒤 다시 저장으로 최신 HTML·자유 수정 횟수·요청 복원');
  // Parent-only live stage message, including restoration when reopened.
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,openStages:[1,2,3,4,5,6,7,8],teacher:false},location.origin));
  await f.locator('#stage-lock-note').waitFor({state:'visible'});assert.equal(await f.locator('#conversation').evaluate(el=>el.inert),false);const lockedInput=form(f).locator('textarea');await lockedInput.fill('잠겨도 입력은 보존해 주세요');const lockedCalls=mock.calls.length;assert(await form(f).getByRole('button',{name:'이렇게 바꾸기 ✨',exact:true}).isDisabled());await form(f).getByRole('button',{name:'이렇게 바꾸기 ✨',exact:true}).evaluate(e=>e.onclick());assert.equal(await lockedInput.inputValue(),'잠겨도 입력은 보존해 주세요');assert.equal(mock.calls.length,lockedCalls);
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,openStages:[1,2,3,4,5,6,7,8,9],teacher:false},location.origin));
  await f.locator('#stage-lock-note').waitFor({state:'hidden'});assert.equal(await lockedInput.inputValue(),'잠겨도 입력은 보존해 주세요');assert(await form(f).getByRole('button',{name:'이렇게 바꾸기 ✨',exact:true}).isEnabled());check('현재 제작 단계 잠금·열림, 입력·현재 게임 유지·버튼disabled·직접핸들러호출 차단');
  for(const size of [{width:1280,height:800},{width:800,height:1280}]){await page.setViewportSize(size);assert(await f.locator('#stage-tools').evaluate(e=>e.scrollWidth<=e.clientWidth+1));}
  check('태블릿 가로·세로 단계 도구 가로 넘침 없음');
  const calls=mock.calls.length;
  for(const text of ['목숨을 무한대로 해 줘','목숨 99개로 해 줘','주인공을 삭제해 줘']){await form(f).locator('textarea').fill(text);await form(f).getByRole('button',{name:'이렇게 바꾸기 ✨',exact:true}).click();assert.equal(mock.calls.length,calls);assert.equal(await form(f).locator('textarea').inputValue(),text);}
  check('무한·과도한 목숨·주인공 삭제 요청 안내와 입력 보존, AI 호출 없음');
  const reports=[];await context.route('https://ai-lounge-flappy-lesson-20261025.yoon2566.workers.dev/api/error-report',route=>{reports.push(route.request().postDataJSON());return route.fulfill({contentType:'application/json',body:JSON.stringify({ok:true,reportId:reports.at(-1).reportId})})});
  mock.failPublish=true;await save(f);assert.equal(reports.length,0);const reportButton=f.getByRole('button',{name:'정환쌤에게 보내기',exact:true}).last();await reportButton.click();await f.getByRole('button',{name:'보냈어요',exact:true}).waitFor();assert.equal(reports.length,1);assert.deepEqual(Object.keys(reports[0]).sort(),['version','game','code','stage','page','browser','viewport','touch','reportId'].sort());assert.equal(reports[0].code,'DL-SAVE');assert(await f.getByRole('button',{name:'보냈어요',exact:true}).isDisabled());mock.failPublish=false;await save(f);check('오류 신고 명시 클릭만 전송·개인정보/게임 미전송·성공후 잠금·저장 재시도 복구');
  await f.evaluate(()=>{freeMode=false;practiceCompleted=true;keepPreviousGame({html:initialGameHtml,step:8,complete:true,...practiceExtras()});});
  const beforeFailure=await f.evaluate(()=>previousRevision.html);
  const gameFrame=await(await f.locator('#game').elementHandle()).contentFrame();await gameFrame.evaluate(()=>parent.postMessage({channel:'grade1-render-error',slot:'drawHero'},'*'));
  await f.getByText('그림을 불러오지 못했어요',{exact:true}).waitFor();assert.equal((await state(f)).html,beforeFailure);check('그림 실행 오류는 직전 게임 복구와 명시 안내');
  await f.evaluate(()=>{freeMode=false;step=0;practiceCompleted=false;next()});
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,drawingAllowed:false,teacher:false},location.origin));
  await f.getByRole('button',{name:'직접 그리기',exact:true}).last().click();await f.getByText('그림판이 잠겨 있어요',{exact:true}).waitFor();assert.equal(await f.locator('.grade1-pixel-editor').count(),0);
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,drawingAllowed:true,teacher:false},location.origin));
  await f.getByRole('button',{name:'직접 그리기',exact:true}).last().click();await f.locator('.grade1-pixel-editor').waitFor();const drawing=f.locator('.grade1-pixel-editor canvas');await drawing.focus();await drawing.press('ArrowRight');await drawing.press('Space');
  const painted=await drawing.evaluate(e=>e.toDataURL());
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,drawingAllowed:false,teacher:false},location.origin));
  await drawing.press('ArrowRight');await drawing.press('Space');assert.equal(await drawing.evaluate(e=>e.toDataURL()),painted);await f.locator('.pixel-apply').click();assert(await f.locator('.grade1-pixel-editor').isVisible());assert.match(await f.locator('.pixel-message').textContent(),/잠겨/);
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,drawingAllowed:true,teacher:false},location.origin));await f.locator('.pixel-apply').click();await f.locator('.grade1-pixel-editor').waitFor({state:'detached'});check('교사 그림판 잠금은 진입·열린그림 수정·적용 차단, 재허용 후 입력그림 유지');
  await context.close();assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);
 }finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(assets,'../.tmp/full-fix-results.json'),JSON.stringify(report,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});`;
new Function('require','__dirname',helper+run)(require,__dirname);
