/**
 * Cinedor API — a separate system (not part of the Cinedor app).
 *
 * One Cloudflare Worker that is everything at once:
 *   /                 website + documentation
 *   /panel            owner panel: make keys, turn them off, see use, test videos
 *   /player           test player (needs a key)
 *   /v1/...           the API (needs a key)
 *
 * Content comes from three sources, merged into one answer:
 *   s1 = MovieBox (direct)        s2 = MovieLinkBD (through your Server 2 worker)
 *   s3 = MovieNestBD (catalog + the site's own player; its files stay behind the site's download page)
 *
 * Setup (see README.md): Cloudflare → Workers → Create → paste this file → Deploy, then
 *   Settings → Bindings → D1 database, name it  DB
 *   Settings → Variables → Secret  ADMIN_PASSWORD  (your panel password)
 *   (optional) Variable SERVER2_URL, TV_PLAYLISTS
 */

const VERSION = "1.0";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";
const MB_HOSTS = ["https://h5-api.aoneroom.com", "https://moviebox01.com", "https://movie-box.co", "https://themoviebox.xyz"];
const MB_REFERER = "https://movie-box.co/";
const DEFAULT_SERVER2 = "https://cinedor-server2.khanbhai19u.workers.dev";
const NEST_HOSTS = ["https://movienestbd.best", "https://movienestbd.com", "https://movienestbd.cv", "https://movienestbd.click", "https://movienestbd.xyz"];
const DEFAULT_TV = [
  "https://raw.githubusercontent.com/contactbanglascreen-bit/Baizid-/ccr-67168fba-v2xwn5/core/src/main/assets/tv_channels.m3u",
  "https://raw.githubusercontent.com/contactbanglascreen-bit/Baizid-/ccr-67168fba-v2xwn5/core/src/main/assets/tv_bdxi.m3u",
  "https://raw.githubusercontent.com/contactbanglascreen-bit/Baizid-/ccr-67168fba-v2xwn5/core/src/main/assets/tv_more.m3u",
];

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
function html(body, status = 200, extra = {}) {
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8", ...extra } });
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
    schemaReady = true;
  }
  return env.DB;
}

/**
 * Checks a key. A key works on ONE device only: the first X-Device-Id that uses it owns it.
 * Returns { row } or { error: Response }.
 */
async function checkKey(env, request, url, path) {
  const key = (request.headers.get("X-API-Key") || url.searchParams.get("key") || "").trim();
  if (!key) return { error: err(401, "NO_KEY", "Send your API key in the X-API-Key header (or ?key=).") };
  const d = await db(env);
  const row = await d.prepare("SELECT * FROM keys WHERE key = ?").bind(key).first();
  if (!row) return { error: err(401, "BAD_KEY", "This API key does not exist.") };
  if (!row.active) return { error: err(403, "KEY_OFF", "This API key has been turned off.") };
  if (row.expires_at && now() > row.expires_at) return { error: err(403, "KEY_EXPIRED", "This API key has expired.") };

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
async function mb(path, { query = {}, method = "GET", body = null, referer = MB_REFERER, bearer = false } = {}) {
  if (bearer && !mbToken) await mb("/wefeed-h5api-bff/subject/everyone-search").catch(() => {});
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
      if (!r.ok) { if (/invalid token/i.test(t)) mbToken = ""; last = new Error("MovieBox " + r.status); continue; }
      const j = JSON.parse(t);
      if (j.code === 0 || j.data) { mbHost = (mbHost + i) % MB_HOSTS.length; return j.data || {}; }
      last = new Error("MovieBox unexpected answer");
    } catch (e) { last = e; }
  }
  throw last || new Error("MovieBox not reachable");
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
  if (!r.ok) throw new Error("Server 2 " + r.status);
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
      if (r.status === 429) { last = new Error("MovieNestBD busy (429)"); continue; }
      if (!r.ok) { last = new Error("MovieNestBD " + r.status); if (r.status === 404) break; continue; }
      const html = await r.text();
      nestHost = (nestHost + i) % hosts.length;
      await cache.put(key, new Response(html, { headers: { "Cache-Control": "max-age=600", "x-host": host } }));
      return { html, host };
    } catch (e) { last = e; }
  }
  throw last || new Error("MovieNestBD not reachable");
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
        note: "The site's own player page: open it in a WebView / iframe.",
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

