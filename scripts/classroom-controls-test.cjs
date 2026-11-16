'use strict';
const fs=require('node:fs'),path=require('node:path');
const helper=fs.readFileSync(path.join(__dirname,'modular-phase6-board-server-test.cjs'),'utf8').split('(async()=>{')[0];
const run=String.raw`
return (async()=>{try{
 classroom.sqlite.exec('ALTER TABLE classrooms ADD COLUMN open_mask INTEGER DEFAULT 63; ALTER TABLE classrooms ADD COLUMN created_at INTEGER DEFAULT 1; ALTER TABLE classrooms ADD COLUMN revision INTEGER DEFAULT 1; CREATE TABLE classroom_sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER);');
 const token='d'.repeat(64);classroom.sqlite.prepare('INSERT INTO classroom_sessions VALUES(?,?)').run(createHash('sha256').update(token).digest('hex'),Date.now()+3600000);cookie='lounge_teacher='+token;
 let r=await request('/api/classroom/999999','GET');assert.equal(r.status,200);assert.deepEqual(r.data.openStages,[1,2,3,4,5,6,7,8,9]);assert.equal(r.data.autoLockAt,null);check('기존 반은 9단계 전체 열림·자동잠금 꺼짐 기본값');
 const legacy=classroom.row('SELECT open_mask FROM classrooms WHERE code=?','999999').open_mask;
 classroom.sqlite.exec("UPDATE classrooms SET open_mask=32833 WHERE code='888888'");
 r=await request('/api/classroom','POST',{name:'TEST_단계기본값_20261116'});assert.equal(r.status,201);const newCode=r.data.code;
 assert.deepEqual(r.data.openStages,[1,2,3,4,5,6,7,8,9]);assert.deepEqual(r.data.openPages,[1,2,3,4,5,6]);assert.equal(r.data.drawingAllowed,true);assert.equal(r.data.boardVisibility,'class');assert.equal(r.data.autoLockAt,null);check('새 수업은 1~9단계·1~6쪽 전체 열림, 그림판 허용·우리반 기본값 유지');
 r=await request('/api/classroom/'+newCode,'PATCH',{stage:2,open:false});assert.deepEqual(r.data.openStages,[1,3,4,5,6,7,8,9]);
 r=await request('/api/classroom/'+newCode,'PATCH',{stage:2,open:true});assert.deepEqual(r.data.openStages,[1,2,3,4,5,6,7,8,9]);
 r=await request('/api/classroom/'+newCode,'GET',undefined,{cookie:false});assert.deepEqual(r.data.openStages,[1,2,3,4,5,6,7,8,9]);assert.equal(r.data.canManage,false);assert.equal(classroom.row('SELECT open_mask FROM classrooms WHERE code=?','999999').open_mask,legacy);assert.equal(classroom.row('SELECT open_mask FROM classrooms WHERE code=?','888888').open_mask,32833);check('2단계 잠금·열기 학생 응답 반영·기존 전체열림/1단계 수업 상태 보존');
 r=await request('/api/classroom/999999','PATCH',{stage:5,open:false});assert.equal(r.status,200);assert(!r.data.openStages.includes(5));assert.equal(r.data.openStages.length,8);assert.equal(r.data.openPages.length,6);check('단계 잠금은 기존 페이지 설정 유지');
 r=await request('/api/classroom/999999','PATCH',{lockAll:true});assert.deepEqual(r.data.openPages,[]);assert(!r.data.openStages.includes(5));
 r=await request('/api/classroom/999999','PATCH',{maxPage:6});assert.equal(r.data.openPages.length,6);assert(!r.data.openStages.includes(5));check('페이지 전체 잠금·전체 열림은 단계별 설정 유지');
 r=await request('/api/classroom/999999','PATCH',{drawingAllowed:false});assert.equal(r.data.drawingAllowed,false);assert.equal(r.data.openPages.length,6);assert(!r.data.openStages.includes(5));
 r=await request('/api/classroom/999999','PATCH',{drawingAllowed:true},{cookie:false});assert.equal(r.status,403);check('그림판 잠금은 학생변경 불가·단계와페이지 유지');
 r=await request('/api/classroom/999999','PATCH',{autoLockMinutes:40},{cookie:false});assert.equal(r.status,403);
 r=await request('/api/classroom/999999','PATCH',{stage:5,open:true},{cookie:false});assert.equal(r.status,403);check('학생이 직접 단계 잠금·자동잠금 변경 불가');
 r=await request('/api/classroom/'+newCode,'PATCH',{maxPage:6,openAllStages:true});assert.deepEqual(r.data.openStages,[1,2,3,4,5,6,7,8,9]);assert.equal(r.data.openPages.length,6);assert.equal(r.data.drawingAllowed,true);check('전체 열림 명시 요청은 모든 쪽·단계 열림, 그림판 유지');
 // Automatic locking was already retired in production; verify the current 410 contract.
 const before=(await request('/api/classroom/999999','GET')).data;
 for(const autoLockMinutes of [40,0,-1,241,1.5,'40'])assert.equal((await request('/api/classroom/999999','PATCH',{autoLockMinutes})).status,410);
 r=await request('/api/classroom/999999','GET',undefined,{cookie:false});assert.equal(r.data.autoLockAt,null);assert.equal(r.data.revision,before.revision);assert.deepEqual(r.data.openPages,before.openPages);assert.deepEqual(r.data.openStages,before.openStages);check('종료된 자동잠금 요청은 410·기존 설정 유지');
 for(const stage of [0,10,1.5])assert.equal((await request('/api/classroom/999999','PATCH',{stage,open:true})).status,400);
 assert.deepEqual(report.sqlErrors,[]);check('잘못된 단계 거부·실제 SQL 오류 없음');
 fs.mkdirSync(path.join(root,'.tmp'),{recursive:true});fs.writeFileSync(path.join(root,'.tmp/classroom-controls-results.json'),JSON.stringify(report,null,2));
 }finally{classroom.close();artworks.close();}})();`;
new Function('require','__dirname',helper+run)(require,__dirname).then(()=>{
 const result=require('node:child_process').spawnSync(process.execPath,[path.join(__dirname,'classroom-stage-tools-test.cjs')],{stdio:'inherit',windowsHide:true});
 assertRun(result);
}).catch(e=>{console.error(e);process.exitCode=1});
function assertRun(result){if(result.error)throw result.error;if(result.status!==0)throw Error('단계 도구 브라우저 검사 실패: '+result.status);}
