# AGENTS.md — KLAWOS Studio

Read `README.md` and `docs/SPEC.md` first. Full check suite: `scripts/check.sh` (Python service, Swift package, UI tests).
`runtime/` is a git-ignored symlink to the bundled Python runtime; never modify it. Without it (e.g. in a fresh worktree),
`KLAWOS_PY=python3 scripts/check.sh` runs the same suite with the system Python.

## Platform brief (solid)

- test: `if [ -x runtime/python/bin/python3.12 ]; then scripts/check.sh; else KLAWOS_PY=python3 scripts/check.sh; fi`
- timeout: 1200

## Known lessons
