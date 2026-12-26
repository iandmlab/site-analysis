// "Build this area" button (dev server only): runs the data pipeline from the app for one 0.1° cell or a 0.2° square of four, so
// nobody has to open a terminal or install Python. Windows x64: the first build downloads Python 3.12 (the NuGet package published
// by python.org, no installer, no administrator rights) into runtime/python and the libraries of pipeline/requirements.txt into it.
//   GET  /build/status  { supported, state: idle | running | done | failed, step, pct, detail, seconds, lon, lat, o, pack, error }
//   POST /build/start   { lon, lat, o: 0.1 | 0.2 }   one build at a time
// Only this computer may ask: loopback socket, localhost Host header, same Origin, JSON body. Three checked numbers are the only
// input and no shell is involved. Tests: tests/build.ts.
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync, type WriteStream } from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join, resolve } from "node:path";
import type { Plugin } from "vite";
import { canBuild } from "../app/cut/cut.ts";

const PY_URL = "https://api.nuget.org/v3-flatcontainer/python/3.12.10/python.3.12.10.nupkg";
const PY_SHA = "0eb85c2dfccccf1b17352de4c397f69194035b7d37149eacc16f1147d93de3b8";
const RT = resolve("runtime"), PY = join(RT, "python", "python.exe"), LIBS = join(RT, "python", ".iandm-requirements");
const CA = "runtime/python/Lib/site-packages/certifi/cacert.pem";
const REQ = resolve("pipeline/requirements.txt"), SRC = resolve("data/work/src");

// ---------- progress ----------
/** Where each step ends on the bar (%): shares of the time measured for one cell in Hue (15 min) and for four cells in Bangkok
 *  (28 min), first build included. `vectors` is the part of `data` before the big rasters. */
const SHARE = {
  0.1: { tools: 6, vectors: 36, data: 62, heights: 77, layers: 97, pack: 100 },
  0.2: { tools: 4, vectors: 32, data: 38, heights: 62, layers: 98, pack: 100 },
};
export type Size = keyof typeof SHARE;
export const isSize = (o: unknown): o is Size => o === 0.1 || o === 0.2;
type Step = "tools" | "data" | "heights" | "layers" | "pack";
export type Status = { supported: boolean; state: "idle" | "running" | "done" | "failed"; step?: Step; pct: number; detail: string;
  seconds: number; lon?: number; lat?: number; o?: Size; pack?: string; error?: string };
const LAYERS = ["buildings", "roads", "green", "water", "places", "landuse"];
const RASTER_MB = 1500; // Hue 1,470 · Da Nang 1,640 · Bangkok 715: one raster covers about 78 km, so four cells need about as much as one

/** Turns the English log of pipeline/run.py into step, % and detail. The bar never goes back and never passes the end of its step. */
export function progress(st: Status, o: Size) {
  const end = SHARE[o], cells = Math.round(o / 0.1) ** 2;
  let scope = "", rasters = false, merged = 0;
  const at = (step: Step, pct: number, detail = "") => { st.step = step; st.pct = Math.max(st.pct, Math.min(Math.round(pct), end[step])); st.detail = detail; };
  return {
    at,
    /** Megabytes of rasters downloaded by this build; ignored outside that part of the step. */
    rasterMb(mb: number) { if (rasters) at("data", end.vectors + ((end.data - end.vectors) * mb) / RASTER_MB, `${Math.round(mb)} MB`); },
    line(l: string) {
      const cell = l.match(/^\[(\d+)\/(\d+)\] \S+ (\w+)/);
      if (cell) {
        const [k, n, i] = [Number(cell[1]), Number(cell[2]), LAYERS.indexOf(cell[3]) + 1];
        at("data", end.tools + ((end.vectors - end.tools) * (k - 1 + i / LAYERS.length)) / n, cell[3]);
        rasters = k === n && i === LAYERS.length;
      }
      else if (l.startsWith("Area ")) scope = l.slice(5, l.indexOf(":"));
      else if (l.startsWith("M1 raster")) rasters = true;
      else if (l.startsWith(`M1 ${scope}:`)) { rasters = false; at("heights", end.data); }
      else if (l.startsWith("M2 buildings ")) at("heights", end.data + ((end.heights - end.data) * ++merged) / cells);
      else if (l.startsWith(`M2 ${scope}:`)) at("layers", end.heights);
      else if (l.startsWith("M3b use:")) at("layers", end.heights + (end.layers - end.heights) * 0.7); // the long part: 8 min of silence for 800,000 buildings
      else if (l.startsWith("M3b ")) at("layers", st.pct + (end.layers - st.pct) / 4); // the number of these lines depends on the place
      else if (l.startsWith("gate: PASS")) at("pack", 99);
      else if (l.startsWith("Pack: ")) st.pack = "/packs/" + l.slice(6).trim().split(/[\\/]/).slice(-2).join("/");
    },
  };
}

