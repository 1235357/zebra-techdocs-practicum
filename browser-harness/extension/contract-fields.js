// Review helper for already extracted event-specific document fields.
// It neither extracts original HTML nor verifies device/runtime behavior.
const validId = v => typeof v === 'string' && /^[A-Za-z][A-Za-z0-9_.]{0,199}$/.test(v);
function names(v){
  if(!Array.isArray(v)||v.length>128||!v.every(validId)||new Set(v).size!==v.length)throw Error('Invalid or ambiguous extracted field list');
  return new Set(v);
}
export function inspectReturnFields(observation){
  if(!observation || !validId(observation.return_name)||!validId(observation.receiver_name))throw Error('Explicit response identifiers required');
  const listed=names(observation.listed_fields), reads=names(observation.example_reads);
  if(reads.size===0)throw Error('No observed example reads; cannot assess completeness');
  const missing=[...reads].filter(x=>!listed.has(x)).sort();
  const identifierMatch=observation.return_name===observation.receiver_name;
  return Object.freeze({schema:'zebra-return-field-review/v1',identifierMatch,missingExampleFields:missing,allExampleFieldsListed:missing.length===0,status:identifierMatch&&missing.length===0?'NO_CONFLICT_IN_SUPPLIED_FIELDS':'REVIEW_DOCUMENT_CONTRACT',inputProvenance:'CURATED_OR_OPERATOR_ASSERTED_FIELDS',runtimeVerified:false,publicationApproved:false,warning:'Compare against exact source and event; an omitted field does not establish runtime absence.'});
}
