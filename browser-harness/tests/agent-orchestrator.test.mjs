import test from 'node:test';
import assert from 'node:assert/strict';

import { createHarnessOrchestrator } from '../extension/agent-orchestrator.mjs';
import { openHarnessRunStore, HARNESS_LOCK_NAME } from '../extension/harness-run-store.mjs';
import { DEFAULT_CAMPUS_MODEL } from '../extension/llm-provider.mjs';
import {
  createMemoryIndexedDB,
  createMemoryLocks,
  createMinimalDomDocument,
} from './test-helpers.mjs';

const FORUM_POS_HTML = `
<article class="node node--type-forum forum-topic-page">
  <header class="forum-topic__header"><h1 class="forum-topic__title">Enterprise Browser 1.4 Chrome Debugging on TC8000</h1></header>
  <main class="forum-topic__content">
    <div class="forum-topic__body">
      <p>I have a TC8000 with Enterprise Browser 1.4. I enabled DebugButtonsEnabled in Config.xml and connected USB, but Chrome inspect sees no WebView.</p>
    </div>
  </main>
</article>`;

const FORUM_NEG_HTML = `
<article class="node node--type-forum forum-topic-page">
  <header class="forum-topic__header"><h1 class="forum-topic__title">EHS 2.8 remove default web link</h1></header>
  <main class="forum-topic__content">
    <div class="forum-topic__body">
      <p>Currently testing EHS 2.8. How can we remove the default web link in User Mode using enterprisehomescreen.xml?</p>
    </div>
  </main>
</article>`;

const FORUM_PATCH_HTML = `
<article class="node node--type-forum forum-topic-page">
  <header class="forum-topic__header"><h1 class="forum-topic__title">Missing EMDK 7.6.10 jar in Gradle</h1></header>
  <main class="forum-topic__content">
    <div class="forum-topic__body">
      <p>We used com.symbol:emdk:7.6.10 jar in Gradle and cannot resolve it now.</p>
    </div>
  </main>
</article>`;

const DOC_EB14_HTML = `
<html><head><title>Debugging JS - EB 1.4</title></head><body>
  <h1>Enterprise Browser 1.4</h1>
  <h2 id="overview">Overview</h2>
  <p>DebugButtonsEnabled enables on-device debug buttons on the toolbar; it does not enable Chrome WebView remote inspection.</p>
  <h2 id="weinre">Debugging with Weinre</h2>
  <p>Enterprise Browser 1.4 supports Weinre remote debug inspector for Android Jelly Bean and WebView prerequisites must be configured separately.</p>
</body></html>`;

const DOC_EHS28_HTML = `
<html><head><title>EHS 2.8 Settings</title></head><body>
  <h1>Enterprise Home Screen 2.8</h1>
  <h2 id="linkremoval">Link Removal</h2>
  <p>To remove default web links in User Mode, delete the corresponding link entries inside the links section of enterprisehomescreen.xml and deploy the updated file.</p>
</body></html>`;

const DOC_EMDK76_HTML = `
<html><head><title>EMDK 7.6 Setup</title></head><body>
  <h1>EMDK for Android 7.6</h1>
  <h2 id="enable">Enable EMDK SDK</h2>
  <p>Specify compileOnly com.symbol:emdk:7.6.+ in your app module build.gradle dependencies section.</p>
</body></html>`;