// ---------- the build itself ----------
let log: WriteStream | null = null;
/** Bytes of the big shared downloads, the unfinished one included. */
const srcBytes = () => { try { return readdirSync(SRC).reduce((s, f) => s + statSync(join(SRC, f)).size, 0); } catch { return 0; } };
/** The line that explains a failure: the step's own message, not run.py's timing summary after it. */
export const keep = (l: string, last: string) => (/^(Stopped at|Time \(s\)|\s)/.test(l) ? last : l.trim());

function run(cmd: string, args: string[], onLine: (l: string) => void, cwd?: string) {
  return new Promise<void>((ok, fail) => {
    const env: NodeJS.ProcessEnv = { ...process.env, PYTHONNOUSERSITE: "1", PYTHONUTF8: "1", IANDM_LANG: "en",
      // relative: GDAL's curl cannot open a certificate file under a folder with Vietnamese letters (C:\\Users\\Nguyễn…)
      GDAL_CURL_CA_BUNDLE: CA, PROJ_CURL_CA_BUNDLE: CA };
    delete env.PYTHONPATH; delete env.PYTHONHOME;
    // no windowsHide: the child shares the console of Start.bat, so closing that window also ends the build
    const p = spawn(cmd, args, { cwd, env, stdio: ["ignore", "pipe", "pipe"] });
    let last = "";
    const feed = (stream: NodeJS.ReadableStream) => {
      let buf = "";
      stream.setEncoding("utf8");
      stream.on("data", (d: string) => {
        log?.write(d);
        const lines = (buf + d).split(/\r?\n/); buf = lines.pop()!;
        for (const l of lines) if (l.trim()) { last = keep(l, last); onLine(l); }
      });
      stream.on("end", () => { if (buf.trim()) { last = keep(buf, last); onLine(buf); } });
    };
    feed(p.stdout); feed(p.stderr);
    p.on("error", fail);
    p.on("close", (c) => (c ? fail(new Error(last || `exit code ${c}`)) : ok()));
  });
}

async function download(url: string, sha: string, what: string) {
  const buf = await fetch(url).then(async (r) => { if (!r.ok) throw new Error(`HTTP ${r.status}`); return Buffer.from(await r.arrayBuffer()); })
    .catch((e: Error) => { throw new Error(`${what} could not be downloaded (${e.message}). Check the internet connection.`); });
  if (createHash("sha256").update(buf).digest("hex") !== sha) throw new Error(`${what}: the download is damaged (wrong checksum).`);
  return buf;
}

async function tools(at: ReturnType<typeof progress>["at"]) {
  if (!existsSync(PY)) {
    at("tools", 1, "Python 3.12 · 14 MB");
    const buf = await download(PY_URL, PY_SHA, "Python");
    const tmp = join(RT, "python.tmp");
    rmSync(tmp, { recursive: true, force: true }); mkdirSync(tmp, { recursive: true });
    writeFileSync(join(tmp, "py.zip"), buf);
    // relative names: tar cannot take a folder name with Vietnamese letters as an argument
    await run(join(process.env.SystemRoot ?? "C:\\Windows", "System32", "tar.exe"), ["-xf", "py.zip", "tools"], () => {}, tmp);
    renameSync(join(tmp, "tools"), join(RT, "python"));
    rmSync(tmp, { recursive: true, force: true });
  }
  const want = readFileSync(REQ, "utf8");
  if (existsSync(LIBS) && readFileSync(LIBS, "utf8") === want) return;
  at("tools", 2, "Python libraries");
  let n = 0;
  await run(PY, ["-m", "pip", "install", "--no-cache-dir", "--disable-pip-version-check", "--no-warn-script-location", "--only-binary", ":all:", "-r", REQ],
    (l) => { if (/^Collecting/.test(l)) at("tools", 2 + Math.min(3, ++n / 6), "Python libraries"); });
  writeFileSync(LIBS, want);
}

