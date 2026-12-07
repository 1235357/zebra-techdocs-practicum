// The caller must revalidate the receipt against the current saved evidence.
// A model action is not a documentation category or a human approval.
export function makeWriterStarter(result){
 const routes={
 ANSWER:'Check whether the existing documentation already answers the reported question before proposing a change.',
 CLARIFY:'Identify and verify the remaining ambiguity before deciding whether the documentation needs clarification.',
 RETRIEVE_MORE:'Retrieve the missing applicable official evidence before proposing a documentation change.',
 ESCALATE:'Escalate for a qualified review before proposing a documentation change.'
 };
 if(result?.status!=='UNAPPROVED_DRAFT'||!Object.hasOwn(routes,result.action)||result.claimStatus==='REJECT_CONTRADICTED_CLAIM'||
 typeof result.answer!=='string'||!result.answer.trim()||typeof result.unknown!=='string'||!result.unknown.trim())throw Error('No reviewable model draft is available for a writer starter.');
 if(result.action!=='ANSWER')return {
  proposal:routes[result.action]+'\nVerify the applicable official source and unresolved technical decision. Do not apply an unverified workaround.',
  breakdown:'Unapproved model route: '+result.action+'\nModel-generated answer and uncertainty text are withheld from the starter; inspect the original draft separately and record independently verified facts. A maintainer must verify source meaning, version applicability and the actual barrier; this is not a verified finding.',
  pattern:'No recurring pattern is established by this single model draft. Compare independent cases before proposing general writer guidance.'
 };
 return {
  proposal:routes[result.action]+'\nUnapproved model candidate: '+result.answer+'\nOutstanding uncertainty: '+result.unknown,
  breakdown:'Unapproved model route: '+result.action+'\nCandidate: '+result.answer+'\nUncertainty: '+result.unknown+'\nA maintainer must verify source meaning, version applicability and the actual barrier; this is not a verified finding.',
  pattern:'No recurring pattern is established by this single model draft. Compare independent cases before proposing general writer guidance.'
 };
}
