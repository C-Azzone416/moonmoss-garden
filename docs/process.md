# Delivery process

- The orchestrator plans and reviews; temporary, one-task helpers implement. Use the medium helper setting or gpt-6.1-terra low for repository work; easy/luna is for read-only checks. Route user choices through Scout.
- Use whichever CLI fits the work. Default routine development, QA, and judging to Codex: credits are plentiful and Claude often reaches its limit. Use Claude when its cost clearly pays off, such as heavy visual, art, or design judgment, or when Codex is struggling. Reserve Claude Opus-class work for complex work or orchestration decisions. Use visible usage and limit data; report unknown when unavailable, and report either provider's limit when reached. Use cross-model review for risky changes.
- Work from develop on feature branches. Target roughly 400 lines per PR; split larger work where practical. Fix bug classes and protect invariants, not just individual symptoms. For stateful code, state the invariant first and test failure at every step.
- Independent QA tests and injects faults on the exact head, then an independent judge reviews it. UI and art changes also need screenshot and design review. QA and judge approve the exact head commit; the orchestrator verifies both approvals and green CI.
- The first QA review is exhaustive and lists every blocking finding up front. Later rounds only verify earlier findings and regressions.
- Blocking means data loss, security, or a wrong result on a shipped path. Everything else becomes a non-blocking follow-up issue.
- Simplify after round 2. Stop at 3 review rounds or 2 same-kind rejections; escalate with simplify, shelve, and continue options plus a recommendation. Report loops lasting over roughly 3 hours.
- CI and pre-push always include tests, typecheck, build, and dependency audit. Never skip or bypass checks; diagnose failures. Use rendered or screenshot checks where useful for this visual project.
- Release through develop -> release/* -> main using merge commits. Never delete develop. Obtain explicit user go-ahead before every main merge; never merge main yourself. Create unsigned tags through GitHub Release, then back-merge main into develop. Protect main and develop when the GitHub plan permits.
- Do not touch user worktrees, drafts, or credentials.
