# Sufuf: Claude Code instructions

Shared instructions for anyone on the team working in this repo with Claude Code. Read README.md for what the project is.

## Git and GitHub rules (never override)

- Never commit or push to `main`. Always work on a branch and open a pull request. `main` is protected and requires a review.
- No AI attribution anywhere in version control: no `Co-Authored-By: Claude` trailers, no "Generated with Claude Code" lines, in commits, PR titles or descriptions, issues or comments.
- No emojis in commits, PRs, issues or other outward-facing text.
- Commit messages and PR descriptions read like a teammate wrote them: short prose, not bullet-list summaries.
- Only commit or push when the person you are working with asks. Never force-push a shared branch.
- Branch names: `<type>/<short-topic>`, where type is `feat`, `fix`, `docs`, `chore` or `spike`.
- Every PR links the issue it closes. Work is tracked in this repo's GitHub issues and the Sufuf project board, nowhere else.

## How to work

- If a task is unclear, ask before writing code.
- Read the issue, including all its comments, before starting on it.
- Record technical decisions as ADRs in `docs/adr/`, copying `0000-template.md`.
- Prefer the smallest thing that works. This is a hackathon: no speculative abstractions or config nobody asked for.
- Do not commit secrets, API keys, `.env` files or camera footage of real people.
