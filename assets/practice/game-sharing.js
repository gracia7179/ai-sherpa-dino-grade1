function classroomBoardUrl(path,work){const url=new URL(path,location.origin),room=new URLSearchParams(location.search).get('room');if(room!==null)url.searchParams.set('room',room.toUpperCase());if(work)url.searchParams.set('work',work);return url.pathname+url.search}
(function(){
 'use strict';
 const client=window.classroomWorkClient,room=(new URLSearchParams(location.search).get('room')||'').toUpperCase(),progressKey='sherpa-room-'+room+':sherpa-grade1-practice-v1';
 let current=null;
 // unsavedGame: 이 탭에서 브라우저 보관에 실패한 마지막 게임. 이때는 메모리의 게임이 최신이라 그대로 게시·다시 저장한다.
 let unsavedGame=null,unsavedState=null;const storageNotice='이 기기에 저장할 자리가 부족해요. 새로고침하면 고치기가 안 될 수 있어요.';window.classroomStorageNotice=storageNotice;
 function storageShort(){return unsavedGame!==null||client.storageFailed===true}
 function authoringState(value={}){
  const clean=value=>typeof value==='string'?value.replace(/<[^>]*>/g,'').slice(0,600):'';
  const choices={};for(const key of ['hero','background','obstacle','item','ability'])if(value.choices?.[key])choices[key]=clean(value.choices[key]);
  return {freeMode:value.freeMode===true,furthestStage:Number.isInteger(value.furthestStage)?Math.max(0,Math.min(8,value.furthestStage)):0,freeEditsUsed:Number.isInteger(value.freeEditsUsed)?Math.max(0,Math.min(10,value.freeEditsUsed)):0,
   titleContext:{summary:typeof value.titleContext?.summary==='string'?value.titleContext.summary.slice(0,2000):'',characterName:clean(value.titleContext?.characterName)},
   choices,requests:Array.isArray(value.requests)?value.requests.filter(x=>typeof x==='string').slice(-10).map(clean):[]};
 }
 function stored(){try{return JSON.parse(localStorage.getItem(progressKey))||{}}catch{return {}}}
 window.restoreClassroomPractice=function(){
  if(!client.enabled)return null;
  try{const value=stored();if(value?.version===1&&typeof value.html==='string'&&value.html.length<=1500000&&/<html(?:\s|>)/i.test(value.html)&&/<\/html\s*>/i.test(value.html)&&Number.isInteger(value.step)&&value.step>=0&&value.step<=8)return {html:value.html,step:value.step,complete:value.complete===true,...authoringState(value)}}catch{}
  return null;
 };
 window.saveClassroomPractice=function(html,step,complete=false,extras){if(!client.enabled)return true;if(typeof html!=='string'||!html)return false;const previous=unsavedState||stored(),state=authoringState(extras||previous);state.freeEditsUsed=Math.max(state.freeEditsUsed,authoringState(previous).freeEditsUsed);const value={version:1,html,step:complete?8:Math.max(0,Math.min(8,step)),complete,...state};try{const serialized=JSON.stringify(value);localStorage.setItem(progressKey,serialized);if(localStorage.getItem(progressKey)!==serialized)throw Error('Storage verification failed');unsavedGame=null;unsavedState=null;return true}catch{unsavedGame=html;unsavedState=value;return false}};
 let missingSavedGame=Boolean(client.current())&&!window.restoreClassroomPractice();
 function titleContext(){return window.getClassroomGameTitleContext?.()||stored().titleContext||{summary:'캐릭터: 공룡',characterName:'공룡'}}
 let generatedTitle=null;
 const nameMessages={name:'사람 이름이 들어갔어요. 다른 이름으로 다시 지어 주세요.',number:'학번이나 번호가 들어갔어요. 다른 이름으로 다시 지어 주세요.',bad:'알맞지 않은 말이 들어갔어요. 다른 이름으로 다시 지어 주세요.'};
 const proofFor=title=>generatedTitle?.title===title?generatedTitle.proof:undefined;
 window.isGameNameRejection=error=>Boolean(nameMessages[error?.code]);
 window.requestClassroomGameTitle=async function(summary,characterName){
  const name=(characterName||'공룡').replace(/[^가-힣a-zA-Z0-9 ]/g,'').trim().slice(0,8)||'공룡',fallback='나의 '+name+' 게임';
  try{
   const response=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json','X-Classroom-Code':typeof location==='undefined'?'':new URLSearchParams(location.search).get('room')||''},body:JSON.stringify({mode:'title',summary:(summary||'캐릭터: '+name).slice(0,2000)}),signal:AbortSignal.timeout(30000)});
   if(response.status===403){const data=await response.json().catch(()=>({}));throw Object.assign(Error(data.error||'선생님이 알려 준 수업 코드로 들어와야 AI를 쓸 수 있어요.'),{status:403,code:data.code||'AI_ROOM_REQUIRED'})}
   if(!response.ok)throw Error('title response');
   const source=await response.text();let raw='',finished=false;
   for(const line of source.split(/\r?\n/)){
    if(!line.startsWith('data:'))continue;const text=line.slice(5).trim();if(text==='[DONE]'){finished=true;continue}if(!text)continue;
    const data=JSON.parse(text);if(data.error)throw Error('title generation');const choice=data.choices?.[0];if(typeof choice?.delta?.content==='string')raw+=choice.delta.content;
    if(['stop','end_turn'].includes(choice?.finish_reason))finished=true;if(choice?.finish_reason==='length')throw Error('title truncated');
   }
   const title=raw.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g,'').trim();
   if(!finished||!title||[...title].length>15||!/[가-힣]/.test(title)||/[^가-힣a-zA-Z0-9 ]/.test(title))return fallback;
   generatedTitle={title,proof:response.headers.get('X-Sherpa-Title-Proof')};return title;
  }catch(error){if(error.status===403)throw error;return fallback}
 };
 window.autoPublishClassroomGame=async function(gameHtml,context=titleContext()){
  if(!client.enabled)return null;
  await client.reconcile();
  if(client.current()&&missingSavedGame)throw Error('이 브라우저에 이전 게임이 남아 있지 않아 업데이트를 멈췄어요. 처음 게시한 화면을 확인하거나 선생님께 알려 주세요.');
  // Once posted, keep the chosen title. AI names only the first post; later
  // game edits must not replace a name the student deliberately entered.
  const target=client.current(),title=target?target.title:await window.requestClassroomGameTitle(context.summary,context.characterName);
  // 브라우저에 보관하지 못해도 메모리의 게임으로 서버 게시를 진행한다.
  window.saveClassroomPractice(gameHtml,8,true);
  const data=await client.save(title,gameHtml,{target,titleProof:proofFor(title),signal:AbortSignal.timeout(30000)});missingSavedGame=false;
  const result={...data,title:data.item?.title||title};if(storageShort())result.storageWarning=true;
  return result;
 };
 window.resaveClassroomGame=async function(gameHtml){
  if(!client.enabled)throw Error('수업에 입장한 뒤 저장해 주세요.');
  await client.reconcile();
  const target=client.current();
  if(target&&missingSavedGame)throw Error('이 브라우저에 이전 게임이 남아 있지 않아 업데이트를 멈췄어요. 처음 게시한 화면을 확인하거나 선생님께 알려 주세요.');
  if(stored().html!==gameHtml&&unsavedGame!==gameHtml)throw Error('다른 화면에서 게임이 바뀌었어요. 새로고침한 뒤 최신 게임을 확인하고 다시 저장해 주세요.');
  // Retry the entire last authoring state after space becomes available, before publishing.
  const retry=unsavedState||stored();window.saveClassroomPractice(gameHtml,retry.step??8,retry.complete===true,retry);
  if(!target)return window.autoPublishClassroomGame(gameHtml);
  // Reuse the owned post and its title; saving again needs no AI request.
  const data=await client.save(target.title,gameHtml,{target,signal:AbortSignal.timeout(30000)});missingSavedGame=false;
  return storageShort()?{...data,storageWarning:true}:data;
 };
 const sharingStyle=document.createElement('style');sharingStyle.textContent='.completion-actions [hidden],.game-share-dialog [hidden]{display:none!important}';document.head.append(sharingStyle);
 window.createGameShareButtons=function(getHtml){
  const share=document.createElement('button');share.type='button';share.className='primary';
  function refresh(){share.textContent=client.current()?'수정 내용 업데이트':'게시판에 저장하기';share.disabled=!client.enabled}
  share.onclick=()=>window.openGameShare(getHtml());client.subscribe(refresh);refresh();return [share];
 };
 window.openGameShare=async function(gameHtml,rejected){
  if(current||!client.enabled)return;
  try{await client.reconcile()}catch{}
  if(current)return;
  const saved=client.current();let target=saved;
  const dialog=document.createElement('dialog');dialog.className='game-share-dialog';dialog.setAttribute('aria-labelledby','game-share-title');
  const heading=document.createElement('h2');heading.id='game-share-title';
  const hint=document.createElement('p'),form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input'),status=document.createElement('p'),actions=document.createElement('div');
  label.textContent='게임 이름';input.name='title';input.required=true;input.maxLength=80;input.placeholder='예: 신나는 로봇 달리기';input.value=rejected?.gameTitle??(saved?saved.title:'');label.append(input);status.setAttribute('role','status');status.setAttribute('aria-live','polite');actions.className='actions';
  const privacy=document.createElement('p');privacy.textContent='이름이나 학번은 적지 마세요.';privacy.style.cssText='font-size:15px;font-weight:700;color:#b45309;margin-top:6px';
  const nameError=document.createElement('p');nameError.id='game-name-error';nameError.setAttribute('role','alert');nameError.style.cssText='font-size:15px;font-weight:700;color:#b91c1c;margin-top:8px';nameError.hidden=true;label.append(nameError);input.setAttribute('aria-describedby',nameError.id);
  function clearNameError(){nameError.hidden=true;nameError.textContent='';input.removeAttribute('aria-invalid')}
  function showNameError(error){nameError.textContent=nameMessages[error.code];nameError.hidden=false;input.setAttribute('aria-invalid','true');input.focus()}
  let titleEdited=false,titlePending=!saved;input.addEventListener('input',()=>{titleEdited=true;clearNameError()});
  const cancel=document.createElement('button'),submit=document.createElement('button');cancel.type='button';cancel.textContent='취소';submit.type='submit';submit.className='primary';actions.append(cancel,submit);form.append(label,status,actions);dialog.append(heading,hint,privacy,form);document.body.append(dialog);current=dialog;let sending=false;
  function renderMode(){const updating=Boolean(client.current());heading.textContent=updating?'내 게임을 업데이트해요':'내 게임을 게시판에 저장해요';hint.textContent=updating?'기존 게시물의 제목과 게임이 지금 내용으로 바뀌어요. 새 글은 추가되지 않아요.':'처음 한 번 게시한 뒤에는 같은 게시물만 업데이트할 수 있어요.';submit.textContent=updating?'수정 내용 업데이트':'게시판에 저장하기';if(updating&&missingSavedGame){hint.textContent='이 브라우저에 이전 게임이 남아 있지 않아 업데이트를 멈췄어요. 처음 게시한 화면을 확인하거나 선생님께 알려 주세요.';submit.disabled=true}}
  function close(){dialog.close();dialog.remove();current=null}
  renderMode();status.textContent=client.notice;cancel.onclick=()=>{if(!sending)close()};dialog.addEventListener('cancel',e=>{e.preventDefault();if(!sending)close()});
  form.onsubmit=async e=>{
   e.preventDefault();if(sending||titlePending||(client.current()&&missingSavedGame))return;const title=input.value.trim();if(!title){status.textContent='게임 이름을 적어 주세요.';input.focus();return}
   clearNameError();sending=true;input.disabled=cancel.disabled=submit.disabled=true;status.textContent='게임 이름을 확인하고 있어요…';submit.textContent='확인하는 중…';
   try{
    window.saveClassroomPractice(gameHtml,8,true);// 보관에 실패해도 메모리의 게임으로 게시한다.
    const data=await client.save(title,gameHtml,{target,titleProof:!titleEdited?proofFor(title):undefined,signal:AbortSignal.timeout(30000)});missingSavedGame=false;
    heading.textContent=data.updated?'수정 내용을 업데이트했어요! 🎉':'게시판에 저장했어요! 🎉';hint.textContent=data.updated?'같은 게시물에서 최신 게임을 해 볼 수 있어요.':'다음부터는 수정 내용 업데이트로 이 게시물만 바꿀 수 있어요.';status.textContent='6페이지 게시판에서도 내 게임을 확인할 수 있어요.';if(storageShort())status.append(document.createElement('br'),storageNotice);label.hidden=true;actions.replaceChildren();
    const board=document.createElement('a');board.href=classroomBoardUrl('/board',data.item.id);board.target='_blank';board.rel='noopener';board.className='share-board-link primary';board.textContent='내 게임 보러 가기 ↗';const done=document.createElement('button');done.type='button';done.textContent='닫기';done.onclick=close;actions.append(board,done);done.focus();
   }catch(error){if(error.retryAsUpdate){target=client.current()}status.textContent=window.isGameNameRejection(error)?'':error.name==='TimeoutError'?'저장 확인이 늦어지고 있어요. 다시 누르면 중복 없이 결과를 확인할 수 있어요.':error.message;input.disabled=cancel.disabled=submit.disabled=false;renderMode();if(window.isGameNameRejection(error))showNameError(error)}
   finally{sending=false}
  };
  dialog.showModal();input.focus();
  if(saved||rejected){titlePending=false;submit.disabled=Boolean(missingSavedGame);if(rejected)showNameError(rejected);return;}
  submit.disabled=true;
  const context=titleContext();window.requestClassroomGameTitle(context.summary,context.characterName).then(title=>{if(current!==dialog)return;if(!titleEdited)input.value=title;titlePending=false;submit.disabled=Boolean(client.current()&&missingSavedGame)}).catch(error=>{if(current!==dialog)return;titlePending=false;submit.disabled=true;status.textContent=error.message});
 };
})();
