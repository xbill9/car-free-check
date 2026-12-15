---
name: deploy
description: Deploy Car-Free Check to its live AWS Amplify preview environment and verify the live site.
disable-model-invocation: true
---

The `preview` environment (https://preview-dcan--car-free-check.amplify.app) is the live hackathon entry. Breaking it is the expensive failure, so verify before and after.

1. Run `/verify` locally first (type check, lint, build, local smoke test). Do not deploy on a failure.
2. Confirm the work is committed and pushed to `main` (`git status -sb`).
3. If any Amplify variable must change, set it on `preview` only:
   `aws amplifygen3 var list -e preview`, then `aws amplifygen3 var set NAME VALUE -e preview` (`--secret` and stdin for `LOCATION_API_KEY`).
4. Deploy: `aws amplifygen3 deploy` and keep the DeploymentID it prints.
5. Check the live site: `python3 .claude/skills/verify/smoke.py https://preview-dcan--car-free-check.amplify.app`, and load the page in a browser.
6. If the live check fails, report it with output and `aws amplifygen3 deployment list -e preview`; do not redeploy in a loop.

Report the DeploymentID, the smoke output and the page check. $ARGUMENTS may carry a note for what the deploy is for.
