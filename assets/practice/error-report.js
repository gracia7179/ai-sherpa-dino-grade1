(function(){
 'use strict';
 const endpoint='https://ai-lounge-flappy-lesson-20261025.yoon2566.workers.dev/api/error-report';
 window.grade1RandomUUID=function(){if(typeof crypto.randomUUID==='function')return crypto.randomUUID();const bytes=crypto.getRandomValues(new Uint8Array(16));bytes[6]=bytes[6]&15|64;bytes[8]=bytes[8]&63|128;const h=Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');return h.slice(0,8)+'-'+h.slice(8,12)+'-'+h.slice(12,16)+'-'+h.slice(16,20)+'-'+h.slice(20)};
 window.showGameErrorReport=function(container,stage){
  if(!container||container.querySelector('.error-report'))return;
  const code={generate:'DL-GENERATE',runtime:'DL-RUNTIME',save:'DL-SAVE',publish:'DL-PUBLISH'}[stage];if(!code)return;
  const box=document.createElement('div');box.className='error-report';
  const message=document.createElement('p');message.textContent='오류 코드: '+code;
  const button=document.createElement('button');button.type='button';button.textContent='정환쌤에게 보내기';
  const status=document.createElement('p');status.setAttribute('role','status');
  const reportId=window.grade1RandomUUID();
  button.onclick=async()=>{
   if(button.disabled)return;button.disabled=true;status.textContent='오류 정보를 보내고 있어요…';
   const ua=navigator.userAgent,browser=/Edg\//.test(ua)?'edge':/Chrome\//.test(ua)?'chrome':/Firefox\//.test(ua)?'firefox':/Safari\//.test(ua)?'safari':'other';
   try{
    const response=await fetch(endpoint,{method:'POST',credentials:'omit',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({version:1,game:'dino-low',code,stage,page:5,browser,viewport:innerWidth<600?'phone':innerWidth<1100?'tablet':'desktop',touch:navigator.maxTouchPoints>0,reportId})});
    if(!response.ok)throw Error();const data=await response.json();if(data.ok!==true)throw Error();
    button.dataset.sent='true';button.textContent='보냈어요';status.textContent='오류 정보를 보냈어요. 작성한 내용은 그대로예요. 입력으로 돌아가 다시 시도해 주세요.';
   }catch{button.disabled=false;status.textContent='보내지 못했어요. 연결을 확인하고 다시 눌러 주세요.';}
  };
  box.append(message,button,status);container.append(box);
 };
})();
