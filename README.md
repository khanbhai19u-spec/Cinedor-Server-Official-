# Cinedor API — আলাদা API Key সিস্টেম

এটা Cinedor অ্যাপ থেকে সম্পূর্ণ আলাদা repo। নতুন কোড আসলে শুধু `worker.js` আবার Cloudflare-এ বসিয়ে Deploy করলেই হবে। একটাই Cloudflare Worker নিজেই সব:

| ঠিকানা | কী |
|---|---|
| `/` | ওয়েবসাইট + পুরো ডকুমেন্টেশন (ইংরেজি + বাংলা) |
| `/panel` | মালিকের প্যানেল: key বানানো, বন্ধ/চালু, ডিভাইস ছাড়ানো, মুছা, আজকের ব্যবহার |
| `/player` | টেস্ট প্লেয়ার: key দিয়ে খুঁজে ভিডিও চালিয়ে দেখা |
| `/status` | সার্ভার স্ট্যাটাস: কোন সার্ভার চলছে, কোনটায় সমস্যা, কখন থেকে, আগের সমস্যার তালিকা |
| `/v1/...` | API (key লাগে) |

তিন জায়গার কনটেন্ট একসাথে: **s1** = MovieBox, **s2** = MovieLinkBD (আপনার Server 2 worker দিয়ে), **s3** = MovieNestBD।

**MovieNestBD (s3) সম্পর্কে:** খোঁজা, নতুন মুভি, তথ্য, সিজন-পর্ব আর কোন quality/ভাষা/সাইজ আছে সব আসে। দেখার জন্য দেওয়া হয় সাইটের নিজের প্লেয়ার (`format: "EMBED"`), যেটা WebView বা iframe-এ খুলতে হয়। সাইটের ডাউনলোড ফাইল সাইটের নিজের পাতাতেই থাকে, API সেগুলো দেয় না।

## একবার সেটআপ (১০ মিনিট)

1. **Cloudflare** → Workers & Pages → **Create** → **Create Worker** → নাম দিন যেমন `cinedor-api` → Deploy।
2. **Edit code** → সব মুছে কোড বসান → **Deploy**।
   কোড কপি করার লিংক (খুলে সব select করে copy): https://raw.githubusercontent.com/contactbanglascreen-bit/Cinedor-Api-/main/worker.js
3. **ডাটাবেস (key রাখার জায়গা):**
   - বাম মেনু → Storage & Databases → **D1** → **Create database** → নাম `cinedor-api` → Create।
   - Worker-এ ফিরে → **Settings** → **Bindings** → **Add** → **D1 database** → Variable name: **`DB`** → database: `cinedor-api` → Save।
4. **প্যানেলের পাসওয়ার্ড:** Worker → **Settings** → **Variables and Secrets** → **Add** → Type: **Secret** → Name: **`ADMIN_PASSWORD`** → Value: আপনার পাসওয়ার্ড → Save।
5. (ইচ্ছামতো) **Variables**:
   - `SERVER2_URL` = আপনার Server 2 worker লিংক (না দিলে আগেরটা ব্যবহার হবে)।
   - `TV_PLAYLISTS` = Live TV-এর `.m3u` লিংক, কমা দিয়ে আলাদা (না দিলে অ্যাপের চ্যানেল লিস্ট)।
   - `TMDB_KEY` = (ইচ্ছামতো) themoviedb.org-এর ফ্রি API key। দিলে TMDB ID থেকে নাম, পোস্টার আর গল্প আরো নিখুঁত আসে। না দিলে Wikidata থেকে নাম নেওয়া হয়।
   - `MOVIENEST_URL` = MovieNestBD-এর ঠিকানা, কমা দিয়ে আলাদা (না দিলে .best, .com, .cv, .click, .xyz নিজে থেকে চেষ্টা করে)।
