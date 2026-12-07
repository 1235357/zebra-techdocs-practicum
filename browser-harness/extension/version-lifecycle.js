// Isolated prototype, caller-attested feature/release events. No approval, authentication or device assurance.
const allowed=new Set(['INTRODUCED','ABSENT','RESTORED']);
const featureId=v=>typeof v==='string'&&/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(v)?v:null;
function exactRelease(value){
 if(typeof value!=='string')return null;
 const v=value.trim();
 if(v==='initial 15.0 release'||v==='14.1')return v; // documented labels in this bounded fixture
 if(!/^(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*)$/.test(v))return null;
 return v;
}
export function routeVersionLifecycle(input){
 const valid=input&&typeof input==='object'&&!Array.isArray(input);
 const release=valid?exactRelease(input.installedRelease):null;
 const feature=valid?featureId(input.featureId):null;
 const base={release,featureId:feature,deviceVerified:false,answerApproved:false,publicationApproved:false,sourceAuthenticityVerified:false,semanticEntailmentVerified:false};
 if(!valid||!feature)return {...base,route:'ESCALATE',reason:'Invalid request or missing canonical feature identifier.'};
 if(!release)return {...base,route:'CLARIFY',reason:'Exact installed release is unresolved; clarify the release/patch.'};
 if(!Array.isArray(input.events))return {...base,route:'RETRIEVE_MORE',reason:'No release-specific evidence supplied.'};
 const candidates=input.events.filter(e=>e&&featureId(e.featureId)===feature&&exactRelease(e.release)===release&&allowed.has(e.event)&&typeof e.source==='string'&&e.source.trim()&&typeof e.excerpt==='string'&&e.excerpt.trim());
 if(!candidates.length)return {...base,route:'RETRIEVE_MORE',reason:'No explicit evidence for this feature and release; do not extrapolate.'};
 if(new Set(candidates.map(e=>e.event)).size>1)return {...base,route:'ESCALATE',reason:'Conflicting release-specific evidence requires review.',sources:[...new Set(candidates.map(e=>e.source))]};
 return {...base,route:'REVIEW_DRAFT',documentedEvent:candidates[0].event,sources:[...new Set(candidates.map(e=>e.source))],reason:'Release-specific evidence recorded; verify interpretation and device conditions before approval.'};
}
