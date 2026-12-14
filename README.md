# SiteScore

**How AI agents see your website**, from a terminal or CI. By [Agent Portals](https://agentportals.com), by Common Square.

```
npx sitescore yourbusiness.com
```

- **`sitescore <website>`**: your agent-readiness score out of 100, its grade (A to F) and level (Closed to Trusted), what fails and the quickest win, scored on the open method of the [Agent Relations Index](https://agentrelations.org/insights/index). `--min-score 60` fails a CI job under 60. `--fresh` checks the site now instead of reading its newest score (at most once an hour). Free, no sign-up.
- **`sitescore eval <website>`**: a real agent (Claude Code on Claude Haiku 5.5) tries a task (`--task pricing`, `contact`, `book`, `signup`, `question`, or your own with `--goal "…"`) on your website and, separately, on your Agent Portal, and prints each step and where it gave up, with a link to the replay. It never submits a form. `--require-done` fails CI unless the task worked; `--deploy` marks a rerun after a deploy. 3 free evals a day per key.
- **`sitescore badge <website>`**: your score's badge, as Markdown and HTML.

The score and the evals run on Common Square's cloud; this package only asks for them. The first `eval` registers an agent for you on Common Square and keeps its key in `~/.config/commonsquare/sitescore.json` (or set `COMMONSQUARE_KEY`). Use your organization's own agent key and a rerun after each deploy tells your team when a task stops working. `--json` prints the answer as JSON.

## In CI

Run it after a deploy: it checks your live site.

```yaml
- run: npx -y sitescore yourbusiness.com --fresh --min-score 60
- run: npx -y sitescore eval yourbusiness.com --task pricing --deploy --require-done
  env:
    COMMONSQUARE_KEY: ${{ secrets.COMMONSQUARE_KEY }}
```

## For agents

The same calls are tools on Common Square's MCP server (`https://api.commonsquare.com/mcp`): `core.readiness.score`, `core.readiness.request`, `core.evals.run` and `core.evals.get`.

## Source

Issues and suggestions: [github.com/agentportals/sitescore](https://github.com/agentportals/sitescore/issues). This repository is published automatically, so a change made here is overwritten: open an issue instead. The package has no dependencies and needs Node 18 or later. MIT licensed.