6. **নিজে থেকে সার্ভার চেক (ভালো হয়):** Worker → **Settings** → **Triggers** → **Cron Triggers** → **Add** → **Every 5 minutes** → Save। এতে প্রতি ৫ মিনিটে Server 1, Server 2, Live TV আর ডাটাবেস চেক হয়। কোনোটায় সমস্যা হলে ওয়েবসাইট আর স্ট্যাটাস পাতায় সাথে সাথে দেখায়। এটা না করলেও কেউ ওয়েবসাইট খুললে চেক হয়।
7. ব্যস। `https://cinedor-api.<আপনার-নাম>.workers.dev/` খুলুন।

টেবিলগুলো প্রথম request-এ নিজে থেকেই তৈরি হয়।

## Key বানানো ও চালানো

1. `/panel` → পাসওয়ার্ড দিয়ে লগইন।
2. **Make keys**: নাম, কতগুলো (১–৫০), কত দিন চলবে (০ = সারাজীবন), দিনে কত request (০ = সীমা নেই) → **Make keys**।
3. key-এর উপর চাপলে কপি হয়ে যায়। যাকে দেবেন তাকে key আর ওয়েবসাইটের লিংক দিন। ডকুমেন্টেশন ওখানেই আছে।

**দুই রকম key:**
- **One device (সাধারণ):** অন্যদের দেওয়ার জন্য, শুধু একটা ডিভাইসে চলে।
- **Many devices (App key):** আপনার নিজের অ্যাপের জন্য। অ্যাপ যত ফোনে আছে, সবাই একই key দিয়ে চালাতে পারবে। পরে Cinedor অ্যাপ এই API দিয়ে চালাতে এটাই লাগবে।

**নিয়ম:**
- **একটা key একটা ডিভাইসেই চলে।** প্রথম যে ডিভাইস (`X-Device-Id`) ব্যবহার করবে, key তার হয়ে যায়। অন্য ডিভাইসে `KEY_IN_USE` আসে।
- ব্যবহারকারী ফোন বদলালে প্যানেলে **Free device** চাপুন। তখন নতুন ডিভাইসে আবার একবার বসানো যাবে।
- **Turn off**: সাথে সাথে বন্ধ। **Turn on**: আবার চালু। **Delete**: চিরতরে মুছে যায়।
- প্যানেলের উপরে দেখা যায় মোট key, কতগুলো চালু, আজ কতবার API ডাকা হয়েছে আর কোন endpoint বেশি ব্যবহার হচ্ছে।

## API সংক্ষেপে

প্রতিটা request-এ দুইটা header পাঠাতে হয়:

```
X-API-Key: cdk_...
X-Device-Id: এই-ডিভাইসের-স্থায়ী-id
```

| Endpoint | কাজ |
|---|---|
| `GET /v1/status` | প্রতিটা সার্ভারের অবস্থা আর সাম্প্রতিক সমস্যা (key লাগে না)। অ্যাপে "সার্ভারে সমস্যা" দেখাতে এটা ব্যবহার করুন। |
| `GET /v1/me` | key-এর তথ্য, মেয়াদ, আজকের ব্যবহার |
| `GET /v1/home` | Trending + নতুন আপলোড |
| `GET /v1/search?q=` | দুই জায়গায় একসাথে খোঁজা |
| `GET /v1/detail?source=&id=&path=` | গল্প, সিজন-পর্ব, অভিনেতা |
| `GET /v1/streams?source=&id=&path=&title=&season=&episode=` | সব quality আর ভাষার লিংক, সাথে সরাসরি চালানোর `play` লিংক, আর সাবটাইটেল |
| `GET /v1/tv?q=` | Live TV চ্যানেল আর ব্যাকআপ লিংক |
| `GET /v1/check?url=` | একটা ভিডিও লিংক এখন চলে কিনা |

বিস্তারিত উদাহরণসহ ওয়েবসাইটের `/` পাতায় আছে।

## জেনে রাখুন

