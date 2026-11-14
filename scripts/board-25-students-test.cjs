'use strict';
// Only the missing multi-student scenario: no browser, AI, live D1 or HTTP server.
const fs=require('node:fs'),path=require('node:path');
const helper=fs.readFileSync(path.join(__dirname,'modular-phase6-board-server-test.cjs'),'utf8').split('(async()=>{')[0];
const scenario=String.raw`
// D1 batch is an atomic transaction. The original single-request test adapter
// yields inside BEGIN/COMMIT; concurrent calls would nest transactions on its
// single SQLite connection. Execute each batch synchronously before yielding,
// while real request handlers still interleave at their original awaits.
MemoryD1.prototype.batch=async function(statements){
 this.sqlite.exec('BEGIN');try{
  const results=statements.map(statement=>{const result=this.execute(statement.sql,statement.values,'run');return {success:true,meta:{changes:Number(result.changes),last_row_id:Number(result.lastInsertRowid)}};});
  this.sqlite.exec('COMMIT');return results;
 }catch(error){this.sqlite.exec('ROLLBACK');throw error;}
};
report.scope='Unmodified current Worker fetch/handlers/SQL; 25 independent synthetic board cookies + workKey + editSecret; in-memory SQLite D1 adapter with atomic batches. Promise.all handler concurrency, not Cloudflare load or 25 physical browsers.';
report.students=25;report.stages=[];report.mocking=['Only Cloudflare D1 binding replaced by in-memory SQLite using original SQL and atomic batch transactions','ESM imports/export wrapper removed for vm; Worker business logic unchanged','External fetch throws; no credentials, production DB or AI binding available','Synthetic valid game HTML is supplied directly, not AI-generated'];
const people=Array.from({length:25},(_,i)=>({number:i+1,label:String(i+1).padStart(2,'0'),secret:createHash('sha256').update('local-only-student-secret-'+i).digest('hex'),workKey:createHash('sha256').update('local-only-work-key-'+i).digest('hex').slice(0,32)}));
const html=(student,version)=>'<!doctype html><html lang="ko"><body><canvas id="game"></canvas><script>window.student='+student.number+';window.version='+version+';</script></body></html>';
const title=(student,version)=>'가상 학생 '+student.label+' 게임 '+version;
async function parallel(name,action){let active=0,maximum=0;const started=Date.now();const results=await Promise.all(people.map(async(student,index)=>{active++;maximum=Math.max(maximum,active);try{return await action(student,index);}finally{active--;}}));report.stages.push({name,requests:25,maxInFlight:maximum,statusCounts:results.reduce((counts,result)=>(counts[result.status]=(counts[result.status]||0)+1,counts),{}),elapsedMs:Date.now()-started});assert.equal(maximum,25);return results;}
async function verifyStudents(){
 const rows=await parallel('25-owner-requery',student=>request('/api/board/'+student.id+'?room=999999&scope=room','GET',undefined,{cookie:student.cookie}));
 rows.forEach((result,index)=>{const student=people[index];assert.equal(result.status,200);assert.equal(result.data.item.id,student.id);assert.equal(result.data.item.title,title(student,2));assert.equal(result.data.item.html,html(student,2));assert.equal(result.data.item.revision,2);});
}
(async()=>{try{
 const sessions=await parallel('distinct-sessions',()=>request('/api/board/session?room=999999','POST',{}, {cookie:false}));
 sessions.forEach((result,index)=>{assert.equal(result.status,200);assert.equal(result.data.registered,false);people[index].cookie=result.headers.get('Set-Cookie').split(';')[0];});
 assert.equal(new Set(people.map(student=>student.cookie)).size,25);assert.equal(new Set(people.map(student=>student.secret)).size,25);assert.equal(new Set(people.map(student=>student.workKey)).size,25);check('25 independent server-issued ownership cookies and distinct work keys/secrets');
 const created=await parallel('simultaneous-create',student=>post({title:title(student,1),html:html(student,1),workKey:student.workKey,editSecret:student.secret},{cookie:student.cookie}));
 created.forEach((result,index)=>{assert.equal(result.status,201,JSON.stringify(result.data));assert.equal(result.data.item.revision,1);people[index].id=result.data.item.id;});
 assert.equal(new Set(people.map(student=>student.id)).size,25);assert.equal(count(),25);assert.equal(classroom.row('SELECT COUNT(*) count FROM classroom_board_owners').count,25);assert.equal(artworks.row('SELECT COUNT(*) count FROM works').count,25);
 people.forEach(student=>{const stored=classroom.row('SELECT * FROM classroom_works WHERE id=?',student.id);assert.equal(stored.html,html(student,1));assert.equal(stored.edit_secret_hash,createHash('sha256').update(student.secret).digest('hex'));});check('25 simultaneous creates produce exactly 25 unique owned works and 25 public copies');
 const changed=await parallel('simultaneous-distinct-update',student=>request('/api/board/'+student.id+'?room=999999','PATCH',{title:title(student,2),html:html(student,2),editSecret:student.secret,expectedRevision:1},{cookie:student.cookie}));
 changed.forEach((result,index)=>{assert.equal(result.status,200,JSON.stringify(result.data));assert.equal(result.data.item.id,people[index].id);assert.equal(result.data.item.revision,2);});check('25 simultaneous owner updates each advance their own revision exactly once');
 await verifyStudents();check('25 API rereads preserve every distinct updated title and HTML without loss or cross-overwrite');
 const rejected=await parallel('other-student-update-denied',(student,index)=>{const target=people[(index+1)%25];return request('/api/board/'+target.id+'?room=999999','PATCH',{title:'교차 수정 금지',html:html(student,99),editSecret:target.secret,expectedRevision:2},{cookie:student.cookie});});
 rejected.forEach(result=>{assert.equal(result.status,403);assert.equal(result.data.code,'ALREADY_POSTED');});check('25 cyclic cross-student PATCH attempts are denied even with target editSecret because owner cookies belong to other works');
 await verifyStudents();assert.equal(count(),25);assert.equal(classroom.row('SELECT COUNT(*) count FROM classroom_board_owners').count,25);people.forEach(student=>{const token=student.cookie.split('=')[1],ownerHash=createHash('sha256').update(token).digest('hex');assert.equal(classroom.row('SELECT work_id FROM classroom_board_owners WHERE room_code=? AND owner_hash=?','999999',ownerHash).work_id,student.id);});check('Every work and ownership mapping remains unchanged after all 25 denied cross-student writes');
 let cursor=null,list=[],pages=0;do{const result=await request('/api/board?room=999999&scope=room'+(cursor?'&cursor='+encodeURIComponent(cursor):''),'GET',undefined,{cookie:false});assert.equal(result.status,200);list.push(...result.data.items);cursor=result.data.nextCursor;pages++;assert(pages<=3);}while(cursor);
 assert.equal(list.length,25);assert.equal(new Set(list.map(item=>item.id)).size,25);assert.deepEqual(new Set(list.map(item=>item.id)),new Set(people.map(student=>student.id)));check('Paginated classroom list contains all 25 works exactly once');
 const published=await parallel('public-copy-requery',student=>request('/api/board/'+student.id+'?room=999999&scope=all','GET',undefined,{cookie:false}));
 published.forEach((result,index)=>{const student=people[index];assert.equal(result.status,200);assert.equal(result.data.item.html,html(student,2));assert.equal(result.data.item.title,title(student,2));assert.equal(result.data.item.revision,2);assert.equal(classroom.row('SELECT public_sync_pending FROM classroom_works WHERE id=?',student.id).public_sync_pending,0);});check('All 25 public board copies contain matching latest HTML/title/revision with no pending sync');
 assert.equal(report.networkCalls,0);assert.deepEqual(report.sqlErrors,[]);assert.equal(artworks.row('SELECT COUNT(*) count FROM works').count,25);check('External requests, AI calls, production DB calls and SQL errors remain zero');report.ok=true;
 }catch(error){report.ok=false;report.failure={message:error.message,stack:error.stack};throw error;}
 finally{report.tests=report.checks.length;report.sqlStatements=classroom.statements+artworks.statements;report.workerSha256=createHash('sha256').update(source).digest('hex');report.checkedAt=new Date().toISOString();report.workIds=people.map(student=>student.id).filter(Boolean);const output=path.resolve(root,'../../outputs/full-fix-20261113/low-25-students-results.json');fs.mkdirSync(path.dirname(output),{recursive:true});fs.writeFileSync(output,JSON.stringify(report,null,2));classroom.close();artworks.close();}
})().catch(error=>{console.error(error);process.exitCode=1;});
`;
new Function('require','__dirname',helper+scenario)(require,__dirname);
