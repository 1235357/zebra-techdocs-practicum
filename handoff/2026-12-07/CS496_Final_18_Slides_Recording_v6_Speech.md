# CS496 Final — oral presentation

**18 slides · target 9–10 minutes · evidence-aligned recording draft (Dec. 4)**

*Use the accompanying updated 18-slide PPTX. The draft is aligned to the latest verified local test; rehearse timing once before recording.*

Read only the spoken sentences.

Italic directions are silent cues.

Advance the slide at each heading.

Pause briefly between sentences.

---

## 01 · Incomplete evidence (0:00–0:40)

*Follow the four stages.*

Imagine a developer wants to change the order of two items from a barcode scanner.

They report that changing a setting still did not produce the expected order.

An AI assistant finds a related guide.

But its answer goes beyond what the guide actually says.

This is based on a real Zebra developer question.

For the person maintaining the documentation, there is another question: what should we do about it?

My project builds an agent that investigates the evidence and makes that next step reviewable.

---

## 02 · One problem, three possible causes (0:40–1:25)

*Follow the three branches.*

My original proposal focused on answering developer forum questions.

As I worked through real cases with our client, I realized that answering the question is only part of the job.

If the information is missing, we may need a revision.

If it exists but is difficult to find, adding more text may make the problem worse.

If the model misreads the evidence, changing the documentation would address the wrong problem.

So I refined the design for a real maintenance workflow.

The agent should choose an action that the available evidence justifies.

---

## 03 · Can a small model learn an action rule? (1:25–1:50)

*Point to the historical T4 experiment.*

I explain the full training experiments in my separate Pilot recording.

In this early test, I trained Qwen with GRPO to learn a simple action rule.

When every response received the same reward, there was no relative learning signal.

---

## 04 · High reward did not establish transfer (1:50–2:15)

*Point to the reward and gradient.*

The reward was high, but twenty-five of thirty-two updates had zero reward variance and zero logged gradient.

The wording probes did not improve.

The later 3090 experiments confirmed the need to measure the actual action sequence, not just the reward.

---

## 05 · From rewards to valid actions (2:15–2:40)

*Trace the counter and then the routing diagram.*

In the later Pilot experiments, a model sometimes claimed success without executing the required tools.

The separate Pilot recording covers the full training comparison.

A later version-decision control showed that ranking fixed labels improved the seven-billion-parameter model from three to six correct answers out of twelve.

It still never selected ABSENT.

That is why the final agent checks the evidence before accepting a suggested action.

---

## 06 · Agent architecture (2:40–3:40)

*Trace question → evidence → state → gate → review.*

Here is how those decisions fit together.

The model generates a possible response.

The harness decides whether the available evidence is enough to request a draft or whether investigation should continue.

The browser provides the question and official excerpts.

The case state records the product, version, source location, and unresolved facts.

The harness checks the configured evidence requirements and version constraints.

Passing the gate permits a draft, but does not prove that it is correct.

The maintainer reviews the candidate and its supporting evidence.

The model is separate from the controller, so the workflow can use different model providers.

I verified the connected workflow in an isolated Windows Chromium profile with the campus Qwen endpoint.

Customer deployment is still open.

---

## 07 · The connected browser-to-model workflow (3:40–4:20)

*Follow the four steps, then point to the actual browser response.*

In the latest test, the browser sent one public documentation question to the campus Qwen model.

The model suggested an answer, even though the developer had not specified the installed patch.

The Agent instead asked for the exact version.

It kept the original model result for the maintainer to inspect.

The browser then exported the same six-column case to CSV and Excel.

This workflow did not need a separate database or manual model-result file handoff.

It is a real development test, not a customer installation.

---

## 08 · Capture the correct source (4:20–4:40)

*Point to the edition and official page.*

Here is a separate example of an actual Zebra documentation page.

We retain the exact version and passage because the same feature may behave differently in another release.

---

