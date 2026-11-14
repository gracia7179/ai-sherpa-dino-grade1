// Real sandboxed preview, normal lesson entry, and browser persistence. No remote calls.
const fs=require('node:fs'),path=require('node:path'),http=require('node:http'),assert=require('node:assert/strict');
const {chromium}=require(path.resolve(__dirname,'../../../70_검수/node_modules/playwright'));
const root=path.resolve(__dirname,'../assets'),out=path.resolve(__dirname,'../../../outputs/highscore-fix-20261112');
const broken=process.argv.includes('--expect-broken'),checks=[];
const mime={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.png':'image/png','.ttf':'font/ttf'};
const server=http.createServer((req,res)=>{
 let p=new URL(req.url,'http://localhost').pathname;
 if(p.startsWith('/api/')){res.writeHead(404,{'Content-Type':'application/json'});res.end('{}');return;}
 if(p==='/lesson')p='/lesson.html';if(p.endsWith('/'))p+='index.html';
 const file=path.resolve(root,'.'+decodeURIComponent(p));
 if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404);res.end();return;}
 res.writeHead(200,{'Content-Type':mime[path.extname(file)]||'application/octet-stream','Cache-Control':'no-store'});res.end(fs.readFileSync(file));
});
const key=room=>'sherpa-room-'+(room||'preview')+':sherpa-grade1-best-v1';
async function frames(page){await page.frameLocator('#practice').locator('#game').waitFor();const practice=page.frames().find(f=>f.url().includes('/practice/index.html'));assert(practice);const frame=await(await practice.$('#game')).contentFrame();await frame.locator('#status').waitFor();return {practice,frame};}
async function openLesson(page,origin){await page.goto(origin+'/lesson');for(let i=0;i<4;i++)await page.locator('#next').click();return frames(page);}
async function finishedRun(practice,frame){await practice.locator('#jump').click();await frame.waitForFunction(()=>document.getElementById('status')?.textContent.startsWith('게임 종료'),{},{timeout:20000});const text=await frame.locator('#status').textContent();const score=Number(text.match(/(\d+)점/)[1]);assert(score>0);return score;}
(async()=>{
 fs.mkdirSync(out,{recursive:true});await new Promise(r=>server.listen(0,'127.0.0.1',r));const origin='http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});
 try{
  const context=await browser.newContext({viewport:{width:1280,height:900}});const network=[];await context.route('**/*',route=>{if(!route.request().url().startsWith(origin)){network.push(route.request().url());return route.abort();}return route.continue();});
  const page=await context.newPage();let {practice,frame}=await openLesson(page,origin);
  assert.equal(await practice.locator('#game').getAttribute('sandbox'),'allow-scripts');checks.push('실제 /lesson → 5쪽 진입, allow-scripts sandbox 유지');
  const score=await finishedRun(practice,frame);await page.waitForTimeout(100);
  const saved=await page.evaluate(k=>localStorage.getItem(k),key());
  if(broken){assert.equal(saved,null);assert(await frame.evaluate(()=>{try{localStorage.getItem('scout-runner-best-v2');return false}catch(e){return e.name==='SecurityError'}}));checks.push('수정 전 실제 게임 종료 점수 '+score+'점, sandbox SecurityError와 최고점 미저장 재현');await page.screenshot({path:path.join(out,'before-crash.png')});return;}
  assert.equal(Number(saved),score);checks.push('실제 게임 종료 점수 '+score+'점 저장');
  await page.screenshot({path:path.join(out,'after-crash.png')});
  ({practice,frame}=await openLesson(page,origin));assert.equal(Number(await frame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),score);checks.push('수업 화면 새로 열기 후 최고점 복원');
  await practice.locator('#restart').click();await page.waitForTimeout(150);({practice,frame}=await frames(page));assert.equal(Number(await frame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),score);checks.push('다시 시작 후 최고점 유지');
  await page.locator('#previous').click();await page.locator('#next').click();await page.waitForTimeout(150);({practice,frame}=await frames(page));assert.equal(Number(await frame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),score);checks.push('4쪽 이동 후 5쪽 재진입 최고점 유지');
  const token=await practice.evaluate(()=>practiceScoreToken);
  await page.evaluate(({token})=>document.getElementById('practice').contentWindow.postMessage({channel:'grade1-best-score',token,score:999999},'*'),{token});await page.waitForTimeout(50);assert.equal(Number(await page.evaluate(k=>localStorage.getItem(k),key())),score);checks.push('부모 창이 위조한 메시지 거부: 현재 게임 iframe source 확인');
  for(const value of [-1,NaN,Infinity,'999999',1.5,Number.MAX_SAFE_INTEGER+1])await frame.evaluate(({token,value})=>parent.postMessage({channel:'grade1-best-score',token,score:value},'*'),{token,value});
  await frame.evaluate(()=>parent.postMessage({channel:'grade1-best-score',token:'previous-preview',score:999999},'*'));await page.waitForTimeout(50);assert.equal(Number(await page.evaluate(k=>localStorage.getItem(k),key())),score);checks.push('음수·NaN·무한대·문자열·소수·안전 범위 밖 및 오래된 미리보기 토큰 거부');
  await frame.evaluate(s=>localStorage.setItem('scout-runner-best-v2',String(Math.max(0,s-1))),score);await page.waitForTimeout(50);assert.equal(Number(await page.evaluate(k=>localStorage.getItem(k),key())),score);checks.push('낮은 점수로 최고점 덮어쓰기 방지');
  await frame.evaluate(()=>localStorage.setItem('unrelated-storage-key','test'));assert.equal(await frame.evaluate(()=>localStorage.getItem('unrelated-storage-key')),null);assert.equal(await page.evaluate(()=>localStorage.getItem('unrelated-storage-key')),null);checks.push('게임에 임의 localStorage 키 접근·저장 권한을 주지 않음');
  const oldToken=token;await practice.locator('#restart').click();await page.waitForTimeout(150);({practice,frame}=await frames(page));await frame.evaluate(t=>parent.postMessage({channel:'grade1-best-score',token:t,score:999999},'*'),oldToken);await page.waitForTimeout(50);assert.equal(Number(await page.evaluate(k=>localStorage.getItem(k),key())),score);checks.push('재생성 전 미리보기 토큰 거부');
  // Existing saved HTML carries the old embedded engine. It must work without being rewritten.
  const legacyHtml=await practice.evaluate(()=>html);
  await page.evaluate(({html,key})=>{localStorage.setItem('sherpa-room-123456:sherpa-grade1-practice-v1',JSON.stringify({version:1,html,step:0,complete:false}));localStorage.setItem(key,'4321');localStorage.setItem('scout-runner-best-v2','98765');},{html:legacyHtml,key:key('123456')});
  await page.goto(origin+'/practice/index.html?course=1&room=123456');practice=page.mainFrame();frame=await(await page.$('#game')).contentFrame();await frame.locator('#status').waitFor();assert.equal(Number(await frame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),4321);checks.push('기존 저장 HTML 엔진을 수정하지 않고 수업별 최고점 복원');
  await frame.evaluate(()=>localStorage.setItem('scout-runner-best-v2','5432'));await page.waitForTimeout(50);assert.equal(Number(await page.evaluate(k=>localStorage.getItem(k),key('123456'))),5432);
  await page.reload();frame=await(await page.$('#game')).contentFrame();await frame.locator('#status').waitFor();assert.equal(Number(await frame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),5432);checks.push('기존 저장 HTML의 최고점 갱신·새로고침 유지');
  await page.goto(origin+'/practice/index.html?course=1&room=654321');frame=await(await page.$('#game')).contentFrame();await frame.locator('#status').waitFor();assert.equal(Number(await frame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),0);assert.equal(Number(await page.evaluate(k=>localStorage.getItem(k),key())),score);assert.equal(await page.evaluate(()=>localStorage.getItem('scout-runner-best-v2')),'98765');checks.push('수업 간·둘러보기·4쪽 원본 게임 기록 격리');
  await page.goto(origin+'/practice/index.html?course=1&room=abcdef');frame=await(await page.$('#game')).contentFrame();await frame.locator('#status').waitFor();assert.equal(Number(await frame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),0);await frame.evaluate(()=>localStorage.setItem('scout-runner-best-v2','222'));await page.waitForTimeout(50);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key('ABCDEF')),'222');
  await page.goto(origin+'/practice/index.html?course=1&room=ABCDEF');frame=await(await page.$('#game')).contentFrame();await frame.locator('#status').waitFor();assert.equal(Number(await frame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),222);assert.equal(Number(await page.evaluate(k=>localStorage.getItem(k),key())),score);assert.equal(await page.evaluate(k=>localStorage.getItem(k),key('123456')),'5432');checks.push('기존 A~F 영문 반 코드 지원·대소문자 통합·다른 반/둘러보기 격리');
  const other=await browser.newContext();const otherPage=await other.newPage();await otherPage.goto(origin+'/practice/index.html?course=1&room=123456');const otherFrame=await(await otherPage.$('#game')).contentFrame();await otherFrame.locator('#status').waitFor();assert.equal(Number(await otherFrame.evaluate(()=>localStorage.getItem('scout-runner-best-v2'))),0);await other.close();checks.push('다른 브라우저 저장소와 격리');
  // A blocked host storage must not prevent the game from running.
  const blocked=await browser.newContext();await blocked.addInitScript(()=>{Object.defineProperty(window,'localStorage',{get(){throw new DOMException('blocked','SecurityError')}})});const blockedPage=await blocked.newPage();await blockedPage.goto(origin+'/practice/index.html?course=1');const blockedFrame=await(await blockedPage.$('#game')).contentFrame();await blockedFrame.locator('#status').waitFor();await finishedRun(blockedPage.mainFrame(),blockedFrame);await blocked.close();checks.push('부모 저장소 차단 시에도 게임 정상 종료');
  assert.equal(network.length,0);checks.push('원격 서비스·AI·운영 DB 요청 없음');
 }finally{await browser.close();}
})().catch(e=>{console.error(e.stack);process.exitCode=1}).finally(()=>{server.close();fs.writeFileSync(path.join(out,broken?'baseline-test.json':'browser-test.json'),JSON.stringify({checks,ok:!process.exitCode},null,2));console.log(JSON.stringify({checks,ok:!process.exitCode}));});
