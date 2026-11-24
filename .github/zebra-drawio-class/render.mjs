import {embedURL, exportSVG} from './drawio-protocol.mjs';
async function run() {
  const r=await fetch('./Zebra-CS338-Two-Questions.drawio');
  if (!r.ok) throw new Error('Public source is missing');
  const xml=await r.text();
  const frame=document.createElement('iframe');
  frame.width='1100'; frame.height='650';
  frame.title='Official draw.io embed renderer';
  frame.referrerPolicy='no-referrer';
  document.body.append(frame);
  const result=exportSVG({listener:window,frame:frame.contentWindow,xml,timeout:45000});
  const trace=[];
  window.addEventListener('message', e=>{
    if (e.source!==frame.contentWindow || e.origin!=='https://embed.diagrams.net' || trace.length>=12) return;
    let msg=e.data;
    if(typeof msg==='string' && msg.length<100000) {
      try {msg=JSON.parse(msg)} catch {trace.push('non-JSON string');return}
    }
    trace.push(typeof msg?.event==='string' && /^[a-zA-Z]{1,20}$/.test(msg.event)?msg.event:typeof msg);
    document.querySelector('#report').dataset.events=JSON.stringify(trace);
  });
  frame.src=embedURL;
  document.querySelector('#report').dataset.svg=await result;
  document.querySelector('#report').textContent='Exported';
  frame.remove();
}
run().catch(e=>document.querySelector('#report').textContent='Error: '+e.message);