- **Cloudflare ফ্রি সীমা:** দিনে ১,০০,০০০ request। ভিডিও `play` লিংক worker-এর ভেতর দিয়ে যায়, আর ভিডিওর প্রতিটা ছোট অংশ একটা আলাদা request গোনা হয়। তাই অনেক মানুষ একসাথে দেখলে সীমা দ্রুত শেষ হতে পারে। তখন Cloudflare-এর Paid plan (মাসে $5) লাগবে।
- **D1 ফ্রি সীমা:** দিনে ৫০ লাখ পড়া আর ১ লাখ লেখা। প্রতিটা API request-এ দুইবার লেখা হয়, তাই দিনে মোটামুটি ৫০,০০০ API request পর্যন্ত ফ্রি।
- `play` লিংকে key থাকে, তাই ব্যবহারকারীদের বলুন সেটা যেন শেয়ার না করে।
- MovieBox বা MovieLinkBD তাদের সাইট বদলালে কোনো অংশ সাময়িক কাজ নাও করতে পারে। তখন worker আপডেট লাগবে।

## Cinedor Player

`/player` পাতায় একটাই ঘর: নাম, TMDB ID (`550`), IMDb/OMDb ID (`tt0137523`) বা ভিডিও লিংক দিলেই চলে, আর iframe কোড পাওয়া যায়।
iframe লিংক: `/embed/movie/{tmdb}` · `/embed/tv/{tmdb}/{s}/{e}` · `/embed/imdb/{tt}` · `/embed/imdb/{tt}/{s}/{e}` · `/embed/watch?source=&id=&title=` · `/embed/url?u=` — সবগুলোর শেষে `?key=cdk_…`।
API: `/v1/find?id=550&type=movie` বা `/v1/find?id=tt0137523`।

## Key প্ল্যান

Panel → Key বানান → প্ল্যান: ১ মাস, ৩ মাস, ৬ মাস, ১ বছর, লাইফটাইম, ট্রায়াল (৩ দিন) বা নিজে দিন লিখে।
প্রতিটা key-তে "+১ মাস / +৩ মাস / +১ বছর / লাইফটাইম" বোতাম আছে — মেয়াদ বাড়ায় আর বন্ধ key আবার চালু করে। `/v1/me`-তে `plan` আর `days_left` আসে।

## নিরাপত্তা

- **সই করা play লিংক:** প্রতিটা লিংকে HMAC সই আর ৬ ঘণ্টার মেয়াদ। লিংক বদলালে, পুরনো হলে বা key বন্ধ করলে আর চলে না। API কখনো ভিডিওর আসল ঠিকানা দেয় না।
- **ওয়েবসাইট লক:** Panel-এ key-তে ডোমেইন দিলে (যেমন `cinedor.vercel.app`) সেই key শুধু ওই সাইটে চলে; প্লেয়ারে `frame-ancestors` দিয়ে ব্রাউজারও আটকায়।
- **Panel:** ৫ বার ভুল পাসওয়ার্ডে ১৫ মিনিট লক, অন্য সাইটের ফর্ম বন্ধ, HttpOnly/Secure/SameSite cookie।
- **সব পাতায়:** CSP, X-Frame-Options, HSTS, nosniff, Referrer-Policy, Permissions-Policy।
- চাইলে `SIGN_SECRET` নামে আলাদা Secret দিন (না দিলে `ADMIN_PASSWORD` থেকে সই হয়)।

## Vercel দিয়ে ওয়েবসাইট লাইভ

API চলে Cloudflare-এ (ডাটাবেস D1 আর cron শুধু ওখানে চলে)। Vercel শুধু সুন্দর ঠিকানা দেয় আর সব অনুরোধ Cloudflare-এ পাঠায় (`vercel.json`)। ভিডিও সবসময় সরাসরি Cloudflare থেকে যায়, তাই Vercel-এর ফ্রি সীমা খরচ হয় না।

1. vercel.com → **Add New → Project** → এই GitHub রিপো বেছে **Import**।
2. Framework: **Other**, Build Command ও Output খালি রাখুন → **Deploy**।
3. হয়ে গেলে `https://<নাম>.vercel.app` খুললেই পুরো সাইট (Docs, Player, Status, Panel) চলবে।
4. নিজের ডোমেইন লাগালে Cloudflare Worker-এ Variable `PUBLIC_URL` = `https://আপনার-ডোমেইন` দিন।

Cloudflare Worker-এর ঠিকানা বদলালে `vercel.json`-এ `server.cinedor.workers.dev` বদলে দিন।
