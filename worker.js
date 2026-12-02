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

/** Cinedor logo (256×256 JPEG), served at /logo.jpg and as the favicon. */
const LOGO_B64 = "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";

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
  <div class="top"><div><h1>সার্ভার স্ট্যাটাস</h1><p class="muted">প্রতিটা সার্ভার এখন চলছে কিনা, কত দ্রুত, আর আগের সমস্যাগুলো।</p></div></div>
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
  return html(page("Panel", body, "/panel"));
}
function loginForm(msg) {
  return `<div class="card narrow"><h2>Owner login</h2>${msg ? `<p class="bad">${esc(msg)}</p>` : ""}
  <form method="post" action="/panel/login" class="form one"><label>Password<input name="password" type="password" required autofocus></label><button class="primary">Log in</button></form></div>`;
}

// ------------------------------------------------------------------ pages

const CSS = `
:root{--bg:#000;--card:#0f0f11;--line:rgba(255,255,255,.10);--line2:rgba(255,255,255,.18);--text:#f5f5f7;--muted:#9a9aa4;--dim:#6b6b75;--red:#ff2d4f;--green:#32d74b;--amber:#ffb340;--blue:#5ac8fa;--violet:#a78bfa}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:#000;color:var(--text);font:15px/1.6 Inter,system-ui,-apple-system,"Noto Sans Bengali","Hind Siliguri",Segoe UI,Roboto,sans-serif;min-height:100vh;overflow-x:hidden}
body:before{content:"";position:fixed;inset:-20% -10% auto;height:70vh;background:radial-gradient(ellipse at 20% 0%,rgba(255,45,79,.22),transparent 55%),radial-gradient(ellipse at 85% 10%,rgba(90,200,250,.12),transparent 50%);pointer-events:none;z-index:-1}
a{color:#fff}main{max-width:1080px;margin:0 auto;padding:0 16px 80px}
h1{font-size:30px;margin:0;letter-spacing:-.5px}h2{font-size:20px;margin:0 0 12px;letter-spacing:-.2px}h3{margin:20px 0 6px;font-size:16px}
p{margin:8px 0}
.nav{position:sticky;top:0;z-index:50;margin:0 -16px 10px;padding:10px 16px;display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:nowrap;background:rgba(0,0,0,.55);backdrop-filter:blur(18px) saturate(1.4);-webkit-backdrop-filter:blur(18px) saturate(1.4);border-bottom:1px solid var(--line)}
.brand{display:flex;align-items:center;gap:9px;font-weight:900;letter-spacing:.3px;text-decoration:none;white-space:nowrap;font-size:15px;flex-shrink:0}
.logo{width:34px;height:34px;border-radius:11px;object-fit:cover;background:#000;border:1px solid var(--line2);box-shadow:0 6px 22px rgba(255,45,79,.35)}
.herologo{width:110px;height:110px;border-radius:30px;object-fit:cover;border:1px solid var(--line2);box-shadow:0 0 0 8px rgba(255,255,255,.02),0 30px 80px rgba(255,45,79,.35);margin-bottom:6px}
.trust{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:22px}.trust div{padding:14px;border-radius:18px;background:rgba(255,255,255,.035);border:1px solid var(--line)}.trust b{display:block;font-size:22px;letter-spacing:-.4px}.trust span{font-size:11px;letter-spacing:1.2px;text-transform:uppercase;color:var(--muted);font-weight:700}
@media(max-width:700px){.trust{grid-template-columns:repeat(2,1fr)}}
.sectionlabel{font-size:11px;letter-spacing:1.6px;text-transform:uppercase;color:#ffb3c0;font-weight:800;margin-bottom:6px}
.navlinks{display:flex;gap:4px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.navlinks::-webkit-scrollbar{display:none}.navlinks a{font-size:12.5px;font-weight:700;text-decoration:none;padding:7px 11px;border-radius:999px;color:#d7d7de;border:1px solid transparent;white-space:nowrap}.navlinks a:hover{border-color:var(--line2);background:rgba(255,255,255,.06)}
@media(max-width:700px){.navlinks .hide-sm{display:none}}
.top{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:18px 0;flex-wrap:wrap}
.card{background:linear-gradient(180deg,#19191d,#0b0b0d);border:1px solid var(--line);border-radius:24px;padding:20px;margin:14px 0;box-shadow:inset 0 1px 0 rgba(255,255,255,.07),0 20px 40px rgba(0,0,0,.35)}
.glass{background:linear-gradient(180deg,rgba(255,255,255,.09),rgba(255,255,255,.03));border:1px solid var(--line2);border-radius:20px;backdrop-filter:blur(14px)}
.narrow{max-width:420px;margin:60px auto}
.hero{padding:44px 0 16px;text-align:left}
.eyebrow{display:inline-flex;gap:8px;align-items:center;font-size:12px;font-weight:800;letter-spacing:1.4px;text-transform:uppercase;color:#ffb3c0;background:rgba(255,45,79,.12);border:1px solid rgba(255,45,79,.3);padding:6px 12px;border-radius:999px}
.hero h1{font-size:44px;line-height:1.08;margin:16px 0 10px;letter-spacing:-1.2px}
.hero h1 span{background:linear-gradient(90deg,#fff,#ffb3c0 60%,#ff4560);-webkit-background-clip:text;background-clip:text;color:transparent}
.hero p.lead{color:#c9c9d1;font-size:17px;max-width:680px}
@media(max-width:600px){.hero h1{font-size:32px}}
.cta{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}
.chips{display:flex;gap:8px;flex-wrap:wrap;margin-top:18px}.chip{font-size:12.5px;font-weight:700;padding:7px 12px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid var(--line);color:#d7d7de}
.grid2{display:grid;grid-template-columns:1fr 1fr;gap:12px}.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:12px}.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}
@media(max-width:820px){.grid3{grid-template-columns:1fr}.grid2{grid-template-columns:1fr}.grid4{grid-template-columns:repeat(2,1fr)}}
.step{padding:18px;border-radius:22px;background:linear-gradient(180deg,#17171b,#0b0b0d);border:1px solid var(--line);position:relative}
.step .n{width:34px;height:34px;border-radius:12px;display:grid;place-items:center;font-weight:900;background:linear-gradient(180deg,#fff,#cfcfd6);color:#000;margin-bottom:10px}
.step b{display:block;font-size:15.5px;margin-bottom:4px}
.feature{padding:16px;border-radius:20px;background:rgba(255,255,255,.04);border:1px solid var(--line)}.feature .i{font-size:20px;margin-bottom:6px}.feature b{display:block}
.stat{background:linear-gradient(180deg,#1b1b1f,#0b0b0d);border:1px solid var(--line);border-radius:20px;padding:14px}.stat span{display:block;color:var(--muted);font-size:11px;letter-spacing:1.4px;text-transform:uppercase;font-weight:700}.stat b{font-size:26px}.stat b.small{font-size:13px}
.form{display:grid;grid-template-columns:repeat(4,1fr);gap:10px;align-items:end}.form.one{grid-template-columns:1fr}.form .wide{grid-column:span 3}@media(max-width:760px){.form{grid-template-columns:1fr 1fr}.form .wide{grid-column:span 2}}
label{display:flex;flex-direction:column;gap:5px;font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:1.2px;font-weight:700}
input,select{background:rgba(255,255,255,.06);border:1px solid transparent;border-radius:14px;color:var(--text);padding:12px 13px;font-size:15px;font-family:inherit;width:100%}input:focus,select:focus{outline:none;border-color:rgba(255,255,255,.55)}
button,.primary,.ghost{cursor:pointer;border:0;border-radius:999px;padding:12px 20px;font-weight:800;font-size:14px;text-decoration:none;display:inline-block;font-family:inherit}
.primary{background:linear-gradient(180deg,#fff,#cfcfd6);color:#000;box-shadow:0 8px 24px rgba(255,255,255,.12)}.ghost{background:rgba(255,255,255,.07);color:#fff;border:1px solid var(--line2)}
.red{background:linear-gradient(180deg,#ff4560,#c3102f);color:#fff}
.mini{background:rgba(255,255,255,.08);color:#fff;border:1px solid var(--line);padding:7px 12px;font-size:12px;margin:2px;border-radius:999px}.mini.danger{color:#ff8a9a}.mini.on{background:#fff;color:#000}
table{width:100%;border-collapse:collapse;font-size:13.5px}th{text-align:left;color:var(--muted);font-size:11px;text-transform:uppercase;letter-spacing:1.2px;padding:8px}td{padding:10px 8px;border-top:1px solid var(--line);vertical-align:top}
.scroll{overflow-x:auto}.mono{font-family:ui-monospace,Menlo,monospace;font-size:12px;color:#cfcfd6;word-break:break-all}.copy{cursor:pointer}.copy.ok::after{content:" ✓ copied";color:var(--green)}
.muted{color:var(--muted);font-size:13px}.dim{color:var(--dim)}.bad{color:#ff8a9a}.good{color:var(--green)}
.pill{font-size:10.5px;font-weight:800;padding:3px 9px;border-radius:999px;letter-spacing:1px;white-space:nowrap}.pill.on{background:rgba(50,215,75,.15);color:var(--green)}.pill.off{background:rgba(255,45,79,.15);color:#ff8a9a}.pill.new{background:rgba(255,255,255,.12)}
code{font-family:ui-monospace,Menlo,monospace;font-size:12.5px;background:rgba(255,255,255,.08);padding:2px 6px;border-radius:7px}
.codebox{position:relative;margin:10px 0}.codebox pre{margin:0;padding-top:38px}section,.endpoint{scroll-margin-top:72px}
pre{background:#060607;border:1px solid var(--line);border-radius:16px;padding:14px 14px;overflow-x:auto;font:12.5px/1.55 ui-monospace,Menlo,monospace;color:#d7d7de}
.cp{position:absolute;top:8px;right:8px;font-size:11px;padding:5px 10px;border-radius:999px;background:rgba(255,255,255,.1);color:#fff;border:1px solid var(--line2);cursor:pointer}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin:10px 0}.tab{font-size:12.5px;font-weight:800;padding:7px 13px;border-radius:999px;background:rgba(255,255,255,.06);border:1px solid var(--line);color:#d7d7de;cursor:pointer}.tab.on{background:#fff;color:#000}
.tabpane{display:none}.tabpane.on{display:block}
.endpoint{border:1px solid var(--line);border-radius:20px;padding:16px;margin:12px 0;background:rgba(255,255,255,.02)}
.endpoint .head{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.m{font-size:11px;font-weight:900;background:#fff;color:#000;border-radius:7px;padding:3px 8px}.path{font:700 14px ui-monospace,Menlo,monospace}
.free{font-size:10.5px;font-weight:800;color:var(--green);background:rgba(50,215,75,.12);padding:3px 8px;border-radius:999px}
.params{display:grid;grid-template-columns:auto 1fr;gap:4px 14px;font-size:13px;margin:8px 0}.params code{white-space:nowrap}
.try{display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-top:8px}.try input{flex:1;min-width:180px;padding:9px 12px;font-size:13px}
.out{display:none;margin-top:10px;max-height:340px;overflow:auto}
.banner{display:flex;gap:10px;align-items:center;justify-content:space-between;flex-wrap:wrap;padding:12px 16px;border-radius:18px;background:rgba(255,255,255,.04);border:1px solid var(--line);margin-top:14px}
.dot{width:9px;height:9px;border-radius:50%;display:inline-block;margin-right:6px;background:var(--dim)}.dot.ok{background:var(--green);box-shadow:0 0 10px var(--green)}.dot.bad{background:var(--red);box-shadow:0 0 10px var(--red)}
details{border:1px solid var(--line);border-radius:16px;padding:12px 14px;margin:8px 0;background:rgba(255,255,255,.02)}summary{cursor:pointer;font-weight:800}
.toc{display:flex;gap:8px;flex-wrap:wrap}.toc a{font-size:12.5px;text-decoration:none;padding:7px 12px;border-radius:999px;border:1px solid var(--line);background:rgba(255,255,255,.04)}
.results{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:12px}.res{cursor:pointer}.res img{width:100%;aspect-ratio:2/3;object-fit:cover;border-radius:14px;background:#111}.res b{display:block;font-size:13px;margin-top:6px;line-height:1.3}
.links{display:flex;flex-wrap:wrap;gap:8px}video{width:100%;border-radius:18px;background:#000;margin-top:12px}
.src{font-size:10px;font-weight:900;border-radius:6px;padding:2px 6px;margin-right:4px}.s1{background:#5ac8fa22;color:#5ac8fa}.s2{background:#32d74b22;color:#32d74b}.s3{background:#a78bfa22;color:#a78bfa}
footer{margin-top:40px;color:var(--dim);font-size:12.5px;text-align:center}
`;

