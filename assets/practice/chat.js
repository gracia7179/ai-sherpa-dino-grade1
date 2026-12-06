'use strict';
let classroomPracticeHidden=false;
window.addEventListener('message',event=>{if(event.source!==parent||event.origin!==location.origin||event.data?.channel!=='grade1-classroom')return;const hidden=event.data.active!==true;if(hidden===classroomPracticeHidden)return;classroomPracticeHidden=hidden;if(hidden){settingPreview=false;if(speech)speech.abort();$('game').srcdoc='';}else if(html){$('game').srcdoc=previewDocument(html);}});
const $=id=>document.getElementById(id);
let lesson,html='',step=0,working=false,speech=null;
let modularProject=null,modularUnsupported=false,initialGameHtml='';
let freeMode=false,freeEditsUsed=0,practiceCompleted=false,selectedChoices={},customRequests=[];
let furthestStage=0,stageReturn=null,previousRevision=null,openStages=new URLSearchParams(location.search).get('room')?[]:[1,2,3,4,5,6,7,8,9],stageTeacher=false,drawingAllowed=true;
let resolveStageState;
// A locked next stage must not consume the current result actions or progress.
let pendingStage=null;
const initialStageState=new URLSearchParams(location.search).get('room')&&parent!==window?new Promise(resolve=>{resolveStageState=resolve}):Promise.resolve();
const previousGameKey='sherpa-room-'+(new URLSearchParams(location.search).get('room')||'preview')+':previous-game';
function keepPreviousGame(value){previousRevision=value;try{if(value)sessionStorage.setItem(previousGameKey,JSON.stringify(value));else sessionStorage.removeItem(previousGameKey)}catch{}}
try{const value=JSON.parse(sessionStorage.getItem(previousGameKey));if(value&&typeof value.html==='string'&&value.html.length<=1500000&&Number.isInteger(value.step)&&value.step>=0&&value.step<=8)previousRevision=value}catch{}
function stagePermitted(){return stageTeacher||(openStages.includes(Math.min(9,step+1))&&(pendingStage===null||openStages.includes(pendingStage)))}
function refreshStageLock(){
 const panel=document.getElementById('stage-lock-note');if(!panel)return;
 const permitted=stagePermitted(),lockedStage=!openStages.includes(step+1)?step+1:(pendingStage??(step+1));
 if(!permitted)cancelSettingPreview();panel.hidden=permitted;
 panel.textContent=lockedStage+'단계가 잠겨 있어요. 적은 내용은 그대로예요. 선생님이 열어 주시면 이어서 만들 수 있어요.';
 const conversation=document.getElementById('conversation');conversation.inert=false;
 const tools=document.getElementById('stage-tools');
 [...conversation.querySelectorAll('button,input[type=range],select'),...tools.querySelectorAll('button:not(.stage-step)')].forEach(n=>{
  if(!permitted){if(n.dataset.stageWasDisabled===undefined)n.dataset.stageWasDisabled=String(n.disabled);n.disabled=true;}
  else if(n.dataset.stageWasDisabled!==undefined){
   // lock() already records in-flight/sent controls. Do not turn a temporary
   // working flag into a permanent disabled state when the teacher reopens.
   n.disabled=n.dataset.stageWasDisabled==='true'||n.dataset.sent==='true';delete n.dataset.stageWasDisabled;
  }
 });
 tools.inert=false;
 tools.querySelectorAll('.stage-step').forEach(b=>{b.disabled=working||b.dataset.blocked==='true'});
}
window.addEventListener('message',event=>{if(event.source!==parent||event.origin!==location.origin||event.data?.channel!=='grade1-classroom')return;openStages=Array.isArray(event.data.openStages)?event.data.openStages:openStages;stageTeacher=event.data.teacher===true;drawingAllowed=event.data.drawingAllowed!==false;resolveStageState?.();window.dispatchEvent(new Event('grade1-drawing-permission'));if(document.getElementById('stage-tools'))updateStageTools();refreshStageLock()});
if(parent!==window)parent.postMessage({channel:'grade1-stage-ready'},location.origin);
const FREE_EDIT_LIMIT=10,freeModeNotice='고칠 단계에서 원하는 부분을 다시 고를 수 있어요. AI로 고칠 때는 남은 고치기 횟수를 함께 사용해요.';
function titleContext(requests=customRequests){
 const labels={hero:'캐릭터',background:'배경',obstacle:'장애물',item:'선물',ability:'능력'};
 return {characterName:selectedChoices.hero||'공룡',summary:Object.entries(labels).filter(([key])=>selectedChoices[key]).map(([key,label])=>label+': '+selectedChoices[key]).concat(requests.length?['9단계와 자유 고치기 요청: '+requests.join(' / ')]:[]).join('\n').slice(0,1800)};
}
window.getClassroomGameTitleContext=titleContext;
function practiceExtras(overrides={}){return {freeMode,freeEditsUsed,furthestStage,choices:{...selectedChoices},requests:[...customRequests],titleContext:titleContext(),...overrides};}
function rememberPractice(){return window.saveClassroomPractice(html,step,practiceCompleted,practiceExtras());}
function disableEarlierChoices(){document.querySelectorAll('.step-message,.stage-result-actions,.character-result-actions').forEach(a=>lock(a));}
function showFreeModeNotice(){disableEarlierChoices();if(!document.querySelector('.free-mode-notice'))say('',freeModeNotice).classList.add('free-mode-notice');}
function canChooseStage(){
 if(!stagePermitted()){refreshStageLock();return false}
 pendingStage=null;
 const saved=!freeMode?window.restoreClassroomPractice():null;
 if(saved?.freeMode){step=saved.step;freeMode=true;freeEditsUsed=Math.max(freeEditsUsed,saved.freeEditsUsed||0);selectedChoices=saved.choices||selectedChoices;customRequests=saved.requests||customRequests;practiceCompleted=saved.complete===true;preview(saved.html);}
 if(!freeMode)return true;showFreeModeNotice();return false;
}
const speedChoices=[[0.5,'더더 느려요'],[0.7,'더 느려요'],[0.9,'느려요'],[1,'보통이에요'],[1.5,'빨라요'],[2,'더 빨라요'],[2.5,'더더 빨라요']];
const options=[[['🤖','로봇'],['🤡','광대'],['🦓','얼룩말'],['🐱','고양이'],['🐰','토끼'],['🐸','개구리'],['🦊','여우'],['🐼','판다'],['👽','외계인']],[['🌳','숲속'],['🪐','우주'],['🏖️','바닷가'],['🏔️','눈 덮인 산'],['🌆','도시'],['🏜️','사막'],['🌈','무지개 나라'],['🏰','성'],['🌋','화산']],[['🪨','바위'],['📦','상자'],['🌵','선인장'],['🍄','버섯'],['🪵','통나무'],['🎃','호박'],['🧊','얼음'],['⚽','축구공'],['🚧','공사 표지판']],[],[],[],[],[]];
const titles=['누구로 바꿔볼까?','어디에서 달려볼까?','무엇을 뛰어넘을까?','얼마나 빠르게 달릴까?','목숨을 몇 개로 할까?','어떤 선물을 모을까?','어떤 능력을 써볼까?','어떤 소리로 뛸까?'];
const categories=[['🤖','주인공','주인공을 파란 용으로 바꿔 줘.'],['🌳','배경','배경을 구름 위의 성으로 바꿔 줘.'],['🪨','장애물','장애물을 커다란 도넛으로 바꿔 줘.'],['🐇','속도','점수가 높아지면 조금씩 빨라지게 해 줘.'],['❤️','목숨','별을 5개 모으면 목숨을 하나 더 줘.'],['⭐','아이템','반짝이는 무지개 보석을 모으게 해 줘.'],['✨','특별 능력','버튼을 누르면 잠깐 하늘을 날게 해 줘.'],['🔔','효과음','점프하면 귀여운 삐용 소리가 나게 해 줘.'],['✏️','직접 적기','100점이 되면 축하 꽃가루가 나오게 해 줘.']];
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n}
function btn(text,fn,cls){const b=node('button',text,cls);b.type='button';b.onclick=fn;return b}
// AI에게 보내는 글칸 바로 아래 개인정보 안내 한 줄.
function privacyNote(){return node('p','이름·전화번호 같은 내 정보는 쓰지 마세요.','privacy-note')}
function lock(root,value=true){root.querySelectorAll('button,input,textarea,select').forEach(n=>{const disabled=value||n.dataset.sent==='true';if(n.dataset.stageWasDisabled!==undefined){n.dataset.stageWasDisabled=String(disabled);n.disabled=true}else n.disabled=disabled})}
function bottom(){const c=$('conversation');c.scrollTop=c.scrollHeight}
function say(title,text){const a=node('article');if(title)a.append(node('h2',title));if(text)a.append(node('p',text));$('conversation').append(a);bottom();return a}
function reveal(a){requestAnimationFrame(()=>$('conversation').scrollTo({top:a.offsetTop-$('conversation').offsetTop,behavior:'smooth'}))}
// The game keeps an opaque sandbox origin. Only its best score is persisted by
// this host, separately for each classroom and for the public preview.
const practiceScoreRoom=(new URLSearchParams(location.search).get('room')||'').toUpperCase();
const practiceScoreKey='sherpa-room-'+(/^[A-F0-9]{6}$/.test(practiceScoreRoom)?practiceScoreRoom:'preview')+':sherpa-grade1-best-v1';
let practiceBestScore=0,practiceScoreToken='';
function validPracticeScore(value){return Number.isSafeInteger(value)&&value>=0;}
function readPracticeBest(){
 try{const saved=Number(localStorage.getItem(practiceScoreKey));if(validPracticeScore(saved))practiceBestScore=Math.max(practiceBestScore,saved);}catch{}
 return practiceBestScore;
}
window.addEventListener('message',event=>{
 const data=event.data;
 if(event.source!==$('game').contentWindow||data?.channel!=='grade1-best-score'||!practiceScoreToken||data.token!==practiceScoreToken||!validPracticeScore(data.score))return;
 if(data.score<=readPracticeBest())return;
 practiceBestScore=data.score;
 try{localStorage.setItem(practiceScoreKey,String(practiceBestScore));}catch{}
});
function installPracticeScoreStorage(initialBest,token){
 // Existing saved games use this same key. A score-only adapter lets their
 // embedded engine keep working without granting access to host storage.
 let best=initialBest;
 const key='scout-runner-best-v2';
 Object.defineProperty(window,'localStorage',{value:Object.freeze({
  getItem(name){return name===key?String(best):null;},
  setItem(name,value){
   const score=Number(value);
   if(name!==key||!Number.isSafeInteger(score)||score<=best)return;
   best=score;parent.postMessage({channel:'grade1-best-score',token,score},'*');
  }
 })});
}
function installPracticeAbilitySync(expectedOrigin){
 // Saved games predate this handshake. Read their existing HUD without changing
 // their engine, saved HTML, ability state, or update frequency.
 let pending='',lastRequest='';
 const respond=()=>{
  if(!pending||document.readyState==='loading')return;
  const requestId=pending;pending='';const button=document.getElementById('grade1-special'),state=button?.dataset.state||'none';
  if(!['none','auto','ready','active','cooldown'].includes(state))return;
  const label=state==='none'?'특수':(document.querySelector('#grade1-current-ability strong')?.textContent||'').replace(/^X\s*키\s*:\s*[★⭐]?\s*/,'').trim();
  if(!label||label.length>30)return;
  const seconds=['active','cooldown'].includes(state)?Math.min(5,Math.max(0,Number(button?.textContent.match(/\d+/)?.[0])||0)):0;
  parent.postMessage({channel:'grade1-ability',requestId,label,state,seconds,enabled:button?!button.disabled:true},expectedOrigin);
 };
 window.addEventListener('message',event=>{
  const data=event.data;if(parent===window||event.source!==parent||event.origin!==expectedOrigin||data?.channel!=='grade1-ability'||data.command!=='request-state'||typeof data.requestId!=='string'||!/^[a-f0-9]{32}$/.test(data.requestId)||data.requestId===lastRequest)return;
  lastRequest=data.requestId;pending=data.requestId;respond();
 });
 document.addEventListener('DOMContentLoaded',respond,{once:true});
}
function previewDocument(value){
 practiceScoreToken=window.grade1RandomUUID();
 const bridge='<script>('+installPracticeScoreStorage.toString()+')('+readPracticeBest()+','+JSON.stringify(practiceScoreToken)+');('+installPracticeAbilitySync.toString()+')('+JSON.stringify(location.origin)+');</script>';
 // Run before the embedded engine reads localStorage, including old saved HTML.
 value=/<head\b[^>]*>/i.test(value)?value.replace(/<head\b[^>]*>/i,head=>head+bridge):value.replace(/<script\b/i,()=>bridge+'<script');
 value=value.replace(/<\/body\s*>/i,'<script>('+installPauseGuide.toString()+')();</script></body>');
 return parent!==window?value.replace(/<\/head\s*>/i,'<style>#grade1-duck,#grade1-special,#grade1-current-ability{display:none!important}</style></head>'):value;
}
function installPauseGuide(){
 const status=document.getElementById('status');if(!status||document.getElementById('grade1-resume'))return;
 const button=document.createElement('button');button.type='button';button.id='grade1-resume';button.textContent='일시 정지 · 여기를 눌러 이어하기';button.style.cssText='position:fixed;z-index:30;left:50%;top:50%;transform:translate(-50%,-50%);max-width:94%;min-height:48px;padding:10px 16px;white-space:normal;border:2px solid #347bb7;border-radius:12px;background:#fff;color:#173a56;font:700 16px system-ui,sans-serif;touch-action:manipulation';
 button.onclick=()=>parent.postMessage({channel:'grade1-resume'},'*');document.body.append(button);
 const update=()=>button.hidden=!status.textContent.includes('일시 정지');new MutationObserver(update).observe(status,{childList:true,subtree:true,characterData:true});update();
}
window.addEventListener('message',event=>{if(event.source===$('game').contentWindow&&event.data?.channel==='grade1-resume')$('game').contentWindow.postMessage({channel:'lounge-dino',command:'tap'},'*')});
window.addEventListener('message',event=>{
 if(event.source!==$('game').contentWindow||event.data?.channel!=='grade1-render-error')return;
 const failedHtml=html;
 const restore=()=>{if(html!==failedHtml)return;if(working){setTimeout(restore,100);return}const previous=Boolean(previousRevision);if(previous)restorePreviousGame();const a=say('그림을 불러오지 못했어요',previous?'바꾸기 전 게임으로 돌아왔어요. 같은 요청을 다시 시도해 주세요.':'기본 그림으로 표시했어요. 해당 그림을 다시 골라 주세요.');a.classList.add('error');window.showGameErrorReport(a,'runtime')};restore();
});
function preview(value){const projectState=window.SherpaProject.inspectHtml(value);modularProject=projectState.kind==='modular'?projectState.project:null;modularUnsupported=projectState.kind==='unsupported';window.resetSpecialControl?.();html=value;if(!classroomPracticeHidden)$('game').srcdoc=previewDocument(value);$('status').textContent='미리보기'}
let settingPreview=false;
function cancelSettingPreview(){if(!settingPreview)return;settingPreview=false;if(!classroomPracticeHidden)$('game').srcdoc=previewDocument(html);}
function previewSetting(config){if(!modularProject||classroomPracticeHidden)return;settingPreview=true;$('game').srcdoc=previewDocument(window.SherpaProject.buildGameHtml(window.SherpaProject.withConfig(modularProject,config)));}
document.addEventListener('visibilitychange',()=>{if(document.hidden)cancelSettingPreview()});
window.addEventListener('pagehide',cancelSettingPreview);
function choice(icon,label,fn){const b=btn('',fn),s=node('span',icon,'choice-icon');s.setAttribute('aria-hidden','true');b.append(s,node('span',label,'choice-label'));b.title=label;b.setAttribute('aria-label',label);b.setAttribute('aria-pressed','false');return b}
function next(previousCharacterActions = null,initial=false){
 pendingStage=null;
 cancelSettingPreview();
 furthestStage=Math.max(furthestStage,step);updateStageTools();refreshStageLock();
 if(!initial&&!canChooseStage())return;
 rememberPractice();
 if(step>=8){customPicker();return}
 $('progress').textContent=`${step+1} / 9 단계`;
 const a=say(titles[step],step===3||step===4?'동그라미를 움직이고 아래 버튼을 눌러요.':'마음에 드는 그림을 눌러요.');a.classList.add('step-message');
 if(step===3||step===4){
  const speed=step===3,box=node('div',null,'slider-choice'),label=node('label',speed?'달리기 속도':'목숨 수'),input=node('input'),value=node('output');
  input.type='range';input.id=speed?'speed-range':'lives-range';input.min=speed?'0':'1';input.max=speed?'6':'9';input.step='1';input.value=String(speed?Math.max(0,speedChoices.findIndex(([n])=>n===(modularProject?.config.speedMultiplier??1))):modularProject?.config.initialLives??3);label.htmlFor=input.id;value.htmlFor=input.id;
  const number=node('div',null,'speed-number');
  const selected=()=>speed?speedChoices[Number(input.value)][0].toFixed(1)+'배':input.value+'개';
  const update=()=>{value.textContent=speed?speedChoices[Number(input.value)][1]:selected();number.textContent=selected();input.setAttribute('aria-valuetext',value.textContent+(speed?' · '+selected():''))};input.oninput=()=>{update();if(canChooseStage())previewSetting(speed?{speedMultiplier:speedChoices[Number(input.value)][0]}:{initialLives:Number(input.value)})};update();
  box.append(label,value);
  if(speed){box.classList.add('speed-choice');box.append(number)}
  box.append(input);
  if(speed){const ends=node('div',null,'speed-ends');ends.append(node('span','🐢 느리게'),node('span','보통'),node('span','빠르게 🐇'));box.append(ends)}
  else box.append(node('div','1개 ··· 9개','range-ends'));
  box.append(btn('이걸로 정하기 ✓',()=>apply(speed?'🐇':'❤️',selected(),box),'primary'));a.append(box);
 }else{
  const grid=node('div',null,'grid');if(options[step].length<3)grid.classList.add('few-choices');for(const [icon,label]of options[step])grid.append(choice(icon,label,()=>apply(icon,label,grid)));if(step===0)appendCharacterChoices(grid,previousCharacterActions);a.append(grid);
 }
 reveal(a);
}
function advanceStage(controls){
 const target=stageReturn??(step+1),requestedStage=Math.min(9,target+1);
 if(!stageTeacher&&(!openStages.includes(step+1)||!openStages.includes(requestedStage))){pendingStage=requestedStage;refreshStageLock();return;}
 if(controls)lock(controls);pendingStage=null;
 if(stageReturn!==null){step=stageReturn;stageReturn=null;practiceCompleted=true;rememberPractice();updateStageTools();refreshStageLock();say('단계 수정을 마쳤어요','다른 단계의 설정은 그대로예요. 다시 저장하기로 게시판에도 반영해 주세요.');freeForm();return;}
 step++;next();
}
function restorePreviousGame(){
 if(working||!previousRevision)return;
 const before=previousRevision;keepPreviousGame(null);stageReturn=null;step=before.complete?8:before.step;practiceCompleted=before.complete;freeMode=before.freeMode;furthestStage=before.furthestStage||step;freeEditsUsed=Math.max(freeEditsUsed,before.freeEditsUsed);selectedChoices=before.choices;customRequests=before.requests;preview(before.html);rememberPractice();$('conversation').replaceChildren();updateStageTools();refreshStageLock();
 say('이전 게임으로 돌아왔어요','게시판에 반영하려면 다시 저장하기를 눌러 주세요.');if(practiceCompleted){$('progress').textContent='완성';freeForm()}else next();
}
function updateStageTools(){
 let tools=document.getElementById('stage-tools');if(!tools){tools=node('div',null,'stage-tools');tools.id='stage-tools';$('conversation').before(tools);const notice=node('p',null,'stage-lock-note');notice.id='stage-lock-note';notice.setAttribute('role','status');tools.before(notice);}
 // 단계 고르기: 1~9 번호 줄. 지금 단계는 진하게, 갈 수 있는 단계는 연하게, 잠겼거나 아직 안 간 단계는 회색.
 tools.replaceChildren();const steps=node('div',null,'stage-steps');steps.setAttribute('role','group');steps.setAttribute('aria-label','고칠 단계');
 const reached=Math.min(8,practiceCompleted?8:furthestStage),finished=practiceCompleted&&stageReturn===null;
 for(let i=0;i<=8;i++){
  const name=titles[i]||'내 생각 더하기',open=stageTeacher||openStages.includes(i+1),current=!finished&&i===step,b=node('button',String(i+1),'stage-step '+(!open?'locked':i>reached?'ahead':current?'current':'reachable'));
  b.type='button';b.dataset.blocked=String(!open||i>reached);b.disabled=working||!open||i>reached;b.setAttribute('aria-label',(i+1)+'단계 · '+name+(!open?' (잠김)':i>reached?' (아직)':''));if(current)b.setAttribute('aria-current','step');
  b.onclick=()=>{if(working||i>reached)return;if(!stageTeacher&&!openStages.includes(i+1))return;pendingStage=null;if(freeMode||!modularProject){openWholeStageEditor(i);return;}stageReturn=practiceCompleted?8:null;step=i;refreshStageLock();disableEarlierChoices();next();};steps.append(b);
 }
 tools.append(steps,node('p',finished?'완성! 번호를 누르면 그 단계를 다시 고쳐요':(step+1)+'단계 · '+(titles[step]||'내 생각 더하기'),'stage-current'));
 const undo=btn('이전 게임으로 되돌리기',restorePreviousGame);undo.disabled=!previousRevision||working;tools.append(undo);
 const reset=btn('새로 만들기',()=>{if(working||!stagePermitted())return;reset.disabled=true;const confirm=btn('현재 게임 보관하고 새로 시작',async()=>{if(working||!stagePermitted())return;const before={html,step,complete:practiceCompleted,...practiceExtras()};await window.SherpaProject.init();freeMode=false;practiceCompleted=false;step=0;furthestStage=0;stageReturn=null;selectedChoices={};customRequests=[];preview(window.SherpaProject.buildGameHtml(window.SherpaProject.createProject()));keepPreviousGame(before);$('conversation').replaceChildren();rememberPractice();next();});const cancel=btn('취소',()=>updateStageTools());tools.append(confirm,cancel);refreshStageLock();});reset.disabled=working;tools.append(reset);
 refreshStageLock();
}
function changeRequestWarning(text){
 const lifeRequest=/(목숨|생명|라이프|lives|life)/i.test(text),amounts=[...text.matchAll(/(?:목숨|생명|라이프|lives|life)(?:을|를|이|은|는|\s|:|=|총|최대|초기|수){0,10}(\d+)|(\d+)\s*개\s*(?:의\s*)?(?:목숨|생명|라이프|lives)/gi)].map(m=>Number(m[1]??m[2]));
 if(lifeRequest&&(/무한|무적|∞|infinite|unlimited/i.test(text)||amounts.some(n=>n<1||n>9)))return '목숨은 1~9개로 만들 수 있어요. 숫자를 바꿔 다시 적어 주세요.';
 if(/(주인공|캐릭터|플레이어|공룡|character|player).*(없애|삭제|지워|사라지|제거|숨겨|투명)|(remove|delete|hide).*(character|player)/i.test(text))return '달릴 주인공은 남겨 주세요. 다른 모습이나 크기로 바꿀 수 있어요.';
 return '';
}
function openWholeStageEditor(target){
 if(working||!Number.isInteger(target)||target<0||target>8||!stageTeacher&&!openStages.includes(target+1))return;
 const returnStep=practiceCompleted?8:(stageReturn??step);stageReturn=returnStep;step=target;
 refreshStageLock();
 disableEarlierChoices();document.querySelectorAll('.whole-stage-editor,.free-edit-message,.custom-message').forEach(a=>lock(a));updateStageTools();
 const category=categories[target],a=say((target+1)+'단계 다시 고치기 · '+category[1],'원하는 새값을 골라 주세요. 지금 게임과 추가한 기능을 이어서 고쳐요. AI 수정에 성공하면 남은 고치기 1회를 사용해요.');a.classList.add('whole-stage-editor');
 a.append(node('p','남은 고치기 '+(FREE_EDIT_LIMIT-freeEditsUsed)+'번','free-edit-count'));
 const input=node('textarea');input.rows=4;input.maxLength=600;input.placeholder=category[2];input.setAttribute('aria-label','원하는 새값 또는 바꿀 내용');let selectedPreset='';
 const help=node('p','선택지를 누르면 요청문이 채워져요. 글을 확인하고 적용해 주세요.','voice-help');help.setAttribute('role','status');
 input.oninput=()=>{selectedPreset='';help.textContent='원하는 새값을 확인하고 적용해 주세요.'};
 if(target===3||target===4){
  const label=node('label',target===3?'원하는 새 속도':'원하는 새 목숨 수'),select=node('select');select.setAttribute('aria-label',label.textContent);const empty=node('option','새값 선택');empty.value='';select.append(empty);
  const values=target===3?speedChoices.map(([value,name])=>[value.toFixed(1)+'배',name+' · '+value.toFixed(1)+'배']):Array.from({length:9},(_,i)=>[(i+1)+'개',(i+1)+'개']);
  for(const [value,name]of values){const o=node('option',name);o.value=value;select.append(o)}
  select.onchange=()=>{if(!select.value)return;selectedPreset=select.value;input.value=target===3?'달리기 속도를 기본 속도의 '+select.value+'로 바꿔 줘.':'목숨을 '+select.value+'로 바꿔 줘.';help.textContent='이 값은 현재값이 아니라 새로 적용할 값이에요.'};label.append(select);a.append(label);
 }else if(target<8){
  const grid=node('div',null,'grid');for(const [icon,label]of options[target])grid.append(choice(icon,label,()=>{selectedPreset=label;input.value=category[1]+'을 '+label+'로 바꿔 줘.';help.textContent='원하는 새 선택을 확인하고 적용해 주세요.'}));a.append(grid);
  if([0,1,2,5].includes(target))a.append(node('p','지금 그림은 게임 미리보기에서 볼 수 있어요. 새 그림을 고르거나, 지금 그림에서 바꿀 부분을 아래에 적어 주세요. 기존 그림을 없애고 처음부터 만들지 않아요.','voice-help'));
 }
 const actions=node('div',null,'actions');const apply=btn('이 단계 적용하기 ✨',()=>{
  if(working||step!==target||!stagePermitted()){refreshStageLock();return;}
  const text=input.value.trim(),warning=changeRequestWarning(text);if(!text||warning){help.textContent=warning||'원하는 새값이나 바꿀 내용을 적어 주세요.';input.focus();return;}
  if(freeEditsUsed>=FREE_EDIT_LIMIT){help.textContent='오늘의 고치기 횟수를 모두 사용했어요. 지금 게임은 그대로 즐길 수 있어요.';return;}
  let request=selectedPreset?prompt(selectedPreset):finishPrompt(text);const summary=(target+1)+'단계 '+category[1]+': '+text;
  if(target===6&&selectedPreset&&window.SherpaProject.abilityIds[selectedPreset])request+='\n실행용 sherpa-free-project JSON이 있다면 config.abilityId를 '+window.SherpaProject.abilityIds[selectedPreset]+'로 변경해. 기존 자유수정 기능과 그 외 설정은 유지해.';
  generate('아이가 바꾸고 싶은 부분: '+category[1]+'\n아이의 요청: '+request,summary,a,async()=>{
   if(selectedPreset){const key={0:'hero',1:'background',2:'obstacle',5:'item',6:'ability'}[target];if(key)selectedChoices[key]=selectedPreset;}
   step=returnStep;stageReturn=null;rememberPractice();updateStageTools();refreshStageLock();
   say('단계 수정을 마쳤어요','바뀐 부분을 게임에서 확인해 주세요. 이전 게임으로 되돌리기도 할 수 있어요.');
   if(practiceCompleted){await publishCompletedGame();freeForm()}else customPicker();
  },undefined,undefined,undefined,{forceWhole:true,freeEdit:true,stageTarget:target,summaryRequest:summary});
 },'primary');apply.disabled=freeEditsUsed>=FREE_EDIT_LIMIT;
 actions.append(apply,btn('고치지 않고 돌아가기',()=>{if(working)return;lock(a);step=returnStep;stageReturn=null;updateStageTools();refreshStageLock();if(practiceCompleted)freeForm();else customPicker()}));
 a.append(input,privacyNote(),help,actions);refreshStageLock();$('progress').textContent=(target+1)+'단계 · 원하는 새값';reveal(a);
}
function finishPrompt(request){return request+'\n요청한 부분만 바꾸고 나머지 디자인과 이미 추가한 게임 기능은 보존해 줘. 현재 게임을 수정한 전체 HTML을 html 코드 블록으로 제공해 줘. 외부 파일 없이 Canvas, CSS, 인라인 SVG를 써 줘. 화면 크기에 맞게 게임 전체가 보이게 해 줘. 스페이스바와 터치 조작을 지원해 줘. 부모 메시지 {channel:"lounge-dino",command:"tap"}은 시작/점프, command:"restart"는 재시작으로 연결해 줘. 이벤트와 게임 루프를 중복 등록하지 마.'}
function prompt(label){
 const stage=lesson.stages[step];
 if(step===3){const n=Number(label.replace('배',''));if(!Number.isFinite(n)||n<0.5||n>2.5)throw Error('속도를 다시 골라 주세요.');return finishPrompt(`달리기 속도를 최초 기본 속도의 ${n}배로 설정해 줘. 기본 속도 1배는 6이다. 현재 속도에 곱해서 누적하지 말고 기준 속도 6에 배율 ${n}을 한 번만 적용해 줘. 가속도와 최대 속도도 동일한 기준 배율을 적용하고 재시작에도 유지해 줘. 점프 높이와 중력은 변경하지 마.`)}
 if(step===4){const n=Number(label.replace('개',''));if(!Number.isInteger(n)||n<1||n>9)throw Error('목숨을 다시 골라 주세요.');return finishPrompt(`목숨을 ${n}개로 설정해 줘. 시작·재시작 시 정확히 ${n}개, 충돌마다 하나씩 감소, 0이 되면 게임 종료. 충돌 직후 1.2초 보호 시간 동안 중복 차감하지 마. 남은 목숨을 숫자로 표시해 줘.`)}
 const preset=stage.questions[0].issues.find(o=>o.label===label)?.request;
 const request=preset||[`주인공을 ${label} 모습으로 새로 그려 줘.`,`배경을 ${label} 풍경으로 바꿔 줘.`,`장애물을 ${label} 모양으로 바꿔 줘.`][step];
 if(!request)throw Error('선택지를 다시 골라 주세요.');return finishPrompt(request+'\n'+(stage.activity?.rules||'')+'\n'+(stage.activity?.optionRules?.[label]||''));
}
async function generate(request,message,controls,onSuccess,abilityOverride,projectChange,slotIntent,generationOptions={}){
 if(working||!stagePermitted()){refreshStageLock();return;}
 const run=async()=>{
  if(generationOptions.freeEdit){
   const saved=window.restoreClassroomPractice();
   if(saved?.complete&&(saved.freeEditsUsed||0)>freeEditsUsed){
    freeEditsUsed=Math.min(FREE_EDIT_LIMIT,saved.freeEditsUsed);freeMode=saved.freeMode===true;selectedChoices=saved.choices||selectedChoices;customRequests=saved.requests||customRequests;preview(saved.html);
   }
   if(freeEditsUsed>=FREE_EDIT_LIMIT){lock(controls);freeForm();return;}
  }
  return generateChange(request,message,controls,onSuccess,abilityOverride,projectChange,slotIntent,generationOptions);
 };
 // The same student's tabs share one saved work and one ten-edit allowance.
 // Hold the lock through the successful save and automatic update.
 if(generationOptions.freeEdit&&navigator.locks){
  const key='sherpa-free-edit-'+(new URLSearchParams(location.search).get('room')||'browse');
  working=true;
  try{return await navigator.locks.request(key,{ifAvailable:true},async held=>{working=false;if(!held){say('','다른 화면에서 고치는 중이에요. 잠시 뒤 다시 눌러 주세요.');return;}return run();});}
  finally{working=false;updateStageTools();}
 }
 return run();
}
async function generateChange(request,message,controls,onSuccess,abilityOverride,projectChange,slotIntent,generationOptions={}){
 if(working||!stagePermitted()||generationOptions.freeEdit&&freeEditsUsed>=FREE_EDIT_LIMIT)return;working=true;lock(controls);updateStageTools();if(speech)speech.abort();$('conversation').append(node('div',message,'user'));
 const a=say('','코드 0줄 · AI 응답을 기다리고 있어요…'),p=a.querySelector('p'),controller=new AbortController();let timer;const startTimer=()=>{clearTimeout(timer);timer=setTimeout(()=>controller.abort(new DOMException('생성 시간 초과','TimeoutError')),180000)},cancel=btn('멈추기',()=>controller.abort());startTimer();a.append(cancel);
 $('busy').hidden=false;$('busy').textContent=p.textContent;$('status').textContent='AI가 수정 중';$('jump').disabled=$('restart').disabled=true;bottom();
 try{
  requireEditableProject();
  const progress=(length,lines)=>{p.textContent=$('busy').textContent=lines?'코드 '+lines.toLocaleString('ko-KR')+'줄 · '+length.toLocaleString('ko-KR')+'자 작성 중…':'코드 0줄 · AI 응답을 기다리고 있어요…'};
  let nextProject=modularProject,confirmed=false,whole=generationOptions.forceWhole===true||freeMode||slotIntent?.mode==='route'&&!modularProject;
  if(!whole){
   try{
    if(modularProject&&slotIntent&&modularProject.authoringVersion>=3){
     let proposal=await window.SherpaSlotAI.prepare(modularProject,slotIntent,controller.signal,progress);
     while(proposal.draft){
      clearTimeout(timer);cancel.hidden=true;$('busy').hidden=true;
      if(proposal.notice)p.textContent=proposal.notice;
      const proposalRequests=generationOptions.summaryRequest?[...customRequests,generationOptions.summaryRequest.slice(0,600)].slice(-10):customRequests;
      const choice=await reviewPixelDraft(modularProject,proposal,controller.signal,{requests:proposalRequests,titleContext:titleContext(proposalRequests)});
      if(choice.action==='cancel'){lock(controls,false);$('status').textContent='이전 게임 유지';a.remove();return}
      if(choice.action==='apply'){confirmed=true;break}
      cancel.hidden=false;$('busy').hidden=false;startTimer();progress(0,0);
      proposal=await window.SherpaSlotAI.redraw(modularProject,proposal,choice.pixel,controller.signal,progress);
     }
     nextProject=proposal.project;
    }else if(modularProject){nextProject=slotIntent?await window.SherpaSlotAI.apply(modularProject,slotIntent,controller.signal,progress):projectChange?projectChange(modularProject):modularProject}
   }catch(error){
    if(controller.signal.aborted||error.status===403||slotIntent?.mode!=='route')throw error;
    whole=true;nextProject=null;cancel.hidden=false;$('busy').hidden=false;startTimer();
   }
  }
  let result;
  if(whole||!confirmed&&!nextProject){
   if(whole){p.textContent=$('busy').textContent='이건 조금 오래 걸려요(1분쯤). 기다려 줘요!';await new Promise(resolve=>requestAnimationFrame(resolve));}
   result=await generateClassroomEdit({prompt:request,baseHtml:modularProject?window.SherpaProject.buildGameHtml(modularProject):html,abilityOverride,whole,stageTarget:generationOptions.stageTarget},controller.signal,(length,lines)=>{if(length||lines)progress(length,lines)});
  }else if(!confirmed)result={html:window.SherpaProject.buildGameHtml(nextProject)};
  if(controller.signal.aborted)throw controller.signal.reason;
  if(Number.isInteger(generationOptions.stageTarget)&&!stagePermitted())throw Object.assign(Error('수정하는 동안 이 단계가 잠겼어요. 적은 내용과 이전 게임은 그대로예요.'),{code:'STAGE_LOCKED'});
  const nextFreeMode=freeMode||whole,nextCount=freeEditsUsed+(generationOptions.freeEdit?1:0);
  const requests=generationOptions.summaryRequest?[...customRequests,generationOptions.summaryRequest.slice(0,600)].slice(-10):customRequests;
  if(!confirmed)savePracticePreview(result.html,{freeMode:nextFreeMode,freeEditsUsed:nextCount,requests,titleContext:titleContext(requests)});
  freeMode=nextFreeMode;freeEditsUsed=nextCount;customRequests=requests;
  if(freeMode)showFreeModeNotice();
  p.textContent='바꿨어요! 미리보기에서 게임을 해봐요.';await onSuccess(a);
 }catch(e){console.error('[공룡3 생성 실패]',e);p.className='error';p.textContent=controller.signal.aborted?(controller.signal.reason?.name==='TimeoutError'?'시간이 오래 걸려요. 다시 해봐요.':'멈췄어요. 다시 골라 주세요.'):(e.status===403||['MISSING_COLLECTIBLES','UNSUPPORTED_CHANGE','STAGE_LOCKED'].includes(e.code))?e.message:'잘 안 됐어요. 다시 해봐요.';lock(controls,false);$('status').textContent='이전 게임 유지';a.append(btn('입력으로 돌아가기',()=>reveal(controls)));if(e.code!=='STAGE_LOCKED'&&(!controller.signal.aborted||controller.signal.reason?.name==='TimeoutError'))window.showGameErrorReport(a,'generate')}
 finally{clearTimeout(timer);cancel.remove();working=false;$('busy').hidden=true;$('jump').disabled=$('restart').disabled=false;updateStageTools();refreshStageLock();bottom()}
}
function reviewPixelDraft(project,proposal,signal,extraOverrides={}){
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return}
  let dialog;
  const finish=value=>{signal.removeEventListener('abort',abort);resolve(value)};
  const abort=()=>{dialog?.close();signal.removeEventListener('abort',abort);reject(signal.reason)};
  signal.addEventListener('abort',abort,{once:true});
  dialog=window.grade1Pixel.open({draft:proposal.draft,slot:proposal.slot,allowEdit:()=>drawingAllowed||stageTeacher,
   onApply(pixel){
    if(signal.aborted)throw signal.reason;
    let nextProject=window.SherpaProject.withPixel(project,proposal.slot,pixel,{...(proposal.source?{code:proposal.source}:{}),...(proposal.style?{style:proposal.style}:{})});
    if(proposal.slot==='item')nextProject=window.SherpaProject.withConfig(nextProject,{itemsEnabled:true,...(proposal.intent.itemName?{itemName:proposal.intent.itemName}:{})});
    savePracticePreview(window.SherpaProject.buildGameHtml(nextProject),extraOverrides);finish({action:'apply'});
   },
   ...(proposal.direct?{description:proposal.notice}:{onRetry:pixel=>finish({action:'retry',pixel})}),onCancel:()=>finish({action:'cancel'})
  });
 });
}
function apply(icon,label,controls,redraw=false){
 cancelSettingPreview();
 if(working||!canChooseStage())return;controls.querySelectorAll('button[aria-pressed]').forEach(b=>b.setAttribute('aria-pressed',String(b.title===label)));
 if(step===6){selectClassroomAbility(label,controls);return}
 const request=prompt(label)+(redraw?'\n같은 선택으로 다시 만들어 줘. 그림은 새롭게 그리고 기능의 수치는 중복하거나 누적하지 마.':'');
 generate(request,`${icon} ${label}${redraw?', 다시 만들어 주세요!':'! 이걸로 해볼래요.'}`,controls,a=>{
  const key={0:'hero',1:'background',2:'obstacle',5:'item'}[step];if(key){selectedChoices[key]=label;rememberPractice();}
  if(step===0){appendCharacterResultActions(a,actions=>{lock(actions);apply(icon,label,controls,true)});return}
  const actions=node('div',null,'actions stage-result-actions');const chooseAgain={1:'배경',2:'장애물',5:'선물'}[step];if(chooseAgain)actions.append(btn('다른 '+chooseAgain+' 고르기',()=>{if(working||!canChooseStage())return;lock(actions);lock(controls,false);reveal(controls);controls.querySelector('button')?.focus({preventScroll:true})}));const setting=[3,4,7].includes(step);actions.append(btn(setting?'다시 설정하기':'다시 그리기',()=>{if(working||!canChooseStage())return;lock(actions);if(setting){lock(controls,false);reveal(controls);controls.querySelector('input,button')?.focus({preventScroll:true})}else apply(icon,label,controls,true)}),btn(step===7?'내 생각 더하기 →':'다음 단계 →',()=>{if(working)return;advanceStage(actions)},'primary'));a.append(actions);
 },undefined,project=>window.SherpaProject.withConfig(project,step===3?{speedMultiplier:Number(label.replace('배',''))}:step===4?{initialLives:Number(label.replace('개',''))}:step===7?{soundPreset:label}:{}),modularSlotIntent(label,redraw));
}
function modularSlotIntent(label,redraw=false){
 const slot={0:'hero',1:'background',2:'obstacle',5:'item'}[step];if(!slot)return null;
 const stage=lesson.stages[step],preset=stage.questions[0].issues.find(o=>o.label===label)?.request;
 // Preserve the current choice's request verbatim; engine rules are owned by
 // the fixed engine, and full-HTML editing instructions belong to legacy only.
 const request=preset||[`주인공을 ${label} 모습으로 새로 그려 줘.`,`배경을 ${label} 풍경으로 바꿔 줘.`,`장애물을 ${label} 모양으로 바꿔 줘.`][step];
 return {mode:'slot',slot,redraw,freshHero:slot==='hero'&&!redraw,request,drawingName:label,...(slot==='item'?{itemName:label}:{})};
}
async function publishCompletedGame(){
 try{const data=await window.autoPublishClassroomGame(html,titleContext());if(data){const a=say('','게시판에 올렸어요! 제목: '+(data.title||data.item.title));if(data.storageWarning)a.append(node('p',window.classroomStorageNotice));}}
 catch(error){if(window.isGameNameRejection(error)){await window.openGameShare(html,error);return;}const a=say('',error.message||'게시판에 올리지 못했어요. 다시 눌러 주세요.');a.classList.add('error');window.showGameErrorReport(a,'publish');a.append(btn('게시판에 다시 올리기',async()=>{if(working)return;working=true;lock(a);try{await publishCompletedGame()}finally{working=false}}));}
}
async function complete({restored=false}={}){
 if(working)return;working=true;
 try{
  // 브라우저 보관에 실패해도 메모리의 게임으로 완성하고 게시판 게시를 계속한다.
  window.saveClassroomPractice(html,8,true,practiceExtras());
  step=8;practiceCompleted=true;updateStageTools();refreshStageLock();$('progress').textContent='완성';
  const a=say('나만의 게임 완성! 🎉','게시판에 저장해서 친구들과 함께 해봐요.'),actions=node('div',null,'completion-actions'),board=node('a','친구들 게임 보기 ↗','share-board-link');
  board.href=classroomBoardUrl('/board');board.target='_blank';board.rel='noopener';actions.append(...window.createGameShareButtons(()=>html),board);a.append(actions);reveal(a);
  if(!restored)await publishCompletedGame();
  if(freeMode)showFreeModeNotice();freeForm();
 }catch(error){const a=say('',error.message);a.classList.add('error');a.append(btn('완성하기 ✓',()=>complete(),'primary'));}
 finally{working=false;updateStageTools();}
}
function createFreeResaveButton(controls,status){
 const save=btn('다시 저장하기',async()=>{
  if(working||!window.classroomWorkClient.enabled)return;
  working=true;if(speech)speech.abort();lock(controls);save.textContent='저장 중…';status.textContent='게시판에 저장하고 있어요…';status.classList.remove('error');
  try{
   if(!navigator.locks?.request)throw Error('이 브라우저에서는 안전하게 저장할 수 없어요. 최신 Chrome 또는 Edge에서 수업을 열어 주세요.');
   const key='sherpa-free-edit-'+(new URLSearchParams(location.search).get('room')||'browse');
   const data=await navigator.locks.request(key,{ifAvailable:true},held=>{
    if(!held)throw Error('다른 화면에서 고치는 중이에요. 잠시 뒤 다시 저장해 주세요.');
    return window.resaveClassroomGame(html);
   });
   status.textContent=data.updated?'기존 게시물에 다시 저장했어요.':'게시판에 저장했어요.';if(data.storageWarning)status.append(node('br'),window.classroomStorageNotice);
  }catch(error){status.classList.add('error');status.textContent=error.name==='TimeoutError'?'저장 확인이 늦어지고 있어요. 다시 저장하기를 눌러 확인해 주세요.':error.message||'저장하지 못했어요. 다시 눌러 주세요.';if(window.isGameNameRejection(error))await window.openGameShare(html,error);else window.showGameErrorReport(controls,'save');}
  finally{working=false;lock(controls,false);save.textContent='다시 저장하기';save.disabled=!window.classroomWorkClient.enabled;}
 },'free-resave-button');
 save.disabled=!window.classroomWorkClient.enabled;save.title=save.disabled?'수업에 입장한 뒤 저장할 수 있어요.':'지금 게임을 기존 게시물에 덮어써요.';
 return save;
}
function freeSaveStatus(){const status=node('p',window.classroomWorkClient.notice||null,'voice-help free-save-status');status.setAttribute('role','status');return status;}
window.addEventListener('classroom-work-deleted',event=>{const status=document.querySelector('.free-save-status:last-of-type');if(status){status.classList.remove('error');status.textContent=event.detail}});
function freeForm(){
 $('progress').textContent='자유롭게 고치기';
 if(freeEditsUsed>=FREE_EDIT_LIMIT){const a=say('','오늘은 여기까지! 게임을 즐겨 봐요.'),status=freeSaveStatus();a.classList.add('free-edit-finished');a.append(createFreeResaveButton(a,status),status);return;}
 customForm('✏️','직접 적기',categories[categories.length-1][2],true);
}
function customPicker(){
 if(practiceCompleted){freeForm();return;}
 window.saveClassroomPractice(html,8,false,practiceExtras());
 $('progress').textContent='9 / 9 단계 · 내 생각';const a=say('뭘 바꾸고 싶어?','그림을 고르거나 직접 적어 봐요.');a.classList.add('step-message');const grid=node('div',null,'grid');
 for(const [icon,label,example]of categories)grid.append(choice(icon,label,()=>{if(working)return;lock(a);customForm(icon,label,example)}));
 a.append(grid,btn('이대로 완성하기 ✓',()=>{lock(a);complete()},'primary finish-button'));reveal(a);
}
function customForm(icon,label,example,isFree=false){
 const a=say(isFree?'자유롭게 고치기':'어떻게 바꾸고 싶어?',label==='직접 적기'?'만들고 싶은 것을 자유롭게 적어 봐요.':icon+' '+label+'을 어떻게 바꿀까요?');a.classList.add('custom-message');if(isFree){a.classList.add('free-edit-message');a.append(node('p','남은 고치기 '+(FREE_EDIT_LIMIT-freeEditsUsed)+'번','voice-help free-edit-count'));}a.append(node('p','예시: '+example,'example'));
 const input=node('textarea');input.rows=4;input.maxLength=600;input.placeholder=example;input.setAttribute('aria-label','바꾸고 싶은 내용');
 const help=node('p','말한 내용은 글자로 나와요. 확인한 뒤 바꾸기 버튼을 눌러요.','voice-help');help.setAttribute('role','status');input.oninput=()=>{help.textContent='적힌 내용을 확인하고 바꾸기 버튼을 눌러요.'};const actions=node('div',null,'actions');let recognition=null,listening=false,base='',failed=false;
 const Speech=window.SpeechRecognition||window.webkitSpeechRecognition;
 const mic=btn('🎤 말로 적기',()=>{
  if(!Speech){help.textContent='이 브라우저에서는 말로 적기를 쓸 수 없어요. 글자로 적어 주세요.';return}
  if(listening){recognition.stop();return}
  try{
   recognition=new Speech();speech=recognition;recognition.lang='ko-KR';recognition.interimResults=true;recognition.continuous=false;base=input.value.trim();failed=false;
   recognition.onresult=e=>{let words='';for(let i=0;i<e.results.length;i++)words+=e.results[i][0].transcript;input.value=(base+(base?' ':'')+words).slice(0,600)};
   recognition.onerror=e=>{failed=true;help.textContent=e.error==='not-allowed'?'마이크 사용이 허용되지 않았어요. 브라우저에서 허용하거나 글자로 적어 주세요.':e.error==='no-speech'?'목소리가 들리지 않았어요. 다시 눌러 말해 주세요.':'음성을 듣지 못했어요. 다시 말하거나 글자로 적어 주세요.'};
   recognition.onend=()=>{listening=false;input.readOnly=false;mic.textContent='🎤 말로 적기';mic.setAttribute('aria-pressed','false');if(speech===recognition)speech=null;if(!failed)help.textContent='적힌 내용을 확인하고 바꾸기 버튼을 눌러요.'};
   recognition.start();listening=true;input.readOnly=true;mic.textContent='⏹ 말하기 끝';mic.setAttribute('aria-pressed','true');help.textContent='듣고 있어요. 바꾸고 싶은 것을 말해 주세요.';
  }catch{listening=false;input.readOnly=false;help.textContent='마이크를 시작하지 못했어요. 다시 누르거나 글자로 적어 주세요.'}
 });mic.setAttribute('aria-pressed','false');
 actions.append(mic,btn('이렇게 바꾸기 ✨',()=>{
  if(!stagePermitted()){help.textContent='지금 단계는 잠겨 있어요. 적은 내용은 그대로 두고 선생님이 열어 주실 때까지 기다려 주세요.';refreshStageLock();return;}
  const text=input.value.trim();if(!text){help.textContent='바꾸고 싶은 내용을 먼저 적거나 말해 주세요.';input.focus();return}
  const warning=changeRequestWarning(text);if(warning){help.textContent=warning;input.focus();return}
  generate(finishPrompt(`아이가 바꾸고 싶은 부분: ${label}\n아이의 요청: ${text}`),icon+' '+text,a,async result=>{
   if(isFree){await publishCompletedGame();freeForm();return;}
   const buttons=node('div',null,'actions');buttons.append(btn('더 바꾸기',()=>{if(working)return;lock(buttons);customPicker()}),btn('완성하기 ✓',()=>{if(working)return;lock(buttons);complete()},'primary'));result.append(buttons);
  },undefined,undefined,isFree?null:{mode:'route',request:`아이가 바꾸고 싶은 부분: ${label}\n아이의 요청: ${text}`},{forceWhole:isFree||freeMode,freeEdit:isFree,summaryRequest:text});
 },'primary'));
 if(!isFree)actions.append(btn('다른 부분 고르기',()=>{if(working)return;if(speech)speech.abort();lock(a);customPicker()}));
 const saveStatus=isFree?freeSaveStatus():null;if(isFree)actions.append(createFreeResaveButton(a,saveStatus));
 a.append(input,privacyNote(),help,actions);if(saveStatus)a.append(saveStatus);refreshStageLock();reveal(a);
 keepActionsAboveKeyboard(input,actions);
}
// 터치 기기에서 화면 자판이 올라와도 '이렇게 바꾸기' 버튼 줄이 보이게 한다. 마우스 기기면 아무것도 하지 않는다.
// 실습 화면은 수업 화면 안의 틀(iframe)에서 돌아서 이 창의 visualViewport는 자판을 모른다. 그래서 맨 위 창의 visualViewport로 자판을 알아낸다.
// 자판이 올라와 있는 동안만 글칸을 두 줄 높이로 줄이고 아래 안내 줄을 숨겨서, 글칸 첫 줄과 버튼 줄이 함께 보이게 대화창을 올린다.
function keepActionsAboveKeyboard(input,actions){
 keepActionsAboveKeyboard.off?.();
 if(!matchMedia('(pointer:coarse)').matches)return;
 let host=window;try{if(window.top!==window&&window.top.visualViewport)host=window.top}catch{}
 const vv=host.visualViewport;if(!vv)return;
 const convo=$('conversation'),tip=document.querySelector('.chat-tip');let timers=[],shrunk=false;
 const shrink=on=>{
  if(on===shrunk)return;shrunk=on;
  input.style.boxSizing=on?'border-box':'';input.style.minHeight=on?'0':'';input.style.height=on?'96px':'';
  if(tip)tip.style.display=on?'none':'';
 };
 // 자판에 가리지 않고 실제로 보이는 세로 범위를 이 창의 좌표로 바꾼다.
 const visible=()=>{
  let top=0,scale=1;
  if(host!==window){try{const r=window.frameElement.getBoundingClientRect();top=r.top;scale=r.height/window.innerHeight||1}catch{}}
  return {top:(vv.offsetTop-top)/scale,bottom:(vv.offsetTop+vv.height-top)/scale};
 };
 const update=()=>{
  if(!input.isConnected){off();return}
  if(vv.scale>1.01)return; // 화면을 확대해 보는 중에는 건드리지 않는다.
  const focused=document.activeElement===input,keyboard=host.innerHeight-vv.height>80;
  shrink(focused&&keyboard);
  if(!focused){convo.style.paddingBottom='';return}
  // 글칸을 누른 동안에는 자판이 내려가도 버튼 줄이 대화창 안에 보이게 둔다.
  const view=visible(),box=convo.getBoundingClientRect(),hidden=keyboard?Math.max(0,box.bottom-view.bottom):0;
  convo.style.paddingBottom=hidden>0?'calc(16px + '+Math.ceil(hidden)+'px)':'';
  const over=actions.getBoundingClientRect().bottom-(Math.min(box.bottom,view.bottom)-8);
  if(over>0)convo.scrollTop+=Math.min(over,Math.max(0,input.getBoundingClientRect().top-Math.max(box.top,view.top)-8));
 };
 const later=()=>{timers.push(setTimeout(update,350),setTimeout(update,900))};
 const off=()=>{
  vv.removeEventListener('resize',update);vv.removeEventListener('scroll',update);input.removeEventListener('focus',later);window.removeEventListener('pagehide',off);
  timers.forEach(clearTimeout);timers=[];shrink(false);convo.style.paddingBottom='';if(keepActionsAboveKeyboard.off===off)keepActionsAboveKeyboard.off=null;
 };
 vv.addEventListener('resize',update);vv.addEventListener('scroll',update);input.addEventListener('focus',later);window.addEventListener('pagehide',off);
 keepActionsAboveKeyboard.off=off;
}
window.addEventListener('pagehide',()=>{if(speech)speech.abort()});
$('jump').onclick=()=>{$('game').contentWindow.postMessage({channel:'lounge-dino',command:'tap'},'*');$('game').focus()};$('restart').onclick=()=>preview(html);
$('download').onclick=()=>{if(!html)return;let owner=document;try{if(parent!==window&&parent.location.origin===location.origin)owner=parent.document}catch{}const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'})),a=owner.createElement('a');a.href=url;a.download='나의_공룡게임.html';a.hidden=true;owner.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)};
(async()=>{try{
 const response=await fetch('lesson-data.json');if(!response.ok)throw Error('수업 자료 로딩 실패');lesson=await response.json();for(const i of [5,6,7])options[i]=lesson.stages[i].questions[0].issues.map(o=>[o.icon,o.label]);
 await initialStageState;
 const resumed=window.restoreClassroomPractice();
 const resumedKind=resumed?window.SherpaProject.inspectHtml(resumed.html).kind:null;
 initialGameHtml=lesson.game;
 if(!resumed||resumedKind==='modular'){await window.SherpaProject.init();initialGameHtml=window.SherpaProject.buildGameHtml(window.SherpaProject.createProject())}
 if(resumed){furthestStage=Math.max(resumed.step,resumed.furthestStage||0);step=resumed.step;freeMode=resumed.freeMode===true||/sherpa-free-project/.test(resumed.html);freeEditsUsed=Math.max(0,Math.min(FREE_EDIT_LIMIT,Number(resumed.freeEditsUsed)||0));selectedChoices=resumed.choices||{};customRequests=Array.isArray(resumed.requests)?resumed.requests:[];practiceCompleted=resumed.complete===true;preview(resumed.html);if(resumed.complete){complete({restored:true});return}if(freeMode){showFreeModeNotice();customPicker();return}}else preview(initialGameHtml);if(new URLSearchParams(location.search).get('course')==='1'){next(null,true);refreshStageLock();return}
 const a=say('우리 함께 게임을 만들어요!','먼저 미리보기에서 공룡게임을 해봐요. 준비되면 아래 버튼을 눌러요.');a.append(btn('주인공 바꾸러 가기 →',()=>{lock(a);next()},'primary'));
}catch{say('수업을 불러오지 못했어요','로컬 서버를 확인하고 새로고침해 주세요.')}})();

// Added only to the grade-one classroom's practice script by build.cjs.
function appendCharacterChoices(grid, previousActions) {
  grid.append(choice('🎨', '직접 그리기', () => openCharacterEditor(grid)));

  if (previousActions) {
    grid.append(choice('↩', '현재 캐릭터 유지', () => {
      if (working) return;
      lock(grid);
      lock(previousActions, false);
      reveal(previousActions.parentElement);
      previousActions.querySelector('button').focus({preventScroll: true});
    }));
  } else if (html !== initialGameHtml) {
    // A restored first step may already contain a successfully changed hero.
    grid.append(choice('✓', '지금 캐릭터로 다음 단계', () => {
      if (working) return;
      advanceStage(grid);
    }));
  }
}

function appendCharacterResultActions(article, redraw) {
  const actions = node('div', null, 'actions character-result-actions');
  actions.append(
    btn('다시 그리기', () => {
      if (!working) redraw(actions);
    }),
    btn('다른 캐릭터 고르기', () => {
      if (working) return;
      lock(actions);
      next(actions);
    }),
    btn('다음 단계 →', () => {
      if (working) return;
      advanceStage(actions);
    }, 'primary')
  );
  article.append(actions);
}

function openCharacterEditor(controls) {
  if (working || step !== 0 || !canChooseStage()) return;
  if(!drawingAllowed&&!stageTeacher){say('그림판이 잠겨 있어요','선생님이 열어 주시면 직접 그릴 수 있어요. 준비된 캐릭터를 골라 주세요.');return;}
  try { requireEditableProject(); } catch (error) { reveal(say('', error.message)); return; }
  const editor = window.grade1Pixel;
  editor.open({
    allowEdit:()=>drawingAllowed||stageTeacher,
    initial: modularProject ? modularProject.assets.pixel : editor.read(html),
    ...(modularProject?.authoringVersion>=3?{width:44,height:47}:{}),
    onApply(sprite) {
      if(!drawingAllowed&&!stageTeacher)throw Error('그림판이 잠겨 있어요. 선생님이 열어 주시면 적용할 수 있어요.');
      const changedGame = modularProject ? window.SherpaProject.buildGameHtml(typeof sprite==='string'?window.SherpaProject.withPixel(modularProject,sprite):window.SherpaProject.withPixel(modularProject,'hero',sprite,{code:null})) : sprite ? editor.apply(html, sprite) : lesson.game;
      // 브라우저 보관에 실패해도(저장 공간 부족) 메모리의 게임으로 계속한다. 게임 자체가 비었을 때만 멈춘다.
      if (!window.saveClassroomPractice(changedGame, 0, false) && (typeof changedGame !== 'string' || !changedGame)) {
        throw Error('그림을 저장하지 못했어요. 브라우저의 저장 공간을 확인해 주세요.');
      }
      if(changedGame!==html)keepPreviousGame({html,step:stageReturn??step,complete:practiceCompleted,...practiceExtras()});preview(changedGame);selectedChoices.hero='직접 그린 캐릭터';rememberPractice();updateStageTools();
      if (!sprite) return;
      lock(controls);
      const result = say('내가 그린 캐릭터로 바꿨어요!', '미리보기에서 움직여 보세요.');
      appendCharacterResultActions(result, openCharacterEditor);
      reveal(result);
    }
  });
}

// These functions are included in the classroom practice script by build.cjs.
function requireEditableProject() {
  if (modularUnsupported) throw Error('이 버전의 게임은 지금 바꿀 수 없어요. 저장한 게임은 그대로 할 수 있어요.');
}

function savePracticePreview(game,extraOverrides={}) {
  if(!freeMode&&!extraOverrides.freeMode&&window.restoreClassroomPractice()?.freeMode){canChooseStage();throw Error(freeModeNotice);}
  // 브라우저 보관에 실패해도(저장 공간 부족) 메모리의 게임으로 계속한다. 게임 자체가 비었을 때만 멈춘다.
  if (!window.saveClassroomPractice(game, step, practiceCompleted,practiceExtras(extraOverrides)) && (typeof game !== 'string' || !game)) {
    throw Error('게임을 저장하지 못했어요. 브라우저의 저장 공간을 확인한 뒤 다시 시도해 주세요.');
  }
  if(game!==html&&html)keepPreviousGame({html,step:stageReturn??step,complete:practiceCompleted,...practiceExtras()});preview(game);updateStageTools();
}

async function generateClassroomEdit(payload, signal, onProgress) {
  const pixel = window.grade1Pixel;
  const abilities = window.Grade1Abilities;
  const previous = payload.baseHtml;
  const nativeEngine = /\bid\s*=\s*["']sherpa-(?:free-)?project["']/i.test(previous);
  // Runtime data stays available to this engine, but can no longer be mistaken
  // for an editable slot project after a whole-game change.
  const editable = nativeEngine ? previous.replace(/\bsherpa-project\b/g,'sherpa-free-project') : previous;
  const nativeData = nativeEngine ? new DOMParser().parseFromString(editable,'text/html').querySelector('script#sherpa-free-project') : null;
  const nativeProject = nativeData ? JSON.parse(nativeData.textContent) : null;
  const nativeAbility = nativeProject?.config?.abilityId || '';
  const sprite = pixel.read(previous);
  const ability = abilities.selected(previous);
  const changingHero = step === 0 || payload.prompt.startsWith('아이가 바꾸고 싶은 부분: 주인공\n');
  const changingAbility = payload.prompt.startsWith('아이가 바꾸고 싶은 부분: 특별 능력\n');
  const keepSprite = sprite && !changingHero;
  const keepAbility = payload.abilityOverride || (ability && !changingAbility ? ability : null);

  // Unwrap the generated game's renderer/physics in reverse order. The model
  // edits the original game, then the exact saved choices are attached again.
  let clean = nativeEngine ? editable : pixel.remove(abilities.forGeneration(previous));
  if(nativeEngine&&!clean.includes('/* GRADE1_PARENT_START */')){
    const start=clean.indexOf('// Inserted inside the copied runner'),end=clean.lastIndexOf('\n})();');
    if(start>=0&&end>start)clean=clean.slice(0,start)+'/* GRADE1_PARENT_START */\n'+clean.slice(start,end)+'\n/* GRADE1_PARENT_END */'+clean.slice(end);
  }
  // Large one-line image literals are immutable assets, not code to regenerate.
  const assets = [];
  const modelHtml = clean.replace(/data:image\/[a-zA-Z0-9.+-]+;base64,[A-Za-z0-9+/=]+/g, value => {
    const token = '__SHERPA_IMAGE_ASSET_' + assets.length + '__';
    assets.push({token, value}); return token;
  });
  const contract = nativeEngine ? '\n함께 전달한 기존 전체 HTML 원본을 수정해서 아이가 요청한 기능을 실제로 구현해. 구현 방법이 불명확하면 1학년에게 쉬운 기본값을 정해 바로 구현하고 설명이나 확인 질문 대신 실행 가능한 전체 HTML만 반환해. '
    + '요청을 구현하기 위해 물리·점수·속도·그림 함수의 내부를 바꾸거나 새 함수와 상태를 추가해도 돼. 예를 들어 날기는 점프 중 다시 누르면 위로 날아오르고 화면 위를 넘지 않는 기능으로 구현할 수 있어. 기존 선택 능력과 독립적으로 함께 동작하게 해. '
    + '아래 보존 조건은 기능 추가 금지가 아니라 기존 조작과 연결을 망가뜨리지 않으려는 조건이야. 함수 이름과 호스트 연결은 유지하되 함수 내부와 게임 규칙은 요청에 맞게 수정해. '
    + 'sherpa-free-project JSON은 실행용 데이터이므로 id와 JSON 형식을 유지해. 요청하지 않은 assets·slots 그림과 config를 유지해. '+(changingAbility?'이번 요청의 특별 능력은 config.abilityId에도 반영해. ':'config의 기존 선택 능력을 유지해. ')
    + 'pen, player.x/y/air/low, phase, speed, introMs, STEP, REST_Y, RUN_BOXES, LOW_BOXES, items와 collectibles의 기존 연결을 유지해. '
    + 'beginJump, pressJump, updateJump, pressDown, releaseDown, resetRun, hits, boxesTouch, advanceItems, tick, blip, paint, frame, fitViewport 이름과 호출 연결을 유지해. '
    + '기존 abilityId 능력을 계속 쓸 수 있도록 installAbilityHud, activateAbility, updateAbilityHud와 부모 메시지 grade1-ability 및 lounge-dino를 유지해. 새 기능은 이 능력과 별도로 추가할 수 있어. '
    + 'GRADE1_DUCK, GRADE1_SPECIAL, GRADE1_PARENT 표시 구간은 앱이 복원할 조작 코드이므로 그대로 유지해. '
    + '__SHERPA_IMAGE_ASSET_N__ 문자열은 앱이 복원하는 기존 이미지이니 그대로 두고 base64를 생성하지 마. 반드시 전체 HTML을 html 코드 블록 하나로 반환해.'
    : '\n이 수업은 같은 Canvas 러너를 이어서 편집해. pen, player.x/y/air/low, phase, speed, introMs, STEP, REST_Y, RUN_BOXES, LOW_BOXES, items를 보존해. '
    + 'frame에서 tick과 paint, tick에서 updateJump·advanceItems·hits, pressJump에서 beginJump를 호출하고 resetRun, boxesTouch, blip, fitViewport() 초기화를 유지해. '
    + 'paint에서 인자 없는 주인공 그리기 함수(drawDinosaur 등)를 호출해. 아이템을 추가한 뒤에는 장애물과 별도 수집 배열, 실제 획득 규칙을 보존해. '
    + '버튼 관련 코드는 앱이 관리하니 그대로 둬. '
    + '__SHERPA_IMAGE_ASSET_N__ 문자열은 앱이 복원하는 기존 이미지야. 사용하는 이미지는 이 문자열을 그대로 보존하고 base64를 생성하지 마. 주인공을 바꾸면 새 주인공은 Canvas로 그려 줘. '
    + 'grade1UseFallback 선언과 이미지 조건은 유지해.';
  let prompt = payload.prompt + contract;
  // Compare the model's editable input, ignoring formatting/comments and app-owned controls.
  const comparable = value => value
    .replace(/\/\* GRADE1_(DUCK|SPECIAL)_START \*\/[\s\S]*?\/\* GRADE1_\1_END \*\//g, '')
    .replace(/"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|<!--[\s\S]*?-->|\s+/g,
      token => /^["'`]/.test(token) ? token : '');
  for (let attempt = 0; attempt < 2; attempt++) {
    const result = await receiveGameHtml({baseHtml: modelHtml, prompt}, signal, onProgress);
    const unchanged = comparable(result.html) === comparable(modelHtml);
    for (const {token,value} of assets) result.html = result.html.split(token).join(value);
    if (/__SHERPA_IMAGE_ASSET_\d+__/.test(result.html)) throw Error('게임 그림을 복원하지 못했어요. 다시 시도해 주세요.');
    try {
      if (unchanged) console.info('[공룡3 응답 검사]', {step: step + 1, status: 'unchanged'});
      // Detect a rewritten engine before advancing to the ability step. Never
      // replace the student's last playable game with an incompatible response.
      if (!nativeEngine && (step <= 6 || keepAbility)) {
        abilities.checkGame(result.html, {collectibles: keepAbility === '자석'});
      }
      let game = result.html;
      // Restore the trusted controls inside the runner closure before initialization.
      for (const name of ['DUCK', 'SPECIAL', ...(nativeEngine?['PARENT']:[])]) {
        const pattern = new RegExp('/\\* GRADE1_' + name + '_START \\*/[\\s\\S]*?/\\* GRADE1_' + name + '_END \\*/', 'g');
        const original = (nativeEngine?clean:lesson.game).match(pattern)?.[0];
        if (original) {
          if (pattern.test(game)) { pattern.lastIndex = 0; let first = true; game = game.replace(pattern, () => { if (!first) return ''; first = false; return original; }); }
          else game = game.replace(nativeEngine?/(?=\binstallAbilityHud\s*\(\s*\)\s*;)/:/(?=\bfitViewport\s*\(\s*\)\s*;)/, () => original + '\n  ');
        }
      }
      if(nativeEngine){
        game=game.replace(/\bsherpa-project\b/g,'sherpa-free-project');
        const doc=new DOMParser().parseFromString(game,'text/html'),data=doc.querySelector('script#sherpa-free-project');
        if(!data||doc.querySelectorAll('script#sherpa-free-project').length!==1)throw Error('게임 그림과 능력 정보를 복원하지 못했어요.');
        const project=JSON.parse(data.textContent);
        if(!project.config||!project.slots||!project.assets)throw Error('게임 설정을 복원하지 못했어요.');
        // Whole-HTML stage edits keep every non-target runtime setting/art asset.
        // Never rebuild this HTML from the older structured authoring snapshot.
        if(Number.isInteger(payload.stageTarget)&&payload.stageTarget<8){
          const target=payload.stageTarget,configKeys={3:['speedMultiplier'],4:['initialLives'],5:['itemsEnabled','itemName'],6:['abilityId'],7:['soundPreset','muted']}[target]||[];
          const slot={0:'hero',1:'background',2:'obstacle',5:'item'}[target],asset=slot==='hero'?'pixel':slot;
          for(const [key,value]of Object.entries(nativeProject.config||{}))if(!configKeys.includes(key))project.config[key]=value;
          for(const [key,value]of Object.entries(nativeProject.slots||{}))if(key!==slot)project.slots[key]=value;
          for(const [key,value]of Object.entries(nativeProject.assets||{}))if(key!==asset)project.assets[key]=value;
        }
        if(nativeAbility&&!changingAbility)project.config.abilityId=nativeAbility;
        if(!Number.isInteger(project.config.initialLives)||project.config.initialLives<1||project.config.initialLives>9)throw Error('목숨은 1~9개여야 해요. 이전 게임을 유지해요.');
        if(payload.stageTarget===3&&(!Number.isFinite(project.config.speedMultiplier)||project.config.speedMultiplier<0.5||project.config.speedMultiplier>2.5))throw Error('속도는 0.5~2.5배여야 해요. 이전 게임을 유지해요.');
        game=game.replace(/(<script\b[^>]*\bid=["']sherpa-free-project["'][^>]*>)[\s\S]*?(<\/script\s*>)/i,(_all,open,close)=>open+JSON.stringify(project).replace(/</g,'\\u003c')+close);
        for(const name of ['beginJump','pressJump','pressDown','releaseDown','resetRun','updateJump','tick','paint','frame','fitViewport','installAbilityHud','activateAbility','updateAbilityHud'])if(!new RegExp('\\bfunction\\s+'+name+'\\s*\\(').test(game))throw Error('게임 조작 연결을 복원하지 못했어요.');
        for(const name of ['DUCK','SPECIAL','PARENT'])if(!game.includes('/* GRADE1_'+name+'_START */'))throw Error('게임 버튼을 복원하지 못했어요.');
        if(!/channel\s*:\s*['"]grade1-ability['"]/.test(game)||!game.includes('lounge-dino'))throw Error('게임 조작 연결을 복원하지 못했어요.');
        // Parse inline executable scripts without running untrusted generated code
        // in the classroom parent. JSON artwork remains data, never evaluated.
        const checked=new DOMParser().parseFromString(game,'text/html');
        for(const script of checked.querySelectorAll('script'))if(!script.type||script.type==='text/javascript')window.acorn.parse(script.textContent,{ecmaVersion:'latest'});
        return {...result,html:game};
      }
      const fallback = value => value.match(/function\s+drawDinosaurFallback\s*\(\s*\)\s*\{[\s\S]*?(?=\n\s*function\s+drawItem\s*\()/)?.[0];
      const originalFallback = fallback(lesson.game), actualFallback = fallback(game);
      const fallbackReady = originalFallback && actualFallback && /const grade1UseFallback = (?:true|false);/.test(game) && /if\s*\(\s*!grade1UseFallback\s*&&\s*dinosaurAtlasReady\s*&&\s*dinosaurAtlas\s*\)/.test(game);
      // Ask once more for the character hook, but never block the class on it.
      if (!fallbackReady && attempt === 0 && !payload.abilityOverride) throw Error('캐릭터 연결 다시 시도');
      if (fallbackReady) game = game.replace(/const grade1UseFallback = (?:true|false);/, 'const grade1UseFallback = ' + (actualFallback !== originalFallback) + ';');
      if (keepSprite) game = pixel.apply(game, sprite);
      if (keepAbility) game = abilities.apply(game, keepAbility);
      return {...result, html: game};
    } catch (error) {
      console.warn('[공룡3 응답 검사]', error);
      if (attempt > 0 || signal.aborted || payload.abilityOverride) throw error;
      prompt += '\n직전 응답은 위 러너 연결 검사에 실패했어. 처음 전달한 기존 HTML을 복사한 상태에서 필요한 함수 내부만 수정해 줘.';
      onProgress(0, 0);
    }
  }
}

function selectClassroomAbility(label, controls) {
  if (working || !canChooseStage()) return;
  const selected = controls.querySelector('button[aria-pressed="true"]');
  let game;
  try {
    requireEditableProject();
    game = modularProject ? window.SherpaProject.buildGameHtml(window.SherpaProject.withConfig(modularProject,{abilityId:window.SherpaProject.abilityIds[label]})) : window.Grade1Abilities.apply(html, label);
  } catch (error) {
    if (modularProject || modularUnsupported) { reveal(say('능력을 적용하지 못했어요.', error.message)); return; }
    if (error.code === 'MISSING_COLLECTIBLES') {
      const result = say('', error.message);
      lock(controls, false); reveal(result);
      return;
    }
    // Old student games may use a different AI-generated engine. Reconnect it
    // once, then use the same deterministic ability rule and save-on-success path.
    generate(finishPrompt('이전 수업에서 만든 이 게임의 캐릭터, 배경, 아이템, 속도, 목숨, 소리와 조작을 보존하면서 아래 러너 함수 구조로 연결해 줘. 기존 특별 능력과 안내는 제거해 줘.'),
      label + ' 능력을 연결할게요.', controls, result => {
        result.querySelector('p').textContent = label + ' 능력을 적용했어요. 미리보기에서 해 보세요.';
        appendAbilityActions(result, controls, selected);
      }, label);
    return;
  }
  try {
    savePracticePreview(game);
  } catch (error) {
    const result = say('능력을 적용하지 못했어요.', error.message);
    reveal(result);
    return;
  }
  selectedChoices.ability=label;rememberPractice();
  lock(controls);
  const result = say('능력을 적용했어요!', label + ' · 미리보기에서 해 보세요.');
  appendAbilityActions(result, controls, selected);
}

function appendAbilityActions(result, controls, selected) {
  const actions = node('div', null, 'actions stage-result-actions');
  actions.append(
    btn('다시 설정하기', () => {
      if (working) return;
      lock(actions); lock(controls, false); reveal(controls); selected?.focus({preventScroll:true});
    }),
    btn('다음 단계 →', () => {
      if (working) return;
      advanceStage(actions);
    }, 'primary')
  );
  result.append(actions); reveal(result);
}