test('8-Role Orchestrator executes end-to-end with strict Goldfish cold isolation, counterexample loop, negative control, and patch cap', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();
  const capturedPrompts = [];

  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const sys = body.messages[0].content;
    const usr = body.messages[1].content;
    capturedPrompts.push({ sys, usr });

    const jsonMatch = usr.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/);
    const cases = jsonMatch ? JSON.parse(jsonMatch[1]) : [];

    if (sys.includes('You are ANALYST') || sys.includes('You are GOLDFISH_REVIEWER')) {
      if (sys.includes('You are GOLDFISH_REVIEWER')) {
        // Prove ZERO Analyst fields leaked into Goldfish input cases JSON!
        assert.ok(!JSON.stringify(cases).includes('ANALYST'));
        assert.ok(!JSON.stringify(cases).includes('cautiousAnswer'));
        assert.ok(!JSON.stringify(cases).includes('humanFindApply'));
      }
      const rows = cases.map(c => {
        if (c.edition.includes('1.4')) {
          const targetEv = c.evidence.find(e => e.facts.includes('DebugButtonsEnabled')) || c.evidence[0];
          return {
            id: c.id,
            humanFindApply: 'FRAGMENTED_MULTI_PAGE',
            answerability: 'PARTIAL',
            writerAction: 'REVIEW_CANDIDATE',
            primaryTheme: 'VERSION_APPLICABILITY_BOUNDARY',
            counterexampleFound: false,
            cautiousAnswer: 'DebugButtonsEnabled controls toolbar buttons, while EB 1.4 documents Weinre.',
            missingContext: 'Exact Android OS version and WebView configuration.',
            claims: [
              {
                id: 'C1',
                text: 'DebugButtonsEnabled enables on-device debug buttons on the toolbar.',
                citations: [
                  {
                    evidenceId: targetEv.id,
                    quote: 'DebugButtonsEnabled enables on-device debug buttons on the toolbar',
                  },
                ],
              },
            ],
          };
        }
        if (c.edition.includes('2.8')) {
          return {
            id: c.id,
            humanFindApply: 'DIRECT_AND_COMPLETE',
            answerability: 'COMPLETE',
            writerAction: 'NO_CHANGE',
            primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
            counterexampleFound: true,
            counterexampleNote: 'Link Removal section explicitly documents removing links in enterprisehomescreen.xml.',
            cautiousAnswer: 'Delete the link entries in enterprisehomescreen.xml.',
            missingContext: 'None.',
            claims: [
              {
                id: 'C2',
                text: 'Delete the corresponding link entries inside the links section of enterprisehomescreen.xml.',
                citations: [
                  {
                    evidenceId: 'E1',
                    quote: 'delete the corresponding link entries inside the links section of enterprisehomescreen.xml',
                  },
                ],
              },
            ],
          };
        }
        return {
          id: c.id,
          humanFindApply: 'APPLICABILITY_UNCLEAR',
          answerability: 'PARTIAL',
          writerAction: 'REVIEW_CANDIDATE',
          primaryTheme: 'VERSION_APPLICABILITY_BOUNDARY',
          counterexampleFound: false,
          cautiousAnswer: '7.6 setup guide shows Gradle compileOnly syntax.',
          missingContext: 'Exact 7.6.10 artifact retention policy.',
          claims: [
            {
              id: 'C3',
              text: 'Specify compileOnly com.symbol:emdk:7.6.+ in your app module build.gradle.',
              citations: [
                {
                  evidenceId: 'E1',
                  quote: 'Specify compileOnly com.symbol:emdk:7.6.+ in your app module build.gradle',
                },
              ],
            },
          ],
        };
      });
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(rows) } }],
        }),
        { status: 200 }
      );
    }

    if (sys.includes('CLAIM_CRITIC')) {
      const nBatch = JSON.parse(usr.match(/JSON:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      const out = nBatch.map(nb => ({
        id: nb.id,
        judgments: nb.statements.map(s => ({
          neutralId: s.neutralId,
          verdict: 'SUPPORTED',
          reason: 'Directly stated in excerpt.',
          citations: [],
        })),
      }));
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(out) } }],
        }),
        { status: 200 }
      );
    }

    if (sys.includes('CLAIM_CORRECTOR')) {
      const cBatch = JSON.parse(usr.match(/JSON:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      const out = cBatch.map(cb => ({
        id: cb.id,
        corrections: cb.tasks.map(t => ({
          claimId: t.claimId,
          disposition: 'NARROWED',
          revised: t.original,
          citations: [],
        })),
      }));
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(out) } }],
        }),
        { status: 200 }
      );
    }

    if (sys.includes('FRESH_CORRECTION_REVIEW')) {
      const fBatch = JSON.parse(usr.match(/JSON:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      const out = fBatch.map(fb => ({
        id: fb.id,
        judgments: fb.candidates.map(cd => ({
          id: cd.id,
          verdict: 'SUPPORTED',
          citations: [],
        })),
      }));
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(out) } }],
        }),
        { status: 200 }
      );
    }

    if (sys.includes('You are WRITER')) {
      const wIn = JSON.parse(usr.match(/JSON:\s*(\{[\s\S]*?\})\n\nReturn ONLY/)[1]);
      const ebCase = wIn.cases.find(x => x.edition.includes('1.4'));
      const out = {
        executiveSummary: 'Evaluated 3 cases across EB, EHS, and EMDK.',
        caseNarratives: wIn.cases.map(c => ({
          id: c.id,
          writerGuidance: 'Guidance for ' + c.id,
          proposedRevisionDraft:
            c.id === ebCase?.id
              ? {
                  targetUrl: 'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/#overview',
                  sectionHeading: 'Overview',
                  originalExcerpt:
                    'DebugButtonsEnabled enables on-device debug buttons on the toolbar',
                  proposedWording:
                    'Add cross-reference clarifying that DebugButtonsEnabled does not enable desktop Chrome WebView inspection.',
                  editType: 'CLARIFICATION_NOTE',
                  engineeringVerificationQuestion: 'Verify Android WebView inspection support in EB 1.4.',
                }
              : null,
        })),
      };
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(out) } }],
        }),
        { status: 200 }
      );
    }

    throw new Error('Unexpected prompt role');
  };

  const orchestrator = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: mockFetch,
  });

  const finishedRun = await orchestrator.startRun({
    goal: 'Test full 8-role loop',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    snapshotInputs: {
      forumSnapshots: [
        { url: 'https://developer.zebra.com/thread/32127', html: FORUM_POS_HTML },
        { url: 'https://developer.zebra.com/thread/32937', html: FORUM_NEG_HTML },
        { url: 'https://developer.zebra.com/content/i-am-looking-emdk-7610jar-file', html: FORUM_PATCH_HTML },
      ],
      officialSnapshots: [
        { url: 'https://techdocs.zebra.com/enterprise-browser/1-4/guide/debuggingjs/', html: DOC_EB14_HTML },
        { url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', html: DOC_EHS28_HTML },
        { url: 'https://techdocs.zebra.com/emdk-for-android/7-6/guide/setup/', html: DOC_EMDK76_HTML },
      ],
    },
    budget: { maxCases: 5, maxGateIterations: 1, maxModelCalls: 14 },
  });

  assert.equal(finishedRun.status, 'COMPLETED_PENDING_HUMAN_REVIEW');
  assert.equal(finishedRun.currentStage, 'DONE');
  assert.equal(finishedRun.caseLedger.length, 3);

  const eb = finishedRun.caseLedger.find(c => c.edition.includes('1.4'));
  const ehs = finishedRun.caseLedger.find(c => c.edition.includes('2.8'));
  const emdk = finishedRun.caseLedger.find(c => c.edition.includes('7.6.10'));

  assert.equal(eb.finalDisposition, 'DOCUMENTATION_REVIEW_CANDIDATE');
  assert.ok(eb.proposedRevisionDraft, 'Valid exact-edition draft passes Post-Writer gate');

  assert.equal(ehs.finalDisposition, 'NO_CHANGE_CANDIDATE');
  assert.equal(ehs.proposedRevisionDraft, null);

  // Bare EMDK 7.6.10 must be capped at UNRESOLVED even though mock model returned REVIEW_CANDIDATE!
  assert.equal(emdk.finalDisposition, 'UNRESOLVED');
  assert.equal(emdk.proposedRevisionDraft, null);

  // Only 1 review candidate -> NO_PATTERN_ESTABLISHED (prevents fake pattern!)
  assert.equal(finishedRun.patterns.establishedCandidatePatterns, 0);
  assert.equal(finishedRun.patterns.noChangeCount, 1);
  assert.ok(capturedPrompts.length >= 4);
});

