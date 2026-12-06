'use strict';
const $=id=>document.getElementById(id),params=new URLSearchParams(location.search),code=(params.get('room')||'').toUpperCase(),wantTeacher=params.get('role')==='teacher';
const pages=[...document.querySelectorAll('[data-page]')];
let page=1,openPages=code?[]:pages.map((_,index)=>index+1),openStages=code?[]:[1,2,3,4,5,6,7,8,9],teacher=false,unavailable=false,polling=false,practiceFrame=null,boardFrame=null,demoActive=false,storageCleaned=false;
let drawingAllowed=true;
async function request(url,options={}){const r=await fetch(url,{...options,cache:'no-store',signal:AbortSignal.timeout(7000)});const data=await r.json();if(!r.ok)throw Object.assign(Error(data.error||'연결을 확인해 주세요.'),{status:r.status});return data}
const allowed=n=>!unavailable&&(teacher||openPages.includes(n));
// Remember the page per class code so a reload returns to where the student was.
const pageKey=/^[A-F0-9]{6}$/.test(code)?'grade1-lesson-page:'+code+(wantTeacher?':teacher':''):null;
function savePage(){if(pageKey)try{localStorage.setItem(pageKey,String(page))}catch{}}
if(pageKey)try{const saved=Number(localStorage.getItem(pageKey));if(Number.isInteger(saved)&&saved>=1&&saved<=pages.length)page=saved}catch{}

// Load the bundled MIT QR encoder only when a teacher opens the dialog.
const qrDialog=$('room-qr-dialog');
// Same destination as the satisfaction survey link in board.html.
const surveyUrl='https://m.site.naver.com/2kanD';
let qrLibraryPromise,qrTrigger='show-room-qr',surveyQr=false;
function loadQrLibrary(){
 if(typeof window.qrcode==='function')return Promise.resolve(window.qrcode);
 if(!qrLibraryPromise)qrLibraryPromise=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  const timeout=setTimeout(fail,10000);
  function fail(){clearTimeout(timeout);script.remove();qrLibraryPromise=null;reject(Error('QR을 불러오지 못했어요. 닫고 다시 눌러 주세요.'))}
  script.src='/vendor/qrcode-generator-2.0.4.js';script.async=true;
  script.onload=()=>{if(typeof window.qrcode!=='function'){fail();return}clearTimeout(timeout);resolve(window.qrcode)};
  script.onerror=fail;document.head.append(script);
 });
 return qrLibraryPromise;
}
function fitRoomQr(){
 // Keep the requested QR size unless the card would exceed a short viewport.
 const card=qrDialog.querySelector('.room-qr-card'),qrImage=$('room-qr-image');
 qrImage.style.width='';
 const overflow=card.getBoundingClientRect().height-(qrDialog.clientHeight-32);
 if(overflow>0)qrImage.style.width=Math.max(64,qrImage.getBoundingClientRect().width-overflow)+'px';
}
function closeRoomQr(){qrDialog.close();$(qrTrigger).focus()}
async function openRoomQr(survey=false){
 if(!teacher||(!survey&&(!code||unavailable))||qrDialog.open)return;
 surveyQr=survey;qrTrigger=survey?'show-survey-qr':'show-room-qr';
 window.releaseLessonDuck?.();
 $('room-qr-title').textContent=survey?'만족도 조사':$('room-name').textContent;
 $('room-qr-code').textContent=survey?'':'코드 '+code;
 $('room-qr-code').hidden=survey;
 $('room-qr-hint').textContent=survey?'카메라로 찍어 주세요':'카메라로 찍으면 바로 들어와요';
 $('room-qr-image').setAttribute('aria-label',survey?'만족도 조사 QR 코드':'학생 입장 QR 코드');
 $('room-qr-image').replaceChildren();
 $('room-qr-status').textContent='QR을 준비하고 있어요.';$('room-qr-status').hidden=false;
 qrDialog.showModal();fitRoomQr();
 try{
  const makeQr=await loadQrLibrary();
  const studentUrl=new URL('/lesson',location.origin);studentUrl.searchParams.set('room',code);
  const qr=makeQr(0,'M');qr.addData(survey?surveyUrl:studentUrl.href);qr.make();
  // cellSize 1 + margin 4 gives an exact four-module white quiet zone.
  $('room-qr-image').innerHTML=qr.createSvgTag({cellSize:1,margin:4,scalable:true});
  $('room-qr-status').hidden=true;
 }catch(error){$('room-qr-status').textContent=error.message}
 if(qrDialog.open)fitRoomQr();
}
$('show-room-qr').onclick=()=>openRoomQr();
$('show-survey-qr').onclick=()=>openRoomQr(true);
$('close-room-qr').onclick=closeRoomQr;
qrDialog.addEventListener('cancel',event=>event.preventDefault());
window.addEventListener('resize',()=>{if(qrDialog.open)fitRoomQr()});
// Capture before lesson/game shortcuts; the native dialog keeps background controls inert.
for(const type of ['keydown','keyup'])window.addEventListener(type,event=>{
 if(!qrDialog.open)return;
 event.stopImmediatePropagation();
 if(event.key==='Escape'||event.key==='Enter')event.preventDefault();
},true);

