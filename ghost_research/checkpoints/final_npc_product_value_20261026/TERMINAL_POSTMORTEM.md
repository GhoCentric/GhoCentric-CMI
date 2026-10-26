# GhoCentric CMI — Terminal Machine Product-Value Postmortem

## Status

**Terminal classification:** `NO_GO_MACHINE_EVIDENCE`  
**Evidence ZIP SHA-256:** `b75c22f5015f0b281b74d3701e2cf8c4246a620a397ec49311b5b3e1b9b8a92b`  
**Result SHA-256:** `18997b773443519198fafa04d4cc95e00b67095d77be51a9de619fa235d5ab8a`  
**Measured calls:** 288/288 (144 generation + 144 judging)  
**Production implementation authorized:** NO  
**Engineering resume authorized by this experiment:** NO

This document treats the October 26, 2026 final 288-call run as the terminal evidence for the frozen machine-judge NPC product-value hypothesis. It does not reinterpret the preregistered decision rule after seeing the result.

## What the experiment found

The preregistered primary statistic was `T_obs = -3` with exact one-sided pair-cluster sign-flip `p = 1.0`. Sol net score was `-3` and Terra net score was `0`. The frozen GO rule therefore failed.

Of the 72 pair-level scores, **69 were zero**, **3 favored baseline**, and **0 favored thin**. The only nonzero pairs were:

- `mara_c1::r2`: `d_i=-1` (Sol=-1, Terra=0)
- `kael_c2::r2`: `d_i=-1` (Sol=-1, Terra=0)
- `kael_c3::r3`: `d_i=-1` (Sol=-1, Terra=0)

Lane outcomes were:

- Sol: 3 baseline wins, 0 thin wins, 69 ties.
- Terra: 0 baseline wins, 0 thin wins, 72 ties.
- Lane agreement: 69/72 = 95.83%.
- Fatal flags: baseline 0, thin 1.
- Dialogue/action conflicts: zero for both arms in both lanes.

The scores were heavily saturated near the top of the 0–4 criterion range. That is a diagnostic property of the instrument, not grounds to overturn the preregistered NO-GO.

## Hypothesis closed by this result

The following claim is **closed for this experimental line**:

> Adding the tested thin structured continuity state to the frozen NPC setup produces a machine-detectable/preferred behavioral advantage over the simpler baseline large enough to justify human blind replication.

The experiment does not merely miss significance. It shows essentially no positive separation: 69/72 pair scores were zero and there were zero thin wins from either judge.

Therefore, under the frozen stopping rule, **CMI should not continue as a separately justified NPC product architecture on the basis of this hypothesis**.

## What this result does not kill

This experiment was a product-value test, not a referendum on every engineering component built during Ghost/GhoCentric. Independent engineering results survive only where they have their own evidence. Potentially reusable classes include:

1. **Deterministic state machinery** — bounded, serializable, replayable state transitions and diagnostics.
2. **Persistence / compact representation work** — lossless or validated compact forms, indexing, and restart/reconstruction behavior where independently tested.
3. **Testing and scientific harness infrastructure** — hash pinning, fail-closed measurement, intent persistence, blind assignment, deterministic inference, evidence packaging, and anti-drift checks.
4. **Architecture simplification findings** — transition-kernel minimization, dead-code/bloat reduction, API-boundary cleanup, and other improvements independently validated from product preference.
5. **Benchmarking methodology** — frozen hypotheses, fresh data, independent validation, and terminal stopping rules.

These are engineering assets. They are not evidence that NPC continuity improves player-visible behavior.

## Claims that remain unresolved, not disproven

The run does not establish universal claims such as “continuity state can never help an NPC” or “long-horizon memory is useless.” Those would require different hypotheses and interventions. Any future test must be a genuinely new scientific program, not another attempt to make this result turn positive.

## New-architecture firewall

A future architecture counts as **genuinely new** only if, before new outcome data are collected:

1. Its causal mechanism is not merely the same CMI state with renamed layers, more variables, or a different comparator.
2. Its intervention is causally distinct from the thin-continuity intervention that failed here.
3. It predicts at least one observable result CMI did not predict and that can independently fail.
4. Its new mechanism can be ablated while inherited Ghost infrastructure is held constant.
5. The 288-call outcomes are not used to tune weights, thresholds, prompts, judges, scenario difficulty, or scoring rules.
6. Population, intervention, primary outcome, inference, and stop rule are freshly preregistered.
7. Reused Ghost code is treated as infrastructure, not as positive evidence for the new claim.

If a proposed design fails these conditions, classify it as **CMI continuation/rescue**, not a new hypothesis.

## Project disposition

**Close:** Machine product-value line for CMI as a separately justified NPC architecture.  
**Archive:** Final evidence, frozen protocol/inference artifacts, runner hash, and this postmortem.  
**Retain:** Independently validated engineering infrastructure/components.  
**Do not do:** Threshold rescue, judge swapping, prompt hardening, scenario hardening, or rerunning the same claim until it wins.  
**Next scientific work:** Define a successor architecture's causal mechanism and falsifiable prediction before production implementation or outcome calls.

## Terminal statement

The final machine experiment did what it was designed to do: it gave the project permission to stop when the product-facing effect was not there. Preserve the useful engineering, retire the failed claim, and require any successor architecture to earn its own evidence from a clean hypothesis.
