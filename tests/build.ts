// npm test: the "Build this area" button (scripts/build-area.ts). Who may ask, what may be asked, one build at a time, and the
// progress read from the log of pipeline/run.py. No network, no Python: the job is a stand-in, the log lines are from real builds.
import { createServer, request } from "node:http";
import type { AddressInfo } from "node:net";
import { buildApi, fromThisApp, isSize, keep, progress, type Size, type Status } from "../scripts/build-area.ts";

let bad = 0;
const row = (ok: boolean, what: string, note = "") => { if (!ok) bad++; console.log(`${ok ? "PASS" : "FAIL"}  ${what.padEnd(58)} ${note}`); };

// ---- who may ask
const own = { host: "localhost:5178", origin: "http://localhost:5178", "content-type": "application/json" };
const ask = (method: string, headers: Record<string, string>, remoteAddress = "127.0.0.1") => fromThisApp({ method, headers, socket: { remoteAddress } });
for (const [want, what, got] of [
  [true, "the app itself, POST", ask("POST", own)],
  [true, "the app itself over IPv6, GET", ask("GET", { host: "[::1]:5178" }, "::1")],
  [true, "IPv4 address written as IPv6", ask("POST", own, "::ffff:127.0.0.1")],
  [false, "another computer", ask("POST", own, "192.168.1.20")],
  [false, "another computer, GET", ask("GET", own, "192.168.1.20")],
  [false, "a web site whose name points to this computer", ask("GET", { host: "evil.example:5178" })],
  [false, "a host that only starts like localhost", ask("GET", { host: "localhost.evil.example" })],
  [false, "another web site", ask("POST", { ...own, origin: "https://evil.example" })],
  [false, "another app on this computer", ask("POST", { ...own, origin: "http://localhost:3000" })],
  [false, "POST without an Origin", ask("POST", { host: own.host, "content-type": own["content-type"] })],
  [false, "a plain web form (no JSON)", ask("POST", { ...own, "content-type": "text/plain" })],
] as [boolean, string, boolean][]) row(got === want, `${want ? "accepted" : "refused"}: ${what}`);

// ---- what may be asked, and one build at a time: real requests to the two handlers
const jobs: { st: Status; ok: () => void; fail: (e: Error) => void }[] = [];
const api = buildApi((st) => new Promise<void>((ok, fail) => jobs.push({ st, ok, fail })), true);
const other = buildApi(async () => { throw new Error("must not run"); }, false); // macOS, Linux
const srv = createServer((q, r) => (q.url === "/status" ? api.status(q, r) : q.url === "/start" ? api.start(q, r) : other.start(q, r)));
await new Promise<void>((ok) => srv.listen(0, "127.0.0.1", ok));
const port = (srv.address() as AddressInfo).port, host = `localhost:${port}`;
const call = (path: string, body?: unknown, headers: Record<string, string> = {}) => new Promise<{ code: number; body: any }>((ok) => {
  const q = request({ port, host: "127.0.0.1", path, method: body === undefined ? "GET" : "POST",
    headers: { host, origin: `http://${host}`, "content-type": "application/json", ...headers } }, (r) => {
    let s = ""; r.on("data", (d) => (s += d)); r.on("end", () => ok({ code: r.statusCode!, body: s ? JSON.parse(s) : null }));
  });
  q.on("error", () => ok({ code: 0, body: null })); // connection cut by the server
  q.end(body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body));
});
const wat = { lon: 100.489, lat: 13.744, o: 0.2 };
for (const [what, body] of [["Tokyo (east of 109.5° E)", { lon: 139.69, lat: 35.68, o: 0.1 }], ["Hoang Sa (east of 109.5° E)", { lon: 111.6, lat: 16.5, o: 0.1 }],
  ["New York (west of 0.1° E)", { lon: -74, lat: 40.7, o: 0.1 }], ["southern hemisphere", { lon: 106.8, lat: -6.2, o: 0.1 }], ["the pole", { lon: 100, lat: 89, o: 0.1 }],
  ["text instead of numbers", { lon: "100.489", lat: "13.744", o: 0.1 }], ["no point", { o: 0.1 }], ["null", "null"], ["not JSON", "{lon:"],
  ["size 0.3", { ...wat, o: 0.3 }], ["size 1", { ...wat, o: 1 }], ["size as text", { ...wat, o: "0.2" }], ["no size", { lon: wat.lon, lat: wat.lat }]] as [string, unknown][]) {
  const r = await call("/start", body);
  row(r.code === 400 && !!r.body.error, `refused: ${what}`, `${r.code} ${r.body?.error}`);
}
row((await call("/start", "x".repeat(200_000))).code === 0, "refused: a very long body", "connection closed");
row((await call("/start", wat, { origin: "https://evil.example" })).code === 403, "refused: another web site, over the wire", "403");
row((await call("/start")).code === 403 && (await call("/status", wat)).code === 403, "refused: GET to start, POST to status", "403");
row((await call("/other", wat)).code === 501, "refused: not Windows", "501");
row(jobs.length === 0 && (await call("/status")).body.state === "idle", "nothing refused started a build");

