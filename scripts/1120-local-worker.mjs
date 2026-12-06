// Local test entry only. This file is never referenced by wrangler.json.
// No provider credentials or outgoing fetch are available to this fixture.
import worker from '../modules/entry.js';
let aiCalls = 0;
const sse = content => new Response('data: ' + JSON.stringify({choices:[{delta:{content},finish_reason:'stop'}]}) + '\n\ndata: [DONE]\n\n', {headers:{'Content-Type':'text/event-stream'}});
globalThis.fetch = async (url, init) => {
  if (String(url) !== 'https://openrouter.ai/api/v1/chat/completions') throw Error('External network forbidden in local fixture');
  aiCalls++;
  const body = JSON.parse(init.body), system = body.messages[0].content, user = body.messages.at(-1).content;
  if (!body.stream) {
    let input; try { input=JSON.parse(user); } catch {}
    const result=input?.items ? {items:input.items.map(item=>({id:item.id,request:item.text+' 해 줘.'}))} : {result:'ok'};
    return Response.json({choices:[{message:{content:JSON.stringify(result)},finish_reason:'stop'}]});
  }
  if (/게임 이름|제목/.test(system) && body.max_tokens <= 100) return sse('신나는 공룡 달리기');
  if (/16×16 픽셀 밑그림/.test(system)) return sse(JSON.stringify({palette:['#2364aa'],pixels:Array(16).fill('0000000000000000')}));
  if (/라우터/.test(system)) return sse('{"config":{"speedMultiplier":1.2}}');
  let input; try { input=JSON.parse(user); } catch {}
  if (input?.slot) {
    const name={hero:'Hero',background:'Background',obstacle:'Obstacle',item:'Item'}[input.slot];
    return sse('```javascript\nfunction draw'+name+"(ctx,v){ctx.fillStyle='#2364aa';ctx.fillRect(v.w*0.1,v.h*0.1,v.w*0.8,v.h*0.8);}\n```");
  }
  return sse('```html\n<!doctype html><html lang="ko"><head><title>로컬 모의 게임</title></head><body><canvas width="600" height="150"></canvas><script>const c=document.querySelector("canvas");c.getContext("2d").fillRect(20,20,40,40);</script></body></html>\n```');
};
export default {async fetch(request, env) {
  const url = new URL(request.url);
  if (!['127.0.0.1','localhost'].includes(url.hostname)) return new Response('Local fixture only', {status:403});
  if (url.pathname === '/__fixture') return Response.json({aiCalls,externalCalls:0});
  return worker.fetch(request, {...env, SHERPA_OPENROUTER_KEY:'local-fake-key', GAME_RATE_LIMIT:{idFromName:name=>name,get:()=>({fetch:async()=>Response.json({ok:true})})}});
}};
