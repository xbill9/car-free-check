---
name: verify
description: Check a change to Car-Free Check end to end — type check, lint, production build, then drive the real /api/geocode and /api/check routes on the local dev server (and the live preview site when asked). Use before calling any code change done, or when asked to verify, test or smoke-test the app.
---

There is no unit test suite; this is the check.

1. Static checks, stop on the first failure and report its output:
   ```bash
   npx tsc --noEmit && npm run lint && npm run build
   ```
2. Start the dev server in the background (`npm run dev`, port 3000) and wait for it to answer.
3. Drive the API:
   ```bash
   python3 .claude/skills/verify/smoke.py http://localhost:3000
   ```
   It searches an address and a place name, checks one trip between them 30 minutes from now (New York time), and exits 1 on any failure. Quote its output; do not recompute its numbers.
4. For UI changes, open http://localhost:3000 in the browser, run the same trip through the form, and check the console for errors.
5. If $ARGUMENTS includes `live`, also run `smoke.py https://preview-dcan--car-free-check.amplify.app`.
6. Stop the dev server you started.

Report each step as pass/fail with the commands' own output. A trip with no transit options late at night can be real (service stops); say so rather than calling it a failure without checking the hour.