// ------------------------------------------------------------------ live TV

let tvCache = { at: 0, list: [] };
async function tvChannels(env) {
  if (now() - tvCache.at < 30 * 60 * 1000 && tvCache.list.length) return tvCache.list;
  const urls = (env.TV_PLAYLISTS || "").split(",").map((s) => s.trim()).filter(Boolean);
  const lists = await Promise.allSettled((urls.length ? urls : DEFAULT_TV).map((u) => fetch(u).then((r) => r.text())));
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

function proxyUrl(origin, key, target, referer) {
  return `${origin}/v1/proxy?key=${encodeURIComponent(key)}&u=${encodeURIComponent(target)}${referer ? "&r=" + encodeURIComponent(referer) : ""}`;
}
function withPlay(origin, key, s) {
  if (s.format === "EMBED") return { ...s, play: s.url };
  return { ...s, play: proxyUrl(origin, key, s.url, s.headers?.Referer || "") };
}
async function proxy(request, url, key) {
  const target = url.searchParams.get("u") || "";
  if (!/^https?:\/\//.test(target)) return err(400, "BAD_URL", "u= must be a video link.");
  const ref = url.searchParams.get("r") || "";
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
    const out = text.split(/\r?\n/).map((line) => {
      const t = line.trim();
      if (!t) return line;
      if (t.startsWith("#")) {
        return line.replace(/URI="([^"]+)"/g, (_, u) => `URI="${proxyUrl(url.origin, key, new URL(u, base).toString(), ref)}"`);
      }
      return proxyUrl(url.origin, key, new URL(t, base).toString(), ref);
    }).join("\n");
    return new Response(out, { status: r.status, headers: { "Content-Type": "application/vnd.apple.mpegurl", ...CORS } });
  }
  const h = new Headers(r.headers);
  Object.entries(CORS).forEach(([k, v]) => h.set(k, v));
  return new Response(r.body, { status: r.status, headers: h });
}

// ------------------------------------------------------------------ server status

