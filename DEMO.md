# Demo outline (3–4 minutes)

Record your screen and face using Loom or an equivalent tool. Speak in English and show real output, not fabricated figures.

**0:00–0:35:** Open the live Vercel URL (https://release-checklist-two.vercel.app). Introduce the project as a release checklist with React, TypeScript, GraphQL and PostgreSQL. Show the release list and create a release with a date and notes.

**0:35–1:15:** Check a step and show the status changing from planned to ongoing. Complete the checklist to show done, then uncheck a step to show the status reversal. Update notes and refresh the page to prove persistence. Show deletion.

**1:15–1:40:** In the terminal, make a GraphQL request against the deployed endpoint. Show the JSON response and explain that the eight fixed steps use one integer bitmask; the status is derived rather than independently stored.

**1:40–2:30:** Show the baseline local benchmark output and its actual degradation point (20 clients exceeds the p95 target; 60 clients exceeds the failure threshold). The hosted warm-up failed, so do not describe the local result as hosted capacity. Explain the N+1 pattern and the 51 SQL requests for a 50-release fixture. Identify timeouts separately from HTTP failures.

**2:30–3:30:** Show the optimized SQL path and matching local benchmark output (60 clients still within the chosen thresholds). Explain that the deployed optimized endpoint was verified with 50 releases but hosted capacity remains unmeasured. Discuss the measured change in successful throughput, p95 latency, and the highest acceptable measured concurrency. If no failure is observed under the tested cap, say so and describe the result as a lower bound rather than inventing a breaking point.

**3:30–3:45:** Show the GitHub README, Docker files and the passing tests. Briefly mention the trade-offs and future pagination or query limits for larger datasets.