test('Lock-guarded OUTCOME_UNKNOWN recovery blocks auto-replay and protects live runs across tabs (HC-06)', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();

  // 1. Simulate network timeout after dispatch -> transitions to INTERRUPTED_NEEDS_DECISION / OUTCOME_UNKNOWN
  const orchestrator = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: async () => {
      throw new Error('Socket closed mid-inference after send');
    },
  });

  const interrupted = await orchestrator.startRun({
    goal: 'Test mid-flight crash',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    snapshotInputs: {
      forumSnapshots: [{ url: 'https://developer.zebra.com/thread/32937', html: FORUM_NEG_HTML }],
      officialSnapshots: [{ url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', html: DOC_EHS28_HTML }],
    },
  });

  assert.equal(interrupted.status, 'INTERRUPTED_NEEDS_DECISION');
  assert.equal(interrupted.stages.ANALYST.status, 'OUTCOME_UNKNOWN');

  // Calling resumeRun or retryStage without explicit confirmResetUnknownStage MUST reject!
  await assert.rejects(() =>
    orchestrator.resumeRun({
      runId: interrupted.runId,
      providerConfig: { presetId: 'campus_c3dgx0' },
      explicitConsent: true,
    })
  );
  await assert.rejects(() =>
    orchestrator.retryStage({
      runId: interrupted.runId,
      stageName: 'ANALYST',
      providerConfig: { presetId: 'campus_c3dgx0' },
      explicitConsent: true,
    })
  );

  // 2. While lock is held by another tab, recoverInterruptedRuns must skip without clobbering!
  const store = await openHarnessRunStore(idb);
  try {
    await locks.request(HARNESS_LOCK_NAME, async () => {
      const check = await store.recoverInterruptedRuns({ locks });
      assert.equal(check.skippedActiveLock, true);
    });

    // 3. Explicit user confirmation unlocks clean retry
    const resetRun = await store.confirmResetUnknownStage(
      interrupted.runId,
      'ANALYST',
      'Verified campus server idle'
    );
    assert.equal(resetRun.status, 'PAUSED');
    assert.equal(resetRun.stages.ANALYST.status, 'PENDING');
  } finally {
    store.close();
  }
});

