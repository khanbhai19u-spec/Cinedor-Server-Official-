/**
 * Cinedor API — a separate system (not part of the Cinedor app).
 *
 * One Cloudflare Worker that is everything at once:
 *   /                 website + documentation
 *   /panel            owner panel: make keys, turn them off, see use, test videos
 *   /player           test player (needs a key) + TMDB iframe maker
 *   /embed/...        TMDB id player for an iframe: /embed/movie/550, /embed/tv/1399/1/1
 *   /v1/...           the API (needs a key)
 *
 * Content comes from three sources, merged into one answer:
 *   s1 = MovieBox (direct)        s2 = MovieLinkBD (through your Server 2 worker)
 *   s3 = MovieNestBD (catalog + the site's own player; its files stay behind the site's download page)
 *
 * Setup (see README.md): Cloudflare → Workers → Create → paste this file → Deploy, then
 *   Settings → Bindings → D1 database, name it  DB
 *   Settings → Variables → Secret  ADMIN_PASSWORD  (your panel password)
 *   (optional) Variable SERVER2_URL, TV_PLAYLISTS, TMDB_KEY
 */

const VERSION = "1.0";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MB_HOSTS = ["https://h5-api.aoneroom.com", "https://moviebox01.com", "https://movie-box.co", "https://themoviebox.xyz"];
const MB_REFERER = "https://movie-box.co/";
const DEFAULT_SERVER2 = "https://cinedor-server2.khanbhai19u.workers.dev";
const NEST_HOSTS = ["https://movienestbd.best", "https://movienestbd.com", "https://movienestbd.cv", "https://movienestbd.click", "https://movienestbd.xyz"];
/** Built-in Live TV lists (gzip+base64). Set TV_PLAYLISTS to use your own .m3u links instead. */
const TV_BUILTIN_GZ = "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";

/** Cinedor logo (256×256 JPEG), served at /logo.jpg and as the favicon. */
const LOGO_B64 = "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";

/** Key plans the owner can sell. days = 0 means it never ends. */
const PLANS = { "1m": { name: "১ মাস", days: 30 }, "3m": { name: "৩ মাস", days: 90 }, "6m": { name: "৬ মাস", days: 180 }, "1y": { name: "১ বছর", days: 365 }, "life": { name: "লাইফটাইম", days: 0 }, "trial": { name: "ট্রায়াল", days: 3 } };
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "X-API-Key, X-Device-Id, Content-Type, Range",
  "Access-Control-Expose-Headers": "Content-Length, Content-Range",
};

// ------------------------------------------------------------------ helpers

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body, null, 2), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...CORS, ...extra },
  });
}
/** Browser safety rules for every page. Only the player (/embed/...) may be shown inside other sites. */
function secHeaders(frameAncestors = "'none'") {
  return {
    "Content-Security-Policy": [
      "default-src 'self'", "script-src 'self' 'unsafe-inline' https://cdnjs.cloudflare.com", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
      "font-src 'self' https://fonts.gstatic.com", "img-src * data: blob:", "media-src * blob:", "connect-src 'self' https:", "frame-src *",
      "base-uri 'self'", "form-action 'self'", "object-src 'none'", "frame-ancestors " + frameAncestors,
    ].join("; "),
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Strict-Transport-Security": "max-age=31536000; includeSubDomains",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Opener-Policy": "same-origin",
    ...(frameAncestors === "'none'" ? { "X-Frame-Options": "DENY" } : {}),
  };
}
function html(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", ...secHeaders(), ...extra } });
}
function err(status, code, message) {
  return json({ ok: false, error: { code, message } }, status);
}
const today = () => new Date().toISOString().slice(0, 10);
const now = () => Date.now();

