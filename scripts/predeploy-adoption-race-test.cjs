'use strict';
// Deterministic races against each real handler and disposable SQLite only.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict');
const {pathToFileURL}=require('node:url'),{createHash}=require('node:crypto');
const projectRoot=path.resolve(__dirname,'../../..');
const helper=fs.readFileSync(path.join(__dirname,'modular-phase6-board-server-test.cjs'),'utf8').split('(async()=>{')[0];
function fixture(){
 const s={require,__dirname,console,Response,Request,Headers,URL,TextEncoder,TextDecoder,Uint8Array,Uint32Array,ArrayBuffer,Buffer};
 vm.createContext(s);vm.runInContext(helper+'\nglobalThis.fixture={context,env,classroom,artworks};',s);return s.fixture;
}
const id='1'.repeat(32),otherId='3'.repeat(32),secret='2'.repeat(64),hash=createHash('sha256').update(secret).digest('hex');
const reports=[];
(async()=>{
 const high=await import(pathToFileURL(path.join(projectRoot,'86_공룡2_QR크게보기/src/classroom-board-api.mjs')));
 const flappy=await import(pathToFileURL(path.join(projectRoot,'31_2차_플래피버드수업/src/classroom/classroom-board-api.mjs')));
 for(const [kind,handler]of [['low',null],['high',high.handleClassroomBoard],['flappy',flappy.handleClassroomBoard]]){
  for(const [race,status,code]of [['none',200],['deleted',410,'WORK_DELETED'],['missing',404],['other-owner',403,'ALREADY_POSTED'],['unbound-live',409,'WORK_CONFLICT'],['wrong-secret',403]]){
   const {context,env,classroom,artworks}=fixture();let injected=false;
   try{
    const insert=classroom.sqlite.prepare('INSERT INTO classroom_works(id,room_code,author,title,lesson,html,bytes,created_at,edit_secret_hash,revision,updated_at,public_sync_pending) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)');
    for(const workId of [id,otherId])insert.run(workId,'888888','가짜 학생','가짜 작품','가짜 수업','<html></html>',13,Date.now(),hash,1,Date.now(),0);
    const prepare=classroom.prepare.bind(classroom);
    classroom.prepare=function(sql){const statement=prepare(sql);
     if(sql.startsWith('INSERT OR IGNORE INTO classroom_board_owners')&&sql.includes('VALUES')){
      const run=statement.run;statement.run=async function(){const result=await run.call(this);if(injected)return result;injected=true;
       if(race==='deleted')classroom.sqlite.prepare('UPDATE classroom_works SET deleted_at=1 WHERE id=?').run(id);
       if(race==='missing')classroom.sqlite.prepare('DELETE FROM classroom_works WHERE id=?').run(id);
       if(race==='other-owner')classroom.sqlite.prepare('UPDATE classroom_board_owners SET work_id=? WHERE work_id=?').run(otherId,id);
       if(race==='unbound-live')classroom.sqlite.prepare('DELETE FROM classroom_board_owners WHERE work_id=?').run(id);
       return result;
      };
     }return statement;
    };
    const request=new Request('https://classroom.test/api/board/session?room=888888',{method:'POST',headers:{Origin:'https://classroom.test','Content-Type':'application/json'},body:JSON.stringify({workId:id,editSecret:race==='wrong-secret'?'4'.repeat(64):secret})});
    const response=await(handler?handler(request,env):context.worker.fetch(request,env)),data=await response.json();
    assert.equal(response.status,status,kind+' '+race+' '+JSON.stringify(data));if(code)assert.equal(data.code,code);
    if(race==='wrong-secret')assert.equal(injected,false);
    if(race==='other-owner')assert.equal(classroom.row('SELECT work_id FROM classroom_board_owners').work_id,otherId);
    if(race==='deleted'){assert.equal(classroom.row('SELECT COUNT(*) n FROM classroom_board_owners').n,0);assert.equal(classroom.row('SELECT deleted_at FROM classroom_works WHERE id=?',id).deleted_at,1)}
    reports.push({kind,race,status,pass:true});console.log('PASS '+kind+' '+race+' → '+status);
   }finally{classroom.close();artworks.close()}
  }
 }
 const out=path.resolve(__dirname,'../.tmp/predeploy-review');fs.mkdirSync(out,{recursive:true});fs.writeFileSync(path.join(out,'adoption-races.json'),JSON.stringify({checks:reports,productionWrites:0},null,2));
})().catch(error=>{console.error(error);process.exitCode=1});
