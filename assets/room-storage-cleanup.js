// 예전 수업 자료 정리: 지금 수업(코드 이전으로 묶인 옛/새 코드 포함)과 최근에 들어간 다른 수업 2개의 "큰 칸"만 남긴다.
// 큰 칸(게임 HTML·그림) 말고 게시 정보·쪽 번호·최고 점수·이전 표시 등 다른 키는 절대 지우지 않는다.
(function(root){
 'use strict';
 const VISITS='sherpa-room-visits-v1',VISIT_LIMIT=30,KEEP_OTHERS=2,CODE=/^[A-Z0-9]{6}$/;
 const BIG=/^sherpa-room-([A-Z0-9]{6}):sherpa-grade1-practice-v1$/,MIGRATED=/^sherpa-room-([A-Z0-9]{6}):code-migrated-from-([A-Z0-9]{6})$/;
 // 방문 기록은 {코드: 마지막 입장 시각 ms}. 형식이 틀린 항목은 버리고 최신 30개만 남긴다.
 function trimVisits(value){
  const entries=value&&typeof value==='object'&&!Array.isArray(value)?Object.entries(value).filter(([code,time])=>CODE.test(code)&&Number.isFinite(time)):[];
  return Object.fromEntries(entries.sort((a,b)=>b[1]-a[1]).slice(0,VISIT_LIMIT));
 }
 // 순수 함수: 키 목록·방문 기록·지금 코드(+이전 관계 코드) → 지울 키 목록.
 function staleRoomKeys(keys,visits,code,aliases=[]){
  if(typeof code!=='string'||!CODE.test(code))return [];
  const parent=new Map(),find=c=>{while(parent.has(c)&&parent.get(c)!==c)c=parent.get(c);return c},join=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent.set(b,a)};
  for(const key of keys){const match=typeof key==='string'&&MIGRATED.exec(key);if(match)join(match[1],match[2])}
  for(const alias of Array.isArray(aliases)?aliases:[])if(typeof alias==='string'&&CODE.test(alias))join(code,alias);
  const big=new Map();
  for(const key of keys){const match=typeof key==='string'&&BIG.exec(key);if(!match)continue;const group=find(match[1]);if(!big.has(group))big.set(group,{time:0,keys:[]});big.get(group).keys.push(key)}
  const time=c=>{const value=visits?.[c];return Number.isFinite(value)?value:0};
  for(const [group,entry]of big)for(const member of [...parent.keys(),group])if(find(member)===group)entry.time=Math.max(entry.time,time(member));
  const current=find(code),others=[...big].filter(([group])=>group!==current).sort((a,b)=>b[1].time-a[1].time||(a[0]<b[0]?-1:1));
  return others.slice(KEEP_OTHERS).flatMap(([,entry])=>entry.keys);
 }
 // 브라우저용: 지금 수업 입장 시각을 먼저 기록하고(실패해도 계속) 오래된 수업의 큰 칸만 지운다.
 function clean(code,aliases,storage=root.localStorage,now=Date.now()){
  try{
   if(typeof code!=='string'||!CODE.test(code))return [];
   let visits={};try{visits=JSON.parse(storage.getItem(VISITS))}catch{}
   visits=trimVisits({...trimVisits(visits),[code]:now});
   let recorded=false;try{storage.setItem(VISITS,JSON.stringify(visits));recorded=true}catch{}
   const keys=[];for(let i=0;i<storage.length;i++)keys.push(storage.key(i));
   const removed=staleRoomKeys(keys,visits,code,aliases);
   for(const key of removed)try{storage.removeItem(key)}catch{}
   if(!recorded)try{storage.setItem(VISITS,JSON.stringify(visits))}catch{}
   return removed;
  }catch{return []}
 }
 const api={VISITS,trimVisits,staleRoomKeys,clean};
 if(typeof module==='object'&&module.exports)module.exports=api;else root.sherpaRoomStorage=api;
})(typeof window!=='undefined'?window:globalThis);
