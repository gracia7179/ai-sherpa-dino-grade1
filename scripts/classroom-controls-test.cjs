'use strict';
const fs=require('node:fs'),path=require('node:path');
const helper=fs.readFileSync(path.join(__dirname,'modular-phase6-board-server-test.cjs'),'utf8').split('(async()=>{')[0];
const run=String.raw`
(async()=>{try{
 classroom.sqlite.exec('ALTER TABLE classrooms ADD COLUMN open_mask INTEGER DEFAULT 63; ALTER TABLE classrooms ADD COLUMN created_at INTEGER DEFAULT 1; ALTER TABLE classrooms ADD COLUMN revision INTEGER DEFAULT 1; CREATE TABLE classroom_sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER);');
 const token='d'.repeat(64);classroom.sqlite.prepare('INSERT INTO classroom_sessions VALUES(?,?)').run(createHash('sha256').update(token).digest('hex'),Date.now()+3600000);cookie='lounge_teacher='+token;
 let r=await request('/api/classroom/999999','GET');assert.equal(r.status,200);assert.deepEqual(r.data.openStages,[1,2,3,4,5,6,7,8,9]);assert.equal(r.data.autoLockAt,null);check('기존 반은 9단계 전체 열림·자동잠금 꺼짐 기본값');
 r=await request('/api/classroom/999999','PATCH',{stage:5,open:false});assert.equal(r.status,200);assert(!r.data.openStages.includes(5));assert.equal(r.data.openStages.length,8);assert.equal(r.data.openPages.length,6);check('단계 잠금은 기존 페이지 설정 유지');
 r=await request('/api/classroom/999999','PATCH',{lockAll:true});assert.deepEqual(r.data.openPages,[]);assert(!r.data.openStages.includes(5));
 r=await request('/api/classroom/999999','PATCH',{maxPage:6});assert.equal(r.data.openPages.length,6);assert(!r.data.openStages.includes(5));check('페이지 전체 잠금·전체 열림은 단계별 설정 유지');
 r=await request('/api/classroom/999999','PATCH',{drawingAllowed:false});assert.equal(r.data.drawingAllowed,false);assert.equal(r.data.openPages.length,6);assert(!r.data.openStages.includes(5));
 r=await request('/api/classroom/999999','PATCH',{drawingAllowed:true},{cookie:false});assert.equal(r.status,403);check('그림판 잠금은 학생변경 불가·단계와페이지 유지');
 r=await request('/api/classroom/999999','PATCH',{autoLockMinutes:40},{cookie:false});assert.equal(r.status,403);
 r=await request('/api/classroom/999999','PATCH',{stage:5,open:true},{cookie:false});assert.equal(r.status,403);check('학생이 직접 단계 잠금·자동잠금 변경 불가');
 const timerRevision=(await request('/api/classroom/999999','GET')).data.revision;
 r=await request('/api/classroom/999999','PATCH',{autoLockMinutes:40});assert.equal(r.status,200);assert(r.data.autoLockAt>Date.now()+2390000);assert.equal(r.data.revision,timerRevision+1);
 r=await request('/api/classroom/999999','GET',{},{cookie:false});assert.equal(r.data.autoLockAt,null); // replaced below: GET has no body
 }finally{classroom.close();artworks.close();}})().catch(e=>{console.error(e);process.exitCode=1});`;
const corrected=run.replace("r=await request('/api/classroom/999999','GET',{},{cookie:false});assert.equal(r.data.autoLockAt,null); // replaced below: GET has no body",String.raw`
 r=await request('/api/classroom/999999','GET',undefined,{cookie:false});assert(r.data.autoLockAt>Date.now());check('예약 자동잠금은 학생과 선생님 화면이 공유');
 r=await request('/api/classroom/999999','PATCH',{autoLockMinutes:0});assert.equal(r.data.autoLockAt,null);assert.equal(r.data.openPages.length,6);assert.equal(r.data.revision,timerRevision+2);check('자동잠금 취소는 페이지를 잠그지 않음·시작과취소 revision 증가');
 await request('/api/classroom/999999','PATCH',{autoLockMinutes:1});classroom.sqlite.prepare('UPDATE classroom_auto_locks SET lock_at=?').run(Date.now()-1000);
 const oldRevision=classroom.row('SELECT revision FROM classrooms WHERE code=?','999999').revision;
 r=await request('/api/classroom/999999','GET',undefined,{cookie:false});assert.deepEqual(r.data.openPages,[]);assert.equal(r.data.autoLockAt,null);assert(!r.data.openStages.includes(5));
 r=await request('/api/classroom/999999','GET');assert.equal(r.data.revision,oldRevision+1);check('만료 뒤 서버 잠금 적용·단계 설정 유지·중복 폴링 중복 갱신 없음');
 for(const minutes of [-1,241,1.5,'40'])assert.equal((await request('/api/classroom/999999','PATCH',{autoLockMinutes:minutes})).status,400);
 for(const stage of [0,10,1.5])assert.equal((await request('/api/classroom/999999','PATCH',{stage,open:true})).status,400);
 assert.deepEqual(report.sqlErrors,[]);check('잘못된 설정 거부·실제 SQL 오류 없음');
 fs.mkdirSync(path.join(root,'.tmp'),{recursive:true});fs.writeFileSync(path.join(root,'.tmp/classroom-controls-results.json'),JSON.stringify(report,null,2));`);
new Function('require','__dirname',helper+corrected)(require,__dirname);
