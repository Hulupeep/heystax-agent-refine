# heystax-agent-refine

Minimal external `@refine` agent for HeyStax.

This service lives outside the HeyStax repo and proves the smallest useful agent loop:

1. receive a HookTunnel-delivered HeyStax webhook
2. evaluate the next action against the five `@refine` quality checks
3. read comments to avoid duplicate writeback
4. post an acknowledgement or suggestion comment back to HeyStax using the agent token

## What it does

`@refine` checks whether a next action is:

1. verb-led
2. single-session
3. observable done
4. context-sufficient
5. free of hidden decisions

If the action fails any test, the agent posts a suggestion comment anchored to the stax context.

If the action passes:

- default: the agent stays quiet
- optional: set `COMMENT_ON_PASS=true` to post a short pass acknowledgement for testing

## Env

Copy `.env.example` to `.env.local` and fill:

- `HEYSTAX_BASE_URL`
- `HEYSTAX_AGENT_TOKEN`
- `HOOKTUNNEL_SIGNING_SECRET` if you want inbound signature verification
- `COMMENT_ON_PASS=true` if you want visible success comments during testing

## Run locally

```bash
npm install
npm run dev
```

Health check:

```bash
curl http://localhost:8787/health
```

## Hook up to HeyStax

Register the external service as a request agent and point `forward_to` at:

```text
https://your-agent-host.example.com/webhook
```

The easiest current proof loop is:

1. deploy this service publicly
2. register the agent in HeyStax
3. add the agent to a stax as a `stax_people` row with `role = agent`
4. mention `@refine` in a next action
5. confirm the service receives the payload and posts a comment back

## Current protocol reality

Today this service uses:

- inbound HeyStax webhook payload delivered through HookTunnel
- agent-token auth check via `GET /api/agents/auth`
- comment read/write via `GET/POST /api/actions/[actionId]/comments`

It does **not** rely on richer future protocol features such as:

- `actions_to_create`
- agent-token reads from `/api/agent-context`
- full `completed / needs_input / failed` response envelopes

Those are still HeyStax platform work.

