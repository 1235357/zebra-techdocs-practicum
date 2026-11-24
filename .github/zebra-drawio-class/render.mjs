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
  frame.src=embedURL;
  document.querySelector('#report').dataset.svg=await result;
  document.querySelector('#report').textContent='Exported';
  frame.remove();
}
run().catch(e=>document.querySelector('#report').textContent='Error: '+e.message);