## 09 · Navigate the review workspace (4:40–5:15)

*Point to the source-location list, original/marked/revised tabs and export.*

In this earlier working prototype, a maintainer can navigate twenty-one source locations and switch between the original text, tracked changes, and the revised draft.

Each location has its own review state and explanation.

The point is that the reviewer does not need to start again from a long generated report.

They can move directly to the affected document location.

---

## 10 · Inspect the candidate (5:15–5:50)

*Point to the red/green edit and the rationale.*

Here is another actual example in the earlier review interface.

Notice the three things on this screen.

We have the original passage, the proposed change, and the reason for that change.

The maintainer can then record a decision.

The original passage remains intact.

---

## 11 · Inspect evidence limits (5:50–6:15)

*Point to the reported question, evidence limits and references.*

Here the workspace also preserves the reason for stopping.

A documentation warning is supported, but a device fix is not yet established.

The reviewer can inspect the references before deciding what to do next.

---

## 12 · Manage cases in the customer workflow (6:15–6:50)

*Point to the six columns, case link, disposition and downloads.*

At the project site, we organize fifty-seven historical entries in a six-column review catalogue.

For each case, the maintainer can see the evidence, recommended action, and review status, then open the candidate directly.

The catalogue is a record of what has been found so far, not a list of confirmed defects.

A maintainer can prioritize candidates while retaining cases where no change is warranted.

---

## 13 · Open the revision in place (6:50–7:25)

*Point to the original phrase, replacement, and surrounding context.*

This case illustrates an upload instruction that calls the destination a source file.

The proposed wording clarifies its direction without changing unrelated instructions.

The connected development build passed one hundred eighty-two local tests.

We also verified the CSV and Excel export after an actual campus model request.

Instead of asking the writer to interpret a long report, we place the proposed wording next to the original text.

The surrounding document still gives the necessary context.

---

## 14 · Separate evidence from the missing fact (7:25–7:50)

*Follow the two rows.*

Back to the opening scanner question.

Ordering the fields extracted from two scanned items is different from ordering the raw items themselves.

The available guide establishes the first, not the second.

So we need a clarification rather than an unnecessary edit.

---

## 15 · Actual model run (7:50–8:20)

*Point to the source comparison, the real model run, and its decision.*

This is the actual project record.

Both local model runs reached the generation limit.

The evidence-based response recognized the distinction, yet still made an overstrong claim.

Review of two claims routed the case to retrieval or clarification, with no approved answer or edit.

This is where the design becomes useful.

The system can keep a case open for more evidence instead of turning a plausible answer into an approved fix.

---

## 16 · Controlled comparison (8:20–8:45)

*Point to the four authored evidence conditions and the raw/gated actions.*

I compared a baseline with a decision instruction on four evidence conditions for the same DataWedge question.

The raw baseline selected the expected action in one case. The instruction improved this to two.

After the gate, both selected three of the four expected actions.

This measures action selection, not answer accuracy or independent generalization.

---

## 17 · Diagnostics and transfer (8:45–9:10)

*Show the verified local browser-to-model case. Distinguish it from the previous scanner case.*

In a separate EMDK example, the local model requested clarification, but one recovery statement went beyond its source.

I marked that statement as insufficiently supported.

The system kept the case open for further evidence instead of approving an answer.

This is why the model and the review workflow need to remain separate.

---

## 18 · Conclusion (9:10–9:40)

*Point to the three design implications, then the next evaluation.*

The practical lesson is threefold: constrain the next action, distinguish citations from supported claims, and preserve a clear review path.

The connected prototype accepts selected versioned evidence, calls a configured model, checks its proposed action, and exports a reviewable result.

The next engineering step is a customer-approved provider and deployment process.

The next evaluation needs two separate outcomes: whether developers can find and apply the existing documentation, and whether the agent can answer or abstain appropriately.

Neither customer deployment nor independent answer accuracy has been established yet.

Thank you.