const COPY_JS = `<script>
document.addEventListener("click",function(e){var b=e.target.closest(".cp");if(!b)return;var pre=b.parentElement.querySelector("pre");navigator.clipboard.writeText(pre.innerText).then(function(){b.textContent="Copied ✓";setTimeout(function(){b.textContent="Copy"},1500)})});
document.addEventListener("click",function(e){var t=e.target.closest(".tab");if(!t)return;var g=t.dataset.g;document.querySelectorAll('.tab[data-g="'+g+'"]').forEach(function(x){x.classList.toggle("on",x===t)});document.querySelectorAll('.tabpane[data-g="'+g+'"]').forEach(function(x){x.classList.toggle("on",x.dataset.t===t.dataset.t)})});
</script>`;

function nav(active) {
  const l = (href, label, cls = "") => `<a href="${href}" class="${cls}" ${active === href ? 'style="background:#fff;color:#000"' : ""}>${label}</a>`;
  return `<div class="nav"><a class="brand" href="/"><img class="logo" src="/logo.jpg" alt="Cinedor"><span>Cinedor <span class="dim" style="font-weight:700">API</span></span></a>
  <div class="navlinks">${l("/#start", "শুরু করুন", "hide-sm")}${l("/#endpoints", "API", "hide-sm")}${l("/player", "Test player")}${l("/status", "Status")}${l("/panel", "Panel")}</div></div>`;
}

