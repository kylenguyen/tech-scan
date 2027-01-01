# End-to-end setup

## Start

From the repo root. Build before you start the server, because it lists the built files only once.

```sh
(cd backend && npm ci) && (cd frontend && npm ci)
d=$(mktemp -d)
node docs/design-improvements/walkthrough/seed.ts "$d/full"
mkdir "$d/late" && cp "$d"/full/techscan.db* "$d/late/"
(cd frontend && npx vite build --outDir "$d/dist")
cd backend
node -e '
const db = new (require("better-sqlite3"))(process.argv[1]);
db.exec("DELETE FROM list_entries WHERE week_start = (SELECT max(week_start) FROM list_entries); UPDATE runs SET status = char(102,97,105,108,101,100)");
' "$d/late/techscan.db"
TECHSCAN_STATIC_DIR="$d/dist" TECHSCAN_DATA_DIR="$d/full" node src/cli.ts serve --no-scheduler --port 8791 &
TECHSCAN_STATIC_DIR="$d/dist" TECHSCAN_DATA_DIR="$d/late" node src/cli.ts serve --no-scheduler --port 8792 &
```

- Sign in as `reviewer` with the password `walkthrough-demo`.
- Port 8791 has this week's list. On port 8792 this week has no list and the last scan failed.
- Everything is invented, and the dates count back from today. Links to `.example` addresses don't open.
- Afterwards, stop both servers and delete `$d`.

## Browser

Any browser you can drive works. With Playwright, install it outside the repo (`npm i --prefix "$d/pw" playwright@1.66.1`) and, if
its own browser is missing, pass `executablePath` with the shell under `~/.cache/ms-playwright/chromium_headless_shell-1259/`.

| To do this | With Playwright |
|---|---|
| Make the lists slow by 3 seconds | `page.route("**/api/list*", (r) => setTimeout(() => r.continue(), 3000))`, then open `/` |
| Make the server fail | `page.route("**/api/sources", (r) => r.fulfill({ status: 500, json: { detail: "Internal Server Error" } }))`, then open `/sources` |
| Make the server unreachable | `page.route("**/api/**", (r) => r.abort())`, then open `/` |
| End the session | `context.clearCookies()`, then follow a link in the page |
| Read what was copied | `context.grantPermissions(["clipboard-read", "clipboard-write"])`, then `navigator.clipboard.readText()` |
| See the focused item | Follow `document.activeElement` into each `shadowRoot`, then take a screenshot |
