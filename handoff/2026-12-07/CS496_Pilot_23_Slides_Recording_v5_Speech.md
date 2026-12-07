# CS496 Pilot — recorded presentation

**23 slides · target 9–10 minutes · aligned with GPU Rerun v4**

Read the spoken sentences.

Italic directions are silent cues.

Advance at each heading; pause briefly between sentences.

---

## 01 · A small model, a real training pipeline (0:00–0:30)

Imagine an agent needs to increase a counter from zero to two.

It must call the increment tool exactly twice, and then stop.

This sounds easy, but a language model can fail at every step.

In my pilot project, I wanted to understand these failures through real training and actual execution.

---

## 02 · What the pilot actually tested (0:30–0:50)

*Follow the three questions.*

I started with a simple decision rule, then built an interactive task, and finally introduced actual tool calls.

I wanted to verify the technical path from training to execution and understand what a high reward really proves.

---

## 03 · Learning a simple action rule (0:50–1:15)

*Point to the rule and the model configuration.*

Blue means A, and red means B.

I froze the Qwen model and trained a small LoRA adapter with REINFORCE.

Four wording probes improved from two correct answers to four.

That showed the training pipeline worked on these probes, not that the model generalized.

---

## 04 · The next action depends on the first (1:15–1:40)

Then I made the environment interactive.

The first action changed the next observation.

The episode reward reached its maximum, but the alternative branch remained weak.

Balancing the branches improved the fixed contexts.

The eight wording probes, however, stayed at six correct.

---

## 05 · Free text does not guarantee better decisions (1:40–2:00)

I also allowed the model to generate twelve tokens before choosing A or B.

All sixty-four updates had nonzero gradients.

But the wording probes stayed at five out of eight.

Generating more text did not improve these decisions.

---

## 06 · GRPO and relative rewards (2:00–2:35)

*Point to the variance and reward curves.*

I then used the TRL GRPO training framework.

It compares the rewards of responses sampled in the same group.

When all responses receive the same reward, the relative reward signal is zero.

In my original T4 run, twenty-five of thirty-two logged updates had zero reward variance.

The wording probes stayed at two out of six.

---

## 07 · What is a successful tool run? (2:35–3:00)

Now the model must interact with a counter tool.

I separated the final counter value, the exact sequence of actions, and clean completion of the execution protocol.

A correct final value alone could hide malformed calls or an incorrect stopping decision.

---

## 08 · A real GRPO run was completed (3:00–3:20)

*Point to the saved Colab output.*

The original training ran eight optimizer updates with two sampled episodes per update.

Thirteen out of sixteen received a reward.

This verifies framework execution, but the original evaluator was permissive.

The reward alone does not prove clean completion.

---

## 09 · Partial reward changed gradients, not outcomes (3:20–3:45)

I compared an outcome reward with a partial reward for one increment.

At update five, identical actions received different rewards.

Partial credit produced a nonzero gradient.

But the successful outcomes did not change.

The learning signal and actual task success are different measurements.

---

## 10 · The executor could hide malformed output (3:45–4:10)

One reply contained two valid calls and a malformed third call.

The permissive executor ran the valid prefix anyway.

I changed the evaluator to validate the whole response before execution.

It rejected the malformed turn.

The score decreased, but the measurement became more accurate.

---

## 11 · The answer disagreed with tool state (4:10–4:35)

*Follow the actual Windows execution trace.*

The model called increment three times.

The counter reached three, but the final response claimed it had reached two.

Even though the reply ended normally, the final claim disagreed with the execution.

This is a failure we can verify directly.

---

## 12 · A larger generation budget did not fix these cases (4:35–4:55)

I doubled the token budget per turn from one hundred twenty-eight to two hundred fifty-six.

Actual output increased by almost forty percent.

Neither condition completed any of the eight cases cleanly.

More generation was not the solution here.

---

## 13 · Two checks are complementary (4:55–5:15)