async function md5hex(s) {
  const buf = await crypto.subtle.digest("MD5", new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(data));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function randomKey() {
  const a = new Uint8Array(18);
  crypto.getRandomValues(a);
  const s = btoa(String.fromCharCode(...a)).replace(/[+/=]/g, "").slice(0, 24);
  return "cdk_" + s;
}
function esc(s) {
  return String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// ------------------------------------------------------------------ database (D1)

let schemaReady = false;
async function db(env) {
  if (!env.DB) throw new Error("D1 database not connected. Add a D1 binding named DB (see README).");
  if (!schemaReady) {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS keys (
        key TEXT PRIMARY KEY, name TEXT, note TEXT,
        created_at INTEGER, expires_at INTEGER,
        daily_limit INTEGER, used_day TEXT, used_today INTEGER DEFAULT 0, total INTEGER DEFAULT 0,
        device TEXT, first_used_at INTEGER, last_used_at INTEGER, last_ip TEXT,
        active INTEGER DEFAULT 1, multi INTEGER DEFAULT 0)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS usage (day TEXT, key TEXT, path TEXT, n INTEGER DEFAULT 0, PRIMARY KEY (day, key, path))`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS status (part TEXT PRIMARY KEY, ok INTEGER, message TEXT, ms INTEGER, checked_at INTEGER, since INTEGER)`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS incidents (id INTEGER PRIMARY KEY AUTOINCREMENT, part TEXT, message TEXT, started_at INTEGER, ended_at INTEGER)`),
    ]);
    // Older databases: add the "many devices" column if it is missing.
    try { await env.DB.prepare("ALTER TABLE keys ADD COLUMN multi INTEGER DEFAULT 0").run(); } catch (_) {}
    try { await env.DB.prepare("ALTER TABLE keys ADD COLUMN plan TEXT").run(); } catch (_) {}
    try { await env.DB.prepare("ALTER TABLE keys ADD COLUMN domains TEXT").run(); } catch (_) {}
    try { await env.DB.prepare("CREATE TABLE IF NOT EXISTS settings (k TEXT PRIMARY KEY, v TEXT)").run(); } catch (_) {}
    try { await env.DB.prepare("CREATE TABLE IF NOT EXISTS login_fail (ip TEXT PRIMARY KEY, n INTEGER, until INTEGER)").run(); } catch (_) {}
    schemaReady = true;
  }
  return env.DB;
}

/**
 * Checks a key. A key works on ONE device only: the first X-Device-Id that uses it owns it.
 * Returns { row } or { error: Response }.
 */
/** "a.com, b.net" → ["a.com","b.net"]. A key with domains works only on those websites (and on our own pages). */
function domainList(v) { return String(v || "").toLowerCase().split(/[\s,]+/).map((d) => d.replace(/^https?:\/\//, "").replace(/\/.*$/, "").replace(/^www\./, "")).filter(Boolean); }
function hostOk(host, list) { host = String(host || "").toLowerCase().replace(/^www\./, ""); return !!host && list.some((d) => host === d || host.endsWith("." + d)); }
/** Is this one of our own addresses? (worker, PUBLIC_URL, the Vercel address the request came through, or *.vercel.app) */
function ownHost(env, request, url, host) {
  host = String(host || "").toLowerCase();
  if (!host) return false;
  const pub = (() => { try { return env.PUBLIC_URL ? new URL(env.PUBLIC_URL).host.toLowerCase() : ""; } catch (_) { return ""; } })();
  const fwd = (request.headers.get("X-Forwarded-Host") || "").toLowerCase().split(",")[0].trim();
  return host === url.host.toLowerCase() || host === new URL(request.url).host.toLowerCase() || (pub && host === pub) || (fwd && host === fwd) || /^[a-z0-9-]+\.vercel\.app$/.test(host);
}
function siteOf(request) {
  const o = request.headers.get("Origin") || request.headers.get("Referer") || "";
  try { return o ? new URL(o).hostname : ""; } catch (_) { return ""; }
}
/** Owner settings saved from the panel (small JSON values). */
const VIEW_DEFAULT = { merge: true }; // true = the three servers are shown as one "Cinedor Server"
const INTRO_DEFAULT = { on: false, text: "এই ভিডিওটি Cinedor থেকে দেখছেন", lang: "bn-BD", rate: 0.9, show: true, audio: "", every: "video" };
async function getSetting(env, k, def) {
  try { const r = await (await db(env)).prepare("SELECT v FROM settings WHERE k = ?").bind(k).first(); return r ? { ...def, ...JSON.parse(r.v) } : def; } catch (_) { return def; }
}
async function setSetting(env, k, v) {
  await (await db(env)).prepare("INSERT INTO settings (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v").bind(k, JSON.stringify(v)).run();
}
async function checkKey(env, request, url, path) {
  const key = (request.headers.get("X-API-Key") || url.searchParams.get("key") || "").trim();
  if (!key) return { error: err(401, "NO_KEY", "Send your API key in the X-API-Key header (or ?key=).") };
  const d = await db(env);
  const row = await d.prepare("SELECT * FROM keys WHERE key = ?").bind(key).first();
  if (!row) return { error: err(401, "BAD_KEY", "This API key does not exist.") };
  if (!row.active) return { error: err(403, "KEY_OFF", "This API key has been turned off.") };
  if (row.expires_at && now() > row.expires_at) return { error: err(403, "KEY_EXPIRED", "This API key has expired.") };
  const doms = domainList(row.domains);
  // (Play links skip this: they were signed after a website-checked request and can't be changed.)
  if (doms.length && path !== "/v1/proxy" && request.headers.get("Sec-Fetch-Site") !== "same-origin" && !hostOk(siteOf(request), doms)) {
    return { error: err(403, "DOMAIN_LOCKED", "This key works only on its own website.") };
  }

  const device = (request.headers.get("X-Device-Id") || url.searchParams.get("device") || "").trim().slice(0, 128);
  const isProxy = path === "/v1/proxy";
  // App keys (your own app) work on any number of devices; normal keys on one device only.
  if (!isProxy && !row.multi) {
    if (!device) return { error: err(400, "NO_DEVICE", "Send a fixed device id in the X-Device-Id header (one key = one device).") };
    if (row.device && row.device !== device) {
      return { error: err(403, "KEY_IN_USE", "This key is already used on another device. One key works on one device only.") };
    }
  }

  const day = today();
  const usedToday = row.used_day === day ? row.used_today : 0;
  if (!isProxy && row.daily_limit > 0 && usedToday >= row.daily_limit) {
    return { error: err(429, "DAILY_LIMIT", `Daily limit reached (${row.daily_limit} requests). It resets at 00:00 UTC.`) };
  }
  if (!isProxy) {
    const ip = request.headers.get("CF-Connecting-IP") || "";
    await d.batch([
      d.prepare(`UPDATE keys SET used_day = ?, used_today = ?, total = total + 1, last_used_at = ?, last_ip = ?,
                 device = CASE WHEN multi = 1 THEN NULL ELSE COALESCE(device, ?) END,
                 first_used_at = COALESCE(first_used_at, ?) WHERE key = ?`)
        .bind(day, usedToday + 1, now(), ip, device || null, now(), key),
      d.prepare(`INSERT INTO usage (day, key, path, n) VALUES (?, ?, ?, 1)
                 ON CONFLICT(day, key, path) DO UPDATE SET n = n + 1`).bind(day, key, path),
    ]);
  }
  return { row: { ...row, device: row.device || device } };
}

// ------------------------------------------------------------------ source 1: MovieBox

let mbToken = "";
let mbHost = 0;
async function clientToken() {
  const ts = Math.floor(Date.now() / 1000).toString();
  return ts + "," + (await md5hex(ts.split("").reverse().join("")));
}
function grabToken(res) {
  const xu = res.headers.get("x-user");
  if (xu) { try { const t = JSON.parse(xu).token; if (t) mbToken = t; } catch (_) {} }
  const sc = res.headers.get("set-cookie") || "";
  const m = sc.match(/(?:^|;\s*|,\s*)token=([^;]+)/);
  if (m) mbToken = m[1];
}
// When Server 1 refuses us (429), skip it for 10 minutes so searches stay fast; the status check still tries it.
let mbDownUntil = 0;
async function mb(path, opts = {}) {
  if (now() < mbDownUntil) throw new Error("Server 1 is busy (429), trying again soon");
  try { return await mbCall(path, opts); }
  catch (e) { if (/ 429$/.test(String(e.message))) mbDownUntil = now() + 10 * 60 * 1000; throw e; }
}
async function mbCall(path, { query = {}, method = "GET", body = null, referer = MB_REFERER, bearer = false } = {}) {
  if (bearer && !mbToken) await mbCall("/wefeed-h5api-bff/subject/everyone-search").catch(() => {});
  let last = null;
  for (let i = 0; i < MB_HOSTS.length; i++) {
    const host = MB_HOSTS[(mbHost + i) % MB_HOSTS.length];
    const u = new URL(host + path);
    Object.entries(query).forEach(([k, v]) => { if (v !== "" && v != null) u.searchParams.set(k, String(v)); });
    const headers = {
      "User-Agent": UA, Accept: "application/json", Referer: referer, Origin: new URL(referer).origin,
      "X-Client-Info": '{"timezone":"Asia/Dhaka"}', "X-Vip-Restrict": "0", "X-No-High-Risk-Restrict": "1",
      "X-Request-Lang": "en", "X-Forwarded-For": "103.106.238.10", "X-Real-IP": "103.106.238.10",
    };
    if (mbToken) headers.Authorization = "Bearer " + mbToken; else headers["X-Client-Token"] = await clientToken();
    if (body) headers["Content-Type"] = "application/json";
    try {
      const r = await fetch(u.toString(), { method, headers, body: body ? JSON.stringify(body) : undefined });
      grabToken(r);
      const t = await r.text();
      if (!r.ok) { if (/invalid token/i.test(t)) mbToken = ""; last = new Error("Server 1 answered " + r.status); continue; }
      const j = JSON.parse(t);
      if (j.code === 0 || j.data) { mbHost = (mbHost + i) % MB_HOSTS.length; return j.data || {}; }
      last = new Error("Server 1 gave an unexpected answer");
    } catch (e) { last = e; }
  }
  throw last || new Error("Server 1 not reachable");
}
function mbItem(s) {
  if (!s || !s.subjectId) return null;
  const type = s.subjectType === 2 ? "series" : s.subjectType === 1 ? "movie" : s.subjectType === 7 ? "short" : "movie";
  return {
    id: String(s.subjectId), source: "s1", title: s.title || "", type,
    year: (s.releaseDate || "").slice(0, 4), poster: s.cover?.url || s.image?.url || "",
    rating: s.imdbRatingValue || "", genre: s.genre || "", country: s.countryName || "",
    path: s.detailPath || "",
  };
}
function mbList(data) {
  const arr = data.items || data.subjectList || data.list || data.subjects || [];
  return arr.map((x) => mbItem(x.subject || x)).filter(Boolean);
}
const S1 = {
  async search(q) { return mbList(await mb("/wefeed-h5api-bff/subject/search", { method: "POST", body: { keyword: q, page: 1, perPage: 24, subjectType: 0 }, bearer: true })); },
  async trending() { return mbList(await mb("/wefeed-h5api-bff/subject/trending", { query: { page: 0, perPage: 24 } })); },
  async detail(id, path) {
    const ref = `https://movie-box.co/movies/${(path || "movie").replace(/^\//, "")}?id=${id}`;
    const d = await mb("/wefeed-h5api-bff/detail", { query: { detailPath: path || "movie", subjectId: id }, referer: ref });
    const s = d.subject || {};
    const seasons = (d.resource?.seasons || []).map((x) => ({
      season: x.se, episodes: Array.from({ length: x.maxEp || 0 }, (_, i) => i + 1),
    })).filter((x) => x.season > 0);
    return {
      item: mbItem(s), synopsis: s.description || "", seasons,
      cast: (d.stars || []).map((c) => ({ name: c.name, role: c.character || "", photo: c.avatarUrl || "" })),
    };
  },
  async streams(id, path, season, episode) {
    const ref = `https://movie-box.co/movies/${(path || "movie").replace(/^\//, "")}?id=${id}`;
    const q = { subjectId: id, se: season || 0, ep: episode || 0, detailPath: path || "movie", streamSignType: 1 };
    const [play, dl] = await Promise.allSettled([
      mb("/wefeed-h5api-bff/subject/play", { query: q, referer: ref }),
      mb("/wefeed-h5api-bff/subject/download", { query: q, referer: ref }),
    ]);
    const out = [];
    const captions = [];
    for (const r of [play, dl]) {
      if (r.status !== "fulfilled") continue;
      for (const s of r.value.streams || r.value.downloads || []) {
        if (!s.url) continue;
        const res = String(s.resolutions || s.resolution || "").replace(/p$/i, "");
        out.push({
          source: "s1", quality: res ? res + "p" : "Auto", format: (s.format || (s.url.includes(".m3u8") ? "HLS" : "MP4")).toUpperCase(),
          audio: s.lanName || s.language || "", size: s.size ? Number(s.size) : null, url: s.url,
          headers: { "User-Agent": UA, Referer: MB_REFERER },
        });
      }
      for (const c of r.value.captions || []) {
        if (c.url) captions.push({ language: c.lan || c.lanName || "", label: c.lanName || c.lan || "", url: c.url });
      }
    }
    const seen = new Set();
    return { streams: out.filter((s) => !seen.has(s.url) && seen.add(s.url)), captions };
  },
};

// ------------------------------------------------------------------ source 2: Server 2 worker

function s2base(env) { return (env.SERVER2_URL || DEFAULT_SERVER2).split(",")[0].trim().replace(/\/$/, ""); }
async function s2(env, path) {
  const r = await fetch(s2base(env) + path, { headers: { "User-Agent": "Cinedor-API" } });
  if (!r.ok) throw new Error("Server 2 answered " + r.status);
  return r.json();
}
function s2item(o) {
  if (!o || !o.path || !o.title) return null;
  const series = !o.path.startsWith("/movie/") && (/^\/(series|drama|anime)\//.test(o.path) || /season|episode|\bS\d+|web.?series/i.test(o.title));
  return { id: o.path, source: "s2", title: o.title, type: series ? "series" : "movie", year: (o.title.match(/(19|20)\d{2}/) || [""])[0], poster: o.poster || "", path: o.path };
}
function languageOf(text) {
  const t = String(text || "").toLowerCase();
  const names = [["hindi", "Hindi"], ["bangla", "Bangla"], ["bengali", "Bangla"], ["tamil", "Tamil"], ["telugu", "Telugu"], ["malayalam", "Malayalam"], ["kannada", "Kannada"], ["urdu", "Urdu"], ["english", "English"]];
  const found = [...new Set(names.filter(([k]) => new RegExp("\\b" + k + "\\b").test(t)).map((x) => x[1]))];
  if (found.length >= 2) return found.slice(0, 3).join(" + ");
  if (found.length === 1 && found[0] !== "English") return found[0];
  if (/dual audio|multi audio/.test(t)) return "Dual Audio";
  if (/\bdub(bed)?\b/.test(t)) return "Dubbed";
  return "";
}
const S2 = {
  async home(env) { return ((await s2(env, "/home")).items || []).map(s2item).filter(Boolean); },
  async search(env, q) { return ((await s2(env, "/search?q=" + encodeURIComponent(q))).items || []).map(s2item).filter(Boolean); },
  async detail(env, path) {
    const d = await s2(env, "/detail?path=" + encodeURIComponent(path));
    const bySeason = {};
    for (const e of d.episodes || []) (bySeason[e.season || 1] ||= []).push(e.episode);
    return {
      item: { ...s2item({ path, title: d.title, poster: d.poster }), poster: d.poster || "" },
      synopsis: d.synopsis || "",
      seasons: Object.entries(bySeason).map(([s, eps]) => ({ season: Number(s), episodes: eps.sort((a, b) => a - b) })),
      episodes: d.episodes || [],
      _raw: d,
    };
  },
  async streams(env, path, season, episode) {
    let d = await s2(env, "/detail?path=" + encodeURIComponent(path));
    if (season && episode && (d.episodes || []).length) {
      const ep = d.episodes.find((e) => (e.season || 1) == season && e.episode == episode);
      if (ep && ep.path && ep.path !== path) d = await s2(env, "/detail?path=" + encodeURIComponent(ep.path));
    }
    const audio = languageOf((d.title || "") + " " + String(d.synopsis || "").slice(0, 160));
    const ref = (d.referer || "").replace(/\/$/, "") + "/";
    return {
      streams: (d.streams || []).filter((s) => s.url).map((s) => ({
        source: "s2", quality: s.quality || "Auto", format: (s.type === "hls" || /\.m3u8/.test(s.url)) ? "HLS" : "MP4",
        audio, size: null, url: s.url, headers: { "User-Agent": UA, Referer: ref },
      })),
      captions: [],
    };
  },
};

// ------------------------------------------------------------------ source 3: MovieNestBD

let nestHost = 0;
/** One page of MovieNestBD, kept 10 minutes (the site allows only a few requests at a time). */
async function nest(env, path) {
  const hosts = (env.MOVIENEST_URL ? env.MOVIENEST_URL.split(",").map((x) => x.trim().replace(/\/$/, "")) : NEST_HOSTS);
  const cache = caches.default;
  const key = new Request("https://cache.cinedor-api/nest" + path);
  const hit = await cache.match(key);
  if (hit) return { html: await hit.text(), host: hit.headers.get("x-host") || hosts[0] };
  let last = null;
  for (let i = 0; i < hosts.length; i++) {
    const host = hosts[(nestHost + i) % hosts.length];
    try {
      const r = await fetch(host + path, { headers: { "User-Agent": UA, Referer: host + "/" } });
      if (r.status === 429) { last = new Error("Server 3 busy, try again shortly"); continue; }
      if (!r.ok) { last = new Error("Server 3 answered " + r.status); if (r.status === 404) break; continue; }
      const html = await r.text();
      nestHost = (nestHost + i) % hosts.length;
      await cache.put(key, new Response(html, { headers: { "Cache-Control": "max-age=600", "x-host": host } }));
      return { html, host };
    } catch (e) { last = e; }
  }
  throw last || new Error("Server 3 not reachable");
}
const unesc = (v) => String(v || "").replace(/\\\//g, "/").replace(/&amp;/g, "&").replace(/&#43;/g, "+").replace(/&#39;/g, "'").replace(/&quot;/g, '"');
function nestCards(html) {
  const out = [];
  const re = /<a href="\/([^"#?]+)"\s+class="movie-card[^"]*"[^>]*>([\s\S]*?)<\/a>/g;
  let m;
  while ((m = re.exec(html))) {
    const slug = m[1], body = m[2];
    const img = (body.match(/<img[^>]+src="([^"]+)"[^>]*alt="([^"]*)"/) || []);
    const h3 = (body.match(/<h3[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || "";
    const year = (h3.match(/\((\d{4})\)/) || [])[1] || "";
    const title = unesc((img[2] || h3.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim());
    const series = /-s\d+$/.test(slug) || />\s*series\s*</i.test(body);
    if (!title) continue;
    out.push({ id: slug, source: "s3", title, type: series ? "series" : "movie", year, poster: img[1] && !img[1].startsWith("data:") ? img[1] : "", path: slug });
  }
  const seen = new Set();
  return out.filter((x) => !seen.has(x.id) && seen.add(x.id));
}
function nestDetailParse(html, slug) {
  const meta = (n) => unesc((html.match(new RegExp('<meta\\s+(?:name|property)="' + n + '"\\s+content="([^"]*)"')) || [])[1] || "");
  const pageTitle = unesc((html.match(/<title>([^<]*)<\/title>/) || [])[1] || "").replace(/\s*\|\s*GDRive\s*$/i, "").trim();
  const isSeries = /const isSeries\s*=\s*true/.test(html);
  const objs = (block) => {
    const list = [];
    const re = /\{\s*name:\s*"([^"]*)",\s*link:\s*"([^"]*)"(?:,\s*quality:\s*"([^"]*)")?(?:,\s*language:\s*"([^"]*)")?,\s*size:\s*"([^"]*)"\s*\}/g;
    let m;
    while ((m = re.exec(block))) list.push({ name: unesc(m[1]), link: unesc(m[2]), quality: unesc(m[3] || ""), language: unesc(m[4] || ""), size: unesc(m[5]) });
    return list;
  };
  const epBlock = (html.match(/let rawEpisodes\s*=\s*\[([\s\S]*?)\];/) || [])[1] || "";
  const linkBlock = (html.match(/const rawLinks\s*=\s*\[([\s\S]*?)\];/) || [])[1] || "";
  const episodes = objs(epBlock).map((e) => ({ ...e, episode: Number((e.name.match(/(\d+)/) || [])[1] || 0) })).filter((e) => e.link);
  const files = objs(linkBlock);
  const movieEmbed = unesc((html.match(/if \("(https?:[^"]*jiofiles[^"]*)" !== ""\)/) || [])[1] || "");
  const curSeason = Number((slug.match(/-s(\d+)$/) || [])[1] || (isSeries ? 1 : 0));
  const others = [];
  const sre = /<a href="\/([^"]+)"[^>]*>\s*<span>Season (\d+)<\/span>/g;
  let sm;
  while ((sm = sre.exec(html))) others.push({ season: Number(sm[2]), id: sm[1] });
  return {
    item: { id: slug, source: "s3", title: pageTitle || slug, type: isSeries ? "series" : "movie", year: (pageTitle.match(/\((\d{4})\)/) || [])[1] || "", poster: meta("og:image"), path: slug },
    synopsis: meta("description"),
    seasons: isSeries ? [{ season: curSeason, episodes: episodes.map((e) => e.episode).filter(Boolean) }] : [],
    other_seasons: others,
    // What the site offers to download (quality, language, size). The files themselves stay on the site.
    downloads: files.map((f) => ({ name: f.name, quality: f.quality, language: f.language, size: f.size })),
    _episodes: episodes,
    _movieEmbed: movieEmbed || (files[0] && /jiofiles|embed\./.test(files[0].link) ? files[0].link : ""),
  };
}
const S3 = {
  async home(env) { return nestCards((await nest(env, "/")).html).slice(0, 40); },
  async search(env, q) { return nestCards((await nest(env, "/search?q=" + encodeURIComponent(q))).html); },
  async detail(env, slug) {
    const d = nestDetailParse((await nest(env, "/" + slug.replace(/^\//, ""))).html, slug.replace(/^\//, ""));
    const { _episodes, _movieEmbed, ...pub } = d;
    return pub;
  },
  async streams(env, slug, season, episode) {
    const d = nestDetailParse((await nest(env, "/" + slug.replace(/^\//, ""))).html, slug.replace(/^\//, ""));
    let embed = d._movieEmbed;
    if (d._episodes.length) {
      const ep = d._episodes.find((e) => e.episode === Number(episode)) || (episode ? null : d._episodes[0]);
      embed = ep ? ep.link : "";
    }
    if (!embed) return { streams: [], captions: [] };
    const audio = d.downloads.map((x) => x.language).find(Boolean) || languageOf(d.item.title);
    return {
      streams: [{
        source: "s3", quality: "Auto", format: "EMBED", audio, size: null, url: embed, headers: {},
        note: "Player page: open it in a WebView / iframe.",
      }],
      captions: [],
    };
  },
};

// ------------------------------------------------------------------ merge both sources

function norm(t) {
  return String(t || "").toLowerCase().replace(/\[[^\]]*\]|\([^)]*\)/g, " ")
    .replace(/\b(s\d{1,2}(e\d{1,3})?|season \d+|ep(isode)? ?\d+.*|complete|completed|hindi|bangla|dubbed|dual audio|web.?series|19\d{2}|20\d{2})\b/g, " ")
    .replace(/[^a-z0-9ঀ-৿]+/g, " ").trim();
}
function merge(...lists) {
  const out = [];
  const seen = new Map();
  const max = Math.max(...lists.map((l) => l.length));
  for (let i = 0; i < max; i++) {
    for (const it of lists.map((l) => l[i])) {
      if (!it) continue;
      const k = norm(it.title) + "|" + it.type;
      if (seen.has(k)) { seen.get(k).also.push({ source: it.source, id: it.id, path: it.path }); continue; }
      const row = { ...it, also: [] };
      seen.set(k, row);
      out.push(row);
    }
  }
  return out;
}
async function settled(p) { try { return await p; } catch (_) { return []; } }

// ------------------------------------------------------------------ TMDB id → title → our servers

/** Name, year and poster for a TMDB id. Uses TMDB itself when TMDB_KEY is set, otherwise Wikidata (free, no key). */
async function tmdbInfo(env, type, id) {
  const kind = type === "tv" ? "tv" : "movie";
  const cache = caches.default;
  const ck = new Request(`https://cache.cinedor/tmdb/${kind}/${id}`);
  const hit = await cache.match(ck);
  if (hit) return hit.json();
  let info = null;
  const tk = (env.TMDB_KEY || "").trim();
  if (tk) {
    const v4 = tk.length > 60;
    const r = await fetch(`https://api.themoviedb.org/3/${kind}/${id}?language=en-US${v4 ? "" : "&api_key=" + encodeURIComponent(tk)}`,
      { headers: v4 ? { Authorization: "Bearer " + tk, Accept: "application/json" } : { Accept: "application/json" } });
    if (r.ok) {
      const d = await r.json();
      info = {
        tmdb: Number(id), type: kind, title: d.title || d.name || "", original: d.original_title || d.original_name || "",
        year: (d.release_date || d.first_air_date || "").slice(0, 4), overview: d.overview || "",
        poster: d.poster_path ? "https://image.tmdb.org/t/p/w500" + d.poster_path : "",
        seasons: (d.seasons || []).filter((x) => x.season_number > 0).map((x) => ({ season: x.season_number, episodes: x.episode_count })),
      };
    }
  }
  if (!info) {
    const prop = kind === "tv" ? "P4983" : "P4947";
    const q = `SELECT ?l ?o ?d WHERE { ?i wdt:${prop} "${id}". OPTIONAL{?i rdfs:label ?l FILTER(lang(?l)="en")} OPTIONAL{?i wdt:P1476 ?o} OPTIONAL{?i wdt:P577 ?d} } LIMIT 5`;
    const r = await fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q),
      { headers: { Accept: "application/sparql-results+json", "User-Agent": "CinedorAPI/1.0" } });
    if (r.ok) {
      const rows = (await r.json()).results?.bindings || [];
      if (rows.length) {
        const years = rows.map((x) => (x.d?.value || "").slice(0, 4)).filter(Boolean).sort();
        info = { tmdb: Number(id), type: kind, title: rows[0].l?.value || rows[0].o?.value || "", original: rows[0].o?.value || "",
          year: years[0] || "", overview: "", poster: "", seasons: [] };
      }
    }
  }
  if (!info || !info.title) return null;
  await cache.put(ck, new Response(JSON.stringify(info), { headers: { "Cache-Control": "public, max-age=86400" } }));
  return info;
}

/** IMDb id (tt…) → the same info as tmdbInfo. OMDb uses IMDb ids too, so an OMDb id works here. */
async function imdbInfo(env, imdb) {
  imdb = String(imdb || "").toLowerCase().match(/tt\d{5,10}/)?.[0];
  if (!imdb) return null;
  const tk = (env.TMDB_KEY || "").trim();
  if (tk) {
    try {
      const v4 = tk.length > 60;
      const r = await fetch(`https://api.themoviedb.org/3/find/${imdb}?external_source=imdb_id${v4 ? "" : "&api_key=" + encodeURIComponent(tk)}`,
        { headers: v4 ? { Authorization: "Bearer " + tk, Accept: "application/json" } : { Accept: "application/json" } });
      if (r.ok) {
        const d = await r.json();
        const m = (d.movie_results || [])[0], t = (d.tv_results || [])[0];
        if (m || t) { const info = await tmdbInfo(env, t && !m ? "tv" : "movie", (m || t).id); if (info) return { ...info, imdb }; }
      }
    } catch (_) {}
  }
  const cache = caches.default;
  const ck = new Request(`https://cache.cinedor/imdb/${imdb}`);
  const hit = await cache.match(ck);
  if (hit) return hit.json();
  const q = `SELECT ?l ?o ?d ?tm ?tt WHERE { ?i wdt:P345 "${imdb}". OPTIONAL{?i rdfs:label ?l FILTER(lang(?l)="en")} OPTIONAL{?i wdt:P1476 ?o} OPTIONAL{?i wdt:P577 ?d} OPTIONAL{?i wdt:P4947 ?tm} OPTIONAL{?i wdt:P4983 ?tt} } LIMIT 5`;
  try {
    const r = await fetch("https://query.wikidata.org/sparql?format=json&query=" + encodeURIComponent(q),
      { headers: { Accept: "application/sparql-results+json", "User-Agent": "CinedorAPI/1.0" } });
    if (!r.ok) return null;
    const rows = (await r.json()).results?.bindings || [];
    if (!rows.length) return null;
    const tv = rows.some((x) => x.tt), tm = rows.find((x) => x.tm || x.tt);
    const years = rows.map((x) => (x.d?.value || "").slice(0, 4)).filter(Boolean).sort();
    const info = { imdb, tmdb: tm ? Number((tm.tt || tm.tm).value) : null, type: tv ? "tv" : "movie", title: rows[0].l?.value || rows[0].o?.value || "",
      original: rows[0].o?.value || "", year: years[0] || "", overview: "", poster: "", seasons: [] };
    if (!info.title) return null;
    await cache.put(ck, new Response(JSON.stringify(info), { headers: { "Cache-Control": "public, max-age=86400" } }));
    return info;
  } catch (_) { return null; }
}

/** Best match for a TMDB title across all three servers (same name, same kind, closest year). */
async function findByTitle(env, info) {
  return cached(`match/${info.type}/${info.imdb || info.tmdb}/${norm(info.title)}`, 3600, async () => {
    const names = [...new Set([info.title, info.original].filter((t) => t && t.length >= 2))];
    // Fast: the first server that has the exact title (same name, kind and year) wins right away.
    const search = (t) => new Promise((resolve) => {
      const lists = [[], [], []];
      let left = 3, done = false;
      const finish = (force) => {
        if (done) return;
        const r = pickMatch(info, names, merge(...lists), true);
        if (force || (r && r.sc >= 140)) { done = true; resolve(r ? r.it : null); }
      };
      [[S1.search(t), 7000], [S2.search(env, t), 7000], [S3.search(env, t), 9000]].forEach(([pr, ms], i) =>
        within(ms, settled(pr), []).then((l) => { lists[i] = l || []; left--; finish(left === 0); }));
    });
    let best = await search(names[0]);
    if (!best && names[1]) best = await search(names[1]);
    return best;
  });
}
function pickMatch(info, names, all, withScore) {
  const want = names.map(norm);
  const wantType = info.type === "tv" ? "series" : "movie";
  const score = (it) => {
    const n = norm(it.title);
    let sc = want.includes(n) ? 100 : want.some((w) => w && (n.startsWith(w + " ") || w.startsWith(n + " "))) ? 40 : 0;
    if (!sc) return 0;
    if (it.type === wantType) sc += 20; else if (it.type === "short") sc -= 30; else sc -= 15;
    if (info.year && it.year) sc += it.year === info.year ? 25 : Math.abs(Number(it.year) - Number(info.year)) <= 1 ? 10 : -20;
    return sc;
  };
  const ranked = all.map((it) => ({ it, sc: score(it) })).filter((x) => x.sc > 0).sort((a, b) => b.sc - a.sc);
  if (withScore) return ranked.length ? ranked[0] : null;
  return ranked.length ? ranked[0].it : null;
}

/** Gives up on a slow server after ms, so one slow server never holds up the answer. */
function within(ms, p, fallback) {
  return Promise.race([p, new Promise((r) => setTimeout(() => r(fallback), ms))]).catch(() => fallback);
}
/** A small edge cache (10 min by default) for answers that don't change often. */
async function cached(name, ttl, fn) {
  const ck = new Request("https://cache.cinedor/" + encodeURIComponent(name));
  try { const hit = await caches.default.match(ck); if (hit) return await hit.json(); } catch (_) {}
  const v = await fn();
  if (v && (!Array.isArray(v.streams) || v.streams.length)) {
    try { await caches.default.put(ck, new Response(JSON.stringify(v), { headers: { "Cache-Control": "public, max-age=" + ttl } })); } catch (_) {}
  }
  return v;
}

/** All play links for one title: every server at the same time, each one cached for 10 minutes. */
async function collectStreams(env, origin, key, src, id, path, title, se, ep, also = [], part = "all") {
  const none = { streams: [], captions: [] };
  const getStreams = (s, sid, spath) => cached(`st/${s}/${sid}/${se}/${ep}`, 600, () =>
    within(s === "s3" ? 12000 : 9000, s === "s3" ? S3.streams(env, sid, se, ep) : s === "s2" ? S2.streams(env, sid, se, ep) : S1.streams(sid, spath || "", se, ep), none));
  const finders = { s1: (t) => S1.search(t), s2: (t) => S2.search(env, t), s3: (t) => S3.search(env, t) };
  src = ["s2", "s3"].includes(src) ? src : "s1";
  const known = Object.fromEntries(also.filter((a) => a.source !== src).map((a) => [a.source, a]));
  const all = await Promise.all([
    part === "rest" ? none : getStreams(src, id, path).catch(() => none),
    ...(part === "main" ? [] : Object.keys(finders)).filter((k) => k !== src).map(async (k) => {
      try {
        if (known[k]) return await getStreams(k, known[k].id, known[k].path);
        if (title.length < 2) return none;
        const m = (await within(7000, finders[k](title), [])).find((o) => norm(o.title) === norm(title));
        return m ? await getStreams(k, m.id, m.path) : none;
      } catch (_) { return none; }
    }),
  ]);
  const streams = await Promise.all(all.flatMap((x) => x.streams || []).map((s) => withPlay(env, origin, key, s)));
  const captions = await Promise.all(all.flatMap((x) => x.captions || []).map(async (c) => ({ language: c.language, label: c.label, url: await proxyUrl(env, origin, key, c.url, "") })));
  return { streams, captions, languages: [...new Set(streams.map((s) => s.audio || "Original"))] };
}
function embedUrl(origin, type, id, se, ep, key) {
  return `${origin}/embed/${type === "tv" ? `tv/${id}/${se || 1}/${ep || 1}` : `movie/${id}`}${key ? "?key=" + encodeURIComponent(key) : ""}`;
}

// ------------------------------------------------------------------ live TV

let tvCache = { at: 0, list: [] };
let tvBuiltin = null;
async function tvBuiltinLists() {
  if (tvBuiltin) return tvBuiltin;
  const bin = Uint8Array.from(atob(TV_BUILTIN_GZ), (c) => c.charCodeAt(0));
  tvBuiltin = JSON.parse(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream("gzip"))).text());
  return tvBuiltin;
}
async function tvChannels(env) {
  if (now() - tvCache.at < 30 * 60 * 1000 && tvCache.list.length) return tvCache.list;
  const urls = (env.TV_PLAYLISTS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const lists = urls.length ? await Promise.allSettled(urls.map((u) => fetch(u).then((r) => r.text())))
    : Object.values(await tvBuiltinLists()).map((value) => ({ status: "fulfilled", value }));
  const byKey = new Map();
  for (const l of lists) {
    if (l.status !== "fulfilled") continue;
    const lines = l.value.split(/\r?\n/);
    let info = null, ref = "", ua = "";
    for (const raw of lines) {
      const line = raw.trim();
      if (line.startsWith("#EXTINF")) {
        const attr = (n) => (line.match(new RegExp(n + '="([^"]*)"')) || [])[1] || "";
        info = { name: line.split(",").pop().trim(), logo: attr("tvg-logo"), group: attr("group-title"), id: attr("tvg-id").split("@")[0] };
        ref = ""; ua = "";
      } else if (line.startsWith("#EXTVLCOPT:http-referrer=")) ref = line.split("=").slice(1).join("=");
      else if (line.startsWith("#EXTVLCOPT:http-user-agent=")) ua = line.split("=").slice(1).join("=");
      else if (info && /^https?:\/\//.test(line)) {
        const key = (info.id || info.name).toLowerCase();
        const ch = byKey.get(key) || { name: info.name, logo: info.logo, group: info.group, links: [] };
        if (!ch.logo && info.logo) ch.logo = info.logo;
        ch.links.push({ url: line, referer: ref, userAgent: ua });
        byKey.set(key, ch);
        info = null;
      }
    }
  }
  tvCache = { at: now(), list: [...byKey.values()] };
  return tvCache.list;
}

// ------------------------------------------------------------------ proxy (plays links that need headers)

/**
 * Play links are signed and expire (6 h). Nobody can change the video address in a link, reuse it after it
 * expires, or keep using it once the key is turned off — so the links can't be resold as someone else's API.
 */
const LINK_TTL = 6 * 3600;
function signSecret(env) { return (env.SIGN_SECRET || env.ADMIN_PASSWORD || "cinedor") + ".links"; }
async function linkSig(env, key, target, ref, exp) { return (await hmac(signSecret(env), [key, target, ref || "", exp].join("|"))).slice(0, 32); }
let WORKER_ORIGIN = "";
async function proxyUrl(env, origin, key, target, referer, exp) {
  // Videos always go straight to the Cloudflare worker, even when the website is opened through Vercel.
  origin = (env.WORKER_URL || "").replace(/\/$/, "") || WORKER_ORIGIN || origin;
  exp = exp || Math.floor(Date.now() / 1000) + LINK_TTL;
  const sig = await linkSig(env, key, target, referer, exp);
  return `${origin}/v1/proxy?key=${encodeURIComponent(key)}&u=${encodeURIComponent(target)}${referer ? "&r=" + encodeURIComponent(referer) : ""}&exp=${exp}&sig=${sig}`;
}
/** What apps get: a signed play link only. The real video address and its headers stay on our side. */
async function withPlay(env, origin, key, s) {
  const { url, headers, ...rest } = s;
  if (s.format === "EMBED") return { ...rest, play: url };
  return { ...rest, play: await proxyUrl(env, origin, key, url, headers?.Referer || "") };
}
async function proxy(request, env, url, key) {
  const target = url.searchParams.get("u") || "";
  if (!/^https?:\/\//.test(target)) return err(400, "BAD_URL", "u= must be a video link.");
  const ref = url.searchParams.get("r") || "";
  const exp = Number(url.searchParams.get("exp") || 0);
  if (!exp || exp < Date.now() / 1000) return err(403, "LINK_EXPIRED", "This play link has expired. Ask the API for a new one.");
  if (url.searchParams.get("sig") !== (await linkSig(env, key, target, ref, exp))) return err(403, "BAD_LINK", "This play link is not valid.");
  const host = new URL(target).hostname;
  if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.|\[)/i.test(host) || host === url.hostname) return err(400, "BAD_URL", "This address can't be played.");
  const headers = { "User-Agent": UA };
  if (ref) headers.Referer = ref;
  const range = request.headers.get("Range");
  if (range) headers.Range = range;
  const r = await fetch(target, { headers, redirect: "follow" });
  const type = r.headers.get("content-type") || "";
  if (/mpegurl/i.test(type) || /\.m3u8(\?|$)/i.test(target)) {
    // Playlist: send every part through the proxy too.
    const base = new URL(r.url || target);
    const text = await r.text();
    const out = (await Promise.all(text.split(/\r?\n/).map(async (line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith("#")) {
        const m = line.match(/URI="([^"]+)"/);
        return m ? line.replace(m[0], `URI="${await proxyUrl(env, url.origin, key, new URL(m[1], base).toString(), ref, exp)}"`) : line;
      }
      return proxyUrl(env, url.origin, key, new URL(t, base).toString(), ref, exp);
    }))).join("\n");
    return new Response(out, { status: r.status, headers: { "Content-Type": "application/vnd.apple.mpegurl", ...CORS } });
  }
  const h = new Headers(r.headers);
  Object.entries(CORS).forEach(([k, v]) => h.set(k, v));
  return new Response(r.body, { status: r.status, headers: h });
}

// ------------------------------------------------------------------ server status

const PARTS = {
  s1: "Cinedor Server 1",
  s2: "Cinedor Server 2",
  s3: "Cinedor Server 3",
  tv: "Live TV list",
  db: "Keys database",
};

async function timed(fn) {
  const t0 = now();
  try {
    const r = await fn();
    return { ok: r !== false, ms: now() - t0, message: "" };
  } catch (e) {
    return { ok: false, ms: now() - t0, message: String((e && e.message) || e).slice(0, 200) };
  }
}

/** Checks every part, saves the result and opens/closes incidents. */
async function runChecks(env) {
  const results = {
    s1: await timed(async () => { mbDownUntil = 0; const r = await S1.search("avengers"); if (!r.length) throw new Error("Search gave no results"); }),
    s2: await timed(async () => { const r = await fetch(s2base(env) + "/health"); if (!r.ok) throw new Error("Answered " + r.status); }),
    s3: await timed(async () => { const r = await S3.home(env); if (!r.length) throw new Error("Home page gave no titles"); }),
    tv: await timed(async () => {
      tvCache.at = 0;
      if (!(await tvChannels(env)).length) throw new Error("No channels in the lists");
    }),
    db: await timed(async () => { await env.DB.prepare("SELECT 1").first(); }),
  };
  const d = await db(env);
  const old = Object.fromEntries(((await d.prepare("SELECT * FROM status").all()).results || []).map((r) => [r.part, r]));
  const stmts = [];
  for (const [part, r] of Object.entries(results)) {
    const prev = old[part];
    const changed = !prev || !!prev.ok !== r.ok;
    const since = changed ? now() : prev.since;
    stmts.push(d.prepare(`INSERT INTO status (part, ok, message, ms, checked_at, since) VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT(part) DO UPDATE SET ok = excluded.ok, message = excluded.message, ms = excluded.ms, checked_at = excluded.checked_at, since = excluded.since`)
      .bind(part, r.ok ? 1 : 0, r.message, r.ms, now(), since));
    if (changed && !r.ok) stmts.push(d.prepare("INSERT INTO incidents (part, message, started_at) VALUES (?, ?, ?)").bind(part, r.message, now()));
    if (changed && r.ok && prev) stmts.push(d.prepare("UPDATE incidents SET ended_at = ? WHERE part = ? AND ended_at IS NULL").bind(now(), part));
  }
  await d.batch(stmts);
  return results;
}

/** Current status (checks again when the last check is older than 3 minutes). */
async function currentStatus(env, ctx) {
  const d = await db(env);
  let rows = (await d.prepare("SELECT * FROM status").all()).results || [];
  const newest = Math.max(0, ...rows.map((r) => r.checked_at || 0));
  if (!rows.length || now() - newest > 3 * 60 * 1000) {
    if (rows.length && ctx) ctx.waitUntil(runChecks(env).catch(() => {}));
    else { await runChecks(env); rows = (await d.prepare("SELECT * FROM status").all()).results || []; }
  }
  const incidents = (await d.prepare("SELECT * FROM incidents ORDER BY started_at DESC LIMIT 20").all()).results || [];
  const parts = Object.keys(PARTS).map((k) => {
    const r = rows.find((x) => x.part === k);
    return {
      part: k, name: PARTS[k], ok: r ? !!r.ok : null, message: r?.message || "",
      ms: r?.ms ?? null, checked_at: r?.checked_at ? new Date(r.checked_at).toISOString() : null,
      since: r?.since ? new Date(r.since).toISOString() : null,
    };
  });
  const allOk = parts.every((p) => p.ok !== false);
  return {
    ok: true, all_working: allOk,
    summary: allOk ? "All systems working" : parts.filter((p) => p.ok === false).map((p) => p.name).join(", ") + " having problems",
    parts,
    incidents: incidents.map((i) => ({
      part: i.part, name: PARTS[i.part] || i.part, message: i.message,
      started_at: new Date(i.started_at).toISOString(), ended_at: i.ended_at ? new Date(i.ended_at).toISOString() : null,
    })),
  };
}

function statusPage() {
  return page("Status", `
  <div class="hero" style="padding:26px 0 2px"><h1 style="font-size:28px"><span class="g">সার্ভার স্ট্যাটাস</span></h1><p class="lead">প্রতিটা সার্ভার এখন চলছে কিনা, কত দ্রুত, আর আগের সমস্যা।</p></div>
  <div class="card" id="sum"><h2>Checking…</h2></div>
  <div class="card"><h2>Parts</h2><div id="parts" class="muted">Loading…</div></div>
  <div class="card"><h2>Recent problems</h2><div id="inc" class="muted">Loading…</div></div>
  <p class="muted">কয়েক মিনিট পর পর নিজে থেকে চেক হয়। এই পাতা প্রতি মিনিটে নিজে আপডেট হয়।</p>
  <script>
  function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
  function ago(t){if(!t)return"—";const m=Math.round((Date.now()-new Date(t))/60000);return m<1?"just now":m<60?m+" min ago":Math.round(m/60)+" h ago"}
  async function load(){try{const j=await fetch("/v1/status").then(r=>r.json());
    document.getElementById("sum").innerHTML='<h2>'+(j.all_working?'<span class="pill on">ALL WORKING</span>':'<span class="pill off">PROBLEM</span>')+' '+esc(j.summary)+'</h2>';
    document.getElementById("parts").innerHTML='<table>'+j.parts.map(p=>'<tr><td><b>'+esc(p.name)+'</b><div class="muted">'+(p.ok===false?esc(p.message):"")+'</div></td><td>'+(p.ok===null?'<span class="pill new">…</span>':p.ok?'<span class="pill on">WORKING</span>':'<span class="pill off">DOWN</span>')+'</td><td class="muted">'+(p.ms!=null?p.ms+" ms":"")+'<br>'+(p.ok===false?"since "+ago(p.since):"checked "+ago(p.checked_at))+'</td></tr>').join("")+'</table>';
    document.getElementById("inc").innerHTML=j.incidents.length?'<table>'+j.incidents.map(i=>'<tr><td><b>'+esc(i.name)+'</b><div class="muted">'+esc(i.message)+'</div></td><td class="muted">'+new Date(i.started_at).toLocaleString()+'<br>'+(i.ended_at?"fixed "+new Date(i.ended_at).toLocaleString():'<span class="bad">still happening</span>')+'</td></tr>').join("")+'</table>':"No problems recorded.";
  }catch(e){document.getElementById("sum").innerHTML="<h2>Status not available</h2>"}}
  load();setInterval(load,60000);
  </script>`, "/status");
}

// ------------------------------------------------------------------ API routes

async function api(request, env, url, ctx) {
  const path = url.pathname;
  if (path === "/v1/status") return json({ name: "Cinedor API", version: VERSION, time: new Date().toISOString(), ...(await currentStatus(env, ctx)) });
  const chk = await checkKey(env, request, url, path);
  if (chk.error) return chk.error;
  const key = chk.row.key;
  const p = url.searchParams;
  const origin = url.origin;

  if (path === "/v1/proxy") return proxy(request, env, url, key);
  if (path === "/v1/sign") {
    // A signed play link for any video or subtitle address (used by the player for links people paste).
    const u = p.get("u") || "";
    if (!/^https?:\/\//.test(u)) return err(400, "BAD_URL", "u= is required.");
    return json({ ok: true, play: await proxyUrl(env, origin, key, u, p.get("r") || "") });
  }

  if (path === "/v1/me") {
    const r = chk.row;
    return json({ ok: true, key: { name: r.name, plan: r.plan || null, days_left: r.expires_at ? Math.max(0, Math.ceil((r.expires_at - now()) / 86400000)) : null, expires_at: r.expires_at ? new Date(r.expires_at).toISOString() : null, daily_limit: r.daily_limit, used_today: r.used_day === today() ? r.used_today + 1 : 1, total: r.total + 1 } });
  }
  if (path === "/v1/home") {
    const [a, b, c] = await Promise.all([settled(S1.trending()), settled(S2.home(env)), settled(S3.home(env))]);
    return json({ ok: true, trending: a, latest: b, nest: c, all: merge(a, b, c) });
  }
  if (path === "/v1/search") {
    const q = (p.get("q") || "").trim();
    if (q.length < 2) return err(400, "BAD_QUERY", "q= needs at least 2 letters.");
    const [a, b, c] = await Promise.all([settled(S1.search(q)), settled(S2.search(env, q)), settled(S3.search(env, q))]);
    return json({ ok: true, query: q, results: merge(a, b, c) });
  }
  if (path === "/v1/detail") {
    const source = p.get("source"), id = p.get("id") || "";
    if (!id) return err(400, "BAD_ID", "id= is required (from search/home).");
    const d = source === "s3" ? await S3.detail(env, id) : source === "s2" ? await S2.detail(env, id) : await S1.detail(id, p.get("path") || "");
    delete d._raw;
    return json({ ok: true, source: ["s2", "s3"].includes(source) ? source : "s1", ...d });
  }
  if (path === "/v1/streams") {
    const id = p.get("id") || "";
    const se = Number(p.get("season") || 0), ep = Number(p.get("episode") || 0);
    if (!id) return err(400, "BAD_ID", "id= is required.");
    // Both systems together: the site's own player (EMBED, from s3) and direct video links (s1, s2).
    const part = ["main", "rest"].includes(p.get("part")) ? p.get("part") : "all";
    return json({ ok: true, ...(await collectStreams(env, origin, key, p.get("source"), id, p.get("path") || "", p.get("title") || "", se, ep, [], part)) });
  }
  if (path === "/v1/tmdb" || path === "/v1/find" || path === "/v1/imdb") {
    const raw = (p.get("imdb") || p.get("omdb") || p.get("id") || p.get("tmdb") || "").trim();
    const isImdb = /tt\d{5,}/i.test(raw);
    const id = isImdb ? raw.toLowerCase().match(/tt\d+/)[0] : raw.replace(/\D/g, "");
    if (!id) return err(400, "BAD_ID", "Give a TMDB id (id=550&type=movie) or an IMDb/OMDb id (id=tt0137523).");
    const info = isImdb ? await imdbInfo(env, id) : await tmdbInfo(env, p.get("type") === "tv" ? "tv" : "movie", id);
    if (!info) return err(404, "NOT_FOUND", isImdb ? "This IMDb id was not found." : "This TMDB id was not found. Check the id and the type (movie / tv).");
    const type = info.type;
    const se = Number(p.get("season") || (type === "tv" ? 1 : 0)), ep = Number(p.get("episode") || (type === "tv" ? 1 : 0));
    const match = await findByTitle(env, info);
    const embed = isImdb ? `${origin}/embed/imdb/${id}${type === "tv" ? `/${se}/${ep}` : ""}?key=${encodeURIComponent(key)}` : embedUrl(origin, type, id, se, ep, key);
    const out = { ok: true, tmdb: info, match, embed, iframe: `<iframe src="${embed}" width="100%" height="100%" frameborder="0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>` };
    if (!match) return json({ ...out, streams: [], captions: [], note: "Not on our servers yet." });
    if (p.get("streams") === "0") return json(out);
    // part=main → only the best server (plays at once); part=rest → the other servers (loaded after).
    const part = ["main", "rest"].includes(p.get("part")) ? p.get("part") : "all";
    return json({ ...out, ...(await collectStreams(env, origin, key, match.source, match.id, match.path || "", match.title, se, ep, match.also || [], part)) });
  }
  if (path === "/v1/tv") {
    const list = await tvChannels(env);
    const q = (p.get("q") || "").toLowerCase();
    const items = await Promise.all((q ? list.filter((c) => c.name.toLowerCase().includes(q)) : list).map(async (c) => ({
      ...c, links: await Promise.all(c.links.map(async (l) => ({ play: await proxyUrl(env, origin, key, l.url, l.referer) }))),
    })));
    return json({ ok: true, count: items.length, channels: items });
  }
  if (path === "/v1/check") {
    const target = p.get("url") || "";
    if (!/^https?:\/\//.test(target)) return err(400, "BAD_URL", "url= is required.");
    const t0 = now();
    try {
      const r = await fetch(target, { headers: { "User-Agent": UA, Range: "bytes=0-1", ...(p.get("referer") ? { Referer: p.get("referer") } : {}) } });
      return json({ ok: true, working: r.status < 400, status: r.status, type: r.headers.get("content-type"), ms: now() - t0 });
    } catch (e) {
      return json({ ok: true, working: false, status: 0, error: String(e.message || e), ms: now() - t0 });
    }
  }
  return err(404, "NOT_FOUND", "Unknown endpoint. See the documentation at /.");
}

// ------------------------------------------------------------------ owner panel

async function sessionOk(request, env) {
  if (!env.ADMIN_PASSWORD) return false;
  const c = request.headers.get("Cookie") || "";
  const m = c.match(/cdapi=([a-f0-9]+)\.(\d+)/);
  if (!m || now() > Number(m[2])) return false;
  return m[1] === (await hmac(env.ADMIN_PASSWORD, "panel." + m[2]));
}
async function panel(request, env, url) {
  // Forms may only be sent from our own pages.
  // (Our own addresses: the worker, your Vercel site and PUBLIC_URL. The panel cookie is never sent from other sites anyway.)
  if (request.method === "POST") {
    const o = request.headers.get("Origin");
    if (o && !ownHost(env, request, url, (() => { try { return new URL(o).host; } catch (_) { return ""; } })())) return err(403, "BAD_ORIGIN", "Not allowed.");
  }
  if (url.pathname === "/panel/login" && request.method === "POST") {
    const f = await request.formData();
    const ip = request.headers.get("CF-Connecting-IP") || "?";
    const d0 = env.DB ? await db(env) : null;
    const fail = d0 ? await d0.prepare("SELECT n, until FROM login_fail WHERE ip = ?").bind(ip).first().catch(() => null) : null;
    if (fail && fail.until > now()) return html(page("Login", loginForm(`অনেকবার ভুল পাসওয়ার্ড। ${Math.ceil((fail.until - now()) / 60000)} মিনিট পর আবার চেষ্টা করুন।`)), 429);
    // Compare in constant time so the password can't be guessed letter by letter.
    const same = env.ADMIN_PASSWORD && (await hmac("cmp", String(f.get("password") || ""))) === (await hmac("cmp", env.ADMIN_PASSWORD));
    if (!same) {
      if (d0) {
        const n = (fail ? fail.n : 0) + 1;
        await d0.prepare("INSERT INTO login_fail (ip, n, until) VALUES (?, ?, ?) ON CONFLICT(ip) DO UPDATE SET n = excluded.n, until = excluded.until")
          .bind(ip, n >= 5 ? 0 : n, n >= 5 ? now() + 15 * 60000 : 0).run().catch(() => {});
      }
      await new Promise((r) => setTimeout(r, 800));
      return html(page("Login", loginForm("ভুল পাসওয়ার্ড।")), 401);
    }
    if (d0) await d0.prepare("DELETE FROM login_fail WHERE ip = ?").bind(ip).run().catch(() => {});
    const exp = now() + 7 * 24 * 3600 * 1000;
    const tok = await hmac(env.ADMIN_PASSWORD, "panel." + exp);
    return new Response(null, { status: 302, headers: { Location: "/panel", "Set-Cookie": `cdapi=${tok}.${exp}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=604800` } });
  }
  if (url.pathname === "/panel/logout") {
    return new Response(null, { status: 302, headers: { Location: "/", "Set-Cookie": "cdapi=; Path=/; Max-Age=0" } });
  }
  if (!(await sessionOk(request, env))) {
    if (!env.ADMIN_PASSWORD) return html(page("Setup needed", `<div class="card"><h2>Set a panel password first</h2><p>Cloudflare → this worker → Settings → Variables and Secrets → add a <b>Secret</b> named <code>ADMIN_PASSWORD</code>.</p></div>`));
    return html(page("Login", loginForm("")));
  }
  const d = await db(env);
  if (request.method === "POST") {
    const f = await request.formData();
    const act = f.get("action");
    const key = f.get("key");
    if (act === "create") {
      const count = Math.min(50, Math.max(1, Number(f.get("count") || 1)));
      const planId = PLANS[f.get("plan")] ? f.get("plan") : "custom";
      const days = planId === "custom" ? Number(f.get("days") || 0) : PLANS[planId].days;
      const limit = Number(f.get("limit") || 0);
      const name = String(f.get("name") || "Key").slice(0, 60);
      const stmts = [];
      for (let i = 0; i < count; i++) {
        stmts.push(d.prepare("INSERT INTO keys (key, name, note, created_at, expires_at, daily_limit, active, multi, plan, domains) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)")
          .bind(randomKey(), count > 1 ? `${name} #${i + 1}` : name, String(f.get("note") || "").slice(0, 200), now(), days > 0 ? now() + days * 86400000 : null, limit, f.get("multi") === "1" ? 1 : 0,
            planId === "custom" ? (days > 0 ? days + " দিন" : "লাইফটাইম") : PLANS[planId].name, domainList(f.get("domains")).join(", ") || null));
      }
      await d.batch(stmts);
    } else if (act === "off") await d.prepare("UPDATE keys SET active = 0 WHERE key = ?").bind(key).run();
    else if (act === "on") await d.prepare("UPDATE keys SET active = 1 WHERE key = ?").bind(key).run();
    else if (act === "extend") {
      const add = Number(f.get("add") || 0);
      const row = await d.prepare("SELECT expires_at FROM keys WHERE key = ?").bind(key).first();
      if (row && add > 0) await d.prepare("UPDATE keys SET expires_at = ?, active = 1, plan = ? WHERE key = ?")
        .bind(Math.max(now(), row.expires_at || now()) + add * 86400000, String(f.get("plan") || "").slice(0, 30) || null, key).run();
      else if (row && f.get("add") === "life") await d.prepare("UPDATE keys SET expires_at = NULL, active = 1, plan = ? WHERE key = ?").bind(PLANS.life.name, key).run();
    }
    else if (act === "view_save") {
      await setSetting(env, "view", { merge: f.get("merge") === "1" });
      return new Response(null, { status: 303, headers: { Location: "/panel#view" } });
    }
    else if (act === "intro_save") {
      await setSetting(env, "intro", {
        on: f.get("on") === "1", text: String(f.get("text") || "").slice(0, 300), lang: f.get("lang") === "en-US" ? "en-US" : "bn-BD",
        rate: Math.min(1.5, Math.max(0.5, Number(f.get("rate") || 0.9))), show: f.get("show") === "1",
        audio: /^https:\/\//.test(String(f.get("audio") || "")) ? String(f.get("audio")).slice(0, 500) : "", every: f.get("every") === "session" ? "session" : "video",
      });
      return new Response(null, { status: 303, headers: { Location: "/panel#intro" } });
    }
    else if (act === "domains") await d.prepare("UPDATE keys SET domains = ? WHERE key = ?").bind(domainList(f.get("domains")).join(", ") || null, key).run();
    else if (act === "unbind") await d.prepare("UPDATE keys SET device = NULL WHERE key = ?").bind(key).run();
    else if (act === "delete") await d.batch([d.prepare("DELETE FROM keys WHERE key = ?").bind(key), d.prepare("DELETE FROM usage WHERE key = ?").bind(key)]);
    return new Response(null, { status: 303, headers: { Location: "/panel" } });
  }
  const keys = (await d.prepare("SELECT * FROM keys ORDER BY created_at DESC LIMIT 500").all()).results || [];
  const day = today();
  const totalToday = (await d.prepare("SELECT COALESCE(SUM(n),0) AS n FROM usage WHERE day = ?").bind(day).first())?.n || 0;
  const top = (await d.prepare("SELECT path, SUM(n) AS n FROM usage WHERE day = ? GROUP BY path ORDER BY n DESC LIMIT 8").bind(day).all()).results || [];
  const active = keys.filter((k) => k.active && !(k.expires_at && now() > k.expires_at)).length;
  const fmt = (ms) => (ms ? new Date(ms).toISOString().slice(0, 16).replace("T", " ") : "—");
  const rows = keys.map((k) => {
    const expired = k.expires_at && now() > k.expires_at;
    const state = !k.active ? `<span class="pill off">OFF</span>` : expired ? `<span class="pill off">EXPIRED</span>` : k.multi ? `<span class="pill on">APP KEY</span>` : k.device ? `<span class="pill on">IN USE</span>` : `<span class="pill new">NEW</span>`;
    const btn = (a, label, cls = "") => `<form method="post" style="display:inline"><input type="hidden" name="action" value="${a}"><input type="hidden" name="key" value="${esc(k.key)}"><button class="mini ${cls}" ${a === "delete" ? `onclick="return confirm('Delete this key?')"` : ""}>${label}</button></form>`;
    const left = k.expires_at ? Math.ceil((k.expires_at - now()) / 86400000) : null;
    const ext = (add, label, plan) => `<form method="post" style="display:inline"><input type="hidden" name="action" value="extend"><input type="hidden" name="key" value="${esc(k.key)}"><input type="hidden" name="add" value="${add}"><input type="hidden" name="plan" value="${plan}"><button class="mini">${label}</button></form>`;
    return `<div class="endpoint">
      <div class="head" style="justify-content:space-between"><b style="font-size:17px">${esc(k.name)}</b><span>${k.plan ? `<span class="pill new">${esc(k.plan)}</span> ` : ""}${state}</span></div>
      <div class="keyrow"><code class="keytxt">${esc(k.key)}</code><button class="copybtn" type="button" data-copy="${esc(k.key)}">📋 Copy</button></div>
      ${k.note ? `<div class="muted">${esc(k.note)}</div>` : ""}
      <div class="muted" style="margin:4px 0 8px">মেয়াদ: <b style="color:${left !== null && left <= 3 ? "var(--bad)" : "var(--g1)"}">${left === null ? "কখনো শেষ হবে না" : left > 0 ? left + " দিন বাকি (" + fmt(k.expires_at).slice(0, 10) + ")" : "শেষ হয়ে গেছে"}</b>
        · আজ ${k.used_day === day ? k.used_today : 0}${k.daily_limit ? "/" + k.daily_limit : ""} · মোট ${k.total}${k.device ? " · ডিভাইস " + esc(k.device.slice(0, 14)) : ""}</div>
      <form method="post" class="lockrow"><input type="hidden" name="action" value="domains"><input type="hidden" name="key" value="${esc(k.key)}"><input name="domains" value="${esc(k.domains || "")}" placeholder="🔒 ওয়েবসাইট লক: সব সাইটে চলে"><button class="mini">সেভ</button></form>
      <div>${ext(30, "+১ মাস", PLANS["1m"].name)}${ext(90, "+৩ মাস", PLANS["3m"].name)}${ext(365, "+১ বছর", PLANS["1y"].name)}${ext("life", "লাইফটাইম", "")}</div>
      <div style="margin-top:4px">${k.active ? btn("off", "বন্ধ করুন") : btn("on", "চালু করুন")}${k.device ? btn("unbind", "ডিভাইস মুক্ত") : ""}${btn("delete", "মুছুন", "danger")}</div>
    </div>`;
  }).join("");
  const body = `
  <div class="top"><h1>Cinedor API · Panel</h1><a class="ghost" href="/panel/logout">Log out</a></div>
  <div class="grid4">
    <div class="stat"><span>Keys</span><b>${keys.length}</b></div>
    <div class="stat"><span>Working keys</span><b>${active}</b></div>
    <div class="stat"><span>Requests today</span><b>${totalToday}</b></div>
    <div class="stat"><span>Most used</span><b class="small">${top.map((t) => esc(t.path.replace("/v1/", "")) + " " + t.n).join(" · ") || "—"}</b></div>
  </div>
  ${await (async () => {
    try {
      const st = await currentStatus(env, null);
      return `<div class="card"><h2>${st.all_working ? '<span class="pill on">ALL WORKING</span>' : '<span class="pill off">PROBLEM</span>'} ${esc(st.summary)}</h2>
      <table>${st.parts.map((p) => `<tr><td><b>${esc(p.name)}</b><div class="muted">${p.ok === false ? esc(p.message) : ""}</div></td><td>${p.ok ? '<span class="pill on">WORKING</span>' : '<span class="pill off">DOWN</span>'}</td><td class="muted">${p.ms ?? ""} ms</td></tr>`).join("")}</table>
      <p class="muted">Recent problems: ${st.incidents.slice(0, 5).map((i) => esc(i.name) + " " + fmt(Date.parse(i.started_at)) + (i.ended_at ? " (fixed)" : " (now)")).join(" · ") || "none"} · <a href="/status">Status page</a></p></div>`;
    } catch (e) { return ""; }
  })()}
  <div class="card"><div class="slabel">New key</div><h2>Key বানান</h2>
    <form method="post" class="form"><input type="hidden" name="action" value="create">
      <label class="wide">নাম<input name="name" placeholder="যেমন: Rahim — ওয়েবসাইট" required></label>
      <label>কয়টা<input name="count" type="number" min="1" max="50" value="1"></label>
      <label>প্ল্যান<select name="plan" onchange="this.form.days.parentElement.style.display=this.value==='custom'?'':'none'">
        <option value="1m">১ মাস</option><option value="3m">৩ মাস</option><option value="6m">৬ মাস</option><option value="1y">১ বছর</option><option value="life">লাইফটাইম</option><option value="trial">ট্রায়াল (৩ দিন)</option><option value="custom">নিজে দিন লিখব</option></select></label>
      <label style="display:none">কত দিন<input name="days" type="number" min="0" value="30"></label>
      <label>দিনে কত request (0 = সীমাহীন)<input name="limit" type="number" min="0" value="5000"></label>
      <label>ডিভাইস<select name="multi"><option value="0">এক ডিভাইস</option><option value="1">সব ডিভাইস (App key / ওয়েবসাইট)</option></select></label>
      <label class="wide">নোট<input name="note" placeholder="কার জন্য, ফোন নম্বর ইত্যাদি (ইচ্ছামতো)"></label>
      <label class="wide">🔒 ওয়েবসাইট লক (ইচ্ছামতো)<input name="domains" placeholder="যেমন: cinedor.vercel.app — শুধু এই সাইটে চলবে"></label>
      <button class="primary">Key বানান</button>
    </form>
    <p class="muted">এক ডিভাইস key: যে ফোনে প্রথম চলে সেটার হয়ে যায়; ফোন বদলালে "ডিভাইস মুক্ত" চাপুন। ওয়েবসাইটের iframe-এর জন্য "সব ডিভাইস" বেছে নিন। মেয়াদ শেষ হলে key নিজে থেকে বন্ধ হয়; "+১ মাস" চাপলে আবার চালু।</p>
  </div>
  <div class="card"><div class="slabel">Keys</div><h2>সব Key (${keys.length})</h2>${rows || `<p class="muted">এখনো কোনো key নেই।</p>`}</div>
  ${await (async () => {
    const it = await getSetting(env, "intro", INTRO_DEFAULT);
    const o = (v, cur, label) => `<option value="${v}"${String(cur) === String(v) ? " selected" : ""}>${label}</option>`;
    const vw = await getSetting(env, "view", VIEW_DEFAULT);
    return `<div class="card" id="view"><div class="slabel">Servers</div><h2>🔀 সার্ভার দেখানো</h2>
    <form method="post" class="form" style="grid-template-columns:1fr auto"><input type="hidden" name="action" value="view_save">
      <label>প্লেয়ারে<select name="merge">${o(1, vw.merge ? 1 : 0, "এক সার্ভার — Cinedor Server (৩টা মিলিয়ে)")}${o(0, vw.merge ? 1 : 0, "আলাদা — Server 1 / 2 / 3")}</select></label>
      <button class="primary">সেভ</button></form>
    <p class="muted">এক সার্ভারে দর্শক শুধু Quality আর ভাষা দেখবে। একই Quality কয়েক সার্ভারে থাকলে একটাই বোতাম — না চললে প্লেয়ার নিজে অন্য সার্ভারের একই Quality চালায়।</p></div>
    <div class="card" id="intro"><div class="slabel">Voice intro</div><h2>🔊 ভিডিওর আগে ঘোষণা</h2>
    <p class="muted">প্রতিটা ভিডিও চালুর আগে প্লেয়ার আপনার লেখা কথা বলে শোনাবে (আর চাইলে পর্দায় দেখাবে)। তারপর ভিডিও শুরু হবে।</p>
    <form method="post" class="form" id="introForm"><input type="hidden" name="action" value="intro_save">
      <label>অবস্থা<select name="on">${o(1, it.on ? 1 : 0, "✅ চালু")}${o(0, it.on ? 1 : 0, "⛔ বন্ধ")}</select></label>
      <label>ভাষা<select name="lang">${o("bn-BD", it.lang, "বাংলা")}${o("en-US", it.lang, "English")}</select></label>
      <label>গতি<select name="rate">${o(0.7, it.rate, "ধীরে")}${o(0.9, it.rate, "স্বাভাবিক")}${o(1.1, it.rate, "দ্রুত")}</select></label>
      <label>কখন<select name="every">${o("video", it.every, "প্রতিটা ভিডিওতে")}${o("session", it.every, "একবার (প্রতি ভিজিটে)")}</select></label>
      <label class="wide">কী বলবে<input name="text" maxlength="300" value="${esc(it.text)}" placeholder="যেমন: This video is from Cinedor"></label>
      <label>পর্দায় লেখা<select name="show">${o(1, it.show ? 1 : 0, "দেখাবে")}${o(0, it.show ? 1 : 0, "দেখাবে না")}</select></label>
      <label class="wide">নিজের রেকর্ড করা অডিও (ইচ্ছামতো)<input name="audio" value="${esc(it.audio)}" placeholder="https://…/intro.mp3 — দিলে কণ্ঠের বদলে এটা বাজবে"></label>
      <div style="display:flex;gap:8px;flex-wrap:wrap"><button class="primary">সেভ করুন</button><button class="ghost" type="button" onclick="introTest()">🔊 শুনে দেখুন</button></div>
    </form>
    <p class="muted">💡 ব্রাউজার শব্দ চালাতে একবার চাপ চায়, তাই ঘোষণা চালু থাকলে প্লেয়ারে প্রথমে বড় ▶ বোতাম আসে — চাপলেই ঘোষণা, তারপর ভিডিও। বাংলা কণ্ঠ ফোনে ভালো শোনায়; কম্পিউটারে বাংলা কণ্ঠ না থাকলে নিজের অডিও দিন।</p>
    <script>function introTest(){var f=document.getElementById("introForm");var a=f.audio.value.trim();if(a){new Audio(a).play();return}
      var u=new SpeechSynthesisUtterance(f.text.value);u.lang=f.lang.value;u.rate=Number(f.rate.value);var v=speechSynthesis.getVoices().find(function(x){return x.lang.replace("_","-").indexOf(u.lang.slice(0,2))===0});if(v)u.voice=v;speechSynthesis.cancel();speechSynthesis.speak(u)}</script>
    </div>`;
  })()}
  <div class="card"><h2>Test a video</h2><p class="muted">Open the test player with any key: search a title, see every link and play it.</p><a class="primary" href="/player">Open test player</a></div>`;
  return html(page("Panel", body, "/panel"));
}
function loginForm(msg) {
  return `<div class="card narrow"><h2>Owner login</h2>${msg ? `<p class="bad">${esc(msg)}</p>` : ""}
  <form method="post" action="/panel/login" class="form one"><label>Password<input name="password" type="password" required autofocus></label><button class="primary">Log in</button></form></div>`;
}

// ------------------------------------------------------------------ pages

const CSS = `
:root{--bg:#f3f8f5;--card:#fff;--line:#e2ebe6;--line2:#cfded6;--text:#10261d;--muted:#5d7067;--dim:#8a9a93;--g1:#0b5e45;--g2:#13875f;--gold:#b98a2e;--red:#13875f;--green:#16a34a;--amber:#d97706;--bad:#dc2626;
--grad:linear-gradient(135deg,#0d6e50,#13875f);--shadow:0 1px 2px rgba(16,38,29,.04),0 8px 24px rgba(16,38,29,.06)}
*{box-sizing:border-box}html{scroll-behavior:smooth;-webkit-text-size-adjust:100%}
body{margin:0;background:linear-gradient(180deg,#fff 0,#eef6f1 380px,#f3f8f5 100%);color:var(--text);font:16px/1.7 "Hind Siliguri","Noto Sans Bengali",Inter,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;min-height:100vh;overflow-x:hidden;-webkit-font-smoothing:antialiased}
main{max-width:1040px;margin:0 auto;padding:0 16px 90px}
a{color:var(--g2)}h1,h2,h3{letter-spacing:-.2px;color:var(--text)}
h2{font-size:23px;margin:0 0 6px;font-weight:700}h3{margin:22px 0 6px;font-size:17px}p{margin:8px 0}
/* nav */
.nav{position:sticky;top:0;z-index:50;margin:0 -16px 6px;padding:12px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;background:rgba(255,255,255,.92);backdrop-filter:blur(12px);-webkit-backdrop-filter:blur(12px);border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:11px;font:800 21px/1 Inter,"Hind Siliguri",sans-serif;text-decoration:none;white-space:nowrap;flex-shrink:0;color:var(--g1)}
.brand:after{content:"API";color:var(--gold)}
.logo{width:40px;height:40px;border-radius:50%;object-fit:cover;background:#000;box-shadow:0 0 0 3px #fff,0 0 0 4px var(--line2),0 4px 12px rgba(16,38,29,.15)}
.navlinks{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;flex-wrap:nowrap}.navlinks::-webkit-scrollbar{display:none}
.navlinks a{font-size:14px;font-weight:600;text-decoration:none;padding:7px 13px;border-radius:999px;color:var(--muted);white-space:nowrap}
.navlinks a:hover{color:var(--g1);background:#eef6f1}.navlinks a.on{background:var(--g1);color:#fff}
@media(max-width:600px){.brand{font-size:18px;gap:8px}.logo{width:34px;height:34px}.navlinks a{padding:6px 10px;font-size:13.5px}}
/* hero */
.hero{text-align:center;padding:30px 0 6px}
.herologo{display:block;margin:0 auto;width:84px;height:84px;border-radius:50%;object-fit:cover;box-shadow:0 0 0 4px #fff,0 0 0 5px var(--line2),0 12px 30px rgba(16,38,29,.18)}
.eyebrow{display:inline-flex;gap:9px;align-items:center;font-size:15px;font-weight:700;color:var(--g1);background:#fff;border:1px solid var(--line);box-shadow:var(--shadow);padding:6px 16px 6px 6px;border-radius:999px;margin:20px 0 16px}
.eyebrow .chip{background:var(--g1);color:#fff;border-radius:999px;padding:3px 14px;font-size:14px}
.eyebrow .dotg{width:10px;height:10px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 4px rgba(34,197,94,.18)}
.hero h1{font-size:44px;line-height:1.25;margin:0 0 14px;font-weight:700;color:#0d3326}
.hero h1 .g{background:linear-gradient(90deg,#13875f 0%,#0f7a55 45%,#b98a2e 100%);-webkit-background-clip:text;background-clip:text;color:transparent}
.hero .lead{color:var(--muted);font-size:18px;max-width:620px;margin:0 auto}
@media(max-width:600px){.hero h1{font-size:34px}.hero .lead{font-size:16.5px}}
.cta{display:grid;gap:12px;max-width:560px;margin:24px auto 4px}
.bigbtn{display:flex;align-items:center;gap:16px;padding:16px 22px;border-radius:22px;text-decoration:none;text-align:left;font-family:inherit}
.bigbtn .ic{font-size:26px;line-height:1;width:34px;text-align:center}.bigbtn b{display:block;font-size:21px;line-height:1.3}.bigbtn span{font-size:14.5px;opacity:.85}
.bigbtn.go{background:var(--grad);color:#fff;box-shadow:0 10px 26px rgba(19,135,95,.28)}
.bigbtn.light{background:#fff;color:var(--g1);border:1px solid var(--line);box-shadow:var(--shadow)}.bigbtn.light span{color:var(--muted);opacity:1}
.checks{display:flex;flex-wrap:wrap;justify-content:center;gap:10px 22px;margin:20px 0 4px;color:var(--muted);font-size:15.5px}
.checks span:before{content:"✓";display:inline-grid;place-items:center;width:20px;height:20px;border:2px solid var(--g2);color:var(--g2);border-radius:50%;font-size:11px;font-weight:800;margin-right:7px;vertical-align:-3px}
.btn{cursor:pointer;border:0;border-radius:999px;padding:12px 22px;font-weight:700;font-size:15px;text-decoration:none;display:inline-flex;align-items:center;gap:8px;font-family:inherit}
.btn.primary,.primary,.m,.step .n{background:var(--grad);color:#fff}
.btn.primary{box-shadow:0 8px 20px rgba(19,135,95,.25)}
.btn.ghost,.ghost{background:#fff;color:var(--g1);border:1px solid var(--line2)}
/* layout */
.card{background:var(--card);border:1px solid var(--line);border-radius:24px;padding:24px;margin:16px 0;box-shadow:var(--shadow)}
.slabel{font-size:13px;letter-spacing:1.2px;text-transform:uppercase;color:var(--gold);font-weight:700;margin-bottom:4px}
.narrow{max-width:420px;margin:60px auto}
.toc{display:flex;gap:8px;flex-wrap:wrap;justify-content:center;margin:24px 0 6px}
.toc a{font-size:14.5px;font-weight:600;text-decoration:none;padding:7px 15px;border-radius:999px;border:1px solid var(--line);background:#fff;color:var(--g1);box-shadow:var(--shadow)}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}
@media(max-width:780px){.grid3{grid-template-columns:1fr}.grid2{grid-template-columns:1fr}}
.step,.feature{padding:18px;border-radius:18px;background:#f7fbf9;border:1px solid var(--line)}
.step .n{width:38px;height:38px;border-radius:50%;display:grid;place-items:center;font-weight:800;margin-bottom:10px}
.step>b,.feature>b{display:block;font-size:17px;margin-bottom:2px}.feature .i{font-size:24px;margin-bottom:6px}
/* forms & code */
label{display:flex;flex-direction:column;gap:6px;font-size:13px;color:var(--muted);font-weight:700}
input,select,textarea{background:#fff;border:1px solid var(--line2);border-radius:14px;color:var(--text);padding:12px 14px;font-size:16px;font-family:inherit;width:100%}
input:focus,select:focus{outline:none;border-color:var(--g2);box-shadow:0 0 0 4px rgba(19,135,95,.12)}
code{font-family:ui-monospace,Menlo,monospace;font-size:13px;background:#eaf4ef;padding:2px 7px;border-radius:7px;color:var(--g1)}
.codebox{position:relative;margin:12px 0}
pre{margin:0;background:#0f2019;border:0;border-radius:16px;padding:42px 16px 16px;overflow-x:auto;font:13px/1.6 ui-monospace,Menlo,monospace;color:#d7ece2}
.cp{position:absolute;top:9px;right:9px;font-size:12px;font-weight:700;padding:5px 12px;border-radius:999px;background:#fff;color:var(--g1);border:0;cursor:pointer}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:12px 0}.tab{font-size:14px;font-weight:700;padding:7px 15px;border-radius:999px;background:#fff;border:1px solid var(--line2);color:var(--g1);cursor:pointer;font-family:inherit}.tab.on{background:var(--g1);color:#fff;border-color:var(--g1)}
.tabpane{display:none}.tabpane.on{display:block}
/* endpoints */
.endpoint{border:1px solid var(--line);border-radius:18px;padding:16px;margin:12px 0;background:#f9fcfa;scroll-margin-top:80px}
.endpoint .head{display:flex;gap:9px;align-items:center;flex-wrap:wrap}.m{font-size:12px;font-weight:800;border-radius:8px;padding:2px 9px;font-family:Inter,sans-serif}.path{font:700 15px ui-monospace,Menlo,monospace;color:var(--g1)}
.free{font-size:11px;font-weight:800;color:var(--gold);background:#fbf3e2;padding:2px 9px;border-radius:999px}
.params{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;font-size:14.5px;margin:8px 0}.params code{white-space:nowrap;align-self:start}
.try{display:flex;gap:8px;flex-wrap:wrap;margin-top:8px}.try input{flex:1;min-width:180px;padding:9px 12px;font-size:13.5px}
.tbtn{background:var(--g1);color:#fff;border:0;border-radius:999px;padding:9px 18px;font-weight:700;font-size:14px;cursor:pointer;font-family:inherit}
.out{display:none;margin-top:10px;max-height:320px;overflow:auto;font-size:12px}
/* misc */
table{width:100%;border-collapse:collapse;font-size:15px}th{text-align:left;color:var(--muted);font-size:12.5px;padding:9px 8px}td{padding:11px 8px;border-top:1px solid var(--line);vertical-align:top}
td code{word-break:break-all;white-space:normal}.scroll{overflow-x:auto}.mono{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;color:var(--g1);word-break:break-all}.copy{cursor:pointer}.copy.ok::after{content:" ✓";color:var(--green)}
.muted{color:var(--muted);font-size:14.5px}.dim{color:var(--dim)}.bad{color:var(--bad)}.good{color:var(--green)}
.pill{font-size:11.5px;font-weight:800;padding:3px 10px;border-radius:999px;white-space:nowrap;font-family:Inter,sans-serif}.pill.on{background:#dcfce7;color:#15803d}.pill.off{background:#fee2e2;color:#b91c1c}.pill.new{background:#eef2f0;color:var(--muted)}
details{border:1px solid var(--line);border-radius:16px;padding:13px 16px;margin:9px 0;background:#fff}summary{cursor:pointer;font-weight:700;color:var(--g1)}details[open] summary{margin-bottom:6px}
.banner{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:13px 18px;border-radius:18px;background:#fff;border:1px solid var(--line);box-shadow:var(--shadow);margin:22px auto 0;max-width:560px;font-weight:600}
.dot{width:10px;height:10px;border-radius:50%;display:inline-block;margin-right:8px;background:var(--dim)}.dot.ok{background:#22c55e;box-shadow:0 0 0 4px rgba(34,197,94,.18)}.dot.bad{background:var(--bad);box-shadow:0 0 0 4px rgba(220,38,38,.15)}
.mini{background:#fff;color:var(--g1);border:1px solid var(--line2);padding:6px 13px;font-size:13px;font-weight:700;margin:2px;border-radius:999px;cursor:pointer;font-family:inherit}.mini.danger{color:var(--bad)}.mini.on{background:var(--g1);color:#fff;border-color:var(--g1)}
.form{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;align-items:end}.form.one{grid-template-columns:1fr}.form .wide{grid-column:span 3}@media(max-width:760px){.form{grid-template-columns:1fr 1fr}.form .wide{grid-column:span 2}}
.primary{cursor:pointer;border:0;border-radius:999px;padding:12px 22px;font-weight:700;font-size:15px;font-family:inherit;text-decoration:none;display:inline-block}.ghost{cursor:pointer;border-radius:999px;padding:12px 22px;font-weight:700;font-size:15px;text-decoration:none;font-family:inherit;display:inline-block}
.stat{background:#f7fbf9;border:1px solid var(--line);border-radius:18px;padding:16px}.stat span{display:block;color:var(--muted);font-size:13px;font-weight:700}.stat b{font-size:28px;color:var(--g1)}.stat b.small{font-size:14px}
.results{display:grid;grid-template-columns:repeat(auto-fill,minmax(120px,1fr));gap:12px}.res{cursor:pointer}.res img{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:14px;background:#e6efea;box-shadow:var(--shadow)}.res b{display:block;font-size:14px;margin-top:6px;line-height:1.3}
.links{display:flex;flex-wrap:wrap;gap:8px}video{width:100%;border-radius:18px;background:#000;margin-top:12px}
.src{font-size:10px;font-weight:800;border-radius:5px;padding:1px 6px;margin-right:4px;font-family:Inter,sans-serif}.s1{background:#dcfce7;color:#15803d}.s2{background:#e0f2fe;color:#0369a1}.s3{background:#fbf3e2;color:#a16207}
.top{display:flex;justify-content:space-between;align-items:center;gap:10px;margin:18px 0 6px}.top h1{font-size:24px;margin:0}.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}@media(max-width:700px){.grid4{grid-template-columns:1fr 1fr}}
.keyrow{display:flex;align-items:center;gap:8px;margin:8px 0;background:#fff;border:1px dashed var(--line2);border-radius:14px;padding:6px 6px 6px 12px}
.keytxt{flex:1;min-width:0;overflow-wrap:anywhere;background:none;padding:0;font-size:14px;user-select:all;-webkit-user-select:all}
.copybtn{flex-shrink:0;background:var(--g1);color:#fff;border:0;border-radius:999px;padding:8px 14px;font:700 14px/1 inherit;font-family:inherit;cursor:pointer}.copybtn.ok{background:#16a34a}
.lockrow{display:flex;gap:6px;margin:6px 0}.lockrow input{padding:7px 12px;font-size:13.5px;border-radius:999px}
#toast{position:fixed;left:50%;bottom:24px;transform:translateX(-50%) translateY(20px);background:#0f2019;color:#fff;padding:10px 18px;border-radius:999px;font-weight:700;opacity:0;pointer-events:none;transition:.25s;z-index:99}#toast.on{opacity:1;transform:translateX(-50%) translateY(0)}
.vrow{margin:10px 0}.vrow>b{display:block;font-size:14px;color:var(--g1);margin-bottom:6px}.vrow .cnt{color:var(--gold);font-weight:700}
.chips{display:flex;flex-wrap:wrap;gap:6px}.chipb{font:600 13.5px/1 inherit;font-family:inherit;padding:8px 13px;border-radius:999px;border:1px solid var(--line2);background:#fff;color:var(--g1);cursor:pointer}.chipb.on{background:var(--g1);color:#fff;border-color:var(--g1)}
#rowE .chips{max-height:132px;overflow:auto}
footer{margin-top:44px;padding-top:20px;border-top:1px solid var(--line);color:var(--muted);font-size:14px;text-align:center}
`;

const COPY_JS = `<div id="toast"></div><script>
// Copy that works everywhere: new browsers, old phones and in-app browsers (Facebook, Messenger…).
function cdCopy(text,btn){function done(ok){var t=document.getElementById("toast");t.textContent=ok?"কপি হয়েছে ✓":"কপি হয়নি — লেখাটা চেপে ধরে কপি করুন";t.className="on";clearTimeout(t._t);t._t=setTimeout(function(){t.className=""},1800);
  if(btn&&ok){var o=btn.dataset.label||btn.textContent;btn.dataset.label=o;btn.textContent="✓ কপি হয়েছে";btn.classList.add("ok");setTimeout(function(){btn.textContent=o;btn.classList.remove("ok")},1600)}}
  function old(){try{var a=document.createElement("textarea");a.value=text;a.setAttribute("readonly","");a.style.cssText="position:fixed;top:0;left:0;opacity:0";document.body.appendChild(a);a.focus();a.select();a.setSelectionRange(0,text.length);var ok=document.execCommand("copy");a.remove();done(ok)}catch(e){done(false)}}
  if(navigator.clipboard&&window.isSecureContext)navigator.clipboard.writeText(text).then(function(){done(true)},old);else old()}
document.addEventListener("click",function(e){var c=e.target.closest("[data-copy]");if(c){cdCopy(c.dataset.copy,c);return}
var b=e.target.closest(".cp");if(b){var pre=b.parentElement.querySelector("pre");cdCopy(pre.innerText,b);return}
var t=e.target.closest(".tab");if(t){var g=t.dataset.g;document.querySelectorAll('.tab[data-g="'+g+'"]').forEach(function(x){x.classList.toggle("on",x===t)});document.querySelectorAll('.tabpane[data-g="'+g+'"]').forEach(function(x){x.classList.toggle("on",x.dataset.t===t.dataset.t)})}});
</script>`;

function nav(active) {
  const l = (href, label) => `<a href="${href}" class="${active === href ? "on" : ""}">${label}</a>`;
  return `<div class="nav"><a class="brand" href="/"><img class="logo" src="/logo.jpg" alt="Cinedor">Cinedor&nbsp;</a>
  <div class="navlinks">${l("/", "Docs")}${l("/player", "Player")}${l("/status", "Status")}${l("/panel", "Panel")}</div></div>`;
}

function page(title, body, active = "") {
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#ffffff"><title>${esc(title)} · Cinedor API</title>
<link rel="icon" href="/logo.jpg"><meta property="og:title" content="Cinedor API"><meta property="og:image" content="/logo.jpg"><meta name="description" content="Cinedor API — movies, series, live TV and streams from one key.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;700;800;900&family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body><main>${nav(active)}${body}
<footer><img src="/logo.jpg" alt="" style="width:20px;height:20px;border-radius:6px;vertical-align:middle;margin-right:7px">Cinedor API ${VERSION} · © ${new Date().getFullYear()} Cinedor · <a href="/status" style="color:var(--muted)">Status</a></footer></main>${COPY_JS}</body></html>`;
}

const codebox = (code) => `<div class="codebox"><button class="cp" type="button">Copy</button><pre>${esc(code)}</pre></div>`;

function docsPage(origin) {
  const ep = (o) => `
  <div class="endpoint" id="${o.id}">
    <div class="head"><span class="m">GET</span><span class="path">${o.path}</span>${o.free ? '<span class="free">NO KEY</span>' : ""}</div>
    <p>${o.bn}</p>
    ${o.params ? `<div class="params">${o.params.map(([k, v]) => `<code>${k}</code><span class="muted">${v}</span>`).join("")}</div>` : ""}
    <div class="try"><input value="${esc(o.example)}" data-try><button class="tbtn" type="button" onclick="tryIt(this)">▶ চালিয়ে দেখুন</button></div>
    <pre class="out"></pre>
  </div>`;

  const android = `// build.gradle:  implementation("com.squareup.okhttp3:okhttp:4.12.0")
val API = "${origin}"
val KEY = "cdk_your_key"
// এই ফোনের একটা স্থায়ী id (একবার বানিয়ে সবসময় একই রাখুন)
val device = prefs.getString("dev", null)
    ?: java.util.UUID.randomUUID().toString().also { prefs.edit().putString("dev", it).apply() }

fun call(path: String): JSONObject {
    val req = Request.Builder().url(API + path)
        .header("X-API-Key", KEY).header("X-Device-Id", device).build()
    OkHttpClient().newCall(req).execute().use { return JSONObject(it.body!!.string()) }
}

val results = call("/v1/search?q=dark").getJSONArray("results")
val r = results.getJSONObject(0)
val s = call("/v1/streams?source=\${r.getString("source")}&id=\${Uri.encode(r.getString("id"))}" +
             "&path=\${Uri.encode(r.optString("path"))}&title=\${Uri.encode(r.getString("title"))}&season=1&episode=1")
val link = s.getJSONArray("streams").getJSONObject(0)
player.setMediaItem(MediaItem.fromUri(link.getString("play")))   // ExoPlayer
player.prepare(); player.play()`;
  const web = `const API = "${origin}", KEY = "cdk_your_key";
const DEVICE = localStorage.device || (localStorage.device = crypto.randomUUID());
const call = (p) => fetch(API + p, { headers: { "X-API-Key": KEY, "X-Device-Id": DEVICE } }).then(r => r.json());

const { results } = await call("/v1/search?q=dark");
const r = results[0];
const { streams } = await call(\`/v1/streams?source=\${r.source}&id=\${encodeURIComponent(r.id)}&path=\${encodeURIComponent(r.path||"")}&title=\${encodeURIComponent(r.title)}&season=1&episode=1\`);
const s = streams[0];
if (s.format === "HLS" && Hls.isSupported()) { const h = new Hls(); h.loadSource(s.play); h.attachMedia(video); }
else { video.src = s.play; }`;
  const python = `import requests
API, KEY, DEVICE = "${origin}", "cdk_your_key", "my-pc-1"
H = {"X-API-Key": KEY, "X-Device-Id": DEVICE}
item = requests.get(API+"/v1/search", params={"q":"dark"}, headers=H).json()["results"][0]
s = requests.get(API+"/v1/streams", headers=H, params={
    "source":item["source"], "id":item["id"], "path":item.get("path",""),
    "title":item["title"], "season":1, "episode":1}).json()
for link in s["streams"]:
    print(link["quality"], link["format"], link["audio"], link["play"])`;

  const siteHtml = `<!-- ১৬:৯ মাপে, ফোন ও কম্পিউটার দুটোতেই সুন্দর দেখাবে -->
<div style="position:relative;padding-top:56.25%;border-radius:14px;overflow:hidden;background:#000">
  <iframe src="${origin}/embed/movie/550?key=cdk_your_app_key"
    style="position:absolute;inset:0;width:100%;height:100%;border:0"
    allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>
</div>`;
  const siteAuto = `<!-- একবার নিচের script বসান, তারপর যত খুশি মুভি/সিরিজ শুধু একটা লাইনে -->
<div class="cinedor" data-tmdb="550"></div>                                   <!-- TMDB মুভি -->
<div class="cinedor" data-tmdb="1399" data-type="tv" data-season="1" data-episode="1"></div>  <!-- TMDB সিরিজ -->
<div class="cinedor" data-imdb="tt0137523"></div>                             <!-- IMDb / OMDb -->

<script>
  const CINEDOR_API = "${origin}", CINEDOR_KEY = "cdk_your_app_key";
  document.querySelectorAll(".cinedor").forEach(function (d) {
    var s = d.dataset.season || 1, e = d.dataset.episode || 1, path;
    if (d.dataset.imdb) path = "/embed/imdb/" + d.dataset.imdb + (d.dataset.season ? "/" + s + "/" + e : "");
    else path = d.dataset.type === "tv" ? "/embed/tv/" + d.dataset.tmdb + "/" + s + "/" + e : "/embed/movie/" + d.dataset.tmdb;
    d.style.cssText = "position:relative;padding-top:56.25%;margin:12px 0;border-radius:14px;overflow:hidden;background:#000";
    d.innerHTML = '<iframe src="' + CINEDOR_API + path + '?key=' + CINEDOR_KEY + '" style="position:absolute;inset:0;width:100%;height:100%;border:0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
  });
</script>`;
  const siteApp = `// Android (WebView) — Cinedor Player অ্যাপের ভেতরে
val web = WebView(this)
web.settings.javaScriptEnabled = true
web.settings.domStorageEnabled = true
web.settings.mediaPlaybackRequiresUserGesture = false
web.webChromeClient = WebChromeClient()          // fullscreen-এর জন্য
web.loadUrl("${origin}/embed/movie/550?key=cdk_your_app_key")
setContentView(web)`;

  const body = `
  <section class="hero">
    <img class="herologo" src="/logo.jpg" alt="Cinedor">
    <div class="eyebrow"><span class="chip">নতুন</span><span class="dotg"></span>Cinedor API ${VERSION}</div>
    <h1>এক Key-তে সব মুভি,<br><span class="g">সিরিজ ও Live TV</span></h1>
    <p class="lead">খোঁজা, তথ্য, সিজন-পর্ব, সব quality ও ভাষা, চালানোর লিংক আর Live TV। সব একটা API থেকে। নিজের অ্যাপ, ওয়েবসাইট বা TV-তে মিনিটেই যোগ করুন।</p>
    <div class="cta">
      <a class="bigbtn go" href="#start"><span class="ic">⚡</span><div><b>শুরু করুন</b><span>Key নিয়ে ৩ ধাপে যোগ করুন</span></div></a>
      <a class="bigbtn light" href="/player"><span class="ic">▶</span><div><b>টেস্ট প্লেয়ার</b><span>নাম বা TMDB ID দিয়ে চালিয়ে দেখুন</span></div></a>
    </div>
    <div class="checks"><span>৩টা সার্ভার</span><span>1080p পর্যন্ত</span><span>24/7 Live TV</span><span>বাংলা গাইড</span></div>
    <div class="banner" id="banner"><span><span class="dot"></span>সার্ভার চেক করা হচ্ছে…</span><a class="muted" href="/status">বিস্তারিত →</a></div>
  </section>

  <div class="toc"><a href="#start">শুরু</a><a href="#key">Key</a><a href="#play">চালানো</a><a href="#embed">Player</a><a href="#setup">ওয়েবসাইটে বসান</a><a href="#endpoints">API</a><a href="#code">কোড</a><a href="#security">নিরাপত্তা</a><a href="#errors">Error</a><a href="#faq">প্রশ্ন</a></div>

  <section id="start" class="card">
    <div class="slabel">Get started</div><h2>৩টা ধাপে শুরু</h2>
    <div class="grid3">
      <div class="step"><div class="n">1</div><b>Key নিন</b><span class="muted">মালিকের কাছ থেকে একটা key। দেখতে: <code>cdk_…</code></span></div>
      <div class="step"><div class="n">2</div><b>Header পাঠান</b><span class="muted">প্রতি request-এ <code>X-API-Key</code> আর <code>X-Device-Id</code></span></div>
      <div class="step"><div class="n">3</div><b>খুঁজে চালান</b><span class="muted"><code>/v1/search</code> → <code>/v1/streams</code> → <code>play</code> লিংক প্লেয়ারে</span></div>
    </div>
  </section>

  <section id="key" class="card">
    <div class="slabel">Your key</div><h2>Key কীভাবে কাজ করে</h2>
    <div class="grid2">
      <div class="feature"><div class="i">🔐</div><b>এক key = এক ডিভাইস</b><span class="muted">প্রথম যে ডিভাইস key ব্যবহার করে সেটার হয়ে যায়। অন্য ডিভাইসে <code>KEY_IN_USE</code>। ফোন বদলালে মালিক "Free device" করে দেবেন।</span></div>
      <div class="feature"><div class="i">📱</div><b>App key</b><span class="muted">মালিক চাইলে এমন key বানাতে পারেন যা সব ফোনে একসাথে চলে (নিজের অ্যাপের জন্য)।</span></div>
      <div class="feature"><div class="i">⏳</div><b>মেয়াদ ও সীমা</b><span class="muted">শেষ তারিখ আর দৈনিক সীমা থাকতে পারে। <code>/v1/me</code> থেকে দেখুন। সীমা রাত ১২টা (UTC) পর রিসেট।</span></div>
      <div class="feature"><div class="i">🙈</div><b>গোপন রাখুন</b><span class="muted"><code>play</code> লিংকে key থাকে — কাউকে শেয়ার করবেন না।</span></div>
    </div>
    ${codebox(`X-API-Key: cdk_xxxxxxxxxxxxxxxxxxxxxxxx\nX-Device-Id: my-phone-1`)}
  </section>

  <section id="play" class="card">
    <div class="slabel">Playback</div><h2>ভিডিও চালানো</h2>
    <p>প্রতিটা লিংকের <code>format</code> দেখে প্লেয়ার বেছে নিন:</p>
    <table>
      <tr><th>format</th><th>কীভাবে চালাবেন</th></tr>
      <tr><td><code>HLS</code></td><td><code>play</code> লিংক ExoPlayer / VLC / hls.js-এ দিন।</td></tr>
      <tr><td><code>MP4</code></td><td><code>play</code> লিংক যেকোনো প্লেয়ার বা <code>&lt;video&gt;</code>-এ দিন।</td></tr>
      <tr><td><code>EMBED</code></td><td>এটা প্লেয়ারের পাতা। অ্যাপে <b>WebView</b>-এ, ওয়েবসাইটে <b>iframe</b>-এ <code>play</code> খুলুন।</td></tr>
    </table>
    <p class="muted">💡 <code>play</code> লিংক Cinedor-এর সার্ভার দিয়ে যায়, তাই আলাদা header লাগে না। নিরাপত্তার জন্য প্রতিটা লিংক সই করা থাকে আর <b>৬ ঘণ্টা</b> পর মেয়াদ শেষ হয় — পুরনো হলে API থেকে আবার নিন।</p>
    <p class="muted">💡 সিরিজে <code>season</code> ও <code>episode</code> দিন। <code>title</code> দিলে সব সার্ভারের একই মুভির লিংক একসাথে আসে — বেশি quality ও ভাষা।</p>
  </section>

  <section id="embed" class="card">
    <div class="slabel">Cinedor Player</div><h2>TMDB / IMDb ID দিয়ে iframe</h2>
    <p>শুধু TMDB ID বসালেই প্লেয়ার তৈরি। Cinedor নিজে নাম খুঁজে সবচেয়ে ভালো সার্ভারের ভিডিও চালায়। না চললে নিজে থেকে পরের সার্ভারে যায়।</p>
    <table>
      <tr><th>কী</th><th>লিংক</th></tr>
      <tr><td>Movie</td><td><code>/embed/movie/{tmdb_id}?key=…</code></td></tr>
      <tr><td>TV / Series</td><td><code>/embed/tv/{tmdb_id}/{season}/{episode}?key=…</code></td></tr>
      <tr><td>IMDb / OMDb</td><td><code>/embed/imdb/{tt_id}?key=…</code> · সিরিজ: <code>/embed/imdb/{tt_id}/{season}/{episode}?key=…</code></td></tr>
      <tr><td>খোঁজার ফলাফল</td><td><code>/embed/watch?source=…&id=…&path=…&title=…&key=…</code></td></tr>
      <tr><td>যেকোনো ভিডিও লিংক</td><td><code>/embed/url?u={m3u8 বা mp4 লিংক}</code></td></tr>
    </table>
    ${codebox(`<iframe src="${origin}/embed/movie/550?key=cdk_your_key"\n  width="100%" height="100%" frameborder="0"\n  allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>`)}
    <h3>প্রিমিয়াম প্লেয়ার — নিজের ভিডিওতেও ব্যবহার করুন</h3>
    <p class="muted">যেকোনো <code>.m3u8</code> বা <code>.mp4</code> ভিডিও Cinedor Player দিয়ে চালাতে <code>/embed/url?u=</code> ব্যবহার করুন — key লাগে না। নিচের অপশনগুলো যেকোনো embed লিংকের শেষে <code>&</code> দিয়ে যোগ করুন:</p>
    <table>
      <tr><th>অপশন</th><th>কী করে</th></tr>
      <tr><td><code>color=e50914</code></td><td>প্লেয়ারের রঙ (hex, # ছাড়া)</td></tr>
      <tr><td><code>logo=0</code></td><td>কোণের Cinedor লোগো লুকান</td></tr>
      <tr><td><code>autoplay=0</code></td><td>নিজে থেকে চালু হবে না</td></tr>
      <tr><td><code>t=90</code></td><td>৯০ সেকেন্ড থেকে শুরু</td></tr>
      <tr><td><code>title=…</code></td><td>উপরে নিজের নাম দেখান</td></tr>
      <tr><td><code>poster=https://…jpg</code></td><td>শুরুর ছবি</td></tr>
      <tr><td><code>sub=https://…srt</code> · <code>sublabel=বাংলা</code></td><td>সাবটাইটেল (SRT বা VTT)</td></tr>
    </table>
    ${codebox(`<iframe src="${origin}/embed/url?u=https%3A%2F%2Fexample.com%2Fmovie.m3u8&title=My%20Movie&color=e50914&sub=https%3A%2F%2Fexample.com%2Fbn.srt&sublabel=Bangla"
  width="100%" height="100%" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen></iframe>`)}
    <p class="muted">⭐ প্লেয়ারে যা আছে: ⚙ সেটিংস (Quality ও ভাষা, সাবটাইটেল, গতি), ভলিউম, Picture-in-Picture, Fullscreen, ±১০ সেকেন্ড (দুবার ট্যাপ), আগের জায়গা থেকে চালানো, পরের পর্ব কাউন্টডাউন, কিবোর্ড শর্টকাট (Space, ← →, ↑ ↓, F, M, C)।</p>
    <p class="muted">💡 ভেতরে Server 1/2/3 আর quality বদলানোর বোতাম আছে। সিরিজে "পরের" বোতাম আছে, আর পর্ব শেষ হলে পরের পর্ব নিজে থেকে চালু হয়।</p>
    <p class="muted">💡 ওয়েবসাইটে অনেকে দেখবে, তাই iframe-এ <b>App key</b> (সব ডিভাইসে চলে) ব্যবহার করুন। সাধারণ key শুধু প্রথম যে দেখে তার ডিভাইসে চলবে।</p>
    <a class="btn ghost" href="/player">▶ iframe বানান ও টেস্ট করুন</a>
  </section>

  <section id="setup" class="card">
    <div class="slabel">Setup guide</div><h2>যেকোনো ওয়েবসাইটে বসান</h2>
    <p>কোডিং না জানলেও ৪ ধাপে আপনার ওয়েবসাইট, ব্লগ বা অ্যাপে Cinedor Player চালু করুন।</p>
    <div class="grid2">
      <div class="step"><div class="n">1</div><b>App key নিন</b><span class="muted">মালিকের কাছ থেকে <b>"সব ডিভাইস"</b> ধরনের key নিন (মাসিক / ৩ মাস / ১ বছর)। ওয়েবসাইটে অনেকে দেখবে, তাই সাধারণ key চলবে না।</span></div>
      <div class="step"><div class="n">2</div><b>ভিডিও বাছুন</b><span class="muted"><a href="/player">Player</a> পাতায় নাম, TMDB বা IMDb ID দিয়ে চালান। ঠিক ভিডিও চললে নিচের iframe কোড <b>Copy</b> করুন।</span></div>
      <div class="step"><div class="n">3</div><b>ওয়েবসাইটে পেস্ট</b><span class="muted">নিচের যেকোনো একটা উপায়ে পেস্ট করুন: সাধারণ HTML, WordPress বা Blogger।</span></div>
      <div class="step"><div class="n">4</div><b>দেখুন</b><span class="muted">পাতা খুললেই প্লেয়ার আসবে। Server, quality, ভাষা, পর্ব — সব প্লেয়ারের ভেতরেই।</span></div>
    </div>
    <h3>কোথায় কীভাবে পেস্ট করবেন</h3>
    <div class="tabs"><span class="tab on" data-g="s" data-t="h">HTML সাইট</span><span class="tab" data-g="s" data-t="wp">WordPress</span><span class="tab" data-g="s" data-t="bl">Blogger</span><span class="tab" data-g="s" data-t="au">অনেক মুভি (অটো)</span><span class="tab" data-g="s" data-t="ap">Android অ্যাপ</span></div>
    <div class="tabpane on" data-g="s" data-t="h"><p class="muted">পাতার যেখানে প্লেয়ার চান, সেখানে বসান। <code>cdk_your_app_key</code>-এর জায়গায় নিজের key দিন।</p>${codebox(siteHtml)}</div>
    <div class="tabpane" data-g="s" data-t="wp"><ol class="muted"><li>পোস্ট বা পেজ <b>Edit</b> করুন।</li><li><b>+</b> চেপে <b>Custom HTML</b> ব্লক যোগ করুন।</li><li>নিচের কোড পেস্ট করে <b>Update / Publish</b> চাপুন।</li></ol>${codebox(siteHtml)}</div>
    <div class="tabpane" data-g="s" data-t="bl"><ol class="muted"><li>পোস্ট খুলে উপরের ✏️ থেকে <b>HTML view</b> বেছে নিন।</li><li>যেখানে প্লেয়ার চান সেখানে নিচের কোড পেস্ট করুন।</li><li><b>Publish / Update</b> চাপুন।</li></ol>${codebox(siteHtml)}</div>
    <div class="tabpane" data-g="s" data-t="au"><p class="muted">অনেক মুভির সাইট হলে: script একবার বসান, তারপর প্রতিটা মুভির জন্য শুধু এক লাইন — TMDB বা IMDb ID বদলালেই হলো।</p>${codebox(siteAuto)}</div>
    <div class="tabpane" data-g="s" data-t="ap"><p class="muted">নিজের অ্যাপে প্লেয়ার চাইলে WebView-এ embed লিংক খুলুন। নিজের প্লেয়ার (ExoPlayer) চাইলে নিচের <a href="#code">কোড উদাহরণ</a> দেখুন।</p>${codebox(siteApp)}</div>
    <details><summary>প্লেয়ার আসছে না?</summary><p class="muted">• "API key সঠিক না" — key ঠিকমতো কপি হয়েছে কিনা দেখুন। • "অন্য ডিভাইসে ব্যবহার হচ্ছে" — ওয়েবসাইটের জন্য "সব ডিভাইস" key নিন। • "মেয়াদ শেষ" — প্ল্যান বাড়ান। • "এখনো আসেনি" — এই মুভি এখনো কোনো সার্ভারে নেই।</p></details>
    <details><summary>key কি সবাই দেখতে পাবে?</summary><p class="muted">হ্যাঁ, iframe লিংকে key থাকে, তাই কেউ চাইলে দেখতে পারে। এজন্য ওয়েবসাইটের জন্য আলাদা key রাখুন আর দৈনিক সীমা দিন। কেউ অপব্যবহার করলে মালিক সাথে সাথে key বন্ধ করে নতুন দিতে পারেন।</p></details>
  </section>

  <section id="endpoints" class="card">
    <div class="slabel">Reference</div><h2>সব API</h2>
    <p class="muted">নিচে key বসিয়ে প্রতিটা এখানেই চালিয়ে দেখুন।</p>
    <div class="form" style="grid-template-columns:2fr 1fr"><label>আপনার key<input id="tk" placeholder="cdk_..."></label><label>Device id<input id="td" placeholder="auto"></label></div>
    ${ep({ id: "e-status", path: "/v1/status", free: true, example: "/v1/status", bn: "প্রতিটা সার্ভার এখন চলছে কিনা আর সাম্প্রতিক সমস্যা। অ্যাপে \"সার্ভারে সমস্যা\" দেখাতে এটা ব্যবহার করুন।" })}
    ${ep({ id: "e-me", path: "/v1/me", example: "/v1/me", bn: "আপনার key-এর নাম, মেয়াদ, দৈনিক সীমা আর আজকের ব্যবহার।" })}
    ${ep({ id: "e-home", path: "/v1/home", example: "/v1/home", bn: "ট্রেন্ডিং আর নতুন আপলোড, সব সার্ভার মিলিয়ে।" })}
    ${ep({ id: "e-search", path: "/v1/search", example: "/v1/search?q=dark", params: [["q", "যা খুঁজবেন (২+ অক্ষর)"]], bn: "সব সার্ভারে একসাথে খোঁজা। প্রতিটায় <code>source</code>, <code>id</code>, <code>path</code>, পোস্টার, সাল, ধরন।" })}
    ${ep({ id: "e-detail", path: "/v1/detail", example: "/v1/detail?source=s1&id=&path=", params: [["source", "s1 / s2 / s3"], ["id", "খোঁজার ফলাফলের id"], ["path", "দরকারে (খোঁজায় থাকে)"]], bn: "গল্প, সিজন ও পর্ব, অভিনেতা।" })}
    ${ep({ id: "e-streams", path: "/v1/streams", example: "/v1/streams?source=s1&id=&title=Dark&season=1&episode=1", params: [["source, id, path", "খোঁজা থেকে"], ["title", "দিলে অন্য সার্ভারের লিংকও আসে"], ["season, episode", "সিরিজের জন্য"]], bn: "চালানোর সব লিংক: quality, format, ভাষা, আর প্লেয়ারে দেওয়ার মতো <code>play</code> লিংক। সাবটাইটেল <code>captions</code>-এ।" })}
    ${ep({ id: "e-tmdb", path: "/v1/find", example: "/v1/find?id=tt0137523", params: [["id", "TMDB id (550) বা IMDb/OMDb id (tt0137523)"], ["type", "movie / tv (TMDB id হলে)"], ["season, episode", "tv হলে"], ["streams=0", "শুধু মিল আর iframe, লিংক ছাড়া"]], bn: "TMDB ID দিয়ে খোঁজা। নাম মিলিয়ে সব সার্ভারে খুঁজে দেয় — সাথে <code>embed</code> লিংক, তৈরি <code>iframe</code> কোড আর সব <code>play</code> লিংক।" })}
    ${ep({ id: "e-tv", path: "/v1/tv", example: "/v1/tv?q=sports", params: [["q", "নাম দিয়ে ছাঁকা (ইচ্ছামতো)"]], bn: "Live TV-এর সব চ্যানেল, ব্যাকআপ লিংক আর <code>play</code> লিংকসহ।" })}
    ${ep({ id: "e-check", path: "/v1/check", example: "/v1/check?url=https%3A%2F%2Fexample.com%2Fv.m3u8", params: [["url", "যে ভিডিও লিংক চেক করবেন"], ["referer", "দরকারে"]], bn: "একটা ভিডিও লিংক এখন চলছে কিনা।" })}
  </section>

  <section id="code" class="card">
    <div class="slabel">Examples</div><h2>কোড উদাহরণ</h2>
    <div class="tabs"><span class="tab on" data-g="c" data-t="a">Android</span><span class="tab" data-g="c" data-t="w">Website</span><span class="tab" data-g="c" data-t="p">Python</span></div>
    <div class="tabpane on" data-g="c" data-t="a">${codebox(android)}</div>
    <div class="tabpane" data-g="c" data-t="w">${codebox(web)}</div>
    <div class="tabpane" data-g="c" data-t="p">${codebox(python)}</div>
  </section>

  <section id="security" class="card">
    <div class="slabel">Security</div><h2>নিরাপত্তা</h2>
    <div class="grid2">
      <div class="feature"><div class="i">🔏</div><b>সই করা লিংক</b><span class="muted">প্রতিটা ভিডিও লিংকে ডিজিটাল সই থাকে, ৬ ঘণ্টা পর নিজে থেকে বাতিল। লিংক বদলানো বা পরে আবার ব্যবহার করা যায় না।</span></div>
      <div class="feature"><div class="i">🙈</div><b>আসল ঠিকানা গোপন</b><span class="muted">API কখনো ভিডিওর আসল ঠিকানা দেয় না — শুধু Cinedor-এর <code>play</code> লিংক। key বন্ধ হলে সব লিংক সাথে সাথে বন্ধ।</span></div>
      <div class="feature"><div class="i">🌐</div><b>ওয়েবসাইট লক</b><span class="muted">key-কে নির্দিষ্ট ওয়েবসাইটে আটকে রাখা যায়। অন্য সাইটে বসালে প্লেয়ার চলবে না — ব্রাউজার নিজেও আটকে দেয়।</span></div>
      <div class="feature"><div class="i">🛡️</div><b>সুরক্ষিত Panel</b><span class="muted">৫ বার ভুল পাসওয়ার্ডে ১৫ মিনিট লক, অন্য সাইট থেকে ফর্ম পাঠানো বন্ধ, নিরাপদ cookie, আর সব পাতায় ব্রাউজারের সুরক্ষা নিয়ম।</span></div>
    </div>
  </section>

  <section id="errors" class="card">
    <div class="slabel">Errors</div><h2>Error-এর মানে</h2>
    <table>
      <tr><th>code</th><th>কী করবেন</th></tr>
      <tr><td><code>NO_KEY</code> / <code>BAD_KEY</code></td><td>key ঠিকমতো পাঠান</td></tr>
      <tr><td><code>KEY_OFF</code> / <code>KEY_EXPIRED</code></td><td>মালিকের সাথে যোগাযোগ করুন</td></tr>
      <tr><td><code>KEY_IN_USE</code></td><td>মালিককে "Free device" করতে বলুন</td></tr>
      <tr><td><code>DOMAIN_LOCKED</code></td><td>এই key শুধু নির্দিষ্ট ওয়েবসাইটে চলে</td></tr>
      <tr><td><code>LINK_EXPIRED</code> · <code>BAD_LINK</code></td><td>play লিংক পুরনো বা বদলানো — API থেকে নতুন লিংক নিন</td></tr>
      <tr><td><code>DAILY_LIMIT</code></td><td>রাত ১২টা (UTC) পর আবার</td></tr>
      <tr><td><code>SERVER_ERROR</code></td><td><a href="/status">Status</a> দেখে একটু পরে চেষ্টা করুন</td></tr>
    </table>
  </section>

  <section id="faq" class="card">
    <div class="slabel">FAQ</div><h2>প্রশ্ন-উত্তর</h2>
    <details><summary>একটা মুভিতে একাধিক লিংক কেন?</summary><p class="muted">সব সার্ভারের quality ও ভাষা একসাথে আসে। প্রথমটা না চললে পরেরটা চালান।</p></details>
    <details><summary>সার্ভার বন্ধ কিনা কীভাবে জানবো?</summary><p class="muted"><a href="/status">Status</a> বা <code>/v1/status</code>। প্রতি কয়েক মিনিটে নিজে চেক হয়।</p></details>
    <details><summary>ফোন বদলালে?</summary><p class="muted"><code>KEY_IN_USE</code> আসবে। মালিক "Free device" করলে নতুন ফোনে চলবে।</p></details>
    <details><summary>সাবটাইটেল?</summary><p class="muted"><code>/v1/streams</code>-এর <code>captions</code>-এ।</p></details>
  </section>

  <script>
  (function(){
    var k=document.getElementById("tk"),d=document.getElementById("td");
    try{k.value=localStorage.getItem("cdapi_key")||"";d.value=localStorage.getItem("cdapi_dev")||("web-"+Math.random().toString(36).slice(2,10));}catch(e){}
    window.tryIt=function(btn){var box=btn.closest(".endpoint"),out=box.querySelector(".out"),p=box.querySelector("[data-try]").value.trim();
      try{localStorage.setItem("cdapi_key",k.value.trim());localStorage.setItem("cdapi_dev",d.value.trim());}catch(e){}
      out.style.display="block";out.textContent="Loading…";
      fetch(p,{headers:{"X-API-Key":k.value.trim(),"X-Device-Id":d.value.trim()}}).then(function(r){return r.text()}).then(function(t){try{out.textContent=JSON.stringify(JSON.parse(t),null,2).slice(0,6000)}catch(e){out.textContent=t.slice(0,3000)}}).catch(function(e){out.textContent=String(e)})};
    fetch("/v1/status").then(function(r){return r.json()}).then(function(j){document.getElementById("banner").innerHTML='<span><span class="dot '+(j.all_working?"ok":"bad")+'"></span>'+(j.all_working?"সব সার্ভার চলছে":"সমস্যা: "+j.summary)+'</span><a class="muted" href="/status">বিস্তারিত →</a>'}).catch(function(){});
  })();
  </script>`;
  return page("Docs", body, "/");
}

function playerPage() {
  return page("Cinedor Player", `
  <div class="hero" style="padding:24px 0 2px"><div class="eyebrow"><span class="chip">Player</span><span class="dotg"></span>সব কিছু এক প্লেয়ারে</div>
    <h1 style="font-size:32px">Cinedor <span class="g">Player</span></h1>
    <p class="lead">নাম, TMDB ID, IMDb / OMDb ID বা যেকোনো ভিডিও লিংক দিন। সাথে সাথে চলবে, আর iframe কোডও পাবেন।</p></div>
  <div class="card">
    <label>API key<input id="k" placeholder="cdk_..." autocomplete="off"></label>
    <div class="form" style="margin-top:12px;grid-template-columns:1fr auto">
      <label>কী চালাবেন?<input id="q" placeholder="নাম · 550 · tt0137523 · https://…m3u8" onkeydown="if(event.key==='Enter')go()" oninput="hint()"></label>
      <button class="primary" type="button" onclick="go()">▶ চালান</button></div>
    <div class="form" id="opts" style="margin-top:10px;display:none">
      <label>ধরন<select id="tt" onchange="hint()"><option value="movie">Movie</option><option value="tv">Series</option></select></label>
      <label class="tvx">Season<input id="ts" type="number" min="1" value="1"></label><label class="tvx">Episode<input id="te" type="number" min="1" value="1"></label></div>
    <p id="hint" class="muted">উদাহরণ: <code>Dark</code> · TMDB <code>550</code> · IMDb <code>tt0137523</code> · লিংক <code>https://…/video.m3u8</code></p>
  </div>
  <div class="card" id="resCard" style="display:none"><h2>ফলাফল</h2><div class="results" id="res"></div></div>
  <div class="card" id="pCard" style="display:none;padding:14px">
    <div id="pbox" style="position:relative;width:100%;aspect-ratio:16/9;border-radius:16px;overflow:hidden;background:#000"></div>
    <div id="vinfo" style="display:none">
      <h3 id="vt" style="margin:14px 0 4px"></h3>
      <div class="vrow" id="rowS"><b>Server</b><div class="chips" id="cS"></div></div>
      <div class="vrow" id="rowQ"><b>Quality <span class="cnt" id="nQ"></span></b><div class="chips" id="cQ"></div></div>
      <div class="vrow" id="rowA"><b>Dub / ভাষা <span class="cnt" id="nA"></span></b><div class="chips" id="cA"></div></div>
      <div class="vrow" id="rowC"><b>Sub <span class="cnt" id="nC"></span></b><div class="chips" id="cC"></div></div>
      <div class="vrow" id="rowE"><b>পর্ব <span class="cnt" id="nE"></span></b><div class="chips" id="cE"></div></div>
    </div>
    <div class="codebox" style="margin-top:12px"><button class="cp" type="button" onclick="event.stopPropagation();cdCopy(document.getElementById('code').textContent,this)">Copy</button><pre id="code"></pre></div>
    <p class="muted">এই iframe কোড আপনার ওয়েবসাইটে বসালেই একই প্লেয়ার চলবে। সবার জন্য হলে <b>App key</b> দিন।</p>
  </div>
  <script>
  const $=(i)=>document.getElementById(i);
  let dev="";try{dev=localStorage.getItem("cdapi_dev")||"";if(!dev){dev="web-"+Math.random().toString(36).slice(2,12);localStorage.setItem("cdapi_dev",dev)}$("k").value=localStorage.getItem("cdapi_key")||""}catch(e){dev="web-"+Math.random().toString(36).slice(2,12)}
  const kind=(v)=>/^https?:\\/\\//i.test(v)?"url":/^tt\\d{5,}$/i.test(v)?"imdb":/^\\d+$/.test(v)?"tmdb":"name";
  function hint(){const v=$("q").value.trim(),k=kind(v);$("opts").style.display=k==="tmdb"||k==="imdb"?"":"none";
    document.querySelectorAll(".tvx").forEach(e=>e.style.display=(k==="tmdb"&&$("tt").value==="tv")||k==="imdb"?"":"none");
    $("hint").textContent=!v?"":k==="url"?"ভিডিও লিংক — সরাসরি চলবে":k==="imdb"?"IMDb / OMDb ID — সিরিজ হলে Season/Episode দিন":k==="tmdb"?"TMDB ID — Movie না Series বেছে নিন":"নাম দিয়ে খোঁজা হবে"}
  function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
  function key(){const k=$("k").value.trim();try{localStorage.setItem("cdapi_key",k)}catch(e){}return k}
  function show(path,needKey){const k=key();if(needKey&&!k){$("hint").textContent="আগে API key দিন (Panel থেকে পাওয়া cdk_… key)।";$("k").focus();return}
    const u=location.origin+path+(path.includes("?")?"&":"?")+"key="+encodeURIComponent(k||"cdk_your_key");
    $("pCard").style.display="";$("vinfo").style.display="none";$("pbox").innerHTML='<iframe src="'+esc(u)+'" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen style="position:absolute;inset:0;width:100%;height:100%;border:0"></iframe>';
    $("code").textContent='<iframe src="'+u+'" width="100%" height="100%" frameborder="0" allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowfullscreen></iframe>';
    $("pCard").scrollIntoView({behavior:"smooth",block:"start"})}
  async function go(){const v=$("q").value.trim();if(!v){$("q").focus();return}const k=kind(v);$("resCard").style.display="none";
    const se=$("ts").value||1,ep=$("te").value||1;
    if(k==="url")return show("/embed/url?u="+encodeURIComponent(v),false);
    if(k==="imdb")return show("/embed/imdb/"+v.toLowerCase()+"?season="+se+"&episode="+ep,true);
    if(k==="tmdb")return show($("tt").value==="tv"?"/embed/tv/"+v+"/"+se+"/"+ep:"/embed/movie/"+v,true);
    if(!key()){$("hint").textContent="আগে API key দিন (Panel থেকে পাওয়া cdk_… key)।";return}
    $("hint").textContent="খোঁজা হচ্ছে…";
    try{const r=await fetch("/v1/search?q="+encodeURIComponent(v),{headers:{"X-API-Key":key(),"X-Device-Id":dev}});const j=await r.json();if(!j.ok)throw new Error(j.error?j.error.message:"Error");
      $("hint").textContent=j.results.length+"টা পাওয়া গেছে — যেটা চালাবেন সেটায় চাপুন";$("resCard").style.display="";
      $("res").innerHTML=j.results.map((r,i)=>'<div class="res" data-i="'+i+'"><img src="'+esc(r.poster)+'" loading="lazy" alt=""><b>'+esc(r.title)+'</b><span class="muted">'+(r.year||"")+' · '+(r.type==="series"?"সিরিজ":"মুভি")+'</span></div>').join("");
      [...document.querySelectorAll(".res")].forEach(el=>el.onclick=()=>{const r=j.results[el.dataset.i];show("/embed/watch?source="+r.source+"&id="+encodeURIComponent(r.id)+"&path="+encodeURIComponent(r.path||"")+"&title="+encodeURIComponent(r.title),true)})}
    catch(e){$("hint").textContent=e.message}}
  // Server / Quality / Dub / Sub shown here, outside the video; tapping one tells the player.
  const send=(m)=>{const f=document.querySelector("#pbox iframe");if(f)f.contentWindow.postMessage(Object.assign({cinedor:"set"},m),"*")};
  const bn=(n)=>String(n).replace(/\\d/g,d=>"০১২৩৪৫৬৭৮৯"[d]);
  function chips(id,list,lab,on,click){$(id).innerHTML=list.map((x,i)=>'<button class="chipb'+(on(x)?" on":"")+'" data-i="'+i+'">'+esc(lab(x))+'</button>').join("");[...$(id).children].forEach(b=>b.onclick=()=>click(list[b.dataset.i]))}
  addEventListener("message",(e)=>{const d=e.data||{};if(d.cinedor!=="info")return;$("vinfo").style.display="";$("vt").textContent=d.title||"";
    $("rowS").style.display=d.servers.length>1?"":"none";chips("cS",d.servers,x=>x.name+" ("+bn(x.count)+")",x=>x.on,x=>send({server:x.id}));
    const qs=d.qualities;$("nQ").textContent=(d.servers.length?"· সব সার্ভার মিলে ":"· Cinedor Server · ")+bn(qs.length)+"টা";$("rowQ").style.display=qs.length?"":"none";
    chips("cQ",qs,x=>x.label+(x.audio?" · "+x.audio:"")+(x.server?" · "+x.server.replace("Server ","S"):""),x=>x.on,x=>send({pick:x.id}));
    $("nA").textContent="· "+bn(d.audios.length)+"টা";$("rowA").style.display=d.audios.length?"":"none";chips("cA",d.audios,x=>x.name,x=>x.on,x=>send({audio:x.name}));
    const subs=[{i:-1,label:"বন্ধ",on:!d.subs.some(x=>x.on)}].concat(d.subs);$("nC").textContent="· "+bn(d.subs.length)+"টা";$("rowC").style.display=d.subs.length?"":"none";chips("cC",subs,x=>x.label,x=>x.on,x=>send({sub:x.i}));
    $("nE").textContent="· "+bn(d.episodes.length)+"টা";$("rowE").style.display=d.episodes.length?"":"none";chips("cE",d.episodes,x=>x.label,x=>x.on,x=>send({ep:x.id}))});
  hint();
  </script>`, "/player");
}

function blockedPage() {
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Cinedor Player</title>
<style>html,body{margin:0;height:100%;background:#06110d;color:#f2f7f4;font:15px/1.6 "Hind Siliguri","Noto Sans Bengali",system-ui,sans-serif;display:grid;place-items:center;text-align:center}img{width:56px;height:56px;border-radius:50%}</style></head>
<body><div><img src="/logo.jpg" alt=""><h3>Cinedor Player</h3><p>এই key শুধু নির্দিষ্ট ওয়েবসাইটে চলে।</p></div></body></html>`;
}

/**
 * The Cinedor Player (meant for an <iframe>). One player for everything:
 *   /embed/movie/:tmdb · /embed/tv/:tmdb/:s/:e · /embed/imdb/:tt[/:s/:e]
 *   /embed/watch?source=s1&id=…&path=…&title=…   (a search result)
 *   /embed/url?u=https://…m3u8                    (any video link)
 * Add ?key=cdk_… to every link.
 */
function embedPage(cfg) {
  const C = JSON.stringify(cfg).replace(/</g, "\\u003c");
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Cinedor Player</title><link rel="icon" href="/logo.jpg">
<style>
:root{--ac:#13875f;--ac2:#0d6e50}
*{box-sizing:border-box}html,body{margin:0;height:100%;background:#000;color:#f2f7f4;font:14px/1.5 "Hind Siliguri","Noto Sans Bengali",Inter,system-ui,-apple-system,Roboto,sans-serif;overflow:hidden;-webkit-tap-highlight-color:transparent}
#stage{position:fixed;inset:0;background:#000}video,iframe{position:absolute;inset:0;width:100%;height:100%;border:0;background:#000}
video::cue{background:rgba(0,0,0,.65);color:#fff;font-size:clamp(14px,3.6vw,26px);font-family:inherit}
button{font:inherit;color:#fff;background:none;border:0;cursor:pointer}
.ic{width:22px;height:22px;fill:currentColor;display:block}
#cover{position:absolute;inset:0;display:grid;place-items:center;background:radial-gradient(520px 320px at 30% 20%,color-mix(in srgb,var(--ac) 45%,transparent),transparent 70%),radial-gradient(520px 320px at 75% 85%,rgba(185,138,46,.28),transparent 70%),#06110d;background-size:cover;background-position:center;z-index:6}
#cover .box{text-align:center;padding:22px 26px;border-radius:22px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);max-width:86%}
#cover img{width:58px;height:58px;border-radius:50%;box-shadow:0 0 0 3px rgba(255,255,255,.15)}#cover b{display:block;font-size:18px;margin:10px 0 2px}#msg{color:#c9d8d0;font-size:14px}
.spin{width:30px;height:30px;margin:12px auto 0;border-radius:50%;border:3px solid rgba(255,255,255,.18);border-top-color:var(--ac);animation:r .8s linear infinite}@keyframes r{to{transform:rotate(360deg)}}
#buf{position:absolute;left:50%;top:50%;margin:-22px 0 0 -22px;width:44px;height:44px;z-index:4;display:none}body.waiting #buf{display:block}
/* top bar */
#bar{position:absolute;left:0;right:0;top:0;z-index:5;display:none;gap:6px;align-items:center;flex-wrap:wrap;padding:10px 12px 26px;background:linear-gradient(rgba(0,0,0,.7),transparent);transition:opacity .3s;opacity:0;pointer-events:none}
#bar{display:none!important}
#bar .t{font-weight:700;font-size:15px;margin-right:6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:46%;text-shadow:0 1px 3px #000}
.chip{font-size:12.5px;font-weight:700;background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:4px 12px;backdrop-filter:blur(8px);-webkit-backdrop-filter:blur(8px)}
.chip.on{background:var(--ac);border-color:transparent}.sp{flex:1}
/* bottom controls */
#ctl{position:absolute;left:0;right:0;bottom:0;z-index:5;padding:34px 12px 8px;background:linear-gradient(transparent,rgba(0,0,0,.8));display:none;transition:opacity .3s;opacity:0;pointer-events:none}
body.direct #ctl{display:block}body.direct.ui #ctl,body.direct.paused #ctl{opacity:1;pointer-events:auto}
#prog{position:relative;height:18px;display:flex;align-items:center;cursor:pointer;touch-action:none}
#prog .tr{position:absolute;left:0;right:0;height:4px;border-radius:4px;background:rgba(255,255,255,.22);transition:height .15s}#prog:hover .tr{height:6px}
#prog .bf{position:absolute;left:0;height:4px;border-radius:4px;background:rgba(255,255,255,.4)}#prog .pl{position:absolute;left:0;height:4px;border-radius:4px;background:var(--ac)}
#prog:hover .bf,#prog:hover .pl{height:6px}#prog .th{position:absolute;width:14px;height:14px;margin-left:-7px;border-radius:50%;background:#fff;box-shadow:0 0 0 3px var(--ac)}
#hov{position:absolute;bottom:20px;transform:translateX(-50%);background:rgba(0,0,0,.8);padding:2px 8px;border-radius:6px;font-size:12px;display:none;white-space:nowrap}
.row{display:flex;align-items:center;gap:2px}.row button{padding:7px;border-radius:10px}.row button:hover{background:rgba(255,255,255,.12)}
#tm{font-size:13px;color:#e2ece7;white-space:nowrap;margin-left:6px;font-variant-numeric:tabular-nums}
#vol{width:70px;accent-color:var(--ac)}@media(max-width:560px){#vol{display:none}}
#big{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);z-index:4;width:76px;height:76px;border-radius:50%;background:var(--ac);display:none;place-items:center;box-shadow:0 10px 30px rgba(0,0,0,.5)}
#big .ic{width:34px;height:34px;margin-left:4px}body.direct.paused:not(.waiting) #big{display:grid}
#wm{display:none!important}
#tip{position:absolute;top:50%;transform:translateY(-50%);z-index:6;font-weight:800;font-size:15px;background:rgba(0,0,0,.6);padding:8px 16px;border-radius:999px;display:none}
/* settings menu */
#menu{position:absolute;right:12px;bottom:64px;z-index:7;width:min(300px,calc(100% - 24px));max-height:calc(100% - 90px);overflow:auto;background:rgba(14,22,18,.94);border:1px solid rgba(255,255,255,.12);border-radius:16px;padding:6px;display:none;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px)}
#menu.on{display:block}#menu .h{display:flex;align-items:center;gap:8px;padding:8px 10px;font-weight:700;border-bottom:1px solid rgba(255,255,255,.08);margin-bottom:4px}
#menu .it{display:flex;width:100%;justify-content:space-between;align-items:center;padding:9px 12px;border-radius:10px;text-align:left;font-size:14px}#menu .it:hover{background:rgba(255,255,255,.08)}
#menu .it small{color:#a9bdb3;font-size:13px}#menu .it.sel::after{content:"✓";color:var(--ac);font-weight:800}
#gate{position:absolute;inset:0;z-index:8;display:none;place-items:center;background:linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.7));background-size:cover;background-position:center;cursor:pointer}
#gate.on{display:grid}#gate .gb{width:86px;height:86px;border-radius:50%;background:var(--ac);display:grid;place-items:center;box-shadow:0 10px 40px rgba(0,0,0,.6);margin:0 auto}#gate .gb .ic{width:40px;height:40px;margin-left:5px}
#gate .gt{margin-top:14px;font-weight:700;font-size:16px;text-shadow:0 1px 4px #000;text-align:center;padding:0 16px}
#intro{position:absolute;inset:0;z-index:9;display:none;place-items:center;background:radial-gradient(600px 360px at 50% 45%,color-mix(in srgb,var(--ac) 40%,transparent),transparent 70%),rgba(4,10,8,.92);text-align:center;padding:20px}
#intro.on{display:grid}#intro img{width:64px;height:64px;border-radius:50%;box-shadow:0 0 0 3px rgba(255,255,255,.15),0 0 40px color-mix(in srgb,var(--ac) 70%,transparent);animation:pulse 1.2s ease-in-out infinite}
#intro p{font-size:clamp(17px,4.2vw,30px);font-weight:700;margin:16px 0 8px;max-width:820px}#intro small{color:#b9cbc2}
@keyframes pulse{50%{transform:scale(1.08)}}
#unmute{position:absolute;left:14px;bottom:70px;z-index:6;display:none;background:rgba(14,22,18,.9);border:1px solid rgba(255,255,255,.18);border-radius:999px;padding:8px 16px;font-weight:700}#unmute.on{display:block}
/* cards */
.card2{position:absolute;right:16px;bottom:78px;z-index:6;background:rgba(14,22,18,.94);border:1px solid rgba(255,255,255,.14);border-radius:16px;padding:12px 14px;display:none;max-width:300px}
.card2.on{display:block}.card2 b{display:block;margin-bottom:6px}.card2 .bt{display:flex;gap:8px}.card2 button{padding:6px 14px;border-radius:999px;background:rgba(255,255,255,.12);font-weight:700;font-size:13px}.card2 button.go{background:var(--ac)}
</style></head><body class="ui paused"><div id="stage"><video id="v" playsinline></video>
<img id="wm" src="/logo.jpg" alt=""><div id="buf" class="spin"></div><div id="tip"></div>
<button id="big" aria-label="Play"><svg class="ic" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></button>
<div id="cover"><div class="box"><img src="/logo.jpg" alt=""><b id="ct">Cinedor Player</b><div id="msg">ভিডিও খোঁজা হচ্ছে…</div><div class="spin" id="spin"></div></div></div>
<div id="bar"><span class="t" id="bt">Cinedor</span><span id="srv"></span><span class="sp"></span><span id="epn"></span></div>
<div id="ctl"><div id="prog"><div class="tr"></div><div class="bf" id="pbf"></div><div class="pl" id="ppl"></div><div class="th" id="pth"></div><div id="hov"></div></div>
<div class="row">
<button id="pp" aria-label="Play / Pause"><svg class="ic" viewBox="0 0 24 24"><path id="ppi" d="M8 5v14l11-7z"/></svg></button>
<button id="rw" aria-label="Back 10 seconds"><svg class="ic" viewBox="0 0 24 24"><path d="M12 5V1L7 6l5 5V7a6 6 0 1 1-6 6H4a8 8 0 1 0 8-8z"/><text x="12" y="16" font-size="6.5" text-anchor="middle" font-family="Arial" font-weight="700">10</text></svg></button>
<button id="fw" aria-label="Forward 10 seconds"><svg class="ic" viewBox="0 0 24 24"><path d="M12 5V1l5 5-5 5V7a6 6 0 1 0 6 6h2a8 8 0 1 1-8-8z"/><text x="12" y="16" font-size="6.5" text-anchor="middle" font-family="Arial" font-weight="700">10</text></svg></button>
<button id="mu" aria-label="Mute"><svg class="ic" viewBox="0 0 24 24"><path id="mui" d="M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z"/></svg></button><input id="vol" type="range" min="0" max="1" step="0.05" value="1" aria-label="Volume">
<span id="tm">0:00 / 0:00</span><span class="sp"></span>
<button id="nxb" aria-label="Next episode" style="display:none"><svg class="ic" viewBox="0 0 24 24"><path d="M6 18l8.5-6L6 6v12zm10-12v12h2V6h-2z"/></svg></button>
<button id="cc" aria-label="Subtitles" style="display:none"><svg class="ic" viewBox="0 0 24 24"><path d="M19 4H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2zm-8 7H9.5v-.5h-2v3h2V13H11v1a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1zm7 0h-1.5v-.5h-2v3h2V13H18v1a1 1 0 0 1-1 1h-3a1 1 0 0 1-1-1v-4a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1z"/></svg></button>
<button id="st" aria-label="Settings"><svg class="ic" viewBox="0 0 24 24"><path d="M19.4 13a7.5 7.5 0 0 0 0-2l2.1-1.6-2-3.5-2.5 1a7.4 7.4 0 0 0-1.7-1L15 3h-4l-.4 2.6a7.4 7.4 0 0 0-1.7 1l-2.5-1-2 3.5L6.6 11a7.5 7.5 0 0 0 0 2l-2.1 1.6 2 3.5 2.5-1a7.4 7.4 0 0 0 1.7 1L11 21h4l.4-2.6a7.4 7.4 0 0 0 1.7-1l2.5 1 2-3.5L19.4 13zM13 15.5A3.5 3.5 0 1 1 13 8.5a3.5 3.5 0 0 1 0 7z" transform="translate(-1 0)"/></svg></button>
<button id="pip" aria-label="Picture in picture"><svg class="ic" viewBox="0 0 24 24"><path d="M19 11h-8v6h8v-6zm4 8V5a2 2 0 0 0-2-2H3a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h18a2 2 0 0 0 2-2zm-2 0H3V5h18v14z"/></svg></button>
<button id="fs" aria-label="Fullscreen"><svg class="ic" viewBox="0 0 24 24"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg></button>
</div></div>
<div id="menu"></div><button id="unmute">🔇 শব্দ চালু করুন</button>
<div id="gate"><div><div class="gb"><svg class="ic" viewBox="0 0 24 24"><path d="M8 5v14l11-7z"/></svg></div><div class="gt" id="gateT">চালাতে চাপুন</div></div></div>
<div id="intro"><div><img src="/logo.jpg" alt=""><p id="introT"></p><small>🔊 Cinedor</small></div></div>
<div class="card2" id="resume"><b id="rsT">আগের জায়গা থেকে চালাবেন?</b><div class="bt"><button class="go" id="rsY">চালান</button><button id="rsN">শুরু থেকে</button></div></div>
<div class="card2" id="upnext"><b id="unT">পরের পর্ব</b><div class="bt"><button class="go" id="unY">এখনই চালান</button><button id="unN">বাতিল</button></div></div>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js"></script>
<script>
const C=${C},$=(i)=>document.getElementById(i),qs=new URLSearchParams(location.search),V=$("v"),B=document.body;
// options for anyone using the player: color, logo, autoplay, start time, poster, title, subtitle
const OPT={color:(qs.get("color")||"").replace(/[^0-9a-f]/gi,"").slice(0,6),logo:qs.get("logo")!=="0"||C.mode!=="url",autoplay:qs.get("autoplay")!=="0",start:Number(qs.get("t")||0),poster:qs.get("poster")||"",title:qs.get("title")||"",sub:qs.get("sub")||"",sublabel:qs.get("sublabel")||"Subtitle"};
if(/^[0-9a-f]{6}$/i.test(OPT.color))document.documentElement.style.setProperty("--ac","#"+OPT.color);if(!OPT.logo)B.classList.add("nologo");if(OPT.poster)V.poster=OPT.poster;
let key=qs.get("key")||"",dev="";try{key=key||localStorage.getItem("cdapi_key")||"";dev=localStorage.getItem("cdapi_dev")||"";if(!dev){dev="web-"+Math.random().toString(36).slice(2,12);localStorage.setItem("cdapi_dev",dev)}}catch(e){dev="web-"+Math.random().toString(36).slice(2,12)}
const say=(t,stop)=>{$("cover").style.display="";$("msg").textContent=t;$("spin").style.display=stop?"none":""};
const ERR={DOMAIN_LOCKED:"এই key শুধু নির্দিষ্ট ওয়েবসাইটে চলে।",NO_KEY:"এই প্লেয়ারে API key লাগবে (?key=cdk_…)।",BAD_KEY:"এই API key সঠিক না। Panel থেকে পাওয়া key দিন।",KEY_OFF:"এই key বন্ধ করা আছে।",KEY_EXPIRED:"এই key-এর মেয়াদ শেষ। নতুন প্ল্যান নিন।",KEY_IN_USE:"এই key অন্য ডিভাইসে ব্যবহার হচ্ছে। ওয়েবসাইটের জন্য App key দিন।",DAILY_LIMIT:"আজকের সীমা শেষ। কাল আবার চলবে।",NOT_FOUND:"এই ID খুঁজে পাওয়া যায়নি।",TMDB_NOT_FOUND:"এই TMDB ID খুঁজে পাওয়া যায়নি।"};
async function call(p){const r=await fetch(p,{headers:{"X-API-Key":key,"X-Device-Id":dev}});const j=await r.json().catch(()=>({}));if(!j.ok)throw new Error((j.error&&(ERR[j.error.code]||j.error.message))||"সমস্যা হয়েছে, আবার চেষ্টা করুন।");return j}
const rank=(s)=>(s.format==="EMBED"?0:1000)+(parseInt(s.quality)||500)+(s.format==="HLS"?5:0);
const NAME={s1:"Server 1",s2:"Server 2",s3:"Server 3",link:"Video"};
// One server mode: the same quality + language from any server is one choice; the others are its backups.
const MERGE=C.merge!==false&&C.mode!=="url";
const vkey=(x)=>(x.format==="EMBED"?"Player":x.quality)+"|"+(x.audio||"");
function variants(){const m=new Map();order().forEach(k=>groups[k].forEach(x=>{const v=vkey(x);if(!m.has(v))m.set(v,[]);m.get(v).push(x)}));
  return [...m.entries()].map(([v,l])=>({v,list:l,label:l[0].format==="EMBED"?"Player":l[0].quality,audio:l[0].audio||""})).sort((a,b)=>rank(b.list[0])-rank(a.list[0]))}
function pickVariant(v,keep){const vr=variants().find(x=>x.v===v);if(!vr)return;const s=vr.list.find(x=>!tried.has(x))||vr.list[0];pick(s,keep)}
let hls=null,groups={},cur="",cur_s=null,tried=new Set(),caps=[],capOn=-1,nextFn=null,resumeKey="";
function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
const fmt=(t)=>{t=Math.max(0,Math.floor(t||0));const h=Math.floor(t/3600),m=Math.floor(t%3600/60),x=String(t%60).padStart(2,"0");return h?h+":"+String(m).padStart(2,"0")+":"+x:m+":"+x};
// ---------- playback
// ---------- voice intro (set in the owner panel): tap ▶ → the owner's words → the video
const IN=C.intro||{};let introPending=!!(IN.on&&(IN.text||IN.audio));try{if(IN.every==="session"&&sessionStorage.getItem("cdIntro"))introPending=false}catch(e){}
let gateS=null;
function speak(){return new Promise((done)=>{let fin=false;const t0=Date.now();const end=()=>{if(fin)return;fin=true;setTimeout(done,Math.max(0,2500-(Date.now()-t0)))};setTimeout(end,Math.min(20000,3000+(IN.text||"").length*140));
  if(IN.audio){const a=new Audio(IN.audio);a.onended=end;a.onerror=end;a.play().catch(end);return}
  try{if(!("speechSynthesis" in window)){setTimeout(end,2500);return}const u=new SpeechSynthesisUtterance(IN.text);u.lang=IN.lang||"bn-BD";u.rate=Number(IN.rate)||0.9;
    const pickV=()=>speechSynthesis.getVoices().find(v=>v.lang.replace("_","-").toLowerCase().indexOf(u.lang.slice(0,2).toLowerCase())===0);const v=pickV();if(v)u.voice=v;
    u.onend=end;u.onerror=end;speechSynthesis.cancel();speechSynthesis.speak(u)}catch(e){setTimeout(end,2500)}})}
async function runIntro(){if(!introPending)return;introPending=false;$("gate").classList.remove("on");try{sessionStorage.setItem("cdIntro","1")}catch(e){}
  if(IN.show!==false){$("introT").textContent=IN.text||"";$("intro").classList.add("on")}
  // Start loading the video during the tap (so the browser allows sound later), keep it paused under the intro.
  const s=gateS;gateS=null;const direct=s&&s.format!=="EMBED";
  if(direct){const auto=OPT.autoplay;OPT.autoplay=false;play(s);OPT.autoplay=auto;V.muted=false;const pr=V.play();if(pr&&pr.then)pr.then(()=>V.pause()).catch(()=>{})}
  await speak();$("intro").classList.remove("on");
  if(direct){V.pause();try{V.currentTime=0}catch(e){}V.muted=false;V.play().catch(()=>{V.muted=true;V.play().then(()=>$("unmute").classList.add("on")).catch(()=>{})})}
  else if(s)play(s)}
$("gate").onclick=(e)=>{e.stopPropagation();runIntro()};
function play(s,keepTime){if(introPending){gateS=s;$("cover").style.display="none";$("gateT").textContent=$("bt").textContent||"চালাতে চাপুন";
    if(V.poster)$("gate").style.backgroundImage="linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.7)),url("+V.poster+")";$("gate").classList.add("on");B.classList.add("ready");return}
  const at=keepTime?V.currentTime:0;if(hls){hls.destroy();hls=null}const old=$("emb");if(old)old.remove();$("cover").style.display="none";closeMenu();
  B.classList.toggle("direct",s.format!=="EMBED");
  if(s.format==="EMBED"){V.pause();V.removeAttribute("src");V.style.display="none";const f=document.createElement("iframe");f.id="emb";f.src=s.play;f.allowFullscreen=true;f.setAttribute("allow","autoplay; fullscreen; encrypted-media; picture-in-picture");V.after(f);return}
  V.style.display="";const isH=s.format==="HLS"||/\\.m3u8(\\?|$)/i.test(s.play);
  if(isH&&window.Hls&&Hls.isSupported()){hls=new Hls({maxBufferLength:20,startFragPrefetch:true,capLevelToPlayerSize:true,abrEwmaDefaultEstimate:3e6,enableWorker:true});hls.loadSource(s.play);hls.attachMedia(V);hls.on(Hls.Events.ERROR,(e,d)=>{if(d.fatal)next()})}else V.src=s.play;
  V.onerror=()=>next();V.addEventListener("loadedmetadata",function once(){V.removeEventListener("loadedmetadata",once);if(at>1)V.currentTime=at;else askResume();applyCap()});
  if(OPT.autoplay)V.play().catch(()=>{V.muted=true;V.play().then(()=>$("unmute").classList.add("on")).catch(()=>B.classList.add("paused"))})}
function next(){tried.add(cur_s);const all=Object.values(groups).flat();const n=(cur_s&&all.find(x=>!tried.has(x)&&vkey(x)===vkey(cur_s)))||all.find(x=>!tried.has(x));if(n){tip("পরের লিংক চেষ্টা হচ্ছে…");pick(n)}else say("এই ভিডিও এখন চলছে না। অন্য সার্ভার বা একটু পরে চেষ্টা করুন।",true)}
function pick(s,keep){cur_s=s;cur=s.source||"link";play(s,keep);info()}
// ---------- talk to the page around the player (Player page shows Server / Quality / Dub / Sub outside the video)
let EPS=[],epGo=null,epCur="";
function info(){try{if(parent===window)return;const cs=groups[cur]||[];
  parent.postMessage({cinedor:"info",title:$("bt").textContent,
    servers:MERGE?[]:order().map(k=>({id:k,name:NAME[k]||k,on:k===cur,count:groups[k].length})),
    qualities:MERGE?variants().map(x=>({id:"v|"+x.v,label:x.label,audio:x.audio,server:"",backups:x.list.length-1,on:!!cur_s&&vkey(cur_s)===x.v}))
      :order().flatMap(k=>groups[k].map((x,i)=>({id:k+"|"+i,label:x.format==="EMBED"?"Player":x.quality,audio:x.audio||"",server:NAME[k]||k,on:x===cur_s}))),
    audios:[...new Set(Object.values(groups).flat().map(x=>x.audio).filter(Boolean))].map(a=>({name:a,on:!!cur_s&&cur_s.audio===a})),
    subs:caps.map((c,i)=>({i,label:c.label||c.language||("Subtitle "+(i+1)),on:i===capOn})),
    episodes:EPS.map(([a,b])=>({id:a+"-"+b,label:"S"+a+" E"+b,on:epCur===a+"-"+b}))},"*")}catch(e){}}
addEventListener("message",(e)=>{const d=e.data||{};if(d.cinedor!=="set")return;
  if(d.server&&groups[d.server])pick(groups[d.server][0]);
  if(d.quality!=null&&groups[cur]&&groups[cur][d.quality])pick(groups[cur][d.quality],true);
  if(d.pick){const ps=String(d.pick);if(ps.startsWith("v|"))pickVariant(ps.slice(2),true);else{const [g,i]=ps.split("|");if(groups[g]&&groups[g][i])pick(groups[g][i],g===cur)}}
  if(d.audio){const all=Object.values(groups).flat().filter(x=>x.audio===d.audio).sort((a,b)=>(a.source===cur?-1:1)-(b.source===cur?-1:1)||rank(b)-rank(a));if(all[0])pick(all[0],true)}
  if(d.sub!=null){capOn=Number(d.sub);applyCap();info()}
  if(d.ep&&epGo){const [a,b]=String(d.ep).split("-").map(Number);epGo(a,b)}});
function sortG(){Object.values(groups).forEach(l=>l.sort((a,b)=>rank(b)-rank(a)))}
const order=()=>Object.keys(groups).sort((a,b)=>rank(groups[b][0])-rank(groups[a][0]));
// First list plays at once; more servers are added when they arrive (more=true).
function load(streams,captions,more){
  streams=(streams||[]).filter(s=>s.play);
  if(!more){tried=new Set();groups={};setCaps([])}
  streams.forEach(s=>{const g=s.source||"link";if(!(groups[g]||[]).some(x=>x.play===s.play))(groups[g]=groups[g]||[]).push(s)});sortG();
  if(captions&&captions.length)setCaps(caps.concat(captions));
  if(!Object.keys(groups).length){if(more!=="wait")say("এই ভিডিও এখনো Cinedor-এ আসেনি।",true);return false}
  B.classList.add("ready");
  if(!cur_s||(!more)){pick(groups[order()[0]][0]);poke()}
  info();return true}
function title(t){$("ct").textContent=t;$("bt").textContent=t;document.title=t+" · Cinedor"}
// ---------- subtitles (SRT or VTT, through the proxy so any site's file works)
function setCaps(list){const seen=new Set();caps=list.filter(c=>c.url&&!seen.has(c.url)&&seen.add(c.url));capOn=-1;$("cc").style.display=caps.length?"":"none";
  [...V.querySelectorAll("track")].forEach(t=>t.remove());}
async function applyCap(){[...V.querySelectorAll("track")].forEach(t=>t.remove());if(capOn<0||!caps[capOn])return;
  try{const c=caps[capOn];let u=c.url;
    if(c.raw&&key){try{u=(await call("/v1/sign?u="+encodeURIComponent(c.url))).play}catch(e){}}
    let t=await (await fetch(u)).text();if(!/^WEBVTT/.test(t.trim()))t="WEBVTT\\n\\n"+t.replace(/\\r/g,"").replace(/(\\d\\d:\\d\\d:\\d\\d),(\\d\\d\\d)/g,"$1.$2");
    const tr=document.createElement("track");tr.kind="subtitles";tr.label=c.label||c.language||"Subtitle";tr.srclang="xx";tr.default=true;tr.src=URL.createObjectURL(new Blob([t],{type:"text/vtt"}));V.appendChild(tr);
    const lift=()=>{tr.track.mode="showing";[...(tr.track.cues||[])].forEach(c=>{c.snapToLines=false;c.line=80})};
    tr.addEventListener("load",lift);setTimeout(()=>{if(tr.track)lift()},400)}catch(e){tip("সাবটাইটেল আনা যায়নি")}}
// ---------- settings menu
function closeMenu(){$("menu").classList.remove("on")}
function menu(view){const m=$("menu");const S=groups[cur]||[];let h="";
  if(!view){h='<div class="h">⚙ সেটিংস</div>'+
    (!MERGE&&order().length>1?'<button class="it" data-v="sv">Server <small>'+esc(NAME[cur]||cur)+'</small></button>':"")+
    (EPS.length?'<button class="it" data-v="ep">পর্ব <small>'+esc(epCur.replace(/(\d+)-(\d+)/,"S$1 E$2"))+'</small></button>':"")+
    '<button class="it" data-v="q">Quality ও ভাষা <small>'+esc(cur_s?(cur_s.format==="EMBED"?"Player":cur_s.quality+(cur_s.audio?" · "+cur_s.audio:"")):"")+'</small></button>'+
    (caps.length?'<button class="it" data-v="c">সাবটাইটেল <small>'+esc(capOn<0?"বন্ধ":(caps[capOn].label||caps[capOn].language))+'</small></button>':"")+
    '<button class="it" data-v="s">গতি <small>'+V.playbackRate+'x</small></button>'}
  else if(view==="q"&&MERGE){h='<div class="h"><button data-v="">‹</button>Quality ও ভাষা</div>'+variants().map(x=>'<button class="it'+(cur_s&&vkey(cur_s)===x.v?" sel":"")+'" data-vv="'+esc(x.v)+'">'+esc(x.label)+(x.audio?" · "+esc(x.audio):"")+'</button>').join("")}
  else if(view==="q"){h='<div class="h"><button data-v="">‹</button>Quality ও ভাষা (সব সার্ভার)</div>'+order().map(k=>groups[k].map((x,i)=>'<button class="it'+(x===cur_s?" sel":"")+'" data-p="'+k+"|"+i+'">'+esc(x.format==="EMBED"?"Player":x.quality)+(x.audio?" · "+esc(x.audio):"")+' <small>'+esc(NAME[k]||k)+'</small></button>').join("")).join("")}
  else if(view==="c"){h='<div class="h"><button data-v="">‹</button>সাবটাইটেল</div><button class="it'+(capOn<0?" sel":"")+'" data-c="-1">বন্ধ</button>'+caps.map((c,i)=>'<button class="it'+(i===capOn?" sel":"")+'" data-c="'+i+'">'+esc(c.label||c.language||("Subtitle "+(i+1)))+'</button>').join("")}
  else if(view==="sv"){h='<div class="h"><button data-v="">‹</button>Server</div>'+order().map(k=>'<button class="it'+(k===cur?" sel":"")+'" data-sv="'+k+'">'+esc(NAME[k]||k)+' <small>'+groups[k].length+'টা লিংক</small></button>').join("")}
  else if(view==="ep"){h='<div class="h"><button data-v="">‹</button>পর্ব</div>'+EPS.map(([a,b])=>'<button class="it'+(epCur===a+"-"+b?" sel":"")+'" data-ep="'+a+"-"+b+'">S'+a+' E'+b+'</button>').join("")}
  else if(view==="s"){h='<div class="h"><button data-v="">‹</button>গতি</div>'+[0.5,0.75,1,1.25,1.5,2].map(r=>'<button class="it'+(V.playbackRate===r?" sel":"")+'" data-r="'+r+'">'+r+'x</button>').join("")}
  m.innerHTML=h;m.classList.add("on");
  m.querySelectorAll("[data-v]").forEach(b=>b.onclick=(e)=>{e.stopPropagation();menu(b.dataset.v)});
  m.querySelectorAll("[data-q]").forEach(b=>b.onclick=()=>pick(S[b.dataset.q],true));
  m.querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>{capOn=Number(b.dataset.c);applyCap();closeMenu();info();tip(capOn<0?"সাবটাইটেল বন্ধ":"সাবটাইটেল চালু")});
  m.querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>{V.playbackRate=Number(b.dataset.r);closeMenu();tip(V.playbackRate+"x")});
  m.querySelectorAll("[data-vv]").forEach(b=>b.onclick=()=>{pickVariant(b.dataset.vv,true);closeMenu()});
  m.querySelectorAll("[data-p]").forEach(b=>b.onclick=()=>{const [g,i]=b.dataset.p.split("|");pick(groups[g][i],g===cur);closeMenu()});
  m.querySelectorAll("[data-sv]").forEach(b=>b.onclick=()=>{pick(groups[b.dataset.sv][0]);closeMenu()});
  m.querySelectorAll("[data-ep]").forEach(b=>b.onclick=()=>{const [a,c]=b.dataset.ep.split("-").map(Number);closeMenu();epGo&&epGo(a,c)})}
$("st").onclick=(e)=>{e.stopPropagation();$("menu").classList.contains("on")?closeMenu():menu()};
$("cc").onclick=(e)=>{e.stopPropagation();menu("c")};
// ---------- controls
let hide;const poke=()=>{B.classList.add("ui");clearTimeout(hide);hide=setTimeout(()=>{if(!$("menu").classList.contains("on"))B.classList.remove("ui")},3200)};
["mousemove","touchstart","keydown"].forEach(e=>addEventListener(e,poke,{passive:true}));
const tog=()=>{if(V.paused)V.play().catch(()=>{});else V.pause()};
const tip=(t,side)=>{const e=$("tip");e.textContent=t;e.style.left=side==="l"?"10%":side==="r"?"":"50%";e.style.right=side==="r"?"10%":"";e.style.transform=side?"translateY(-50%)":"translate(-50%,-50%)";e.style.display="block";clearTimeout(e._t);e._t=setTimeout(()=>e.style.display="none",700)};
const skip=(d)=>{V.currentTime=Math.max(0,Math.min((V.duration||1e9)-0.5,V.currentTime+d));tip((d>0?"+":"")+d+" সেকেন্ড",d<0?"l":"r");poke()};
const sync=()=>{B.classList.toggle("paused",V.paused);$("ppi").setAttribute("d",V.paused?"M8 5v14l11-7z":"M6 19h4V5H6v14zm8-14v14h4V5h-4z")};
["play","pause","loadedmetadata"].forEach(e=>V.addEventListener(e,sync));
["loadedmetadata","durationchange"].forEach(e=>V.addEventListener(e,()=>{$("tm").textContent=fmt(V.currentTime)+" / "+fmt(V.duration)}));
V.addEventListener("waiting",()=>B.classList.add("waiting"));["playing","canplay","pause"].forEach(e=>V.addEventListener(e,()=>B.classList.remove("waiting")));
const pct=(x)=>(x*100).toFixed(2)+"%";
V.addEventListener("timeupdate",()=>{const d=V.duration||0;$("tm").textContent=fmt(V.currentTime)+" / "+fmt(d);if(!drag&&d){$("ppl").style.width=pct(V.currentTime/d);$("pth").style.left=pct(V.currentTime/d)}
  try{if(V.buffered.length&&d)$("pbf").style.width=pct(V.buffered.end(V.buffered.length-1)/d)}catch(e){}
  saveResume();upNext()});
let drag=false;const pr=$("prog");const posAt=(e)=>{const r=pr.getBoundingClientRect();return Math.min(1,Math.max(0,((e.touches?e.touches[0].clientX:e.clientX)-r.left)/r.width))};
const showAt=(x)=>{$("ppl").style.width=pct(x);$("pth").style.left=pct(x);$("hov").style.display="block";$("hov").style.left=pct(x);$("hov").textContent=fmt(x*(V.duration||0))};
pr.addEventListener("pointerdown",(e)=>{drag=true;pr.setPointerCapture(e.pointerId);showAt(posAt(e))});
pr.addEventListener("pointermove",(e)=>{const x=posAt(e);if(drag)showAt(x);else{$("hov").style.display="block";$("hov").style.left=pct(x);$("hov").textContent=fmt(x*(V.duration||0))}});
pr.addEventListener("pointerup",(e)=>{if(drag&&V.duration)V.currentTime=posAt(e)*V.duration;drag=false;$("hov").style.display="none"});
pr.addEventListener("pointerleave",()=>{if(!drag)$("hov").style.display="none"});
$("pp").onclick=tog;$("big").onclick=tog;$("rw").onclick=()=>skip(-10);$("fw").onclick=()=>skip(10);
const volIcon=()=>$("mui").setAttribute("d",V.muted||V.volume===0?"M16.5 12A4.5 4.5 0 0 0 14 8v2.2l2.5 2.5V12zM19 12a7 7 0 0 1-.6 2.8l1.5 1.5A9 9 0 0 0 21 12a9 9 0 0 0-7-8.8v2.1A7 7 0 0 1 19 12zM4.3 3L3 4.3 7.7 9H3v6h4l5 5v-6.7l4.3 4.3a7 7 0 0 1-2.3 1.2v2.1a9 9 0 0 0 3.7-1.8L19.7 21 21 19.7 4.3 3zM12 4L9.9 6.1 12 8.2V4z":"M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z");
$("mu").onclick=()=>{V.muted=!V.muted;volIcon();$("unmute").classList.remove("on")};$("unmute").onclick=(e)=>{e.stopPropagation();V.muted=false;if(V.volume===0)V.volume=1;volIcon();$("unmute").classList.remove("on")};$("vol").oninput=()=>{V.volume=Number($("vol").value);V.muted=V.volume===0;volIcon()};V.addEventListener("volumechange",()=>{$("vol").value=V.muted?0:V.volume;volIcon()});
$("pip").onclick=()=>{try{if(document.pictureInPictureElement)document.exitPictureInPicture();else V.requestPictureInPicture()}catch(e){tip("এই ব্রাউজারে PiP নেই")}};
if(!document.pictureInPictureEnabled)$("pip").style.display="none";
$("fs").onclick=()=>{const el=document.documentElement;if(document.fullscreenElement||document.webkitFullscreenElement)(document.exitFullscreen||document.webkitExitFullscreen).call(document);
  else if(el.requestFullscreen||el.webkitRequestFullscreen)Promise.resolve((el.requestFullscreen||el.webkitRequestFullscreen).call(el)).then(()=>screen.orientation&&screen.orientation.lock&&screen.orientation.lock("landscape").catch(()=>{})).catch(()=>{});
  else if(V.webkitEnterFullscreen)V.webkitEnterFullscreen()};
let lastTap=0;V.addEventListener("click",(e)=>{if($("menu").classList.contains("on")){closeMenu();return}const t=Date.now(),w=V.getBoundingClientRect();
  if(t-lastTap<300){const x=e.clientX-w.left;if(x<w.width/3)skip(-10);else if(x>w.width*2/3)skip(10);else $("fs").click();lastTap=0}
  else{lastTap=t;setTimeout(()=>{if(lastTap===t){if(B.classList.contains("ui")||!("ontouchstart" in window))tog();poke()}},310)}});
addEventListener("keydown",(e)=>{if(!B.classList.contains("direct"))return;const k=e.key;
  if(k===" "||k==="k"){e.preventDefault();tog()}else if(k==="ArrowRight"||k==="l")skip(10);else if(k==="ArrowLeft"||k==="j")skip(-10);
  else if(k==="ArrowUp"){e.preventDefault();V.volume=Math.min(1,V.volume+.1);tip("ভলিউম "+Math.round(V.volume*100)+"%")}else if(k==="ArrowDown"){e.preventDefault();V.volume=Math.max(0,V.volume-.1);tip("ভলিউম "+Math.round(V.volume*100)+"%")}
  else if(k==="f")$("fs").click();else if(k==="m")$("mu").click();else if(k==="c"&&caps.length){capOn=capOn<0?0:-1;applyCap()}});
// ---------- resume where you stopped
function askResume(){if(OPT.start>0){V.currentTime=OPT.start;return}let at=0;try{at=Number(localStorage.getItem(resumeKey)||0)}catch(e){}
  if(at>30&&V.duration&&at<V.duration-60){$("rsT").textContent="আগে "+fmt(at)+" পর্যন্ত দেখেছিলেন। সেখান থেকে চালাবেন?";$("resume").classList.add("on");
    $("rsY").onclick=()=>{V.currentTime=at;$("resume").classList.remove("on");V.play().catch(()=>{})};$("rsN").onclick=()=>$("resume").classList.remove("on");setTimeout(()=>$("resume").classList.remove("on"),9000)}}
let lastSave=0;function saveResume(){if(!resumeKey||Date.now()-lastSave<5000)return;lastSave=Date.now();try{if(V.duration&&V.currentTime>V.duration-60)localStorage.removeItem(resumeKey);else localStorage.setItem(resumeKey,String(Math.floor(V.currentTime)))}catch(e){}}
// ---------- next episode
let unShown=false,unCancel=false;function upNext(){if(!nextFn||!V.duration||unCancel)return;const left=V.duration-V.currentTime;
  if(left<12&&left>0){$("upnext").classList.add("on");$("unT").textContent="পরের পর্ব "+Math.ceil(left)+" সেকেন্ডে";unShown=true}else if(unShown){$("upnext").classList.remove("on");unShown=false}}
$("unY").onclick=()=>nextFn&&nextFn();$("unN").onclick=()=>{unCancel=true;$("upnext").classList.remove("on")};
V.addEventListener("ended",()=>{if(nextFn&&!unCancel)nextFn()});
function setNext(fn,prevFn){nextFn=fn;unCancel=false;$("nxb").style.display=fn?"":"none";$("nxb").onclick=()=>fn&&fn();
  $("epn").innerHTML=(prevFn?'<button class="chip" id="pv">◀ আগের</button> ':'')+(fn?'<button class="chip" id="nx">পরের ▶</button>':"");if($("pv"))$("pv").onclick=prevFn;if($("nx"))$("nx").onclick=fn}
// ---------- sources
async function byId(){
  const isImdb=C.mode==="imdb";
  const q="/v1/find?"+(isImdb?"imdb="+C.id:"id="+C.id+"&type="+C.type)+"&season="+C.se+"&episode="+C.ep;
  const j=await call(q+"&part=main");const tv=j.tmdb.type==="tv";
  title(OPT.title||(j.tmdb.title+(tv?" · S"+C.se+" E"+C.ep:"")));resumeKey="cdr:"+C.mode+":"+C.id+":"+(tv?C.se+"-"+C.ep:"");
  if(j.tmdb.poster){$("cover").style.backgroundImage="linear-gradient(rgba(6,17,13,.6),rgba(6,17,13,.85)),url("+j.tmdb.poster+")";if(!OPT.poster)V.poster=j.tmdb.poster}
  if(tv){const go=(s,e)=>location.href=(isImdb?"/embed/imdb/"+C.id:"/embed/tv/"+C.id)+"/"+s+"/"+e+location.search;setNext(()=>go(C.se,C.ep+1),C.ep>1?()=>go(C.se,C.ep-1):null);epGo=go;epCur=C.se+"-"+C.ep}
  if(!j.match){say("এই টাইটেল এখনো Cinedor-এ নেই।",true);return}
  load(j.streams,j.captions,j.streams.length?false:"wait");
  // The other servers load in the background and are added to the list when ready.
  call(q+"&part=rest").then(r=>load(r.streams,r.captions,true)).catch(()=>{if(!Object.keys(groups).length)say("এই ভিডিও এখন চলছে না। একটু পরে চেষ্টা করুন।",true)})}
async function bySource(){
  title(OPT.title||C.title||"Cinedor");
  const d=await call("/v1/detail?source="+encodeURIComponent(C.source)+"&id="+encodeURIComponent(C.id)+"&path="+encodeURIComponent(C.path||""));
  if(d.item&&d.item.poster){$("cover").style.backgroundImage="linear-gradient(rgba(6,17,13,.6),rgba(6,17,13,.85)),url("+d.item.poster+")";if(!OPT.poster)V.poster=d.item.poster}
  const eps=(d.seasons||[]).flatMap(s=>s.episodes.map(e=>[s.season,e]));const name=OPT.title||C.title||d.item?.title||"Cinedor";
  const run=async(se,ep)=>{say("লোড হচ্ছে…");title(name+(se?" · S"+se+" E"+ep:""));resumeKey="cdr:"+C.source+":"+C.id+":"+(se?se+"-"+ep:"");
    const q="/v1/streams?source="+encodeURIComponent(C.source)+"&id="+encodeURIComponent(C.id)+"&path="+encodeURIComponent(C.path||"")+"&title="+encodeURIComponent(name)+"&season="+se+"&episode="+ep;
    const j=await call(q+"&part=main");cur_s=null;groups={};tried=new Set();setCaps([]);
    if(se){const i=eps.findIndex(x=>x[0]==se&&x[1]==ep);const n=eps[i+1],p=eps[i-1];setNext(n?()=>run(n[0],n[1]):null,p?()=>run(p[0],p[1]):null);epCur=se+"-"+ep}
    load(j.streams,j.captions,j.streams.length?false:"wait");
    call(q+"&part=rest").then(r=>{if(epCur===(se?se+"-"+ep:""))load(r.streams,r.captions,true)}).catch(()=>{if(!Object.keys(groups).length)say("এই ভিডিও এখন চলছে না। একটু পরে চেষ্টা করুন।",true)})};
  EPS=eps;epGo=(a,b)=>run(a,b).catch(e=>say(e.message,true));
  if(eps.length){const st=eps.find(x=>x[0]==C.se&&x[1]==C.ep)||eps[0];await run(st[0],st[1])}else await run(0,0)}
function byUrl(){const u=C.url;if(!/^https?:\\/\\//.test(u)){say("ভিডিও লিংক দিন (https://…)।",true);return}
  title(OPT.title||decodeURIComponent(u.split("/").pop().split("?")[0]).slice(0,60)||"Video");resumeKey="cdr:url:"+u.slice(0,200);
  const fm=/\\.m3u8(\\?|$)/i.test(u)?"HLS":/\\.mp4(\\?|$)/i.test(u)?"MP4":"VIDEO";
  const list=[{source:"link",quality:"Auto",format:fm,play:u}];
  load(list,OPT.sub?[{url:OPT.sub,label:OPT.sublabel,raw:true}]:[]);
  if(key)call("/v1/sign?u="+encodeURIComponent(u)+(C.referer?"&r="+encodeURIComponent(C.referer):"")).then(j=>{(groups.link=groups.link||[]).push({source:"link",quality:"Cinedor proxy",format:fm,play:j.play})}).catch(()=>{})}
(async()=>{
  try{
    if(C.mode==="url")return byUrl();
    if(!key){say(ERR.NO_KEY,true);return}
    if(C.mode==="src")await bySource();else await byId();
  }catch(e){say(e.message,true)}
})();
</script></body></html>`;
}

// ------------------------------------------------------------------ entry

export default {
  // Cron trigger (Settings → Triggers → Cron, e.g. every 5 minutes): keeps the status fresh.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runChecks(env).catch(() => {}));
  },

  async fetch(request, env, ctx) {
    let url = new URL(request.url);
    WORKER_ORIGIN = url.origin;
    // Opened through Vercel (or your own domain set in PUBLIC_URL): show that address in pages and links.
    const fwd = (request.headers.get("X-Forwarded-Host") || "").toLowerCase().split(",")[0].trim();
    const pubHost = (() => { try { return env.PUBLIC_URL ? new URL(env.PUBLIC_URL).host.toLowerCase() : ""; } catch (_) { return ""; } })();
    if (fwd && fwd !== url.host && (fwd === pubHost || /^[a-z0-9-]+\.vercel\.app$/.test(fwd))) { url = new URL(request.url); url.protocol = "https:"; url.host = fwd; }
    else if (pubHost && pubHost !== url.host && (request.headers.get("X-Vercel-Id") || request.headers.get("X-Vercel-Deployment-Url"))) { url = new URL(request.url); url.protocol = "https:"; url.host = pubHost; }
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    try {
      if (url.pathname.startsWith("/v1/")) return await api(request, env, url, ctx);
      if (url.pathname === "/status") return html(statusPage());
      if (url.pathname === "/logo.jpg" || url.pathname === "/favicon.ico") {
        const bin = Uint8Array.from(atob(LOGO_B64), (c) => c.charCodeAt(0));
        return new Response(bin, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=604800" } });
      }
      if (url.pathname === "/panel" || url.pathname.startsWith("/panel/")) return await panel(request, env, url);
      if (url.pathname === "/player") return html(playerPage());
      if (url.pathname.startsWith("/embed/")) {
        const q = url.searchParams, ep = (a, b) => ({ se: Number(a || q.get("season") || 1), ep: Number(b || q.get("episode") || 1) });
        let m, cfg = null;
        if ((m = url.pathname.match(/^\/embed\/(movie|tv)\/(\d+)(?:\/(\d+)\/(\d+))?\/?$/))) cfg = { mode: "tmdb", type: m[1], id: m[2], ...ep(m[3], m[4]) };
        else if ((m = url.pathname.match(/^\/embed\/(?:imdb|omdb)\/(tt\d{5,10})(?:\/(\d+)\/(\d+))?\/?$/i))) cfg = { mode: "imdb", id: m[1].toLowerCase(), ...ep(m[2], m[3]) };
        else if (url.pathname === "/embed/watch") cfg = { mode: "src", source: q.get("source") || "s1", id: q.get("id") || "", path: q.get("path") || "", title: q.get("title") || "", se: Number(q.get("season") || 0), ep: Number(q.get("episode") || 0) };
        else if (url.pathname === "/embed/url") cfg = { mode: "url", url: q.get("u") || "", referer: q.get("r") || "" };
        if (cfg) {
          // A website-locked key: the player opens only inside those websites (the browser enforces it too).
          let ancestors = "*";
          const k = (q.get("key") || "").trim();
          if (k && env.DB) {
            const row = await (await db(env)).prepare("SELECT domains FROM keys WHERE key = ?").bind(k).first().catch(() => null);
            const doms = domainList(row && row.domains);
            if (doms.length) {
              const ref = (() => { try { return new URL(request.headers.get("Referer") || "").hostname; } catch (_) { return ""; } })();
              const pubH = (() => { try { return env.PUBLIC_URL ? new URL(env.PUBLIC_URL).hostname : ""; } catch (_) { return ""; } })();
              if (ref !== url.hostname && ref !== pubH && !hostOk(ref, doms)) return html(blockedPage(), 403, secHeaders("'none'"));
              ancestors = ["'self'", ...doms.flatMap((d) => ["https://" + d, "https://*." + d])].join(" ");
            }
          }
          if (cfg.mode !== "url" && env.DB) { cfg.intro = await getSetting(env, "intro", INTRO_DEFAULT); cfg.merge = (await getSetting(env, "view", VIEW_DEFAULT)).merge; }
          return html(embedPage(cfg), 200, secHeaders(ancestors));
        }
      }
      if (url.pathname === "/" || url.pathname === "/docs") return html(docsPage(url.origin));
      return err(404, "NOT_FOUND", "Not found.");
    } catch (e) {
      return err(500, "SERVER_ERROR", String((e && e.message) || e));
    }
  },
};
