const http = require('http')
function getJson(p){return new Promise((res,rej)=>{http.get('http://127.0.0.1:9222'+p,r=>{let d='';r.on('data',c=>d+=c);r.on('end',()=>{try{res(JSON.parse(d))}catch(e){rej(e)}})}).on('error',rej)})}
;(async()=>{
  const t=await getJson('/json/list');const page=t.find(x=>x.type==='page')
  const ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise(r=>ws.addEventListener('open',r))
  let id=0;const pend=new Map()
  ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id&&pend.has(m.id)){pend.get(m.id)(m);pend.delete(m.id)}})
  const send=(method,params={})=>new Promise(r=>{const i=++id;pend.set(i,r);ws.send(JSON.stringify({id:i,method,params}))})
  const ev=async e=>(await send('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true})).result?.result?.value
  console.log(await ev(`JSON.stringify({vw:innerWidth,vh:innerHeight,dpr:devicePixelRatio,root:(()=>{const e=document.querySelector('.cover');const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})(),canvas:(()=>{const e=document.querySelector('canvas');const r=e.getBoundingClientRect();return [r.x,r.y,r.width,r.height]})(),btns:Array.from(document.querySelectorAll('[data-actor]')).map(b=>{const r=b.getBoundingClientRect();return [b.dataset.actor,Math.round(r.x),Math.round(r.y),Math.round(r.width),Math.round(r.height)]})})`))
  ws.close();process.exit(0)
})()