One check connects raw calls to execution.

The other checks stopping.

Together, they rejected all twelve constructed invalid records and retained four valid controls.

These are regression tests of the evaluator, not evidence of model accuracy.

---

## 14 · RTX 3090 reruns (5:15–5:40)

*Move from historical results to the December GPU experiments.*

I then repeated the training on RTX 3090 GPUs and saved the actual model checkpoints.

Both chat runs improved the fixed prompts from one to two correct, but did not improve the six old wording probes.

The historical counter replication earned eleven rewards out of sixteen.

---

## 15 · Different rewards, identical observed results (5:40–6:05)

I compared outcome, partial, and exact-sequence rewards.

Each produced six correct sequences out of sixteen.

The saved checkpoint hashes matched, and the twelve paired evaluation traces were token-identical.

Under this configuration, the three reward designs did not produce different observed behavior.

---

## 16 · Clean completion was not faithful completion (6:05–6:35)

Under the strict protocol, completion improved from one out of twelve to two out of twelve.

However, even these protocol-complete examples had final statements inconsistent with their execution.

One model reached two but said three.

I therefore needed a separate check for the final claim.

---

## 17 · More varied prompts, more learning signal (6:35–7:00)

I kept the rollout budget fixed and trained on more varied prompts.

For two seeds, mixed reward groups increased from six to fourteen, and from five to seventeen.

But exact results on twelve new wording probes improved only slightly.

A stronger learning signal did not guarantee reliable transfer.

---

## 18 · Supervised warm start: low loss is not enough (7:00–7:25)

I next trained two supervised checkpoints on twelve counter tasks.

Both fit the teaching examples, but each completed only three out of twenty evaluation protocols.

Sometimes the model printed the target number without calling any tool.

This is why I measure execution, not just loss.

---

## 19 · Reinforcement learning after supervised training (7:25–7:50)

I used the same supervised checkpoint to compare two GRPO rewards.

Both achieved one hundred one correct sequences out of one hundred twenty-eight training rollouts.

But each completed only four out of twenty evaluation protocols.

Only two final responses matched the required format.

The training score did not transfer consistently.

---

## 20 · Inference settings changed actual behavior (7:50–8:15)

I also compared token budgets and whether the tool feedback was visible or structured.

Increasing the token budget did not change the outputs.

Greedy decoding completed twelve out of twenty runs correctly, representing only six distinct short questions repeated twice.

All longer questions still failed.

---

## 21 · Structured feedback was not a consistent improvement (8:15–8:35)

I then trained two more checkpoints with structured observations.

I compared both training formats against both inference formats.

There was no consistent improvement across seeds.

A more complex representation is not automatically more useful.

---

## 22 · New wording and longer tasks (8:35–9:10)

*Point to the strict final-completion results.*

I froze twenty-one new prompts before inference.

The base model achieved zero strict final successes.

Supervised checkpoints with greedy decoding achieved eight and eleven, compared with one each using sampling.

The two additional GRPO checkpoints each achieved eight.

The strongest checkpoint still failed most longer tasks.

These are synthetic development tasks, not a general-purpose agent benchmark.

---

## 23 · What the pilot proves, and what it does not (9:10–9:55)

I verified the training pipeline and actual tool execution.

But high reward and low loss did not guarantee a correct action.

I also ran a controlled test on four model sizes using the same twelve version-decision prompts.

For the seven-billion-parameter model, ranking three allowed labels improved the exact score from three to six out of twelve.

But it never chose ABSENT, even when the feature was documented as unavailable.

A valid-looking response can still be wrong.

That is why my Final project checks the version and evidence before accepting a model's suggested action.

In the separate Final recording, I show this behavior in a connected browser prototype with a real model call.

Thank you.

*Silent evidence note: the 12 prompts are authored presentations of four known version facts; the same-source control is not a blind test or a customer outcome.*
