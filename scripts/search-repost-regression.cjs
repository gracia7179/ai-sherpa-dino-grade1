// Run the existing regression locally, retaining its assertions and mock API.
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module');
const file=path.join(__dirname,'free-edit-resave-test.cjs');
let source=fs.readFileSync(file,'utf8').replace("path.resolve(__dirname,'../../../90_공룡_저학년/evidence')","path.resolve(__dirname,'../.tmp/search-repost/regression')").replace('chromium.launch({headless:true})',"chromium.launch({headless:true,channel:'chrome'})");
source=source.replace('mock.sessions.push(body);',"mock.sessions.push(body);if(mock.deleted?.has(body.workId))return json({code:'WORK_DELETED'},410);");
source=source.replace("p==='/api/board/'+'a'.repeat(32)","/^\\/api\\/board\\/[a-f0-9]{32}$/.test(p)");
source=source.replace("id:'a'.repeat(32)","id:String.fromCharCode(97+mock.writes.filter(w=>w.method==='POST').length).repeat(32)");
const marker="check('10회 고치기 완료 후에도 다시 저장 가능·횟수 유지');";
source=source.replace(marker,marker+`
  mock.deleted=new Set([mock.item.id]);mock.item=null;mock.owner=null;
  await save(f);assert.equal(mock.writes.at(-1).method,'POST');assert.notEqual(mock.item.id,id);assert.equal((await state(f)).freeEditsUsed,10);assert.equal(mock.item.html,(await state(f)).html);check('교사 삭제 뒤 10회 완료 상태에서 다시 저장: 새 게시·게임과 횟수 유지');
  const repostId=mock.item.id;mock.deleted.add(repostId);mock.item=null;mock.owner=null;
  await f.evaluate(()=>autoPublishClassroomGame(html));assert.equal(mock.writes.at(-1).method,'POST');assert.notEqual(mock.item.id,repostId);assert.equal((await state(f)).freeEditsUsed,10);check('교사 재삭제 뒤 자동 게시 함수도 새 작품으로 등록·횟수 유지');
`);
const mod=new Module(file,module);mod.filename=file;mod.paths=module.paths;mod._compile(source,file);
