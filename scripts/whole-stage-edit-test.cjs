'use strict';
const fs=require('node:fs'),path=require('node:path');
const helper=fs.readFileSync(path.join(__dirname,'free-edit-resave-test.cjs'),'utf8').split('(async()=>{await new Promise(resolve=>server.listen')[0];
const run=String.raw`
(async()=>{
 await new Promise(r=>server.listen(port,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const {context,page,f,mock}=await setup(browser);await complete(f);
  const artwork='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLbtAAAAABJRU5ErkJggg==';
  await form(f).locator('textarea').fill('41점이 되면 축하해 줘');await form(f).getByRole('button',{name:'이렇게 바꾸기 ✨',exact:true}).click();await ready(f);
  assert.equal((await state(f)).freeMode,true);assert.equal((await state(f)).freeEditsUsed,1);
  await f.evaluate(art=>{html=html.replace('</body>','<script>window.__studentBonus=41;<\/script><img hidden src="'+art+'"></body>');preview(html);rememberPractice()},artwork);
  const freeGame=(await state(f)).html,requests=[];let fail=false,invalid=false,badLives=false,hold=null;
  await context.route('**/api/game',async route=>{
   const body=route.request().postDataJSON();if(body.mode==='title')return route.fallback();requests.push(body);
   if(hold)await hold.promise;
   if(fail)return route.fulfill({status:503,contentType:'application/json',body:JSON.stringify({error:'테스트 생성 실패'})});
   let result=body.baseHtml;
   if(invalid)result='<!doctype html><html><body>broken</body></html>';
   else result=result.replace(/(<script\b[^>]*id=["']sherpa-free-project["'][^>]*>)([\s\S]*?)(<\/script>)/i,(_all,open,text,close)=>{
    const project=JSON.parse(text);project.config.initialLives=badLives?99:7;project.config.speedMultiplier=2.5;project.config.abilityId='shield';project.config.soundPreset='삐용!';project.config.itemName='바뀌면 안 되는 아이템';
    project.slots.background={mode:'default'};return open+JSON.stringify(project)+close;
   });
   const fence=String.fromCharCode(96).repeat(3);return route.fulfill({contentType:'text/event-stream',body:sse(fence+'html\n'+result+'\n'+fence)});
  });
  const current=()=>f.locator('.whole-stage-editor').last(),submit=()=>current().getByRole('button',{name:'이 단계 적용하기 ✨',exact:true});
  await f.getByLabel('고칠 단계').selectOption('4');assert.equal(await f.evaluate(()=>step),4);assert.equal(await f.getByLabel('원하는 새 목숨 수').inputValue(),'');
  await f.getByLabel('원하는 새 목숨 수').selectOption('7개');assert.equal(await current().locator('textarea').inputValue(),'목숨을 7개로 바꿔 줘.');
  await submit().click();await ready(f);let stateAfter=await state(f);assert.equal(stateAfter.freeEditsUsed,2);assert.equal(stateAfter.practiceCompleted,true);assert.equal(await f.evaluate(()=>step),8);
  assert(requests[0].baseHtml.includes('window.__studentBonus=41'));assert(requests[0].baseHtml.includes('__SHERPA_IMAGE_ASSET_0__'));assert(!requests[0].baseHtml.includes(artwork));assert(stateAfter.html.includes(artwork));assert(stateAfter.html.includes('window.__studentBonus=41'));
  const runtime=await f.evaluate(()=>JSON.parse(new DOMParser().parseFromString(html,'text/html').querySelector('#sherpa-free-project').textContent));assert.equal(runtime.config.initialLives,7);assert.equal(runtime.config.speedMultiplier,1);assert.equal(runtime.config.abilityId,'');assert.equal(runtime.config.itemName,'별');assert.equal(runtime.config.soundPreset,'default');
  assert.equal(await f.evaluate(()=>previousRevision.html),freeGame);check('자유HTML 목숨 단계수정은 실제 이전HTML·그림토큰·추가코드 보존, 나머지설정 복원, 완성상태·snapshot·1회사용');
  await f.getByRole('button',{name:'이전 게임으로 되돌리기',exact:true}).click();assert.equal((await state(f)).html,freeGame);assert.equal((await state(f)).freeEditsUsed,2);check('자유HTML 단계수정 undo는 원본 정확복원·횟수 환급 없음');
  await f.getByLabel('고칠 단계').selectOption('6');await current().getByRole('button',{name:'보호막',exact:true}).click();await submit().click();await ready(f);
  assert.equal(await f.evaluate(()=>JSON.parse(new DOMParser().parseFromString(html,'text/html').querySelector('#sherpa-free-project').textContent).config.abilityId),'shield');assert((await state(f)).html.includes('window.__studentBonus=41'));check('특별능력 단계는 새 능력 반영·원래 능력 강제복구 없음·자유기능 유지');
  for(const target of ['0','1','2','5']){await f.getByLabel('고칠 단계').selectOption(target);assert(await current().getByText('지금 그림은 게임 미리보기에서 볼 수 있어요.',{exact:false}).isVisible());await current().locator('.grid button').first().click();assert((await current().locator('textarea').inputValue()).length>0);await current().locator('textarea').fill('지금 그림의 모양은 유지하고 색만 파랗게 바꿔 줘.');assert((await state(f)).html.includes('window.__studentBonus=41'));await current().getByRole('button',{name:'고치지 않고 돌아가기',exact:true}).click();}
  check('주인공·배경·장애물·선물은 새 선택과 기존그림 부분수정 입력 제공, 취소시 원본유지');
  await f.getByLabel('고칠 단계').selectOption('1');await current().locator('textarea').fill('지금 배경에 작은 구름 하나만 추가해 줘.');
  const beforeFail=await state(f);fail=true;await submit().click();await ready(f);assert.deepEqual(await state(f),beforeFail);assert.equal(await current().locator('textarea').inputValue(),'지금 배경에 작은 구름 하나만 추가해 줘.');assert(await submit().isEnabled());fail=false;
  invalid=true;await submit().click();await ready(f);assert.deepEqual(await state(f),beforeFail);assert(await submit().isEnabled());invalid=false;check('통신 실패·유효하지 않은 HTML 재시도실패 모두 입력·게임·횟수 보존');
  const callsBefore=requests.length;await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,openStages:[1,3,4,5,6,7,8,9],teacher:false},location.origin));await f.locator('#stage-lock-note').waitFor({state:'visible'});assert(await submit().isDisabled());await submit().evaluate(e=>e.onclick());assert.equal(requests.length,callsBefore);assert.equal(await current().locator('textarea').inputValue(),'지금 배경에 작은 구름 하나만 추가해 줘.');
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,openStages:[1,2,3,4,5,6,7,8,9],teacher:false},location.origin));await f.locator('#stage-lock-note').waitFor({state:'hidden'});assert(await submit().isEnabled());check('선택한 실제 단계의 잠금으로 제출차단·직접handler호출차단·해제후입력유지');
  hold={};hold.promise=new Promise(r=>hold.release=r);await submit().click();await f.waitForFunction(()=>working);while(requests.length===callsBefore)await new Promise(r=>setTimeout(r,10));
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,openStages:[1,3,4,5,6,7,8,9],teacher:false},location.origin));await f.locator('#stage-lock-note').waitFor({state:'visible'});hold.release();hold=null;await ready(f);assert.deepEqual(await state(f),beforeFail);assert(await submit().isDisabled());
  await page.evaluate(()=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-classroom',active:true,openStages:[1,2,3,4,5,6,7,8,9],teacher:false},location.origin));await f.locator('#stage-lock-note').waitFor({state:'hidden'});assert(await submit().isEnabled());check('생성중 교사잠금도 결과적용차단·입력/횟수/게임보존·재허용후 재시도활성');
  await submit().click();await ready(f);assert.equal((await state(f)).freeEditsUsed,beforeFail.freeEditsUsed+1);assert((await state(f)).html.includes('window.__studentBonus=41'));check('실패·잠금 뒤 같은 입력 재시도 성공');
  await f.getByLabel('고칠 단계').selectOption('4');await current().getByLabel('원하는 새 목숨 수').selectOption('7개');const retainedText=await current().locator('textarea').inputValue();
  for(const size of [{width:1280,height:800},{width:800,height:1280},{width:390,height:844}]){
   await page.setViewportSize(size);await current().locator('textarea').scrollIntoViewIfNeeded();assert(await current().evaluate(e=>e.scrollWidth<=e.clientWidth+1));assert(await f.locator('#stage-tools').evaluate(e=>e.scrollWidth<=e.clientWidth+1));
   const dimensions=await current().evaluate(e=>{const rect=n=>{const r=n.getBoundingClientRect(),s=getComputedStyle(n);return {x:r.x,y:r.y,width:r.width,height:r.height,right:r.right,bottom:r.bottom,font:parseFloat(s.fontSize),line:parseFloat(s.lineHeight),marginTop:parseFloat(s.marginTop)}};return {article:rect(e),label:rect(e.querySelector('label')),select:rect(e.querySelector('select')),textarea:rect(e.querySelector('textarea')),buttons:[...e.querySelectorAll('.actions button')].map(rect)}});
   for(const field of [dimensions.select,dimensions.textarea]){assert(Math.abs(field.width-dimensions.article.width)<=2,JSON.stringify({size,dimensions}));assert(field.height>=44);assert(field.font>=18);assert(field.right<=dimensions.article.right+1)}
   assert(dimensions.textarea.height>=144);assert(dimensions.select.marginTop>=8);assert(dimensions.textarea.y>=dimensions.select.bottom+15);assert(dimensions.buttons.every(b=>b.height>=44&&b.font>=18));assert.equal(await current().getByLabel('원하는 새 목숨 수').inputValue(),'7개');assert.equal(await current().locator('textarea').inputValue(),retainedText);
   report.layouts.push({viewport:size,...dimensions});await page.screenshot({path:path.join(assets,'../.tmp/whole-stage-layout-'+size.width+'x'+size.height+'.png')});
  }
  check('1280×800·800×1280·390×844 새값select/textarea폭100%·높이44px이상·폰트18px·간격·버튼·선택/입력값보존 실측');
  await f.getByLabel('원하는 새 목숨 수').selectOption('7개');const beforeBadLives=await state(f);badLives=true;await submit().click();await ready(f);assert.deepEqual(await state(f),beforeBadLives);assert.equal(await current().locator('textarea').inputValue(),'목숨을 7개로 바꿔 줘.');assert(await submit().isEnabled());badLives=false;check('정상7개 요청에도 AI가99개를 반환하면 재검사 거부·이전게임/입력/횟수 보존');
  await f.evaluate(()=>{freeEditsUsed=10;rememberPractice();openWholeStageEditor(4)});const capped=requests.length;assert(await submit().isDisabled());await submit().evaluate(e=>e.onclick());assert.equal(requests.length,capped);assert.equal((await state(f)).freeEditsUsed,10);check('단계AI도 기존10회 제한 공유·직접클릭 우회없음');
  await context.close();assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);report.ok=true;
 }finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(assets,'../.tmp/whole-stage-edit-results.json'),JSON.stringify(report,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});`;
new Function('require','__dirname',helper+run)(require,__dirname);
