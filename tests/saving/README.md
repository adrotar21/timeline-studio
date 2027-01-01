# Does saving behave as it should?

Real app, real browser, real files (in the browser's own file system, so writing, file links and time stamps are real; only the file windows are stand-ins).

- `node tests/saving/run.mjs [which]`: one test per situation in the behavior table. `BROWSER=chrome|msedge|chromium|firefox|webkit`. Firefox and Safari can't write to a file directly, so there the download way is tested (`rows-download.mjs`).
- `node tests/saving/fuzz.mjs SEED STEPS`: random work in up to four tabs at once, checked against a simple model.
- `open.txt`: situations that are known and not fixed yet. They are reported but don't fail the run.

Needs `npm install --no-save playwright-core` and a browser (`npx playwright-core install chromium`). `.github/workflows/tests.yml` runs all of this on every change.
