# End-to-end setup

## Start

From the repo root. Build before you start the servers, because they list the built files only once.

```sh
(cd backend && npm ci) && (cd frontend && npm ci)
d=$(mktemp -d)
node docs/design-improvements/walkthrough/seed.ts "$d/full"
node docs/design-improvements/walkthrough/seed.ts "$d/empty" --empty
mkdir "$d/out" && cp "$d"/full/techscan.db* "$d/out/"
(cd frontend && npx vite build --outDir "$d/dist")
cd backend
node -e '
const db = new (require("better-sqlite3"))(process.argv[1]);
db.prepare("UPDATE feeds SET last_error = ? WHERE publisher_id IN (SELECT id FROM publishers WHERE country = ?)").run("fetch failed", "KR");
' "$d/out/techscan.db"
for x in "8791 full" "8792 out" "8793 empty"; do
  set -- $x
  TECHSCAN_STATIC_DIR="$d/dist" TECHSCAN_DATA_DIR="$d/$2" node src/cli.ts serve --no-scheduler --port "$1" &
done
```

- Sign in as `reviewer` with the password `walkthrough-demo`.
- Port 8791 has typical data: this week's ten entries, 52 technologies and 134 sources. Sweden's only source has failed.
- On port 8792 every South Korean source has failed too. Port 8793 is a new installation with accounts only.
- Everything is invented, and the dates count back from today. Links to `.example` addresses don't open.
- Afterwards, stop the three servers and delete `$d`.

## Browser

Any browser you can drive works. Start your own: don't attach to one that is already running, and don't pick a fixed debugging
port. With Playwright, install it outside the repo (`npm i --prefix "$d/pw" playwright@1.66.1`) and, if its own browser is missing,
pass `executablePath` with the shell under `~/.cache/ms-playwright/chromium_headless_shell-1259/`. It hides scroll bars unless
you launch it with `ignoreDefaultArgs: ["--hide-scrollbars"]`.

| To do this | With Playwright |
|---|---|
| Set the window | `page.setViewportSize({ width: 1366, height: 768 })` |
| Read what was copied | `context.grantPermissions(["clipboard-read", "clipboard-write"])`, then `navigator.clipboard.readText()` |
| See what has focus | `page.evaluate(() => document.activeElement.id || document.activeElement.textContent)` |
