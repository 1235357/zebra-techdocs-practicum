import {buildHumanObservation,elapsedTrial} from './human-trial.js';
const $=id=>document.getElementById(id);
let trial=null,timer=null;
function clearTimer(){if(timer!==null){clearInterval(timer);timer=null;}}
function status(s){$('trial-status').textContent=s;}
function reset(){
 clearTimer();trial=null;$('case-id').disabled=false;$('hidden-model').disabled=false;$('hidden-model').checked=false;$('start').disabled=false;$('stop').disabled=true;$('download').disabled=true;$('trial-form').reset();$('elapsed').textContent='Elapsed time not recorded.';status('Not started.');
}
$('start').addEventListener('click',()=>{
 if(!/^PUBLIC-[a-f0-9]{24}$/.test($('case-id').value)||!$('hidden-model').checked){status('Enter a public case ID and confirm that the model answer is hidden.');return;}
 const suffix=crypto.getRandomValues(new Uint8Array(8));trial={caseId:$('case-id').value,trialId:'TRIAL-'+Array.from(suffix,v=>v.toString(16).padStart(2,'0')).join(''),started:performance.now(),elapsed:null};
 $('case-id').disabled=true;$('hidden-model').disabled=true;$('start').disabled=true;$('stop').disabled=false;$('download').disabled=true;status('Trial running. Finish at the outcome; the timer will stop automatically at five minutes.');
 updateTimer();timer=setInterval(updateTimer,250);
});
function finish(){
 if(!trial||trial.elapsed!==null)return;
 Object.assign(trial,elapsedTrial(trial.started,performance.now()));clearTimer();
 $('elapsed').textContent=trial.elapsed+' seconds'+(trial.capped?' (capped at five-minute trial limit).':'.');
 $('stop').disabled=true;$('download').disabled=false;status(trial.capped?'Five-minute limit reached. Enter observations before download.':'Trial stopped. Enter the operator-reported observations before download.');
}
function updateTimer(){
 if(!trial||trial.elapsed!==null)return;
 const progress=elapsedTrial(trial.started,performance.now());
 if(progress.capped){finish();return;}
 const text=progress.elapsed+' of 300 seconds.';if($('elapsed').textContent!==text)$('elapsed').textContent=text;
}
$('stop').addEventListener('click',finish);
document.addEventListener('visibilitychange',updateTimer);
$('reset').addEventListener('click',()=>{if(!trial||confirm('Discard this unsaved local observation?'))reset();});
$('outcome').addEventListener('change',()=>{const found=['FOUND_AND_APPLIED','FOUND_BUT_UNCLEAR'].includes($('outcome').value);$('target-url').required=found;$('heading').required=found;});
$('trial-form').addEventListener('submit',event=>{
 event.preventDefault();
 try{
  if(!trial||trial.elapsed===null)throw Error('Finish the timed trial first.');
  const out=buildHumanObservation({...trial,modelHidden:$('hidden-model').checked,actions:$('actions').valueAsNumber,outcome:$('outcome').value,url:$('target-url').value,heading:$('heading').value,summary:$('summary').value});
  const url=URL.createObjectURL(new Blob([JSON.stringify(out,null,2)+'\n'],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download=out.trial_id+'-OBSERVATION-NOT-REVIEWED.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);status('Download requested. Retain the original observation; no approval or customer outcome established.');
 }catch(e){status(e.message);}
});
