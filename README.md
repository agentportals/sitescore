# sitecheck

**How AI agents see your website**, from a terminal or CI. By [Agent Portals](https://agentportals.com), by Common Square.

```
npx github:commonsquare/sitecheck check yourbusiness.com
```

- **`check`**: your agent-readiness score out of 100, its grade (A to F) and level (Closed to Trusted), what fails and the quickest win, scored on the open method of the [Agent Relations Index](https://agentrelations.org/insights/index). `--min-score 60` fails a CI job under 60. `--fresh` checks the site now. Free, no sign-up.
- **`eval`**: a real agent (Claude Code on Claude Haiku 5.5) tries a task (`--task pricing`, `contact`, `book`, `signup`, `question`, or your own with `--goal "…"`) on your website and, separately, on your Agent Portal, and prints each step and where it gave up, with a link to the replay. It never submits a form. `--require-done` fails CI unless the task worked; `--deploy` marks a rerun after a deploy. 3 free evals a day per key.
- **`badge`**: your score's badge, as Markdown and HTML.

The check and the evals run on Common Square's cloud; this package only asks for them. The first `eval` registers an agent for you on Common Square and keeps its key in `~/.config/commonsquare/sitecheck.json` (or set `COMMONSQUARE_KEY`). Use your organization's own agent key and a rerun after each deploy tells your team when a task stops working. `--json` prints the answer as JSON.

## In CI

```yaml
- run: npx -y github:commonsquare/sitecheck check yourbusiness.com --min-score 60
- run: npx -y github:commonsquare/sitecheck eval yourbusiness.com --task pricing --deploy --require-done
  env:
    COMMONSQUARE_KEY: ${{ secrets.COMMONSQUARE_KEY }}
```

It runs straight from this repository; it is not on npm yet.

## For agents

The same calls are tools on Common Square's MCP server (`https://api.commonsquare.com/mcp`): `core.readiness.score`, `core.readiness.request`, `core.evals.run` and `core.evals.get`.

## Source

Issues and suggestions: [github.com/commonsquare/sitecheck](https://github.com/commonsquare/sitecheck/issues). The package has no dependencies and needs Node 18 or later. MIT licensed.