function neighboring(direction){for(let n=page+direction;n>=1&&n<=pages.length;n+=direction)if(allowed(n))return n;return null}
function sendPractice(active){if(practiceFrame){practiceFrame.hidden=!active;practiceFrame.inert=!active;practiceFrame.contentWindow.postMessage({channel:'grade1-classroom',active,openStages,teacher,drawingAllowed},location.origin)}}
function showBoard(active){
 if(active&&!boardFrame){
  boardFrame=document.createElement('iframe');boardFrame.id='board-frame';boardFrame.title='게임 게시판';
  boardFrame.src='/board?'+(code?'room='+encodeURIComponent(code)+'&scope=room&':'')+'embedded=lesson';
  pages[5].append(boardFrame);
 }else if(!active&&boardFrame){boardFrame.src='about:blank';boardFrame.remove();boardFrame=null}
}
function render(){
 window.releaseLessonDuck?.();
 if(page!==4)window.closeLessonExpand?.();
 if(page!==5)document.body.classList.remove('practice-expanded');
 const visible=allowed(page);pages.forEach((el,i)=>el.hidden=!(visible&&i+1===page));$('waiting').hidden=visible;
 if(!visible&&!unavailable){$('waiting-message').textContent=openPages.length?'이 페이지는 잠겨 있어요. 선생님이 열 때까지 기다리거나 아래에서 열린 페이지를 골라요.':'선생님이 페이지를 열면 시작할 수 있어요.';const choices=$('waiting-pages');choices.replaceChildren();for(const n of openPages){const button=document.createElement('button');button.type='button';button.textContent=n+'쪽';button.onclick=()=>{page=n;savePage();render()};choices.append(button)}}
 $('page-counter').textContent=visible?page+' / '+pages.length:'대기 중';$('previous').disabled=neighboring(-1)===null;$('next').disabled=neighboring(1)===null;
 // 학생 화면: 위·아래 줄을 숨기고 양옆 작은 화살표로만 쪽을 넘긴다.
 document.body.classList.toggle('student-view',!!code&&!wantTeacher&&!unavailable);$('side-previous').disabled=$('previous').disabled;$('side-next').disabled=$('next').disabled;$('side-counter').textContent=visible?page+'/'+pages.length:'';
 document.body.classList.toggle('practice-active',visible&&page===5);$('teacher-tools').hidden=!teacher;
 $('show-survey-qr').hidden=!teacher;
 $('show-room-qr').hidden=!teacher||unavailable;
 if(qrDialog.open&&(!teacher||(!surveyQr&&unavailable)))closeRoomQr();
 $('page-lock').textContent=openPages.includes(page)?'현재 페이지 잠그기':'현재 페이지 열기';$('page-lock').setAttribute('aria-pressed',String(openPages.includes(page)));
 const stageTools=$('stage-lock-tools');stageTools.hidden=!teacher||page!==5;stageTools.replaceChildren();for(let n=1;n<=9;n++){const b=document.createElement('button');b.type='button';b.textContent=n+'단계 '+(openStages.includes(n)?'잠그기':'열기');b.dataset.open=String(openStages.includes(n));b.setAttribute('aria-label',b.textContent);b.onclick=()=>changePages({stage:n,open:!openStages.includes(n)});stageTools.append(b)}
 const drawing=document.createElement('button');drawing.type='button';drawing.textContent=drawingAllowed?'그림판 허용':'그림판 잠김';drawing.setAttribute('aria-pressed',String(drawingAllowed));drawing.onclick=()=>changePages({drawingAllowed:!drawingAllowed});stageTools.append(drawing);
 if(visible&&page===4){if(!demoActive){$('demo-game').src='/original-game.html';demoActive=true}}else if(demoActive){$('demo-game').src='about:blank';demoActive=false}
 if(visible&&page===5&&!practiceFrame){practiceFrame=document.createElement('iframe');practiceFrame.id='practice';practiceFrame.title='AI와 게임 수정하기';practiceFrame.allow='microphone';practiceFrame.src='/practice/index.html?course=1'+(code?'&room='+encodeURIComponent(code):'');practiceFrame.onload=()=>sendPractice(allowed(page)&&page===5);pages[4].append(practiceFrame)}
 sendPractice(visible&&page===5);showBoard(visible&&page===6);document.title=(visible?pages[page-1].getAttribute('aria-label'):'수업 대기')+' · AI 셰르파';
}
function move(direction){const target=neighboring(direction);if(target===null)return;page=target;savePage();render()}
$('previous').onclick=()=>move(-1);$('next').onclick=()=>move(1);$('side-previous').onclick=()=>move(-1);$('side-next').onclick=()=>move(1);
$('jump').onclick=()=>{$('demo-game').contentWindow.postMessage({channel:'lounge-dino',command:'tap'},'*');$('demo-game').focus()};$('restart').onclick=()=>{$('demo-game').src='/original-game.html'};
window.addEventListener('message',e=>{if(e.source===$('demo-game').contentWindow&&e.data?.channel==='lounge-dino'&&[-1,1].includes(e.data.navigate))move(e.data.navigate)});
window.addEventListener('keydown',e=>{if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey||['INPUT','TEXTAREA','SELECT','BUTTON'].includes(e.target.tagName))return;if(page===4&&['Space','ArrowUp','ArrowDown'].includes(e.code)){$('demo-game').contentWindow.postMessage({channel:'lounge-dino',code:{Space:32,ArrowUp:38,ArrowDown:40}[e.code],down:true},'*');e.preventDefault();return}if(e.code==='ArrowRight'){e.preventDefault();move(1)}if(e.code==='ArrowLeft'){e.preventDefault();move(-1)}});
window.addEventListener('keyup',e=>{if(page===4&&['Space','ArrowUp','ArrowDown'].includes(e.code))$('demo-game').contentWindow.postMessage({channel:'lounge-dino',code:{Space:32,ArrowUp:38,ArrowDown:40}[e.code],down:false},'*')});
$('room-code').onclick=async()=>{if(!code)return;try{await navigator.clipboard.writeText(code);$('room-code').textContent='복사했어요!';setTimeout(()=>$('room-code').textContent='코드 '+code,1200)}catch{$('room-code').textContent='코드 '+code}};
async function refresh(){
 if(!code||polling)return;polling=true;
 try{const data=await request('/api/classroom/'+encodeURIComponent(code));$('session-note').hidden=!(wantTeacher&&!data.canManage);$('login-again').href='/?teacher=1&teach='+encodeURIComponent(code);
  // 서버가 확인한 수업에 처음 들어왔을 때 한 번만 예전 수업 자료를 정리한다(실패해도 수업은 계속).
  if(!storageCleaned){storageCleaned=true;try{window.sherpaRoomStorage?.clean(code,[data.code,...(Array.isArray(window.sherpaRoomCodeAliases)?window.sherpaRoomCodeAliases:[])])}catch{}}
  const before=JSON.stringify([openPages,openStages,teacher,unavailable,drawingAllowed]);teacher=wantTeacher&&data.canManage;openPages=data.openPages;openStages=data.openStages||[1,2,3,4,5,6,7,8,9];drawingAllowed=data.drawingAllowed!==false;unavailable=false;$('room-name').textContent=data.name;$('room-code').textContent='코드 '+data.code;$('home').href=teacher?'/classes':'/';$('home').textContent=teacher?'← 수업 목록':'← 홈으로';document.body.classList.toggle('is-teacher',teacher);if(before!==JSON.stringify([openPages,openStages,teacher,unavailable,drawingAllowed]))render()}
 catch(e){if(e.status===404){unavailable=true;$('waiting-message').textContent='수업을 찾을 수 없어요. 홈에서 참여 코드를 확인해 주세요.';render()}else{$('teacher-status').textContent='연결을 확인하고 있어요.';if(!openPages.length){$('waiting-message').textContent='연결을 확인하고 있어요. 잠시만 기다려 주세요.';render()}}}
 finally{polling=false}
}
let changingPages=false;
async function changePages(payload){if(changingPages)return;changingPages=true;const buttons=document.querySelectorAll('#teacher-tools button,#stage-lock-tools button');buttons.forEach(b=>b.disabled=true);try{await request('/api/classroom/'+code,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});$('teacher-status').textContent='학생 화면에 반영했어요.';await refresh()}catch(e){$('teacher-status').textContent=e.message}finally{changingPages=false;buttons.forEach(b=>b.disabled=false)}}
$('page-lock').onclick=()=>changePages({page,open:!openPages.includes(page)});$('lock-all').onclick=()=>changePages({lockAll:true});$('open-all').onclick=()=>changePages({maxPage:pages.length,openAllStages:true});
if(code&&!/^[A-F0-9]{6}$/.test(code)){unavailable=true;$('waiting-message').textContent='참여 코드를 확인해 주세요.'}
window.releaseLessonDuck=window.bindDinoDuck($('duck'),$('demo-game'));
window.closeLessonExpand=window.bindGameExpand(document.querySelector('[data-page="4"]'),$('expand-game'));
window.addEventListener('message',event=>{if(event.source===practiceFrame?.contentWindow&&event.origin===location.origin&&event.data?.channel==='grade1-expand')document.body.classList.toggle('practice-expanded',event.data.active===true&&page===5&&allowed(page))});
window.addEventListener('message',event=>{if(event.source===practiceFrame?.contentWindow&&event.origin===location.origin&&event.data?.channel==='grade1-stage-ready')sendPractice(allowed(page)&&page===5)});
render();
// 수업 상태 확인: 학생 화면은 선생님이 쪽·단계를 열고 잠근 것을 빨리 보도록 1.5초 그대로,
// 선생님 화면은 자기 변경을 바로 다시 읽으므로(changePages) 5초. 화면이 숨겨지면 멈추고, 다시 보이면 즉시 한 번 읽고 재개.
const pollMs=wantTeacher?5000:1500;let pollTimer=null;
function stopPolling(){clearInterval(pollTimer);pollTimer=null}
function startPolling(){if(pollTimer!==null||document.hidden)return;refresh();pollTimer=setInterval(refresh,pollMs)}
if(code&&!unavailable){startPolling();document.addEventListener('visibilitychange',()=>document.hidden?stopPolling():startPolling());window.addEventListener('pagehide',stopPolling);window.addEventListener('pageshow',startPolling)}

if(navigator.maxTouchPoints>0)document.documentElement.classList.add('grade1-touch');

window.addEventListener('keydown',event=>{if(page===5&&practiceFrame&&!event.repeat&&!event.ctrlKey&&!event.altKey&&!event.metaKey&&event.code==='KeyX'&&!['INPUT','TEXTAREA','SELECT'].includes(event.target.tagName)){practiceFrame.contentWindow.postMessage({channel:'grade1-ability',command:'activate'},location.origin);event.preventDefault()}});
