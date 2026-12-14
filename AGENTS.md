# Instructions for AI assistants (Claude Code, Cursor, Codex, Copilot, etc.)

**Read `context/README.md` before you start any work in this repo.** The `context/` folder is the team's shared memory: what Eleos is, current status, decisions, research, meetings and the next feature to build. Then read `context/status.md` and `context/next-up.md`, plus any context file that touches your task.

**Keep it current.** When you change something meaningful (a feature, endpoint, env var, deployment, decision, meeting or research), update the matching file in `context/` in the same commit, with a dated line (`YYYY-MM-DD: ...`), and add milestones and decisions to `context/timeline.md`. Never put secrets, `.env` contents, personal contact details or real applicant data in `context/`.

Code docs: `README.md` (layout, local dev), `api/README.md`, `api/PHONE.md`, `api/FILL.md`. The web app is Next.js 16 with breaking changes; read `web/AGENTS.md` before editing `web/`.

Never commit `.env` files or API keys.
