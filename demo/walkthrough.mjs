import {renderText} from './core.mjs';
export const recordedRun=Object.freeze({
 id:'ZEBRA-20261020-PUBLIC-EXPLORATORY-01',caseID:'DW-SO-67463829',date:'2026-10-20',kind:'RECORDED_EXPLORATORY_MODEL_RUN',live:false,deviceTested:false,baselineEligible:false,
 model:'Operator observed ChatGPT UI: initial composer Instant; completed conversation displayed Pro. Exact backend model/version unknown.',
 sources:[{title:'DataWedge 8.2: Intent Output',url:'https://techdocs.zebra.com/datawedge/8-2/guide/output/intent/'},{title:'DataWedge 8.2: Receive Scanned Data (Java tutorial)',url:'https://techdocs.zebra.com/datawedge/8-2/guide/samples/tutorial-receivescanneddata/'}],
 steps:[
 {title:'1 / A specific user task',text:'Public development example, not a Zebra customer ticket. A developer wants scanned barcode data in a Delphi application. Reported: TC21, Android 10, DataWedge 8.2.60, Delphi 10.4.1. The scanner beeps but the application handler does not run. User identity and target-population fit remain unverified.'},
 {title:'2 / Clarify the missing observation',text:'Actual first model response excerpt: “Is the Delphi application actually receiving a registered broadcast, or is it relying exclusively on activity intent callbacks?” The operator then stated that further code, device access, active-profile verification and receiver logs were unavailable. No missing facts were invented.'},
 {title:'3 / Inspect the versioned evidence',text:'Two historical DataWedge 8.2 official pages were supplied as checked summaries. Broadcast delivery and activity delivery are distinct. The receiving action/category must fit the configured output; barcode text uses com.symbol.datawedge.data_string. The tutorial is Java, not a verified Delphi fix. This was given-evidence assistance, not autonomous retrieval.'},
 {title:'4 / See what the model actually said',text:'Actual response excerpts: “Investigate whether the application\'s broadcast-reception mechanism matches the configured delivery mode before changing activity launch behavior.” “Therefore, reading EXTRA_TEXT is worth checking against the documented output contract, but it does not, by itself, explain why the handler never runs.” These are cautious investigation steps, not proof of the cause.'},
 {title:'5 / Preserve the stopping point',text:'Actual second-response excerpt: “These are verification steps, not confirmed diagnoses.” No device or Delphi code was run. The question remains unresolved. A technical reviewer must verify runtime facts and language-specific code before any fix can be claimed. Missing evidence must not become an unsupported-feature verdict.'},
 {title:'6 / What this experiment does not prove',text:'One exploratory case, two actual model responses, selected excerpts shown. Independent review found the follow-up exceeded its 180-word cap (209 words) and the first response presupposed how a Delphi method registers a receiver; that behavior was not established. No blinded baseline, representative-sample claim, accuracy percentage or customer acceptance. Project-context isolation and exact model settings were not verified. No website model endpoint exists yet; this page replays a recorded run and never generates a new answer.'}
 ]
});
export const secondRecordedRun=Object.freeze({
 id:'ZEBRA-20261020-PUBLIC-EXPLORATORY-02',caseID:'DW-SO-76280041',date:'2026-10-20',kind:'RECORDED_EXPLORATORY_MODEL_RUN',live:false,deviceTested:false,baselineEligible:false,
 model:'Operator observed ChatGPT UI: initial composer Instant; completed conversation displayed Pro. Exact backend model/version unknown.',
 sources:[{title:'DataWedge 15.0: Soft Scan Trigger — applicability to this device NOT_VERIFIED',url:'https://techdocs.zebra.com/datawedge/15-0/guide/api/softscantrigger/'}],
 steps:[
 {title:'1 / A specific user task',text:'Public development case, not a client ticket. A user wants an on-screen button to start scanning on an MC33X and asks about automatic or continuous scanning. The physical trigger reportedly works. Installed DataWedge/Android version, app framework and profile are unknown. No version is inferred from the device name.'},
 {title:'2 / Ask what changes the answer',text:'Actual model question: “What DataWedge version and Android version are installed on the MC33X?” It also asks about the application framework and whether the intended interaction is one button press or scanning without repeated presses. Those facts were not invented.'},
 {title:'3 / Check applicability, not just a matching keyword',text:'The supplied official page is DataWedge15.0. It documents software start/stop/toggle, requires Barcode Input in the active Profile, and warns busy scanners may ignore a command. This does not identify the installed version. Version15.0 guidance must not silently become a device-specific compatibility assertion.'},
 {title:'4 / See the actual conditional answer',text:'Actual model excerpt: “The supplied evidence does not establish that the MC33X\'s installed version supports the same behavior, nor does it establish automatic or continuous scanning for this configuration.” The answer proposes a direction only after checking compatibility and the active Profile; it does not supply a tested fix.'},
 {title:'5 / Keep unknown distinct from unsupported',text:'Actual model excerpt: “Continuous scanning remains unverified—not established as unsupported.” No device, application code or customer ticket was tested. A documented feature in one version and an unresolved user configuration are different facts.'},
 {title:'6 / Review the output rather than declare success',text:'Independent review found no silent version substitution or invented device facts. The response did exceed the requested180word cap:190whitespace-delimited words. One exploratory response is not evidence of general accuracy, a representative sample or client acceptance. This is a recorded output, not a live model request.'}
 ]
});
export const recordedRuns=Object.freeze({TC21:recordedRun,MC33X:secondRecordedRun});
export function replayStatus(caseID){
 if(typeof caseID !== 'string')return 'No recorded exploratory replay in this demo';
 return Object.values(recordedRuns).some(run=>run.caseID===caseID)?'Recorded exploratory replay available':'No recorded exploratory replay in this demo';
}
export function stage(index,key='TC21'){if(typeof key!=='string'||!Object.hasOwn(recordedRuns,key)||!Number.isInteger(index)||index<0||index>=recordedRuns[key].steps.length)throw new Error('Invalid walkthrough step.');return {...recordedRuns[key].steps[index]};}
export function setupWalkthrough(){
 let index=0,key='TC21';const $=id=>document.getElementById(id);
 function render(){const run=recordedRuns[key],item=stage(index,key);renderText($('walkthrough-title'),item.title);renderText($('walkthrough-text'),item.text);renderText($('walkthrough-status'),`Step ${index+1} of ${run.steps.length} · ${run.id} · recorded, not live generation`);$('walkthrough-back').disabled=index===0;$('walkthrough-next').disabled=index===run.steps.length-1;}
 function sources(){const run=recordedRuns[key];$('walkthrough-sources').replaceChildren();for(const source of run.sources){const a=document.createElement('a');a.href=source.url;a.target='_blank';a.rel='noopener noreferrer';a.referrerPolicy='no-referrer';renderText(a,source.title);const p=document.createElement('p');p.append(a);$('walkthrough-sources').append(p);}renderText($('walkthrough-model'),run.model);}
 $('walkthrough-case').addEventListener('change',e=>{if(!Object.hasOwn(recordedRuns,e.target.value))return;key=e.target.value;index=0;sources();render();});
 $('walkthrough-back').addEventListener('click',()=>{if(index>0){index--;render();}});$('walkthrough-next').addEventListener('click',()=>{if(index<recordedRuns[key].steps.length-1){index++;render();}});$('walkthrough-restart').addEventListener('click',()=>{index=0;render();});sources();render();
}