const PARTS = {
  s1: "Server 1 (MovieBox)",
  s2: "Server 2 (MovieLinkBD)",
  s3: "Server 3 (MovieNestBD)",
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
    s1: await timed(async () => { const r = await S1.search("avengers"); if (!r.length) throw new Error("Search gave no results"); }),
    s2: await timed(async () => { const r = await fetch(s2base(env) + "/health"); if (!r.ok) throw new Error("Answered " + r.status); }),
    s3: await timed(async () => { const r = await S3.home(env); if (!r.length) throw new Error("Home page gave no titles"); }),
    tv: await timed(async () => {
      const u = ((env.TV_PLAYLISTS || "").split(",").map((x) => x.trim()).filter(Boolean)[0]) || DEFAULT_TV[0];
      const r = await fetch(u); if (!r.ok) throw new Error("Playlist answered " + r.status);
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
  <div class="top"><h1>Server status</h1><a class="ghost" href="/">Docs</a></div>
  <div class="card" id="sum"><h2>Checking…</h2></div>
  <div class="card"><h2>Parts</h2><div id="parts" class="muted">Loading…</div></div>
  <div class="card"><h2>Recent problems</h2><div id="inc" class="muted">Loading…</div></div>
  <p class="muted">Checked automatically every few minutes. This page refreshes itself.</p>
  <script>
  function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
  function ago(t){if(!t)return"—";const m=Math.round((Date.now()-new Date(t))/60000);return m<1?"just now":m<60?m+" min ago":Math.round(m/60)+" h ago"}
  async function load(){try{const j=await fetch("/v1/status").then(r=>r.json());
    document.getElementById("sum").innerHTML='<h2>'+(j.all_working?'<span class="pill on">ALL WORKING</span>':'<span class="pill off">PROBLEM</span>')+' '+esc(j.summary)+'</h2>';
    document.getElementById("parts").innerHTML='<table>'+j.parts.map(p=>'<tr><td><b>'+esc(p.name)+'</b><div class="muted">'+(p.ok===false?esc(p.message):"")+'</div></td><td>'+(p.ok===null?'<span class="pill new">…</span>':p.ok?'<span class="pill on">WORKING</span>':'<span class="pill off">DOWN</span>')+'</td><td class="muted">'+(p.ms!=null?p.ms+" ms":"")+'<br>'+(p.ok===false?"since "+ago(p.since):"checked "+ago(p.checked_at))+'</td></tr>').join("")+'</table>';
    document.getElementById("inc").innerHTML=j.incidents.length?'<table>'+j.incidents.map(i=>'<tr><td><b>'+esc(i.name)+'</b><div class="muted">'+esc(i.message)+'</div></td><td class="muted">'+new Date(i.started_at).toLocaleString()+'<br>'+(i.ended_at?"fixed "+new Date(i.ended_at).toLocaleString():'<span class="bad">still happening</span>')+'</td></tr>').join("")+'</table>':"No problems recorded.";
  }catch(e){document.getElementById("sum").innerHTML="<h2>Status not available</h2>"}}
  load();setInterval(load,60000);
  </script>`);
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

  if (path === "/v1/proxy") return proxy(request, url, key);

  if (path === "/v1/me") {
    const r = chk.row;
    return json({ ok: true, key: { name: r.name, expires_at: r.expires_at ? new Date(r.expires_at).toISOString() : null, daily_limit: r.daily_limit, used_today: r.used_day === today() ? r.used_today + 1 : 1, total: r.total + 1 } });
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
    const source = p.get("source"), id = p.get("id") || "";
    const se = Number(p.get("season") || 0), ep = Number(p.get("episode") || 0);
    if (!id) return err(400, "BAD_ID", "id= is required.");
    const getStreams = (src, sid, spath) =>
      src === "s3" ? S3.streams(env, sid, se, ep) : src === "s2" ? S2.streams(env, sid, se, ep) : S1.streams(sid, spath || "", se, ep);
    const finders = { s1: (t) => S1.search(t), s2: (t) => S2.search(env, t), s3: (t) => S3.search(env, t) };
    const src = ["s2", "s3"].includes(source) ? source : "s1";
    const main = await getStreams(src, id, p.get("path") || "");
    // Also the same title from the other sources (by name), so every quality and language shows.
    const title = p.get("title") || "";
    const extras = title.length >= 2 ? await Promise.all(Object.keys(finders).filter((k) => k !== src).map(async (k) => {
      try {
        const m = (await finders[k](title)).find((o) => norm(o.title) === norm(title));
        return m ? await getStreams(k, m.id, m.path) : { streams: [], captions: [] };
      } catch (_) { return { streams: [], captions: [] }; }
    })) : [];
    const all = [main, ...extras];
    const streams = all.flatMap((x) => x.streams).map((s) => withPlay(origin, key, s));
    return json({ ok: true, streams, captions: all.flatMap((x) => x.captions), languages: [...new Set(streams.map((s) => s.audio || "Original"))] });
  }
  if (path === "/v1/tv") {
    const list = await tvChannels(env);
    const q = (p.get("q") || "").toLowerCase();
    const items = (q ? list.filter((c) => c.name.toLowerCase().includes(q)) : list).map((c) => ({
      ...c, links: c.links.map((l) => ({ ...l, play: proxyUrl(origin, key, l.url, l.referer) })),
    }));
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
  if (url.pathname === "/panel/login" && request.method === "POST") {
    const f = await request.formData();
    if (!env.ADMIN_PASSWORD || f.get("password") !== env.ADMIN_PASSWORD) return html(page("Login", loginForm("Wrong password.")), 401);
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
      const days = Number(f.get("days") || 0);
      const limit = Number(f.get("limit") || 0);
      const name = String(f.get("name") || "Key").slice(0, 60);
      const stmts = [];
      for (let i = 0; i < count; i++) {
        stmts.push(d.prepare("INSERT INTO keys (key, name, note, created_at, expires_at, daily_limit, active, multi) VALUES (?, ?, ?, ?, ?, ?, 1, ?)")
          .bind(randomKey(), count > 1 ? `${name} #${i + 1}` : name, String(f.get("note") || "").slice(0, 200), now(), days > 0 ? now() + days * 86400000 : null, limit, f.get("multi") === "1" ? 1 : 0));
      }
      await d.batch(stmts);
    } else if (act === "off") await d.prepare("UPDATE keys SET active = 0 WHERE key = ?").bind(key).run();
    else if (act === "on") await d.prepare("UPDATE keys SET active = 1 WHERE key = ?").bind(key).run();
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
    return `<tr>
      <td><b>${esc(k.name)}</b><div class="mono copy" onclick="navigator.clipboard.writeText('${esc(k.key)}');this.classList.add('ok')">${esc(k.key)}</div>${k.note ? `<div class="muted">${esc(k.note)}</div>` : ""}</td>
      <td>${state}</td>
      <td>${k.used_day === day ? k.used_today : 0}${k.daily_limit ? " / " + k.daily_limit : ""}<div class="muted">total ${k.total}</div></td>
      <td class="muted">${k.device ? esc(k.device.slice(0, 18)) : "—"}<br>${fmt(k.last_used_at)}</td>
      <td class="muted">${k.expires_at ? fmt(k.expires_at) : "never"}</td>
      <td class="actions">${k.active ? btn("off", "Turn off") : btn("on", "Turn on")}${k.device ? btn("unbind", "Free device") : ""}${btn("delete", "Delete", "danger")}</td>
    </tr>`;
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
  <div class="card"><h2>Make keys</h2>
    <form method="post" class="form"><input type="hidden" name="action" value="create">
      <label>Name<input name="name" placeholder="e.g. My TV app" required></label>
      <label>How many<input name="count" type="number" min="1" max="50" value="1"></label>
      <label>Valid for (days, 0 = forever)<input name="days" type="number" min="0" value="30"></label>
      <label>Requests per day (0 = no limit)<input name="limit" type="number" min="0" value="5000"></label>
      <label class="wide">Note<input name="note" placeholder="Who it is for (optional)"></label>
      <label>App key<select name="multi"><option value="0">One device</option><option value="1">Many devices (my own app)</option></select></label>
      <button class="primary">Make keys</button>
    </form>
    <p class="muted">Each key works on ONE device: the first device that uses it owns it. Use “Free device” to move a key to a new phone. An <b>App key</b> (many devices) is for your own app: every phone with the app can use it.</p>
  </div>
  <div class="card"><h2>Keys</h2><div class="scroll"><table><tr><th>Key</th><th>State</th><th>Today</th><th>Device · last use</th><th>Expires</th><th></th></tr>${rows || `<tr><td colspan="6" class="muted">No keys yet.</td></tr>`}</table></div></div>
  <div class="card"><h2>Test a video</h2><p class="muted">Open the test player with any key: search a title, see every link and play it.</p><a class="primary" href="/player">Open test player</a></div>`;
  return html(page("Panel", body));
}
function loginForm(msg) {
  return `<div class="card narrow"><h2>Owner login</h2>${msg ? `<p class="bad">${esc(msg)}</p>` : ""}
  <form method="post" action="/panel/login" class="form one"><label>Password<input name="password" type="password" required autofocus></label><button class="primary">Log in</button></form></div>`;
}

// ------------------------------------------------------------------ pages

const CSS = `
:root{--bg:#000;--card:#0f0f11;--line:rgba(255,255,255,.12);--text:#f5f5f7;--muted:#9a9aa4;--red:#ff2d4f;--green:#32d74b}
*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at top,#1a1a1d 0%,#000 55%);color:var(--text);font:15px/1.55 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;min-height:100vh}
a{color:#fff}main{max-width:1060px;margin:0 auto;padding:22px 16px 60px}
h1{font-size:28px;margin:0}h2{font-size:18px;margin:0 0 12px}h3{margin:22px 0 6px;font-size:16px}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:18px;flex-wrap:wrap}
.card{background:linear-gradient(180deg,#1b1b1f,#0b0b0d);border:1px solid var(--line);border-radius:24px;padding:20px;margin:14px 0;box-shadow:inset 0 1px 0 rgba(255,255,255,.08)}
.narrow{max-width:420px;margin:60px auto}
.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}@media(max-width:760px){.grid4{grid-template-columns:repeat(2,1fr)}}
.stat{background:linear-gradient(180deg,#1b1b1f,#0b0b0d);border:1px solid var(--line);border-radius:20px;padding:14px}.stat span{display:block;color:var(--muted);font-size:11px;letter-spacing:1.4px;text-transform:uppercase;font-weight:700}.stat b{font-size:26px}.stat b.small{font-size:13px}
.form{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;align-items:end}.form.one{grid-template-columns:1fr}.form .wide{grid-column:span 3}@media(max-width:760px){.form{grid-template-columns:1fr 1fr}.form .wide{grid-column:span 2}}
label{display:flex;flex-direction:column;gap:5px;font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700}
input,select{background:rgba(255,255,255,.06);border:1px solid transparent;border-radius:14px;color:var(--text);padding:11px 12px;font-size:15px}input:focus{outline:none;border-color:rgba(255,255,255,.55)}
button,.primary,.ghost{cursor:pointer;border:0;border-radius:999px;padding:11px 18px;font-weight:800;font-size:14px;text-decoration:none;display:inline-block}
.primary{background:linear-gradient(180deg,#fff,#cfcfd6);color:#000}.ghost{background:rgba(255,255,255,.08);color:#fff;border:1px solid var(--line)}
.mini{background:rgba(255,255,255,.08);color:#fff;border:1px solid var(--line);padding:6px 11px;font-size:12px;margin:2px}.mini.danger{color:#ff8a9a}
table{width:100%;border-collapse:collapse;font-size:13.5px}th{text-align:left;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:1.2px;padding:8px}td{padding:10px 8px;border-top:1px solid var(--line);vertical-align:top}
.scroll{overflow-x:auto}.mono{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#cfcfd6}.copy{cursor:pointer}.copy.ok::after{content:" ✓ copied";color:var(--green)}
.muted{color:var(--muted);font-size:12.5px}.bad{color:#ff8a9a}
.pill{font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:999px;letter-spacing:1px}.pill.on{background:rgba(50,215,75,.15);color:var(--green)}.pill.off{background:rgba(255,45,79,.15);color:#ff8a9a}.pill.new{background:rgba(255,255,255,.12)}
code,pre{font-family:ui-monospace,Menlo,monospace}pre{background:#0a0a0c;border:1px solid var(--line);border-radius:16px;padding:14px;overflow-x:auto;font-size:12.5px;color:#d7d7de}
.ep{display:flex;gap:10px;align-items:baseline;flex-wrap:wrap}.ep .m{font-size:11px;font-weight:900;background:#fff;color:#000;border-radius:6px;padding:2px 7px}
.hero{padding:40px 0 10px}.hero h1{font-size:40px;line-height:1.1}.hero p{color:var(--muted);font-size:17px;max-width:640px}
.results{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px}.res{cursor:pointer}.res img{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:14px;background:#111}.res b{display:block;font-size:13px;margin-top:6px}
.links{display:flex;flex-wrap:wrap;gap:8px}video{width:100%;border-radius:18px;background:#000;margin-top:12px}
`;
function page(title, body) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)} · Cinedor API</title><style>${CSS}</style></head><body><main>${body}</main></body></html>`;
}

function docsPage(origin) {
  const ex = (p) => `curl -H "X-API-Key: YOUR_KEY" -H "X-Device-Id: my-phone-123" "${origin}${p}"`;
  const ep = (m, p, d, q, e) => `<h3 class="ep"><span class="m">${m}</span><code>${p}</code></h3><p>${d}</p>${q ? `<p class="muted">Parameters: ${q}</p>` : ""}<pre>${esc(ex(e || p))}</pre>`;
  return page("Docs", `
  <div class="top"><b>Cinedor API</b><span><a class="ghost" href="/status">Status</a> <a class="ghost" href="/player">Test player</a> <a class="ghost" href="/panel">Owner panel</a></span></div>
  <div class="card" id="banner" style="padding:12px 18px"><span class="muted">Checking servers…</span></div>
  <script>fetch("/v1/status").then(r=>r.json()).then(j=>{document.getElementById("banner").innerHTML=(j.all_working?'<span class="pill on">ALL WORKING</span> ':'<span class="pill off">PROBLEM</span> ')+j.summary+' · <a href="/status">details</a>'}).catch(()=>{})</script>
  <div class="hero"><h1>One API for three video sources.</h1><p>Search, details, every quality and language, playable links, live TV and link checks — from MovieBox, MovieLinkBD and MovieNestBD together, with one key.</p></div>

  <div class="card"><h2>1 · Your key (বাংলায় নিচে দেখুন)</h2>
  <p>Every request needs two headers:</p>
  <pre>X-API-Key: cdk_xxxxxxxxxxxxxxxxxxxxxxxx
X-Device-Id: any-fixed-id-of-this-device</pre>
  <p><b>One key = one device.</b> The first device id that uses a key owns it; other devices get <code>KEY_IN_USE</code>. Keep the device id the same forever on that device (save it once, e.g. a random id stored in the app).</p>
  <p class="muted">Keys can have an end date and a daily limit. Check yours with <code>/v1/me</code>.</p></div>

  <div class="card"><h2>2 · Endpoints</h2>
  ${ep("GET", "/v1/status", "Live health of every part (Server 1, Server 2, Live TV, keys database) and recent problems. No key needed. Show it in your app when something is down.", "", "/v1/status")}
  ${ep("GET", "/v1/me", "Your key: name, end date, daily limit and use.")}
  ${ep("GET", "/v1/home", "Trending (s1) + newest uploads (s2), and both merged.")}
  ${ep("GET", "/v1/search", "Search both sources at once. Same title on both sources shows once; the other source is in <code>also</code>.", "<code>q</code> (min 2 letters)", "/v1/search?q=godzilla")}
  ${ep("GET", "/v1/detail", "Story, seasons and episodes, cast.", "<code>source</code> (s1 or s2), <code>id</code>, <code>path</code> (s1, from search)", "/v1/detail?source=s1&id=123456&path=the-movie-abc")}
  ${ep("GET", "/v1/streams", "Every playable link of both sources: quality, format (HLS/MP4), audio language, the headers the link needs, and a ready <code>play</code> link that works in any player (no headers needed). Subtitles in <code>captions</code>.", "<code>source</code>, <code>id</code>, <code>path</code>, <code>title</code> (adds the other source), <code>season</code>, <code>episode</code>", "/v1/streams?source=s1&id=123456&path=the-movie-abc&title=The%20Movie")}
  <p class="muted"><b>Sources:</b> <code>s1</code> MovieBox · <code>s2</code> MovieLinkBD · <code>s3</code> MovieNestBD. Links with <code>format: "EMBED"</code> (s3) are the site's own player page: open <code>play</code> in a WebView or iframe instead of a video player. For s3, <code>/v1/detail</code> also lists what the site offers to download (quality, language, size) and the other seasons.</p>
  ${ep("GET", "/v1/tv", "Live TV channels with all backup links (each with a <code>play</code> link).", "<code>q</code> (optional name filter)", "/v1/tv?q=sports")}
  ${ep("GET", "/v1/check", "Checks whether a video link works right now (status, type, speed).", "<code>url</code>, <code>referer</code> (optional)", "/v1/check?url=https%3A%2F%2Fexample.com%2Fvideo.m3u8")}
  </div>

  <div class="card"><h2>3 · Play a video</h2>
  <p>Use the <code>play</code> link from <code>/v1/streams</code> or <code>/v1/tv</code> in ExoPlayer, VLC, hls.js or a browser <code>&lt;video&gt;</code>. It already carries your key, so treat it like a password.</p>
  <pre>const r = await fetch("${origin}/v1/streams?source=s1&id=ID&path=PATH", {
  headers: { "X-API-Key": KEY, "X-Device-Id": DEVICE }
}).then(r =&gt; r.json());
video.src = r.streams[0].play;   // HLS: use hls.js on Chrome/Android web</pre></div>

  <div class="card"><h2>4 · Errors</h2>
  <pre>{ "ok": false, "error": { "code": "KEY_IN_USE", "message": "..." } }</pre>
  <p class="muted">NO_KEY · BAD_KEY · KEY_OFF · KEY_EXPIRED · NO_DEVICE · KEY_IN_USE · DAILY_LIMIT · BAD_QUERY · BAD_ID · BAD_URL · NOT_FOUND</p></div>

  <div class="card"><h2>বাংলায় নিয়ম</h2>
  <p>১. প্রতিটা request-এ দুইটা জিনিস পাঠাতে হবে: <code>X-API-Key</code> (আপনার key) আর <code>X-Device-Id</code> (এই ফোন বা অ্যাপের একটা স্থায়ী id)।</p>
  <p>২. <b>একটা key শুধু একটা ডিভাইসে চলে।</b> যে ডিভাইস প্রথম ব্যবহার করবে key সেটার হয়ে যাবে। অন্য ডিভাইসে দিলে <code>KEY_IN_USE</code> আসবে। ডিভাইস বদলাতে হলে মালিককে বলুন, তিনি প্যানেল থেকে "Free device" করে দেবেন।</p>
  <p>৩. খোঁজা: <code>/v1/search?q=নাম</code> → তথ্য: <code>/v1/detail</code> → ভিডিও: <code>/v1/streams</code> → <code>play</code> লিংকটা যেকোনো প্লেয়ারে চালান।</p>
  <p>৪. key-এর মেয়াদ আর দিনে কতবার ব্যবহার করা যাবে তা <code>/v1/me</code> থেকে দেখুন। সীমা শেষ হলে <code>DAILY_LIMIT</code> আসবে, রাত ১২টা (UTC) পর আবার চালু।</p>
  <p>৫. <code>play</code> লিংকে আপনার key থাকে, তাই কাউকে শেয়ার করবেন না।</p></div>
  <p class="muted">Cinedor API ${VERSION}</p>`);
}

function playerPage() {
  return page("Test player", `
  <div class="top"><h1>Test player</h1><a class="ghost" href="/">Docs</a></div>
  <div class="card"><div class="form">
    <label class="wide">API key<input id="k" placeholder="cdk_..."></label>
    <label>Search<input id="q" placeholder="Movie or series"></label>
    <button class="primary" onclick="go()">Search</button></div>
    <p id="msg" class="muted"></p></div>
  <div class="card" id="resCard" style="display:none"><h2>Results</h2><div class="results" id="res"></div></div>
  <div class="card" id="detCard" style="display:none"><h2 id="dt"></h2><p id="ds" class="muted"></p>
    <div id="eps" class="links"></div><h3>Links</h3><div class="links" id="links"></div><video id="v" controls playsinline></video></div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js"></script>
  <script>
  const $=(i)=>document.getElementById(i);
  let dev=localStorage.getItem("cdapi_dev");if(!dev){dev="web-"+Math.random().toString(36).slice(2,12);localStorage.setItem("cdapi_dev",dev)}
  $("k").value=localStorage.getItem("cdapi_key")||"";
  async function call(p){localStorage.setItem("cdapi_key",$("k").value.trim());const r=await fetch(p,{headers:{"X-API-Key":$("k").value.trim(),"X-Device-Id":dev}});const j=await r.json();if(!j.ok)throw new Error(j.error?j.error.code+": "+j.error.message:"Error");return j}
  function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
  async function go(){$("msg").textContent="Searching…";try{const j=await call("/v1/search?q="+encodeURIComponent($("q").value));$("msg").textContent=j.results.length+" found";$("resCard").style.display="";
    $("res").innerHTML=j.results.map((r,i)=>'<div class="res" data-i="'+i+'"><img src="'+esc(r.poster)+'" loading="lazy"><b>'+esc(r.title)+'</b><span class="muted">'+r.source+(r.also.length?" + "+r.also.map(a=>a.source).join(","):"")+' · '+r.type+'</span></div>').join("");
    [...document.querySelectorAll(".res")].forEach(el=>el.onclick=()=>open(j.results[el.dataset.i]))}catch(e){$("msg").textContent=e.message}}
  let cur=null;
  async function open(r){cur=r;$("detCard").style.display="";$("dt").textContent=r.title;$("ds").textContent="Loading…";$("links").innerHTML="";$("eps").innerHTML="";
    try{const d=await call("/v1/detail?source="+r.source+"&id="+encodeURIComponent(r.id)+"&path="+encodeURIComponent(r.path||""));$("ds").textContent=d.synopsis||"";
      if(d.seasons&&d.seasons.length){$("eps").innerHTML=d.seasons.map(s=>s.episodes.map(e=>'<button class="mini" onclick="links('+s.season+','+e+')">S'+s.season+' E'+e+'</button>').join("")).join("")}else links(0,0)}catch(e){$("ds").textContent=e.message}}
  async function links(se,ep){$("links").textContent="Loading links…";try{const j=await call("/v1/streams?source="+cur.source+"&id="+encodeURIComponent(cur.id)+"&path="+encodeURIComponent(cur.path||"")+"&title="+encodeURIComponent(cur.title)+"&season="+se+"&episode="+ep);
    if(!j.streams.length){$("links").textContent="No links.";return}
    $("links").innerHTML=j.streams.map((s,i)=>'<button class="mini" data-i="'+i+'">'+esc(s.quality)+' · '+s.format+(s.audio?' · '+esc(s.audio):'')+' · '+s.source+'</button>').join("");
    [...$("links").querySelectorAll("button")].forEach(b=>b.onclick=()=>play(j.streams[b.dataset.i].play,j.streams[b.dataset.i].format))}catch(e){$("links").textContent=e.message}}
  let hls=null;function play(u,f){const v=$("v");if(hls){hls.destroy();hls=null}
    const old=document.getElementById("emb");if(old)old.remove();
    if(f==="EMBED"){v.pause();v.style.display="none";const fr=document.createElement("iframe");fr.id="emb";fr.src=u;fr.allowFullscreen=true;fr.style.cssText="width:100%;aspect-ratio:16/9;border:0;border-radius:18px;margin-top:12px;background:#000";v.after(fr);return}
    v.style.display="";
    if(f==="HLS"&&window.Hls&&Hls.isSupported()){hls=new Hls();hls.loadSource(u);hls.attachMedia(v)}else v.src=u;v.play().catch(()=>{})}
  </script>`);
}

// ------------------------------------------------------------------ entry

export default {
  // Cron trigger (Settings → Triggers → Cron, e.g. every 5 minutes): keeps the status fresh.
  async scheduled(event, env, ctx) {
    ctx.waitUntil(runChecks(env).catch(() => {}));
  },

  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: CORS });
    try {
      if (url.pathname.startsWith("/v1/")) return await api(request, env, url, ctx);
      if (url.pathname === "/status") return html(statusPage());
      if (url.pathname === "/panel" || url.pathname.startsWith("/panel/")) return await panel(request, env, url);
      if (url.pathname === "/player") return html(playerPage());
      if (url.pathname === "/" || url.pathname === "/docs") return html(docsPage(url.origin));
      return err(404, "NOT_FOUND", "Not found.");
    } catch (e) {
      return err(500, "SERVER_ERROR", String((e && e.message) || e));
    }
  },
};