test('Pause -> Resume checkpoint continuity, Quality Gate Iteration 0->1 counterexample loop, and Append Follow-up', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();

  // Document with 2 sections where only 1 section matches initial facet, while section 2 matches question tokens
  const multiSecDocHtml = `
    <html><head><title>DataWedge 15.0 Get Profiles List</title></head><body>
      <h1>DataWedge 15.0</h1>
      <h2 id="overview">GetProfilesList Overview</h2>
      <p>Use getprofileslist action to request profile names from DataWedge.</p>
      <h2 id="ionic">Angular Ionic Registration Note</h2>
      <p>In Angular Ionic applications, register the broadcast callback on window before sending the intent query.</p>
    </body></html>`;
  const ionicForumHtml = `
    <article class="node node--type-forum forum-topic-page">
      <header class="forum-topic__header"><h1 class="forum-topic__title">DataWedge 15.0 getprofileslist Angular Ionic callback</h1></header>
      <main class="forum-topic__content"><div class="forum-topic__body"><p>Testing DataWedge 15.0 getprofileslist in our Angular Ionic app, callback does not fire on window.</p></div></main>
    </article>`;

  let orchestratorRef = null;
  let pausedOnce = false;

  const mockFetch = async (_url, opts) => {
    const body = JSON.parse(opts.body);
    const sys = body.messages[0].content;
    const usr = body.messages[1].content;

    if (sys.includes('You are ANALYST') || sys.includes('You are GOLDFISH_REVIEWER')) {
      const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      const rows = cases.map(c => {
        const hasIonicSec = c.evidence.some(e => e.facts.includes('Angular Ionic applications'));
        const ev = c.evidence[c.evidence.length - 1];
        const quote = hasIonicSec
          ? 'register the broadcast callback on window before sending'
          : 'Use getprofileslist action to request profile names';
        return {
          id: c.id,
          humanFindApply: hasIonicSec ? 'DIRECT_AND_COMPLETE' : 'FRAGMENTED_MULTI_PAGE',
          answerability: hasIonicSec ? 'COMPLETE' : 'PARTIAL',
          writerAction: hasIonicSec ? 'NO_CHANGE' : 'REVIEW_CANDIDATE',
          primaryTheme: hasIonicSec ? 'NO_DOCUMENTATION_CHANGE_NEEDED' : 'TASK_PATH_FINDABILITY',
          counterexampleFound: hasIonicSec,
          counterexampleNote: hasIonicSec ? 'Ionic section explicitly answers it.' : '',
          cautiousAnswer: 'Register callback before sending query.',
          missingContext: 'None.',
          claims: [{ id: 'C1', text: 'Register callback.', citations: [{ evidenceId: ev.id, quote }] }],
        };
      });
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(rows) } }],
        }),
        { status: 200 }
      );
    }
    if (sys.includes('CLAIM_CRITIC')) {
      const nBatch = JSON.parse(usr.match(/JSON:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(nBatch.map(nb => ({ id: nb.id, judgments: nb.statements.map(s => ({ neutralId: s.neutralId, verdict: 'SUPPORTED', reason: 'ok', citations: [] })) }))) } }],
        }),
        { status: 200 }
      );
    }
    const wIn = JSON.parse(usr.match(/JSON:\s*(\{[\s\S]*?\})\n\nReturn ONLY/)[1]);
    return new Response(
      JSON.stringify({
        model: DEFAULT_CAMPUS_MODEL,
        choices: [{ finish_reason: 'stop', message: { content: JSON.stringify({ executiveSummary: 'Done.', caseNarratives: wIn.cases.map(c => ({ id: c.id, writerGuidance: 'Retain.', proposedRevisionDraft: null })) }) } }],
      }),
      { status: 200 }
    );
  };

  orchestratorRef = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: mockFetch,
    hooks: {
      afterStage(stageName) {
        if (stageName === 'RETRIEVER' && !pausedOnce) {
          pausedOnce = true;
          orchestratorRef.requestPause();
        }
      },
    },
  });

  const pausedRun = await orchestratorRef.startRun({
    goal: 'Test pause, resume, and iteration loop',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    snapshotInputs: {
      forumSnapshots: [{ url: 'https://developer.zebra.com/content/angular-ionic-dw15', html: ionicForumHtml }],
      officialSnapshots: [{ url: 'https://techdocs.zebra.com/datawedge/15-0/guide/api/getprofileslist/', html: multiSecDocHtml }],
    },
    budget: { maxCases: 5, maxGateIterations: 1, maxModelCalls: 16 },
  });

  assert.equal(pausedRun.status, 'PAUSED');
  assert.equal(pausedRun.currentStage, 'ANALYST');

  // Simulate an archived run created by a prior skill catalog without changing any actual user data.
  const priorSkill = await openHarnessRunStore(idb);
  await priorSkill.mutateRun(pausedRun.runId, d => { d.skillCatalogSha256 = 'prior-catalog-fixture'; });
  priorSkill.close();
  const options = {runId:pausedRun.runId,providerConfig:{presetId:'campus_c3dgx0'},explicitConsent:true};
  await assert.rejects(orchestratorRef.resumeRun(options), /Research skills changed/);
  await assert.rejects(orchestratorRef.retryStage({...options,stageName:'ANALYST'}), /Research skills changed/);
  await assert.rejects(orchestratorRef.appendFollowupCases({...options,forumUrls:[],officialUrls:[]}), /Research skills changed/);
  const restoreSkill = await openHarnessRunStore(idb);
  const stillPaused = await restoreSkill.getRun(pausedRun.runId);
  assert.equal(stillPaused.status,'PAUSED');
  assert.equal(stillPaused.budget.modelCallsUsed,pausedRun.budget.modelCallsUsed);
  await restoreSkill.mutateRun(pausedRun.runId,d=>{d.skillCatalogSha256=pausedRun.skillCatalogSha256});
  restoreSkill.close();

  const resumedRun = await orchestratorRef.resumeRun({
    runId: pausedRun.runId,
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
  });

  assert.equal(resumedRun.status, 'COMPLETED_PENDING_HUMAN_REVIEW');
  // Iteration 0 only selected GetProfilesList Overview -> Quality Gate scanned uninspected section "Angular Ionic Registration Note", triggered iteration 1, found counterexample -> NO_CHANGE_CANDIDATE!
  assert.equal(resumedRun.budget.gateIterationsUsed, 1);
  assert.equal(resumedRun.caseLedger[0].finalDisposition, 'NO_CHANGE_CANDIDATE');

  // Verify retryStage refunds superseded modelCallsUsed cleanly without hitting budget cap
  const retriedRun = await orchestratorRef.retryStage({
    runId: pausedRun.runId,
    stageName: 'WRITER',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
  });
  assert.equal(retriedRun.status, 'COMPLETED_PENDING_HUMAN_REVIEW');

  // Verify no silent topic substitution when a new requested forum URL fails HTTP 403 while old topics are cached
  const blocked403Run = await orchestratorRef.startRun({
    goal: 'Test no silent topic substitution on HTTP 403',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    forumUrls: ['https://developer.zebra.com/content/brand-new-403-blocked-topic'],
    officialUrls: [],
  });
  assert.equal(blocked403Run.status, 'PAUSED');
  assert.equal(blocked403Run.pauseReason, 'NEEDS_TAB_CAPTURE_OR_SNAPSHOT');
});

