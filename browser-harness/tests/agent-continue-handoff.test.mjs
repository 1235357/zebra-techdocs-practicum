import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { prepareAgentContinueHandoff, readAgentContinueResult } from '../extension/agent-continue-handoff.mjs';
import { buildEvidenceAnswer, EVIDENCE_ANSWER_PROVENANCE } from '../extension/domain-skills.mjs';

const audit = JSON.parse(readFileSync(new URL('../deliverables/Zebra_EMC_Run_Audit.json', import.meta.url), 'utf8'));

test('Agent Continue hands off checked excerpts from the recorded public case and binds the returned draft', async () => {
  const recorded = audit.caseLedger.find(entry => entry.forum_url === 'https://developer.zebra.com/thread/32127');
  assert.ok(recorded, 'The committed public audit must contain eligible evidence');
  await assert.rejects(prepareAgentContinueHandoff(audit.runId, recorded), /Reviewable answer evidence/);
  const entry = { ...recorded,
    cautiousAnswer: [...buildEvidenceAnswer(recorded).keys()].join('\n\n'),
    cautiousAnswerProvenance: EVIDENCE_ANSWER_PROVENANCE };
  const handoff = await prepareAgentContinueHandoff(audit.runId, entry);
  const { format, version, config } = handoff.settings;
  assert.equal(format, 'agent-continue-settings');
  assert.equal(version, 1);
  assert.equal(config.mode, 'queue-once');
  assert.equal(config.maxSends, 1);
  assert.equal(config.queue.length, 1);
  for (const field of ['autoAllow', 'autoAuthorizeTakeover', 'unlimitedTakeover', 'autoContinueGeneration']) {
    assert.equal(config[field], false);
  }
  const promptLines = config.queue[0].text.split('\n');
  const packet = JSON.parse(promptLines.at(-1));
  const schema = JSON.parse(promptLines.at(-2));
  assert.equal(packet.forum_url, entry.forum_url);
  assert.equal(packet.installed_version_verified, false);
  assert.equal(packet.reported_version, entry.edition);
  assert.match(packet.reported_version, /enterprise browser 1\.4/i);
  assert.deepEqual(packet.evidence, handoff.evidence);
  assert.ok(!config.queue[0].text.includes(audit.providerSnapshot.baseUrl));
  for (const excerpt of packet.evidence) {
    assert.ok(entry.evidence.some(source => source.url === excerpt.url && source.facts.includes(excerpt.quote)));
  }

  const [excerpt] = packet.evidence;
  // Echo the actual archived excerpt to exercise the return contract without calling a model.
  const response = { ...schema, answer: excerpt.quote, evidence_assessment: [{ evidence_id: excerpt.id, quote: excerpt.quote }] };
  const parse = (data, task = handoff) => readAgentContinueResult(JSON.stringify(data), task);
  assert.deepEqual(parse(response), {
    provenance: 'MANUAL_ENTRY_NOT_VERIFIED', answer: excerpt.quote, evidence: [excerpt], unknowns: [], nextChecks: [],
  });
  const other = audit.caseLedger.find(c => c.id !== entry.id);
  assert.throws(() => parse({ ...response, case_id: other.id }), /different case or evidence handoff/);
  const anotherRun = await prepareAgentContinueHandoff(`${audit.runId}-another-run`, entry);
  assert.throws(() => parse(response, anotherRun), /different case or evidence handoff/);
  assert.throws(() => parse({ ...response, evidence_assessment: [{ evidence_id: excerpt.id, quote: `${excerpt.quote}!` }] }), /does not match/);
});
