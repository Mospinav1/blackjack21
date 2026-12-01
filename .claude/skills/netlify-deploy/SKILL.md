---
name: netlify-deploy
description: Deploy Blackjack Lab (a static site in public/) to Netlify, manage netlify.toml, headers and CSP, previews, rollbacks and domains. Use for anything about hosting, going live, deploy failures or production checks.
---

# Deploying to Netlify

## Site shape
- No build step. `netlify.toml` sets `publish = "public"`, `command = "node --test"` (a failing test blocks
  the deploy), and `NODE_VERSION = "22"`.
- Security headers plus a CSP that allows only `'self'` and `https://deckofcardsapi.com` (images and fetch).
  Module workers need `worker-src 'self'`. If a new CDN, font or analytics origin is added, update the CSP
  **in the same change**, or production breaks while local still works (local serving has no CSP).

## Option A: Git-based continuous deployment (recommended)
1. In Netlify: Add new site → Import from Git → GitHub → `mospinav1/blackjack21`, branch `main`.
2. Netlify reads `netlify.toml`, so there's nothing else to configure.
3. `main` → production, and pull requests → deploy previews (enable them in Site settings → Build & deploy).

## Option B: Netlify MCP tools (from a Claude session)
- Load the tools via ToolSearch with the query `netlify`. Call `mcp__Netlify__get-netlify-coding-context` first.
- Use the project services tools to create or find the site, and the deploy services tool to deploy the repo
  with publish dir `public`.
- Confirm with the user before any **production** deploy, domain change or site deletion.

## Option C: CLI
```bash
npx netlify-cli login
npx netlify-cli init            # link or create the site
npx netlify-cli deploy          # draft URL
npx netlify-cli deploy --prod   # production (only after the user confirms)
```

## After every deploy
1. Run the smoke test against the live URL: `BASE_URL=https://<site>.netlify.app node .claude/skills/browser-qa/smoke.mjs`
2. Check the response headers: `curl -sI https://<site>.netlify.app | grep -i content-security`
3. If anything fails, roll back by publishing the previous deploy from the Deploys list (or with the MCP
   deploy tool), then open a bug for `qa-tester`.

## Troubleshooting
- Blank page or console CSP errors → an origin is missing from the CSP.
- 404 on `src/*.js` → the publish directory is wrong (must be `public`).
- The build fails at `node --test` → that's working as intended. Fix the tests.
