'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const origin='https://ai-sherpa-dino-grade1.yoon2566.workers.dev',code='786532',report={origin,code,readOnly:true,checks:[]};
const check=(name,data)=>{report.checks.push({name,pass:true,...data});console.log('PASS '+name)};
(async()=>{
 for(const file of ['lesson.js','practice/chat.js','practice/error-report.js','practice/modular/engine.js','practice/grade1-pixel.js','lesson-font.woff2']){
  const response=await fetch(origin+'/'+file);assert.equal(response.status,200);const bytes=Buffer.from(await response.arrayBuffer()),local=fs.readFileSync(path.join(__dirname,'../assets',file));assert.equal(createHash('sha256').update(bytes).digest('hex'),createHash('sha256').update(local).digest('hex'));check('운영 파일 일치: '+file,{bytes:bytes.length});
 }
 const first=await fetch(origin+'/api/classroom/'+code),room=await first.json();assert.equal(first.status,200);assert(Array.isArray(room.openStages));assert.equal(typeof room.drawingAllowed,'boolean');check('기존 TEST반 호환과 신규 단계·그림판·타이머 필드',{openStages:room.openStages,drawingAllowed:room.drawingAllowed,autoLockAt:room.autoLockAt});
 for(let wave=0;wave<3;wave++){
  const rows=await Promise.all(Array.from({length:25},async()=>{const start=performance.now(),r=await fetch(origin+'/api/classroom/'+code,{headers:{'Cache-Control':'no-cache'}}),d=await r.json();return{status:r.status,code:d.code,ms:Math.round(performance.now()-start)}}));
  assert(rows.every(r=>r.status===200&&r.code===code));const times=rows.map(r=>r.ms).sort((a,b)=>a-b);check('25명 동시 수업상태 조회 '+(wave+1)+'회',{requests:25,status:200,minMs:times[0],p95Ms:times[23],maxMs:times[24]});
 }
 for(const payload of [{stage:1,open:false},{autoLockMinutes:1},{drawingAllowed:false}]){const r=await fetch(origin+'/api/classroom/'+code,{method:'PATCH',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)});assert.equal(r.status,403);check('쿠키 없는 설정 변경 403',{payload})}
 const after=await (await fetch(origin+'/api/classroom/'+code)).json();assert.deepEqual(after.openStages,room.openStages);assert.deepEqual(after.openPages,room.openPages);assert.equal(after.drawingAllowed,room.drawingAllowed);check('권한거부 검사 뒤 기존반 설정 불변');
 const cors=await fetch('https://ai-lounge-flappy-lesson-20261025.yoon2566.workers.dev/api/error-report',{method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'content-type'}});assert.equal(cors.status,204);assert.equal(cors.headers.get('Access-Control-Allow-Origin'),origin);check('공용 오류신고 CORS 허용·실제 신고 저장 없음');
 fs.writeFileSync(path.join(__dirname,'../.tmp/production-full-results.json'),JSON.stringify(report,null,2));
})().catch(e=>{console.error(e);process.exitCode=1});
