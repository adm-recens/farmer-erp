# Reviews

One review file per task: `<ID>.md`, written only by the reviewer role. Includes both verdicts: Spec compliance (PASS/FAIL) and Code quality (APPROVED/CHANGES). Review packages are generated into `reviews/packages/` (gitignored) via `tools/agent/review-package.mjs <BASE> <HEAD>` and referenced by commit hashes. See `docs/execution/PROTOCOL.md`.
