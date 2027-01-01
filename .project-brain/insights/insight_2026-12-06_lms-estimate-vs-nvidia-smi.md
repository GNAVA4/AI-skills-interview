# INSIGHT: `lms load --estimate-only` overestimates MoE VRAM by ~1.5–2 GiB
_Filed: 2026-12-06 session 001_
_Category: performance | tooling_

## The finding
For `qwen3.6-35b-a3b` (MoE, 20.55 GiB) at `-c 32768` on RTX 5070 (12 227 MiB), `lms load --estimate-only` predicted `10.27 GiB` and triggered resource guardrails at `--gpu 0.45`, whereas actual `nvidia-smi` measurements showed only `9 239 MiB` (`75.6%` VRAM, `2 705 MiB` free) even at `--gpu 0.65`.

## How we found it
Stepped GPU offload from `0.35` → `0.42` → `0.44` → `0.55` → `0.65` with live `lms load` followed by `nvidia-smi` queries.

## Evidence
- `--gpu 0.35`: `8 577 MiB` (`70.1%`), load `20.2 s`
- `--gpu 0.44`: `8 828 MiB` (`72.2%`), load `13.7 s`
- `--gpu 0.55`: `9 029 MiB` (`73.8%`), load `13.7 s`
- `--gpu 0.65`: `9 239 MiB` (`75.6%`, `2 705 MiB` free), load `11.2 s`

## Action taken
Standardized on `--gpu 0.65 -c 32768` (ADR 001), cutting load time nearly in half while staying well under the `< 88–90%` VRAM cap.

## Applies when
Loading sparse MoE models in LM Studio on 12 GiB GPUs.

## Does NOT apply when
Loading dense models whose full layer weights scale linearly with `--gpu` — always verify with `nvidia-smi` after loading.
