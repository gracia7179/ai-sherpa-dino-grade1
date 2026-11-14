const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),http=require('node:http'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url');
const {createHash}=require('node:crypto');
const {chromium}=require(path.resolve(__dirname,'../../../86_공룡2_QR크게보기/node_modules/playwright'));
const target=path.resolve(process.argv[2]),kind=process.argv[3],out=path.join(target,kind==='low'?'.tmp/search-repost':'.build/search-repost-check');fs.mkdirSync(out,{recursive:true});
const helper=fs.readFileSync(path.join(__dirname,'modular-phase6-board-server-test.cjs'),'utf8').split('(async()=>{')[0];
const fixture={require,__dirname,console,Response,Request,Headers,URL,TextEncoder,TextDecoder,Uint8Array,Uint32Array,ArrayBuffer,Buffer};vm.createContext(fixture);
vm.runInContext(helper+'\nglobalThis.fixture={context,env,classroom,artworks,MemoryD1};',fixture);
const {context,env,classroom,artworks,MemoryD1}=fixture.fixture;
classroom.sqlite.exec('CREATE TABLE classroom_sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER);');
const teacher='f'.repeat(64);classroom.sqlite.prepare('INSERT INTO classroom_sessions VALUES (?,?)').run(createHash('sha256').update(teacher).digest('hex'),Date.now()+3600000);
const results=[];const pass=s=>{results.push(s);console.log('PASS '+s)};
let boardApi,origin,browser;const assets=kind==='low'?path.join(target,'assets'):kind==='high'?path.join(target,'src'):path.join(target,'src/classroom');
const htmlFile=kind==='low'?'index.html':'lounge-portal.html';
async function dispatch(request){if(kind==='low')return context.worker.fetch(request,env);const p=new URL(request.url).pathname;return p.startsWith('/api/classroom/works')?boardApi.handleAllWorkManagement(request,env):p.startsWith('/api/classroom/')?boardApi.handleClassroomWorkManagement(request,env):boardApi.handleClassroomBoard(request,env)}
const server=http.createServer(async(req,res)=>{try{
 const url=new URL(req.url,origin);if(url.pathname.startsWith('/api/')){let chunks=[];for await(const c of req)chunks.push(c);const body=Buffer.concat(chunks);const response=await dispatch(new Request(url,{method:req.method,headers:req.headers,...(body.length?{body}: {})}));res.writeHead(response.status,Object.fromEntries(response.headers));return res.end(Buffer.from(await response.arrayBuffer()))}
 if(url.pathname==='/lesson'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<p>로컬 입장 경로 확인</p>')}
 const rel=url.pathname==='/classes'?htmlFile:url.pathname==='/client.js'?(kind==='low'?'practice/':'')+'classroom-work-client.js':url.pathname.slice(1);
 if(url.pathname==='/client'){res.setHeader('Content-Type','text/html; charset=utf-8');return res.end('<html><body><script src="/client.js"></script></body></html>')}
 const file=path.resolve(assets,rel);assert(file.startsWith(assets+path.sep));res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.css')?'text/css':'text/html');res.end(fs.readFileSync(file));
 }catch(e){console.error(e);res.writeHead(500);res.end('local test error')}});
async function api(p,method='GET',body,cookie=''){const r=await fetch(origin+p,{method,headers:{Origin:origin,'Content-Type':'application/json',Cookie:cookie},...(body?{body:JSON.stringify(body)}:{})});return {status:r.status,data:await r.json(),headers:r.headers}}
(async()=>{try{
 if(kind!=='low')boardApi=await import(pathToFileURL(path.join(assets,'classroom-board-api.mjs')));
 await new Promise(r=>server.listen(0,'127.0.0.1',r));origin='http://127.0.0.1:'+server.address().port;
 browser=await chromium.launch({channel:'chrome'});const c=await browser.newContext();await c.route('**/*',r=>r.request().url().startsWith(origin)?r.continue():r.abort());const p=await c.newPage();await p.goto(origin+'/client?room=999999');
 const save=title=>p.evaluate(title=>window.classroomWorkClient.save(title,'<html><body>'+title+'</body></html>',{author:'가짜 학생'}),title);
 let saved=await save('첫 작품'),id=saved.item.id;assert.equal(saved.updated,false);pass('최초 게시 성공');
 let r=await api('/api/board/'+id+'?room=999999','DELETE',{});assert.equal(r.status,405);r=await api('/api/classroom/999999/works/'+id,'DELETE',{expectedRevision:1});assert.equal(r.status,401);pass('학생 삭제 불가·교사 인증 유지');
 const cookies=await c.cookies(),ownerCookie=cookies.find(x=>x.name.includes('board_'));assert(ownerCookie);
 const second=()=>api('/api/board?room=999999','POST',{title:'중복',html:'<html></html>',workKey:'9'.repeat(32),editSecret:'9'.repeat(64),author:'학생'},ownerCookie.name+'='+ownerCookie.value);
 r=await second();assert.equal(r.status,403);saved=await save('수정 작품');assert.equal(saved.item.id,id);assert.equal(saved.updated,true);pass('미삭제 작품 중복 차단·기존 작품 수정 성공');
 for(let i=0;i<3;i++){
  const row=classroom.row('SELECT * FROM classroom_works WHERE id=?',id);r=await api('/api/classroom/999999/works/'+id,'DELETE',{expectedRevision:row.revision},'lounge_teacher='+teacher);assert.equal(r.status,200,JSON.stringify(r.data));assert(classroom.row('SELECT deleted_at FROM classroom_works WHERE id=?',id).deleted_at);assert.equal(artworks.row('SELECT id FROM works WHERE id=?',id),undefined);
  if(i===1){await p.reload();await p.waitForFunction(()=>!window.classroomWorkClient.current());assert.match(await p.evaluate(()=>classroomWorkClient.notice),/다시 올릴/)}
  const old=id;saved=await save('재등록 '+i);id=saved.item.id;assert.notEqual(id,old);assert.equal(saved.item.revision,1);assert.equal(classroom.row('SELECT COUNT(*) n FROM classroom_works WHERE deleted_at IS NULL').n,1);assert.equal(artworks.row('SELECT deleted FROM classroom_work_sync WHERE id=?',old).deleted,1);r=await second();assert.equal(r.status,403);
 }pass('삭제·새 ID 재등록 3회, 새로고침 복구, 삭제 기록 보존·한 작품 제한');
 // Lost response draft: the stored work key must also change after its deleted POST.
 await p.evaluate(()=>{const key=Object.keys(localStorage).find(k=>k.endsWith(':sherpa-board-work-v1')),s=JSON.parse(localStorage.getItem(key));s.draft={...s.active,id:null,revision:0};s.active=null;localStorage.setItem(key,JSON.stringify(s))});
 r=await api('/api/classroom/999999/works/'+id,'DELETE',{expectedRevision:1},'lounge_teacher='+teacher);assert.equal(r.status,200);saved=await save('응답 유실 복구');assert.notEqual(saved.item.id,id);id=saved.item.id;pass('첫 게시 응답 유실 후 삭제된 임시 게시 정보 복구');
 if(kind!=='flappy'){
  const other=new MemoryD1(classroom.sqlite.prepare("SELECT sql FROM sqlite_master WHERE type='table'").all().map(r=>r.sql+';').join('\n'));
  other.sqlite.prepare('INSERT INTO classroom_sessions VALUES (?,?)').run(createHash('sha256').update(teacher).digest('hex'),Date.now()+3600000);
  env.CLASSROOM_DB=other;env.OTHER_CLASSROOM_DB=classroom;env.OTHER_CLASSROOM_ORIGIN=origin;
  r=await api('/api/classroom/works/'+id,'DELETE',{expectedRevision:1},'lounge_teacher='+teacher);assert.equal(r.status,200,JSON.stringify(r.data));assert.equal(other.row('SELECT COUNT(*) n FROM classroom_works').n,0);
  env.CLASSROOM_DB=classroom;delete env.OTHER_CLASSROOM_DB;delete env.OTHER_CLASSROOM_ORIGIN;other.close();
  saved=await save('다른 공룡 화면에서 삭제 후 재등록');assert.notEqual(saved.item.id,id);id=saved.item.id;pass('OTHER_CLASSROOM_DB 원본 삭제 후 재등록·다른 DB 작품 불변');
 }
 const tab=await c.newPage();await tab.goto(origin+'/client?room=999999');const concurrent=await Promise.all([save('동시 저장 1'),tab.evaluate(()=>classroomWorkClient.save('동시 저장 2','<html><body>둘</body></html>',{author:'가짜 학생'}))]);assert(concurrent.every(x=>x.item.id===id));assert.equal(classroom.row('SELECT COUNT(*) n FROM classroom_works WHERE deleted_at IS NULL').n,1);await tab.close();pass('같은 브라우저 두 탭 저장도 한 작품 유지');
 const privatePage=await c.newPage();await privatePage.goto(origin+'/client?room=888888');
 const privateSave=()=>privatePage.evaluate(()=>classroomWorkClient.save('우리 반 작품','<html><body>우리 반</body></html>',{author:'가짜 학생'}));
 const privateFirst=await privateSave();r=await api('/api/classroom/888888/works/'+privateFirst.item.id,'DELETE',{expectedRevision:1},'lounge_teacher='+teacher);assert.equal(r.status,200);
 const privateNext=await privateSave();assert.notEqual(privateFirst.item.id,privateNext.item.id);assert.equal(artworks.row('SELECT id FROM works WHERE id=?',privateNext.item.id),undefined);assert.equal(classroom.row('SELECT deleted_at FROM classroom_works WHERE id=?',id).deleted_at,null);await privatePage.close();pass('우리 반 게시판 재등록·공개 게시판 미노출·다른 수업 작품 보존');
 const rows=[{code:'123456',name:'춘천 Ab C 수업',createdAt:Date.now(),boardVisibility:'class'},{code:'987654',name:'예전 공룡 수업',createdAt:1,boardVisibility:'public'}];let list=rows.slice(),mutations=[];
 await c.route(origin+'/api/classroom**',async route=>{const request=route.request(),url=new URL(request.url());const respond=data=>route.fulfill({contentType:'application/json',body:JSON.stringify(data)});
  if(url.pathname==='/api/classroom/config')return respond({authenticated:true});
  if(request.method()==='DELETE'){mutations.push('delete');list=list.filter(x=>x.code!==url.pathname.split('/').at(-1));return respond({deleted:true})}
  if(request.method()==='POST'){mutations.push('create');const room={...rows[0],code:'112233',name:request.postDataJSON().name};list=[room,...list];return respond(room)}
  const paged=kind!=='low',more=url.searchParams.has('cursor');return respond({authenticated:true,rooms:paged?(more?list.slice(1):list.slice(0,1)):list,nextCursor:paged&&!more&&list.length>1?'old':null});
 });
 await p.goto(origin+'/classes');await p.locator('.class-card').first().waitFor();
 for(const width of [320,768,1440]){await p.setViewportSize({width,height:900});const input=p.getByLabel('수업 검색',{exact:true});await input.fill(' a Bc ');await p.waitForFunction(()=>document.querySelectorAll('.class-card').length===1);assert.equal(await p.locator('.class-name').textContent(),rows[0].name);await input.fill('765');await p.waitForFunction(()=>document.querySelector('.class-name')?.textContent==='예전 공룡 수업');await input.fill('없는글자');assert.equal(await p.locator('.search-empty').textContent(),'찾는 수업이 없어요');await p.getByLabel('검색어 지우기').click();assert.equal(await p.locator('.class-card').count(),2);assert(await input.evaluate(e=>e===document.activeElement));await input.fill('123');await input.fill('');assert.equal(await p.locator('.class-card').count(),2);
  const metrics=await input.evaluate(e=>({width:e.getBoundingClientRect().width,height:e.getBoundingClientRect().height,font:getComputedStyle(e).fontSize,left:e.getBoundingClientRect().left,cardLeft:document.querySelector('.class-card').getBoundingClientRect().left,overflow:document.documentElement.scrollWidth>innerWidth}));assert.equal(metrics.height,48);assert.equal(metrics.font,'16px');assert(metrics.width<=420);assert.equal(metrics.left,metrics.cardLeft);assert(!metrics.overflow);await p.screenshot({path:path.join(out,'search-'+width+'.png')});
 }pass('이름·코드 부분 검색, 공백·대소문자, 이전 수업, 빈 결과·지우기, 320/768/1440 배치');
 await p.locator('.delete-class').first().click();await p.locator('#delete-form button[type=submit]').click();await p.waitForFunction(()=>!document.querySelector('#delete-dialog').open);assert(mutations.includes('delete'));await p.locator('#create-open').click();await p.locator('#class-name').fill('새 수업');await p.locator('#create-form button[type=submit]').click();await p.waitForFunction(()=>!document.querySelector('#create-dialog').open);assert(mutations.includes('create'));await p.locator('.teacher-enter').first().click();await p.waitForURL('**/lesson?room=112233&role=teacher');pass('기존 수업 삭제·만들기·선생님 입장 버튼');
 fs.writeFileSync(path.join(out,'results.json'),JSON.stringify({kind,results,productionWrites:0,externalRequestsAllowed:false},null,2));
 }finally{await browser?.close();await new Promise(r=>server.close(r));classroom.close();artworks.close()}})().catch(e=>{console.error(e);process.exitCode=1});
