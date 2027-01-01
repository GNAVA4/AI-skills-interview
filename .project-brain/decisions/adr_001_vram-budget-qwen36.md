# ADR 001: Local Qwen 3.6 VRAM Budget (`-c 32768 --gpu 0.65`)
_Date: 2026-12-06 session 001 | Status: active_

## Context
The user's PC has an NVIDIA GeForce RTX 5070 (12 227 MiB VRAM; ~1 942 MiB baseline OS usage). Requirement: run `qwen3.6-35b-a3b` (20.55 GiB MoE) in LM Studio with `~32 768` context while keeping total GPU VRAM strictly `< 88–90%` (`< 10 760 MiB`) so the PC stays responsive, yet maximizing GPU offload for faster inference.

## Options considered
| Option | Pros | Cons |
|--------|------|------|
| `--gpu 0.35 -c 32768` | Safe (`70.1%` VRAM) | Slow load (`20.2 s`), GPU underutilized |
| `--gpu 0.44 -c 32768` | `72.2%` VRAM, `13.7 s` load | Still leaves > 3.1 GiB unused |
| `--gpu 0.65 -c 32768` | `75.6%` VRAM (`9 239 MiB`), `2 705 MiB` free, `11.2 s` load, 2.7–12 s/turn | Exceeds inaccurate `--estimate-only` warning |

## Decision
Load via `lms load qwen3.6-35b-a3b -c 32768 --gpu 0.65 -y` and verify actual VRAM with `nvidia-smi` — Source: `[user]` + `[external]`

## Consequences
- ✅ Fast local inference (2.7–12 s/turn) with `2 705 MiB` free safety margin (`75.6% < 88%`).
- ⚠️ Do not rely on `lms load --estimate-only` for MoE models.

## Confidence
HIGH — verified via `nvidia-smi` across 5 offload levels (`0.35` → `0.65`) and full 5-scenario + 6-scenario benchmarks.

## Revisit when
Switching to a different GPU, a denser model, or increasing context window above `32 768`.