test('Per-role claim provenance prevents unverified Goldfish counterexample from piggybacking on Analyst quote', async () => {
  const idb = createMemoryIndexedDB();
  const locks = createMemoryLocks();
  const doc = createMinimalDomDocument();

  const orchestrator = createHarnessOrchestrator({
    indexedDB: idb,
    doc,
    locks,
    fetchFn: async (_url, opts) => {
      const body = JSON.parse(opts.body);
      const sys = body.messages[0].content;
      const usr = body.messages[1].content;
      if (sys.includes('You are ANALYST')) {
        const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
        const ev = cases[0].evidence[0];
        return new Response(
          JSON.stringify({
            model: DEFAULT_CAMPUS_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify([
                    {
                      id: cases[0].id,
                      humanFindApply: 'FRAGMENTED_MULTI_PAGE',
                      answerability: 'PARTIAL',
                      writerAction: 'REVIEW_CANDIDATE',
                      primaryTheme: 'TASK_PATH_FINDABILITY',
                      cautiousAnswer: 'Delete link entries.',
                      missingContext: 'None.',
                      claims: [
                        {
                          id: 'A1',
                          text: 'Delete the corresponding link entries inside the links section.',
                          citations: [
                            {
                              evidenceId: ev.id,
                              quote: 'delete the corresponding link entries inside the links section',
                            },
                          ],
                        },
                      ],
                    },
                  ]),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (sys.includes('You are GOLDFISH_REVIEWER')) {
        const cases = JSON.parse(usr.match(/:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
        const ev = cases[0].evidence[0];
        return new Response(
          JSON.stringify({
            model: DEFAULT_CAMPUS_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify([
                    {
                      id: cases[0].id,
                      humanFindApply: 'DIRECT_AND_COMPLETE',
                      answerability: 'COMPLETE',
                      writerAction: 'NO_CHANGE',
                      primaryTheme: 'NO_DOCUMENTATION_CHANGE_NEEDED',
                      counterexampleFound: true,
                      counterexampleNote: 'Hallucinated counterexample',
                      cautiousAnswer: 'Fabricated.',
                      missingContext: 'None.',
                      claims: [
                        {
                          id: 'G1',
                          text: 'Hallucinated quote that does not exist in source.',
                          citations: [
                            {
                              evidenceId: ev.id,
                              quote: 'completely fabricated quote string not in document',
                            },
                          ],
                        },
                      ],
                    },
                  ]),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      if (sys.includes('CLAIM_CRITIC')) {
        const nBatch = JSON.parse(usr.match(/JSON:\s*(\[[\s\S]*?\])\n\nReturn ONLY/)[1]);
        return new Response(
          JSON.stringify({
            model: DEFAULT_CAMPUS_MODEL,
            choices: [
              {
                finish_reason: 'stop',
                message: {
                  content: JSON.stringify(
                    nBatch.map(nb => ({
                      id: nb.id,
                      judgments: nb.statements.map(s => ({
                        neutralId: s.neutralId,
                        verdict: 'SUPPORTED',
                        reason: 'ok',
                        citations: [],
                      })),
                    }))
                  ),
                },
              },
            ],
          }),
          { status: 200 }
        );
      }
      const wIn = JSON.parse(usr.match(/JSON:\s*(\{[\s\S]*?\})\n\nReturn ONLY/)[1]);
      return new Response(
        JSON.stringify({
          model: DEFAULT_CAMPUS_MODEL,
          choices: [
            {
              finish_reason: 'stop',
              message: {
                content: JSON.stringify({
                  executiveSummary: 'Done.',
                  caseNarratives: wIn.cases.map(c => ({
                    id: c.id,
                    writerGuidance: 'Defer.',
                    proposedRevisionDraft: null,
                  })),
                }),
              },
            },
          ],
        }),
        { status: 200 }
      );
    },
  });

  const res = await orchestrator.startRun({
    goal: 'Test anti-piggybacking',
    providerConfig: { presetId: 'campus_c3dgx0' },
    explicitConsent: true,
    snapshotInputs: {
      forumSnapshots: [{ url: 'https://developer.zebra.com/thread/32937', html: FORUM_NEG_HTML }],
      officialSnapshots: [{ url: 'https://techdocs.zebra.com/ehs/2-8/guide/settings/', html: DOC_EHS28_HTML }],
    },
  });

  // Goldfish claimed NO_CHANGE + counterexampleFound=true, but its quote was fabricated -> MUST NOT become NO_CHANGE_CANDIDATE!
  assert.equal(res.caseLedger[0].finalDisposition, 'UNRESOLVED');
});

test('HTTP 200 reasoning-only and length-truncated responses never complete an evidence stage', async () => {
 for (const content of [null, '{"unfinished":true}', '   ']) {
  const indexedDB = createMemoryIndexedDB();
  let calls = 0;
  const orchestrator = createHarnessOrchestrator({indexedDB,doc:createMinimalDomDocument(),locks:createMemoryLocks(),fetchFn:async()=>{
   calls++;
   return new Response(JSON.stringify({model:DEFAULT_CAMPUS_MODEL,choices:[{finish_reason:content==='   '?'stop':'length',message:{content}}],usage:{prompt_tokens:218,completion_tokens:700,total_tokens:918}}),{status:200});
  }});
  const run=await orchestrator.startRun({goal:'Bounded incomplete-response replay fixture',providerConfig:{presetId:'campus_c3dgx0'},explicitConsent:true,snapshotInputs:{forumSnapshots:[{url:'https://developer.zebra.com/thread/32937',html:FORUM_NEG_HTML}],officialSnapshots:[{url:'https://techdocs.zebra.com/ehs/2-8/guide/settings/',html:DOC_EHS28_HTML}]}});
  assert.equal(calls,1);assert.equal(run.status,'FAILED');assert.equal(run.stages.ANALYST.status,'FAILED');
  assert.equal(run.llmLedger.length,1);assert.equal(run.llmLedger[0].status,'INCOMPLETE_OUTPUT');
  assert.equal(run.llmLedger[0].errorCode,'INCOMPLETE_MODEL_OUTPUT');assert.equal(run.llmLedger[0].usage.totalTokens,918);
  assert.equal(run.budget.modelCallsUsed,1); assert.equal(run.llmLedger[0].rawContent,content);
  assert.match(run.stages.ANALYST.error,/no complete final answer/);
  assert.ok(run.events.some(e=>e.type==='LLM_INCOMPLETE_OUTPUT'));assert.ok(!run.events.some(e=>e.type==='LLM_COMPLETED'));
 }
});