function page(title, body, active = "") {
  return `<!doctype html><html lang="bn"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#000000"><title>${esc(title)} · Cinedor API</title><link rel="icon" href="/logo.jpg"><meta property="og:image" content="/logo.jpg"><meta name="description" content="Cinedor API — movies, series, live TV and streams from one key.">
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800;900&family=Hind+Siliguri:wght@400;600;700&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body><main>${nav(active)}${body}<footer><img src="/logo.jpg" alt="" style="width:22px;height:22px;border-radius:7px;vertical-align:middle;margin-right:8px">Cinedor API ${VERSION} · © ${new Date().getFullYear()} Cinedor</footer></main>${COPY_JS}</body></html>`;
}

function codebox(code) {
  return `<div class="codebox"><button class="cp" type="button">Copy</button><pre>${esc(code)}</pre></div>`;
}

function docsPage(origin) {
  const ep = (o) => `
  <div class="endpoint" id="${o.id}">
    <div class="head"><span class="m">GET</span><span class="path">${o.path}</span>${o.free ? '<span class="free">KEY লাগে না</span>' : ""}</div>
    <p>${o.bn}</p><p class="muted">${o.en}</p>
    ${o.params ? `<div class="params">${o.params.map(([k, v]) => `<code>${k}</code><span class="muted">${v}</span>`).join("")}</div>` : ""}
    ${codebox(`curl "${origin}${o.example}" \\\n  -H "X-API-Key: YOUR_KEY" \\\n  -H "X-Device-Id: my-phone-1"`)}
    <div class="try"><input value="${esc(o.example)}" data-try><button class="mini on" type="button" onclick="tryIt(this)">▶ Try it</button></div>
    <pre class="out"></pre>
  </div>`;

  const android = `// build.gradle: implementation("com.squareup.okhttp3:okhttp:4.12.0")
// ExoPlayer for videos, WebView for EMBED (MovieNestBD) links.

val API = "${origin}"
val KEY = "cdk_your_key"
// A fixed id for this phone (save it once, reuse it forever).
val deviceId = prefs.getString("device_id", null)
    ?: java.util.UUID.randomUUID().toString().also { prefs.edit().putString("device_id", it).apply() }

fun call(path: String): JSONObject {
    val req = Request.Builder().url(API + path)
        .header("X-API-Key", KEY).header("X-Device-Id", deviceId).build()
    OkHttpClient().newCall(req).execute().use { return JSONObject(it.body!!.string()) }
}

// 1) Search  2) Pick a result  3) Get links  4) Play
val results = call("/v1/search?q=dark").getJSONArray("results")
val first = results.getJSONObject(0)
val s = call("/v1/streams?source=\${first.getString("source")}&id=\${Uri.encode(first.getString("id"))}" +
             "&path=\${Uri.encode(first.optString("path"))}&title=\${Uri.encode(first.getString("title"))}&season=1&episode=1")
val link = s.getJSONArray("streams").getJSONObject(0)
if (link.getString("format") == "EMBED") {
    webView.settings.javaScriptEnabled = true
    webView.loadUrl(link.getString("play"))          // Server 3 player page
} else {
    player.setMediaItem(MediaItem.fromUri(link.getString("play")))   // HLS or MP4
    player.prepare(); player.play()
}`;
  const web = `<video id="v" controls playsinline></video>
<script src="https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js"></script>
<script>
const API = "${origin}", KEY = "cdk_your_key";
const DEVICE = localStorage.device || (localStorage.device = crypto.randomUUID());
const call = (p) => fetch(API + p, { headers: { "X-API-Key": KEY, "X-Device-Id": DEVICE } }).then(r => r.json());

const { results } = await call("/v1/search?q=dark");
const r = results[0];
const { streams } = await call(\`/v1/streams?source=\${r.source}&id=\${encodeURIComponent(r.id)}&path=\${encodeURIComponent(r.path||"")}&title=\${encodeURIComponent(r.title)}&season=1&episode=1\`);
const s = streams[0];
if (s.format === "EMBED") {                 // Server 3: show its player
  v.outerHTML = \`<iframe src="\${s.play}" allowfullscreen style="width:100%;aspect-ratio:16/9;border:0"></iframe>\`;
} else if (s.format === "HLS" && Hls.isSupported()) {
  const h = new Hls(); h.loadSource(s.play); h.attachMedia(v);
} else {
  v.src = s.play;
}
</script>`;
  const python = `import requests
API, KEY, DEVICE = "${origin}", "cdk_your_key", "my-pc-1"
H = {"X-API-Key": KEY, "X-Device-Id": DEVICE}

r = requests.get(API + "/v1/search", params={"q": "dark"}, headers=H).json()
item = r["results"][0]
s = requests.get(API + "/v1/streams", headers=H, params={
    "source": item["source"], "id": item["id"], "path": item.get("path", ""),
    "title": item["title"], "season": 1, "episode": 1}).json()
for link in s["streams"]:
    print(link["source"], link["quality"], link["format"], link["audio"], link["play"])`;

  const body = `
  <section class="hero">
    <img class="herologo" src="/logo.jpg" alt="Cinedor"><br>
    <span class="eyebrow">● Cinedor API ${VERSION}</span>
    <h1><span>এক Key-তে Cinedor-এর সব মুভি।</span></h1>
    <p class="lead">Cinedor-এর তিনটা সার্ভার থেকে খোঁজা, তথ্য, সিজন-পর্ব, সব quality আর ভাষা, চালানোর লিংক আর Live TV — সব একটা API থেকে। নিজের অ্যাপ, ওয়েবসাইট বা TV-তে মিনিটেই যোগ করুন।</p>
    <div class="cta"><a class="primary" href="#start">শুরু করুন</a><a class="ghost" href="/player">▶ টেস্ট প্লেয়ার</a><a class="ghost" href="/status">সার্ভার স্ট্যাটাস</a></div>
    <div class="chips"><span class="chip">3 Servers</span><span class="chip">HLS · MP4 · Embed</span><span class="chip">সব ভাষা ও quality</span><span class="chip">Live TV</span><span class="chip">Subtitles</span><span class="chip">Android · Web · TV</span></div>
    <div class="trust"><div><b>3</b><span>Servers</span></div><div><b>1080p</b><span>Up to</span></div><div><b>24/7</b><span>Live TV</span></div><div><b>5 min</b><span>Status checks</span></div></div>
    <div class="banner" id="banner"><span><span class="dot"></span>সার্ভার চেক করা হচ্ছে…</span><a class="muted" href="/status">বিস্তারিত →</a></div>
  </section>

  <div class="toc"><a href="#start">১. শুরু করুন</a><a href="#key">২. Key কীভাবে কাজ করে</a><a href="#flow">৩. ভিডিও চালানোর নিয়ম</a><a href="#endpoints">৪. সব API</a><a href="#code">৫. কোড উদাহরণ</a><a href="#errors">৬. Error-এর মানে</a><a href="#faq">৭. প্রশ্ন-উত্তর</a></div>

  <section id="start" class="card">
    <h2>১. শুরু করুন — ৩টা ধাপ</h2>
    <div class="grid3">
      <div class="step"><div class="n">1</div><b>Key নিন</b><span class="muted">মালিকের কাছ থেকে একটা key নিন। দেখতে এমন: <code>cdk_…</code>। একটা key একটা ডিভাইসে চলে।</span></div>
      <div class="step"><div class="n">2</div><b>দুইটা header পাঠান</b><span class="muted">প্রতিটা request-এ <code>X-API-Key</code> (আপনার key) আর <code>X-Device-Id</code> (এই ডিভাইসের একটা স্থায়ী id)।</span></div>
      <div class="step"><div class="n">3</div><b>খুঁজুন আর চালান</b><span class="muted"><code>/v1/search</code> → <code>/v1/streams</code> → <code>play</code> লিংক প্লেয়ারে দিন। ব্যস!</span></div>
    </div>
    <div class="grid3" style="margin-top:12px">
      <div class="feature"><div class="i">🔎</div><b>তিন সার্ভারে একসাথে খোঁজা</b><span class="muted">একই মুভি একবার আসে, অন্য সার্ভারে থাকলে <code>also</code>-তে দেখায়।</span></div>
      <div class="feature"><div class="i">🎞️</div><b>সব quality আর ভাষা</b><span class="muted">480p থেকে 1080p, Hindi, Bangla, Dual Audio — যেখানে যা আছে সব।</span></div>
      <div class="feature"><div class="i">📺</div><b>Live TV</b><span class="muted">সব চ্যানেল, প্রতিটার ব্যাকআপ লিংকসহ।</span></div>
    </div>
  </section>

  <section id="key" class="card">
    <h2>২. Key কীভাবে কাজ করে</h2>
    <div class="grid2">
      <div class="feature"><b>🔐 এক key = এক ডিভাইস</b><p class="muted">প্রথম যে ডিভাইস (<code>X-Device-Id</code>) key ব্যবহার করে, key তার হয়ে যায়। অন্য ডিভাইসে দিলে <code>KEY_IN_USE</code> আসে। ফোন বদলালে মালিককে বলুন — তিনি প্যানেল থেকে "Free device" করে দেবেন।</p></div>
      <div class="feature"><b>📱 App key (অনেক ডিভাইস)</b><p class="muted">মালিক নিজের অ্যাপের জন্য এমন key বানাতে পারেন যেটা সব ফোনে একসাথে চলে। তখন <code>X-Device-Id</code> লাগে না।</p></div>
      <div class="feature"><b>⏳ মেয়াদ আর দৈনিক সীমা</b><p class="muted">key-এর শেষ তারিখ আর দিনে কতবার ডাকা যাবে তা থাকতে পারে। <code>/v1/me</code> থেকে দেখুন। সীমা রাত ১২টায় (UTC) আবার শুরু হয়।</p></div>
      <div class="feature"><b>🙈 Key গোপন রাখুন</b><p class="muted"><code>play</code> লিংকের ভেতরে key থাকে। লিংক বা key কাউকে শেয়ার করবেন না।</p></div>
    </div>
    ${codebox(`X-API-Key: cdk_xxxxxxxxxxxxxxxxxxxxxxxx\nX-Device-Id: my-phone-1`)}
  </section>

  <section id="flow" class="card">
    <h2>৩. ভিডিও চালানোর নিয়ম</h2>
    <p>প্রতিটা লিংকের <code>format</code> দেখে প্লেয়ার বেছে নিন:</p>
    <table>
      <tr><th>format</th><th>কোথা থেকে</th><th>কীভাবে চালাবেন</th></tr>
      <tr><td><code>HLS</code></td><td><span class="src s1">s1</span><span class="src s2">s2</span> Live TV</td><td><code>play</code> লিংক ExoPlayer / VLC / hls.js-এ দিন।</td></tr>
      <tr><td><code>MP4</code></td><td><span class="src s1">s1</span><span class="src s2">s2</span></td><td><code>play</code> লিংক যেকোনো প্লেয়ারে বা <code>&lt;video&gt;</code>-এ দিন।</td></tr>
      <tr><td><code>EMBED</code></td><td><span class="src s3">s3</span> Server 3</td><td>এটা প্লেয়ারের পাতা, ভিডিও ফাইল না। অ্যাপে <b>WebView</b>-এ, ওয়েবসাইটে <b>iframe</b>-এ খুলুন। প্লেয়ারের ভেতরে বিজ্ঞাপন থাকতে পারে।</td></tr>
    </table>
    <p class="muted">💡 HLS/MP4-এর <code>play</code> লিংক আমাদের সার্ভার দিয়ে যায়, তাই কোনো আলাদা header লাগে না। নিজের অ্যাপে সরাসরি চালাতে চাইলে <code>url</code> + <code>headers</code> ব্যবহার করুন — এতে আরো দ্রুত চলে।</p>
    <p class="muted">💡 সিরিজে <code>season</code> আর <code>episode</code> দিন। <code>title</code> দিলে অন্য সার্ভারের একই মুভির লিংকও যোগ হয় — বেশি quality আর ভাষা পাবেন।</p>
  </section>

  <section id="endpoints" class="card">
    <h2>৪. সব API</h2>
    <p class="muted">নিচে আপনার key বসিয়ে প্রতিটা API এখানেই চালিয়ে দেখতে পারবেন।</p>
    <div class="form" style="grid-template-columns:2fr 1fr"><label>আপনার key<input id="tk" placeholder="cdk_..."></label><label>Device id<input id="td" placeholder="auto"></label></div>
    ${ep({ id: "e-status", path: "/v1/status", free: true, example: "/v1/status", bn: "প্রতিটা সার্ভার (Server 1, 2, 3, Live TV, ডাটাবেস) এখন চলছে কিনা আর সাম্প্রতিক সমস্যা। অ্যাপে \"সার্ভারে সমস্যা\" দেখাতে এটা ব্যবহার করুন।", en: "Live health of every part and recent problems." })}
    ${ep({ id: "e-me", path: "/v1/me", example: "/v1/me", bn: "আপনার key-এর নাম, মেয়াদ, দৈনিক সীমা আর আজ কতবার ব্যবহার হলো।", en: "Your key: name, end date, daily limit and use." })}
    ${ep({ id: "e-home", path: "/v1/home", example: "/v1/home", bn: "ট্রেন্ডিং (s1), নতুন আপলোড (s2), Server 3-এর নতুন (s3), আর তিনটা মিলিয়ে একটা তালিকা।", en: "Trending, latest uploads and Server 3 picks, plus all merged." })}
    ${ep({ id: "e-search", path: "/v1/search", example: "/v1/search?q=dark", params: [["q", "যা খুঁজবেন (কমপক্ষে ২ অক্ষর)"]], bn: "তিন সার্ভারে একসাথে খোঁজা। প্রতিটা ফলাফলে <code>source</code> (s1/s2/s3), <code>id</code>, <code>path</code>, পোস্টার, সাল আর ধরন থাকে।", en: "Search all three sources at once." })}
    ${ep({ id: "e-detail", path: "/v1/detail", example: "/v1/detail?source=s3&id=dark-s1", params: [["source", "s1, s2 বা s3"], ["id", "খোঁজার ফলাফলের id"], ["path", "s1-এর জন্য (খোঁজার ফলাফলে থাকে)"]], bn: "গল্প, সিজন আর পর্ব, অভিনেতা। s3-তে আরো থাকে অন্য সিজনের তালিকা আর কোন quality/ভাষা/সাইজ আছে।", en: "Story, seasons, episodes, cast." })}
    ${ep({ id: "e-streams", path: "/v1/streams", example: "/v1/streams?source=s3&id=dark-s1&title=Dark%20S1&season=1&episode=1", params: [["source, id, path", "খোঁজার ফলাফল থেকে"], ["title", "দিলে অন্য সার্ভারের একই মুভির লিংকও আসে"], ["season, episode", "সিরিজের জন্য"]], bn: "চালানোর সব লিংক: quality, format (HLS/MP4/EMBED), ভাষা, আর প্লেয়ারে দেওয়ার মতো <code>play</code> লিংক। সাবটাইটেল থাকে <code>captions</code>-এ।", en: "Every playable link with a ready play link; subtitles in captions." })}
    ${ep({ id: "e-tv", path: "/v1/tv", example: "/v1/tv?q=sports", params: [["q", "চ্যানেলের নাম দিয়ে ছাঁকা (ইচ্ছামতো)"]], bn: "Live TV-এর সব চ্যানেল, প্রতিটার ব্যাকআপ লিংক আর <code>play</code> লিংকসহ।", en: "Live TV channels with backup links." })}
    ${ep({ id: "e-check", path: "/v1/check", example: "/v1/check?url=https%3A%2F%2Fexample.com%2Fvideo.m3u8", params: [["url", "যে ভিডিও লিংক চেক করবেন"], ["referer", "লাগলে (ইচ্ছামতো)"]], bn: "একটা ভিডিও লিংক এখন চলছে কিনা, কত দ্রুত সাড়া দেয়।", en: "Checks whether a video link works right now." })}
  </section>

  <section id="code" class="card">
    <h2>৫. কোড উদাহরণ</h2>
    <p class="muted">কপি করে নিজের key বসিয়ে দিলেই চলবে।</p>
    <div class="tabs"><span class="tab on" data-g="c" data-t="a">Android (Kotlin)</span><span class="tab" data-g="c" data-t="w">Website (JavaScript)</span><span class="tab" data-g="c" data-t="p">Python</span></div>
    <div class="tabpane on" data-g="c" data-t="a">${codebox(android)}</div>
    <div class="tabpane" data-g="c" data-t="w">${codebox(web)}</div>
    <div class="tabpane" data-g="c" data-t="p">${codebox(python)}</div>
    <h3>উত্তর দেখতে এমন হয় (/v1/streams)</h3>
    ${codebox(`{
  "ok": true,
  "streams": [
    { "source": "s1", "quality": "1080p", "format": "MP4", "audio": "Hindi",
      "url": "https://…", "headers": { "Referer": "https://…" }, "play": "${origin}/v1/proxy?…" },
    { "source": "s3", "quality": "Auto", "format": "EMBED", "audio": "Dual Audio",
      "url": "https://embed.…", "play": "https://embed.…" }
  ],
  "captions": [ { "language": "en", "label": "English", "url": "https://…" } ],
  "languages": ["Hindi", "Dual Audio"]
}`)}
  </section>

  <section id="errors" class="card">
    <h2>৬. Error-এর মানে</h2>
    ${codebox(`{ "ok": false, "error": { "code": "KEY_IN_USE", "message": "..." } }`)}
    <table>
      <tr><th>code</th><th>মানে</th><th>কী করবেন</th></tr>
      <tr><td><code>NO_KEY</code></td><td>key পাঠানো হয়নি</td><td><code>X-API-Key</code> header দিন</td></tr>
      <tr><td><code>BAD_KEY</code></td><td>key ভুল বা মুছে ফেলা</td><td>key ঠিক করে কপি করুন</td></tr>
      <tr><td><code>KEY_OFF</code></td><td>মালিক key বন্ধ করেছেন</td><td>মালিকের সাথে যোগাযোগ করুন</td></tr>
      <tr><td><code>KEY_EXPIRED</code></td><td>key-এর মেয়াদ শেষ</td><td>নতুন key নিন</td></tr>
      <tr><td><code>NO_DEVICE</code></td><td>device id পাঠানো হয়নি</td><td><code>X-Device-Id</code> header দিন</td></tr>
      <tr><td><code>KEY_IN_USE</code></td><td>key অন্য ডিভাইসে বসানো</td><td>মালিককে "Free device" করতে বলুন</td></tr>
      <tr><td><code>DAILY_LIMIT</code></td><td>আজকের সীমা শেষ</td><td>রাত ১২টার (UTC) পর আবার চেষ্টা করুন</td></tr>
      <tr><td><code>BAD_QUERY</code> / <code>BAD_ID</code> / <code>BAD_URL</code></td><td>দরকারি জিনিস দেওয়া হয়নি</td><td>উপরের API তালিকায় parameter দেখুন</td></tr>
      <tr><td><code>SERVER_ERROR</code></td><td>কোনো সার্ভার সাময়িক সমস্যায়</td><td><a href="/status">Status</a> দেখুন, একটু পরে চেষ্টা করুন</td></tr>
    </table>
  </section>

  <section id="faq" class="card">
    <h2>৭. প্রশ্ন-উত্তর</h2>
    <details><summary>EMBED লিংক আমার প্লেয়ারে চলে না কেন?</summary><p class="muted">EMBED মানে ভিডিও ফাইল না, একটা প্লেয়ারের পাতা। এটা WebView (অ্যাপ) বা iframe (ওয়েবসাইট)-এ খুলতে হয়।</p></details>
    <details><summary>একটা মুভিতে একাধিক লিংক কেন?</summary><p class="muted">তিন সার্ভারের সব quality আর ভাষা একসাথে আসে। প্রথমটা না চললে পরেরটা চালান — অ্যাপে নিজে থেকে পরেরটায় যাওয়ার ব্যবস্থা রাখা ভালো।</p></details>
    <details><summary>কোনো সার্ভার কাজ না করলে কীভাবে জানবো?</summary><p class="muted"><a href="/status">Status</a> পাতা বা <code>/v1/status</code> দেখুন। প্রতি কয়েক মিনিটে নিজে থেকে চেক হয়, সমস্যা থাকলে কোন সার্ভার আর কখন থেকে তা দেখায়।</p></details>
    <details><summary>ফোন বদলালে key কী হবে?</summary><p class="muted">নতুন ফোনে <code>KEY_IN_USE</code> আসবে। মালিককে বলুন, তিনি প্যানেল থেকে "Free device" করলে নতুন ফোনে আবার চলবে।</p></details>
    <details><summary>সাবটাইটেল কোথায়?</summary><p class="muted"><code>/v1/streams</code>-এর উত্তরে <code>captions</code>-এ (যেখানে সার্ভার দেয়)। প্লেয়ারে subtitle হিসেবে যোগ করুন।</p></details>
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
  return page("Test player", `
  <div class="top"><div><h1>টেস্ট প্লেয়ার</h1><p class="muted">key দিয়ে যেকোনো মুভি বা সিরিজ খুঁজে, সব লিংক দেখে চালিয়ে পরীক্ষা করুন।</p></div></div>
  <div class="card"><div class="form">
    <label class="wide">API key<input id="k" placeholder="cdk_..."></label>
    <label>খুঁজুন<input id="q" placeholder="মুভি বা সিরিজের নাম" onkeydown="if(event.key==='Enter')go()"></label>
    <button class="primary" onclick="go()">Search</button></div>
    <p id="msg" class="muted"></p></div>
  <div class="card" id="resCard" style="display:none"><h2>ফলাফল</h2><div class="results" id="res"></div></div>
  <div class="card" id="detCard" style="display:none"><h2 id="dt"></h2><p id="ds" class="muted"></p>
    <div id="eps" class="links"></div><h3>লিংক</h3><p class="muted">যেকোনো লিংকে চাপুন। <span class="src s3">EMBED</span> লিংক নিজের প্লেয়ারে খোলে।</p><div class="links" id="links"></div><video id="v" controls playsinline></video></div>
  <script src="https://cdnjs.cloudflare.com/ajax/libs/hls.js/1.5.13/hls.min.js"></script>
  <script>
  const $=(i)=>document.getElementById(i);
  let dev="";try{dev=localStorage.getItem("cdapi_dev")||"";if(!dev){dev="web-"+Math.random().toString(36).slice(2,12);localStorage.setItem("cdapi_dev",dev)}$("k").value=localStorage.getItem("cdapi_key")||""}catch(e){dev="web-"+Math.random().toString(36).slice(2,12)}
  async function call(p){try{localStorage.setItem("cdapi_key",$("k").value.trim())}catch(e){};const r=await fetch(p,{headers:{"X-API-Key":$("k").value.trim(),"X-Device-Id":dev}});const j=await r.json();if(!j.ok)throw new Error(j.error?j.error.code+": "+j.error.message:"Error");return j}
  function esc(s){return String(s||"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]))}
  async function go(){$("msg").textContent="খোঁজা হচ্ছে…";try{const j=await call("/v1/search?q="+encodeURIComponent($("q").value));$("msg").textContent=j.results.length+"টা পাওয়া গেছে";$("resCard").style.display="";
    $("res").innerHTML=j.results.map((r,i)=>'<div class="res" data-i="'+i+'"><img src="'+esc(r.poster)+'" loading="lazy"><b>'+esc(r.title)+'</b><span class="muted"><span class="src '+r.source+'">'+r.source+'</span>'+r.also.map(a=>'<span class="src '+a.source+'">'+a.source+'</span>').join("")+' '+r.type+'</span></div>').join("");
    [...document.querySelectorAll(".res")].forEach(el=>el.onclick=()=>open(j.results[el.dataset.i]))}catch(e){$("msg").textContent=e.message}}
  let cur=null;
  async function open(r){cur=r;$("detCard").style.display="";$("dt").textContent=r.title;$("ds").textContent="লোড হচ্ছে…";$("links").innerHTML="";$("eps").innerHTML="";$("detCard").scrollIntoView({behavior:"smooth"});
    try{const d=await call("/v1/detail?source="+r.source+"&id="+encodeURIComponent(r.id)+"&path="+encodeURIComponent(r.path||""));$("ds").textContent=d.synopsis||"";
      if(d.seasons&&d.seasons.length&&d.seasons[0].episodes.length){$("eps").innerHTML=d.seasons.map(s=>s.episodes.map(e=>'<button class="mini" onclick="links('+s.season+','+e+',this)">S'+s.season+' E'+e+'</button>').join("")).join("")}else links(0,0)}catch(e){$("ds").textContent=e.message}}
  async function links(se,ep,btn){document.querySelectorAll("#eps .mini").forEach(b=>b.classList.remove("on"));if(btn)btn.classList.add("on");$("links").textContent="লিংক আনা হচ্ছে…";try{const j=await call("/v1/streams?source="+cur.source+"&id="+encodeURIComponent(cur.id)+"&path="+encodeURIComponent(cur.path||"")+"&title="+encodeURIComponent(cur.title)+"&season="+se+"&episode="+ep);
    if(!j.streams.length){$("links").textContent="কোনো লিংক পাওয়া যায়নি।";return}
    $("links").innerHTML=j.streams.map((s,i)=>'<button class="mini" data-i="'+i+'"><span class="src '+s.source+'">'+s.source+'</span>'+esc(s.quality)+' · '+s.format+(s.audio?' · '+esc(s.audio):'')+'</button>').join("");
    [...$("links").querySelectorAll("button")].forEach(b=>b.onclick=()=>{$("links").querySelectorAll("button").forEach(x=>x.classList.remove("on"));b.classList.add("on");play(j.streams[b.dataset.i].play,j.streams[b.dataset.i].format)})}catch(e){$("links").textContent=e.message}}
  let hls=null;function play(u,f){const v=$("v");if(hls){hls.destroy();hls=null}
    const old=document.getElementById("emb");if(old)old.remove();
    if(f==="EMBED"){v.pause();v.style.display="none";const fr=document.createElement("iframe");fr.id="emb";fr.src=u;fr.allowFullscreen=true;fr.setAttribute("allow","autoplay; fullscreen; picture-in-picture");fr.style.cssText="width:100%;aspect-ratio:16/9;border:0;border-radius:18px;margin-top:12px;background:#000";v.after(fr);return}
    v.style.display="";
    if(f==="HLS"&&window.Hls&&Hls.isSupported()){hls=new Hls();hls.loadSource(u);hls.attachMedia(v)}else v.src=u;v.play().catch(()=>{})}
  </script>`, "/player");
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
      if (url.pathname === "/logo.jpg" || url.pathname === "/favicon.ico") {
        const bin = Uint8Array.from(atob(LOGO_B64), (c) => c.charCodeAt(0));
        return new Response(bin, { headers: { "Content-Type": "image/jpeg", "Cache-Control": "public, max-age=604800" } });
      }
      if (url.pathname === "/panel" || url.pathname.startsWith("/panel/")) return await panel(request, env, url);
      if (url.pathname === "/player") return html(playerPage());
      if (url.pathname === "/" || url.pathname === "/docs") return html(docsPage(url.origin));
      return err(404, "NOT_FOUND", "Not found.");
    } catch (e) {
      return err(500, "SERVER_ERROR", String((e && e.message) || e));
    }
  },
};
