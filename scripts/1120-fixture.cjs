'use strict';
// Generates synthetic data only, for `d1 execute --local --config scripts/1120-local.json`.
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto');
const root=path.resolve(__dirname,'..'),dir=path.join(root,'.tmp');fs.mkdirSync(dir,{recursive:true});
const html=JSON.parse(fs.readFileSync(path.join(root,'assets/practice/lesson-data.json'),'utf8')).game;
const quote=value=>"'"+String(value).replaceAll("'","''")+"'";
const sql=`
CREATE TABLE IF NOT EXISTS classrooms(code TEXT PRIMARY KEY,name TEXT,board_visibility TEXT,deleted_at INTEGER,open_mask INTEGER,created_at INTEGER,revision INTEGER);
CREATE TABLE IF NOT EXISTS classroom_sessions(token_hash TEXT PRIMARY KEY,expires_at INTEGER);
CREATE TABLE IF NOT EXISTS classroom_code_aliases(old_code TEXT PRIMARY KEY,new_code TEXT);
CREATE TABLE IF NOT EXISTS classroom_board_owners(room_code TEXT,owner_hash TEXT,work_id TEXT,created_at INTEGER,PRIMARY KEY(room_code,owner_hash));
CREATE TABLE IF NOT EXISTS classroom_works(id TEXT PRIMARY KEY,room_code TEXT,author TEXT,title TEXT,lesson TEXT,html TEXT,bytes INTEGER,created_at INTEGER,edit_secret_hash TEXT,revision INTEGER,updated_at INTEGER,public_sync_pending INTEGER,deleted_at INTEGER);
CREATE TABLE IF NOT EXISTS works(id TEXT PRIMARY KEY,author TEXT,title TEXT,lesson TEXT,html TEXT,bytes INTEGER,created_at INTEGER);
CREATE TABLE IF NOT EXISTS classroom_work_sync(id TEXT PRIMARY KEY,revision INTEGER,deleted INTEGER,source TEXT);
CREATE TABLE IF NOT EXISTS board_work_hearts(work_id TEXT,client_hash TEXT,PRIMARY KEY(work_id,client_hash));
INSERT OR REPLACE INTO classrooms VALUES('112020','로컬 확인 수업','class',NULL,65535,1,1),('112021','삭제된 모의 수업','class',1,65535,1,1),('112022','잠긴 모의 수업','class',NULL,32768,1,1);
INSERT OR REPLACE INTO classroom_code_aliases VALUES('ABC123','112020');
INSERT OR REPLACE INTO classroom_sessions VALUES(${quote(createHash('sha256').update('a'.repeat(64)).digest('hex'))},${Date.now()+86400000});
INSERT OR REPLACE INTO classroom_works VALUES('${'b'.repeat(32)}','112020','모의 학생','공룡 달리기','공룡',${quote(html)},${Buffer.byteLength(html)},1,'${'c'.repeat(64)}',1,1,0,NULL);
`;
fs.writeFileSync(path.join(dir,'1120-fixture.sql'),sql);
console.log('Local synthetic SQL: .tmp/1120-fixture.sql');
