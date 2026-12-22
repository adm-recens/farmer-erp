# Task Packets

Self-contained task packets for implementer/reviewer sessions. Generated from plan tasks by `tools/agent/build-packets.mjs` (run in node container via `docker compose -f docker-compose.tools.yml run --rm --entrypoint node node tools/agent/build-packets.mjs <planNumber>`).

- Packet ID: `P{plan}-T{task}` (e.g. `P1-T01`).
- Plan 1 packets are generated in Phase 0. Generate Plan N packets just-in-time before starting Plan N (see `decisions.md` D-004).
- Packets contain the task requirements + shared plan constraints/interfaces + execution contract; they supersede plan text only where a recorded erratum/addendum exists (`<ID>.addendum.md` + `decisions.md`).
- Reports: `<ID>.report.md` (written by implementer/fixer).
- Do not edit packets during execution except controller-approved addenda; do not edit state/reviews from implementer sessions.
- If a packet exceeds ~400 lines, controller splits into ordered sub-packets (`P<N>-T<NN>A/B`) in state; plan scope unchanged.
