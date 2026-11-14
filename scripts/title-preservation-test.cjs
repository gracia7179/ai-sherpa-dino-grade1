'use strict';
const fs=require('node:fs'),path=require('node:path');
const helper=fs.readFileSync(path.join(__dirname,'free-edit-resave-test.cjs'),'utf8').split('(async()=>{await new Promise(resolve=>server.listen')[0];
const run=String.raw`
(async()=>{
 await new Promise(r=>server.listen(port,'127.0.0.1',r));const browser=await chromium.launch({headless:true,channel:'chrome'});
 try{
  const {context,page,f,mock}=await setup(browser);await complete(f);const id=mock.item.id,generated=mock.item.title,titleCalls=()=>mock.calls.filter(c=>c.mode==='title').length;
  assert.equal(titleCalls(),1);assert.equal(generated,'우주를 달리는 공룡');check('최초 자동게시만 AI제목1회 생성');
  await f.getByRole('button',{name:'수정 내용 업데이트',exact:true}).first().click();const dialog=f.locator('.game-share-dialog');await dialog.waitFor();assert.equal(await dialog.getByRole('textbox',{name:'게임 이름'}).inputValue(),generated);assert.equal(titleCalls(),1);
  await dialog.getByRole('textbox',{name:'게임 이름'}).fill('내가 지은 소중한 게임');await dialog.getByRole('button',{name:'수정 내용 업데이트',exact:true}).click();await dialog.getByRole('button',{name:'닫기',exact:true}).click();assert.equal(mock.item.title,'내가 지은 소중한 게임');assert.equal(mock.item.id,id);check('기존제목 모달초기값 유지·AI추가요청없음·학생 명시제목변경 저장');
  await form(f).locator('textarea').fill('작은 구름을 더해 줘');await form(f).getByRole('button',{name:'이렇게 바꾸기 ✨',exact:true}).click();await ready(f);assert.equal(mock.item.title,'내가 지은 소중한 게임');assert.equal(titleCalls(),1);check('자유수정 자동업데이트는 수동제목유지·AI제목추가요청없음');
  await f.getByLabel('고칠 단계').selectOption('4');const editor=f.locator('.whole-stage-editor').last();await f.getByLabel('원하는 새 목숨 수').selectOption('7개');await editor.getByRole('button',{name:'이 단계 적용하기 ✨',exact:true}).click();await ready(f);assert.equal(mock.item.title,'내가 지은 소중한 게임');assert.equal(mock.item.id,id);assert.equal(titleCalls(),1);check('전체HTML 단계수정 자동게시도 수동제목·동일게시물 유지');
  await page.reload();await page.waitForFunction(()=>document.getElementById('practice')?.contentWindow);const reloaded=await(await page.locator('#practice').elementHandle()).contentFrame();await reloaded.waitForFunction(()=>typeof html==='string'&&html.length>0&&practiceCompleted);await ready(reloaded);
  await reloaded.evaluate(()=>window.openGameShare(html));const reopened=reloaded.locator('.game-share-dialog');await reopened.waitFor();assert.equal(await reopened.getByRole('textbox',{name:'게임 이름'}).inputValue(),'내가 지은 소중한 게임');assert.equal(titleCalls(),1);await reopened.getByRole('button',{name:'취소',exact:true}).click();check('새로고침·재편집모달에서도 선택한제목 보존');
  mock.item.title='선생님이 확인한 제목';mock.item.revision++;const beforeWrites=mock.writes.length;
  const conflict=await reloaded.evaluate(async()=>{try{await window.autoPublishClassroomGame(html);return null}catch(e){return {status:e.status,message:e.message}}});assert.equal(conflict.status,409);assert.equal(mock.writes.length,beforeWrites);assert.equal(mock.item.title,'선생님이 확인한 제목');
  await reloaded.evaluate(()=>window.autoPublishClassroomGame(html));assert.equal(mock.item.title,'선생님이 확인한 제목');assert.equal(titleCalls(),1);check('서버에서 바뀐제목은 revision충돌로보호·최신제목수신후 재시도유지');
  await context.close();assert.deepEqual(report.errors,[]);assert.deepEqual(report.external,[]);report.ok=true;
 }finally{await browser.close();await new Promise(r=>server.close(r));fs.writeFileSync(path.join(assets,'../.tmp/title-preservation-results.json'),JSON.stringify(report,null,2));}
})().catch(e=>{console.error(e);process.exitCode=1});`;
new Function('require','__dirname',helper+run)(require,__dirname);
