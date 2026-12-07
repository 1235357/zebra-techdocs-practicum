import {readBrowserCapacity,browserCapacityText} from './workspace-capacity.mjs';
const button=document.getElementById('workspace-capacity-check'),status=document.getElementById('workspace-capacity-status');
button.addEventListener('click',async()=>{
 button.disabled=true;
 status.textContent='Measuring local browser storage…';
 try{status.textContent=browserCapacityText(await readBrowserCapacity(navigator.storage,globalThis.chrome?.storage?.local))}
 finally{button.disabled=false}
});
