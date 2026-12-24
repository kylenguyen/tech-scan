// Minimal CDP driver: node cdp.mjs <script.json-ish steps file>
import { spawn } from "node:child_process";
import { writeFileSync } from "node:fs";
const OUT = process.argv[2];
const steps = (await import(process.argv[3])).default;
const chrome = spawn("google-chrome", ["--headless=new", "--remote-debugging-port=9333", `--user-data-dir=${OUT}/profile`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: "ignore" });
let targets;
for (let i = 0; i < 50; i++) { try { targets = await (await fetch("http://127.0.0.1:9333/json")).json(); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
const page = targets.find(t => t.type === "page");
const ws = new WebSocket(page.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pending = new Map();
ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id && pending.has(d.id)) { pending.get(d.id)(d); pending.delete(d.id); } };
const send = (method, params = {}) => new Promise(r => { const i = ++id; pending.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const evalJs = async (expr) => { const r = await send("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); return r.result?.result?.value ?? r.result?.exceptionDetails?.exception?.description; };
await send("Page.enable"); await send("Runtime.enable");
const api = {
  size: (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 1, mobile: w < 600 }),
  go: async (url) => { await send("Page.navigate", { url }); await sleep(1500); },
  eval: evalJs,
  key: async (key, code = key, text) => { await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, text, windowsVirtualKeyCode: key === "Enter" ? 13 : key === "Escape" ? 27 : key.length === 1 ? key.toUpperCase().charCodeAt(0) : 0 }); await send("Input.dispatchKeyEvent", { type: "keyUp", key, code }); await sleep(400); },
  shot: async (name, full = false) => {
    let clip;
    if (full) { const h = await evalJs("document.documentElement.scrollHeight"); const w = await evalJs("document.documentElement.clientWidth"); clip = { x: 0, y: 0, width: w, height: Math.min(h, 6000), scale: 1 }; }
    const r = await send("Page.captureScreenshot", { format: "png", captureBeyondViewport: full, ...(clip ? { clip } : {}) });
    writeFileSync(`${OUT}/shots/${name}.png`, Buffer.from(r.result.data, "base64")); console.log("shot", name);
  },
  sleep, log: console.log,
};
try { await steps(api); } catch (e) { console.error("STEP ERROR", e); }
ws.close(); chrome.kill();