const first = await call("/start", wat), second = await call("/start", { lon: 107.55, lat: 16.45, o: 0.1 });
row(first.code === 202 && first.body.state === "running" && first.body.o === 0.2, "a build starts, with the size asked for", `${first.code}`);
row(second.code === 409 && second.body.lon === wat.lon && jobs.length === 1, "a second one is refused while it runs", `${second.code}, still ${second.body.lon}`);
jobs[0].fail(new Error("no internet")); await new Promise((r) => setTimeout(r));
const failed = (await call("/status")).body;
row(failed.state === "failed" && failed.error === "no internet" && failed.o === 0.2, "a failed build says why and keeps its point and size");
const again = await call("/start", { lon: 107.55, lat: 16.45, o: 0.1 });
row(again.code === 202 && !again.body.error && jobs.length === 2, "after it, the next build starts clean");
jobs[1].ok(); await new Promise((r) => setTimeout(r));
const done = (await call("/status")).body;
row(done.state === "done" && done.pct === 100, "a finished build is at 100%");
srv.close();
row(isSize(0.1) && isSize(0.2) && !isSize(0.30000000000000004) && !isSize(null), "sizes: 0.1 and 0.2 only");

// ---- progress, from the logs of two real builds (Hue 0.1°, Bangkok 0.2°)
const six = (k: number, n: number, id: string) => ["buildings", "roads", "green", "water", "places", "landuse"].map((l) => `[${k}/${n}] ${id} ${l}: 100 · 5s`);
const HUE = ["Looking up the province list (Overture divisions, ~30 s, once)…", "Area vn-26-e1075n164: Hue (VN-26) · box [107.5, 16.4, 107.6, 16.5] · EPSG 32648",
  ...six(1, 2, "1075_163"), ...six(2, 2, "1075_164"), "MB 700", "M1 raster chm_132213000.tif: 963 MB · 94s", "MB 1200", "M1 raster chm_132213001.tif: 473 MB · 76s",
  "M1 raster dem_N16_00_E107_00.tif: 33 MB · 21s", "MB 1470", "M1 vn-26-e1075n164: 2 cells · {'buildings': 158574} · 21.2 MB · 360s", "MB 1470",
  "M2 buildings 1075_164: 148796 · with raster pixels 148796 · overlapping 36690 · 142s", "M2 roads: {'assumed-by-class': 11195}", "M2 wind 107.55,16.45: 2s",
  "M2 vn-26-e1075n164: {'buildings_s': 141.9} · 150s", "M3 vn-26-e1075n164: buildings 148793 · 5.0s", "M3b use: 148793 buildings", "M3b facilities: 343",
  "M3b trees 1075_164 (raster 132213000): (9718, 7282) px", "M3b trees 1075_164 (raster 132213001): (9718, 2039) px", "M3b trees: 60557 patches", "M3b terrain: 504×504 points",
  "gate: PASS vn-26 v2026.Q4-e1075n164 · 10 files", "Time (s): {'m1_fetch': 390.1} · total 768.8",
  "Pack: C:\\Users\\Trần Thị Bích\\site-analysis-main\\data\\packs\\vn-26\\v2026.Q4-e1075n164", "Open the app: npm run dev → click the new area on the map"];
const BKK = ["Area th-e1004n137k2: Thailand (TH) · box [100.4, 13.7, 100.6, 13.9] · EPSG 32647 · Asia/Bangkok, UTC+7",
  ...["1004_136", "1004_137", "1004_138", "1005_136", "1005_137", "1005_138"].flatMap((c, i) => six(i + 1, 6, c)), "MB 300", "M1 raster chm_132203311.tif: 303 MB · 36s",
  "M1 th-e1004n137k2: 6 cells · {'buildings': 1136294} · 187.9 MB · 638s", ...["1004_137", "1004_138", "1005_137", "1005_138"].map((c) => `M2 buildings ${c}: 220632 · 98s`),
  "M2 th-e1004n137k2: {'buildings_s': 431.1} · 441s", "M3b use: 801543 buildings", "M3b facilities: 9176", ...Array(6).fill("M3b trees 1004_137 (raster 132203310): (9596, 9321) px"),
  "M3b trees: 224464 patches", "M3b terrain: 864×864 points", "gate: PASS th v2026.Q4-e1004n137k2 · 10 files", "Pack: /home/an/site-analysis/data/packs/th/v2026.Q4-e1004n137k2"];
for (const [name, o, lines, pack] of [["Hue, one cell", 0.1, HUE, "/packs/vn-26/v2026.Q4-e1075n164"], ["Bangkok, four cells", 0.2, BKK, "/packs/th/v2026.Q4-e1004n137k2"]] as [string, Size, string[], string][]) {
  const st: Status = { supported: true, state: "running", step: "tools", pct: 0, detail: "", seconds: 0 }, p = progress(st, o);
  p.at("tools", 5); p.at("data", 0);
  const steps: string[] = [], ends: number[] = [];
  let back = false, last = st.pct, mb = "";
  for (const l of lines) {
    if (l.startsWith("MB ")) p.rasterMb(Number(l.slice(3))); else p.line(l);
    if (/MB$/.test(st.detail)) mb = st.detail;
    back ||= st.pct < last; last = st.pct;
    if (steps.at(-1) !== st.step) { steps.push(st.step!); ends.push(st.pct); }
  }
  row(steps.join(" ") === "data heights layers pack", `${name}: the steps in order`, steps.map((s, i) => `${s} ${ends[i]}%`).join(" · "));
  row(!back && st.pct === 99, `${name}: the bar only moves forward`, `ends at ${st.pct}%`);
  row(mb === (o === 0.1 ? "1470 MB" : "300 MB"), `${name}: megabytes of the big files`, mb);
  row(st.pack === pack, `${name}: the pack to open`, st.pack);
}
const err = ["Area x: y", "ValueError: wrong", "Stopped at m2_merge (exit code 1)", "Time (s): {} · total 3"].reduce((last, l) => keep(l, last), "");
row(err === "ValueError: wrong", "a failure shows the step's own message", err);

console.log(bad ? `${bad} failed` : "all passed");
process.exit(bad ? 1 : 0);