async function build(st: Status) {
  const p = progress(st, st.o!), before = srcBytes();
  mkdirSync("out", { recursive: true });
  log = createWriteStream("out/build.log").on("error", () => {}); // the log is a convenience, never a reason to stop
  const mb = setInterval(() => p.rasterMb((srcBytes() - before) / 1e6), 1000);
  try {
    await tools(p.at);
    p.at("data", SHARE[st.o!].tools);
    await run(PY, ["-u", resolve("pipeline/run.py"), "--tam", `${st.lon},${st.lat}`, "--o", String(st.o), "--lang", "en"], p.line);
  } finally { clearInterval(mb); log.end(); log = null; }
  if (!st.pack) throw new Error("The build ended without a pack");
}

// ---------- requests ----------
/** The request comes from the app itself, on this computer (no other machine, no other web site open in the browser). */
export function fromThisApp(req: Pick<IncomingMessage, "headers" | "method"> & { socket: { remoteAddress?: string } }) {
  const ip = req.socket.remoteAddress ?? "", host = req.headers.host ?? "";
  if (!/^(127\.|::1$|::ffff:127\.)/.test(ip) || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host)) return false;
  return req.method === "GET" || (req.headers.origin === `http://${host}` && /^application\/json\b/.test(req.headers["content-type"] ?? ""));
}
const send = (res: ServerResponse, code: number, body: unknown) => {
  res.statusCode = code;
  res.setHeader("Content-Type", "application/json; charset=utf-8"); res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify(body));
};

/** The two request handlers around one job. The tests pass a job that downloads nothing. */
export function buildApi(job: (st: Status) => Promise<void> = build, supported = process.platform === "win32") {
  let st: Status = { supported, state: "idle", pct: 0, detail: "", seconds: 0 }, t0 = 0;
  const seconds = () => Math.round((Date.now() - t0) / 1000);
  return {
    status(req: IncomingMessage, res: ServerResponse) {
      if (req.method !== "GET" || !fromThisApp(req)) return send(res, 403, { error: "this computer only" });
      if (st.state === "running") st.seconds = seconds();
      send(res, 200, st);
    },
    start(req: IncomingMessage, res: ServerResponse) {
      if (req.method !== "POST" || !fromThisApp(req)) return send(res, 403, { error: "this computer only" });
      let body = "";
      req.on("data", (d) => { body += d; if (body.length > 1000) req.destroy(); });
      req.on("end", () => {
        let q: any = null;
        try { q = JSON.parse(body); } catch { /* refused below */ }
        const lon = q?.lon, lat = q?.lat, o = q?.o;
        if (!supported) return send(res, 501, { error: "Windows only for now" });
        if (!Number.isFinite(lon) || !Number.isFinite(lat) || lat > 85 || !canBuild(lon, lat)) return send(res, 400, { error: "outside the supported area" });
        if (!isSize(o)) return send(res, 400, { error: "size: 0.1 or 0.2" });
        if (st.state === "running") return send(res, 409, st);
        const now: Status = st = { supported, state: "running", step: "tools", pct: 0, detail: "", seconds: 0, lon, lat, o };
        t0 = Date.now();
        job(now).then(() => { now.state = "done"; now.pct = 100; }, (e: Error) => { now.state = "failed"; now.error = e.message; })
          .finally(() => { now.seconds = seconds(); });
        send(res, 202, now);
      });
    },
  };
}

export const buildAreaPlugin: Plugin = {
  name: "iandm-build-area",
  configureServer(server) {
    const api = buildApi();
    server.middlewares.use("/build/status", api.status);
    server.middlewares.use("/build/start", api.start);
  },
};
