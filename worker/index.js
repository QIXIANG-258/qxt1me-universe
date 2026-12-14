/* universe 的 Worker 入口 —— 只做一件事：访客计数（2026-10-10 新增）

   背景：universe 此前是**纯静态 Worker**（wrangler.jsonc 里没有 main，
   assets.directory 直接指向 ./src）。作者要在左下角放一份**真实的**访客记录，
   而真实计数必须有持久化存储 —— 前端算不出来。所以这里加一个极小的 Worker：
   静态资源照旧由 assets 托管，只有 /api/visits 这一个路径走代码。

   ⚠️ 家族铁律：**零第三方依赖**。所以没用不蒜子之类的公共计数服务，
      而是用本账号自己的 KV（`UV_VISITS`）。
   ⚠️ 不能让 /api/* 落到静态资源兜底上（那样会返回 404 页而不是 JSON），
      所以 assets 配了 `run_worker_first: ["/api/*"]`（见 wrangler.jsonc）。

   接口设计：
     POST /api/visits   记一次访问 → { total, today, days }
     GET  /api/visits   只读当前值（不 +1）→ 同上
   为什么要 POST 才 +1：GET 会被浏览器、爬虫、预取**自动重放**，
   一个 GET 计数器等于每次爬虫路过都 +1，数字很快就不像人看的了。

   防刷（务实而非严密）：
     · 同一 IP 同日只计一次 —— 用 KV 的 `seen:<日期>:<IP哈希>` 键，TTL 到当日结束
     · IP 只存**哈希**不存明文（本站零追踪原则）。该哈希是**假名化的去重
       标识**，不是「不可反查」的匿名值 —— 理由见下面 ipHash 的注释，别把
       措辞写过头。
     · 计数本身照旧每次都读，所以刷新页面数字不会跳（同日同 IP 不重复累加）

   KV 键设计：
     total          累计总访问（字符串数字）
     <YYYY-MM-DD>   当日访问数（裸日期键，无前缀）
     days           有过访问的天数（用于「第多少天」这类展示留白）
     seen:<日期>:<h>  当日去重标记（TTL 至当日 24:00 UTC+8）
*/

const TZ_OFFSET_MS = 8 * 60 * 60 * 1000;      // 站群所在地：UTC+8

/* 站点本地日期（YYYY-MM-DD）。用固定偏移而不是 toLocaleDateString，
   避免 Worker 运行环境的时区/ICU 差异导致「今天」算错。 */
function localDate(now) {
  const d = new Date(now + TZ_OFFSET_MS);
  return d.toISOString().slice(0, 10);
}

/* 距当日 24:00（站点本地）还有多少秒 —— 用作去重键的 TTL。
   ⚠️ 不能简单用 `ceil(local/dayMs)*dayMs` 求「下一个整日边界」：当 local 恰好
   整除 dayMs（即恰好本地 00:00:00.000）时 next === local，差额为 0，会被下面的
   兜底值变成 **60 秒** —— 一秒之后就跨了午夜，从没打算这么快失效。
   所以先取「当日 00:00」再 +1 天，永远得到一个真正的未来时刻。
   真实 KV 的 expirationTtl 上限是 1 年，这里的上界约 24 小时，安全。 */
function secondsUntilLocalMidnight(now) {
  const local = now + TZ_OFFSET_MS;
  const dayMs = 24 * 60 * 60 * 1000;
  const dayStart = Math.floor(local / dayMs) * dayMs;   // 当日 00:00（本地）
  const next = dayStart + dayMs;                        // 次日 00:00（本地）
  return Math.max(60, Math.floor((next - local) / 1000));
}

/* IP → 短哈希（FNV-1a）。

   ⚠️ 这是**假名化的去重标识**，不是「不可反查」的匿名值 —— 措辞别写过头：
     · 盐（"uv-salt-2026::"）是**源码里的公开字面量**，不是密钥；
     · 只用 SHA-256 摘要的前 8 字节，再折叠成 **32 位**（约 43 亿种）——
       摘要空间远小于 SHA-256 全长，碰撞概率显著上升；
     · IPv4 候选空间本就有限（约 37 亿），已知候选可用同一盐穷举反查。
   它唯一的用途是「同一 IP 在同一天内得到同一个键」，够用即可。
   若将来真需要抗反查，应改为 HMAC（密钥放 Worker secret）+ 全长摘要。 */
async function ipHash(ip) {
  const data = new TextEncoder().encode("uv-salt-2026::" + ip);
  const buf = await crypto.subtle.digest("SHA-256", data);
  const arr = new Uint8Array(buf);
  let h = 0x811c9dc5;
  for (let i = 0; i < 8; i++) {
    h ^= arr[i];
    h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
  }
  return h.toString(36);
}

const CLUSTER_SITES = {
  blog: "https://blog.qxtime.dev",
  gear: "https://gear.qxtime.dev",
  "2048": "https://2048.qxtime.dev",
  osu: "https://osu.qxtime.dev",
  qmarkdownx: "https://qmarkdownx.qxtime.dev",
  gis: "https://gis.qxtime.dev",
};

const ALLOWED_ORIGINS = new Set([
  "https://universe.qxtime.dev",
  ...Object.values(CLUSTER_SITES),
]);

function corsHeaders(request) {
  const origin = request.headers.get("Origin");
  if (!origin || !ALLOWED_ORIGINS.has(origin)) return {};
  const h = {
    "access-control-allow-origin": origin,
    "access-control-allow-methods": "GET, POST, OPTIONS",
    "vary": "Origin",
  };
  if (origin !== "https://universe.qxtime.dev") {
    h["cross-origin-resource-policy"] = "cross-origin";
  }
  return h;
}

function json(obj, status, extraHeaders) {
  return new Response(JSON.stringify(obj), {
    status: status || 200,
    headers: {
      "content-type": "application/json; charset=utf-8",
      /* 计数接口绝不能被缓存 —— 否则第二个访客看到的是第一个人的数字。
         用 no-store 而不是 no-cache：后者仍可能被 CDN 缓存后回源验证。 */
      "cache-control": "no-store",
      ...(extraHeaders || {}),
    },
  });
}

async function readCounts(env, date) {
  const [total, today, days] = await Promise.all([
    env.UV_VISITS.get("total"),
    env.UV_VISITS.get(date),
    env.UV_VISITS.get("days"),
  ]);
  return {
    total: parseInt(total || "0", 10),
    today: parseInt(today || "0", 10),
    days: parseInt(days || "0", 10),
  };
}

/* 兄弟站计数：每站单键 JSON（site:<key>），读取仅 1 次 KV、写入仅 2 次（数据+去重），
   跨日自动将 today 归零而不堆积历史日期键。 */
async function readSiteCounts(env, site, date) {
  const raw = await env.UV_VISITS.get("site:" + site);
  if (!raw) return { total: 0, today: 0, days: 0 };
  try {
    const d = JSON.parse(raw);
    const total = parseInt(d.total || 0, 10) || 0;
    const days = parseInt(d.days || 0, 10) || 0;
    const today = d.date === date ? (parseInt(d.today || 0, 10) || 0) : 0;
    return { total, today, days };
  } catch (_) {
    return { total: 0, today: 0, days: 0 };
  }
}

async function probeSite(url) {
  const t0 = Date.now();
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 4000);
  try {
    const r = await fetch(url, { method: "HEAD", redirect: "follow", signal: ac.signal });
    clearTimeout(timer);
    return { ok: r.status >= 200 && r.status < 400, status: r.status, ms: Date.now() - t0 };
  } catch (_) {
    clearTimeout(timer);
    return { ok: false, status: 0, ms: null };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/ping") {
      if (request.method !== "GET" && request.method !== "HEAD") {
        return json({ ok: false, error: "method not allowed" }, 405);
      }
      if (url.searchParams.get("cluster") === "1") {
        const targets = [
          ["blog", "https://blog.qxtime.dev/"],
          ["gear", "https://gear.qxtime.dev/"],
          ["2048", "https://2048.qxtime.dev/"],
          ["osu", "https://osu.qxtime.dev/"],
          ["qmarkdownx", "https://qmarkdownx.qxtime.dev/"],
        ];
        if (url.searchParams.get("gis") === "1") {
          targets.push(["gis", "https://gis.qxtime.dev/"]);
        }
        const entries = await Promise.all(
          targets.map(async ([k, u]) => [k, await probeSite(u)])
        );
        return json({ ok: true, ts: Date.now(), sites: Object.fromEntries(entries) });
      }
      return json({ ok: true, ts: Date.now() });
    }
    if (url.pathname !== "/api/visits") {
      /* 非计数路径交回静态资源（正常情况下走不到这里，因为
         assets 只把 /api/* 标记为 run_worker_first） */
      return env.ASSETS ? env.ASSETS.fetch(request) : new Response("Not found", { status: 404 });
    }

    const cors = corsHeaders(request);

    if (request.method === "OPTIONS") {
      if (!cors["access-control-allow-origin"]) {
        return json({ ok: false, error: "forbidden origin" }, 403);
      }
      return new Response(null, { status: 204, headers: { ...cors, "access-control-max-age": "86400" } });
    }

    const now = Date.now();
    const date = localDate(now);
    const siteParam = (url.searchParams.get("site") || "").trim().toLowerCase();

    /* 只读：不累加（轮询 / 复核 / 站群横展面板用） */
    if (request.method === "GET") {
      if (url.searchParams.get("cluster") === "1") {
        try {
          const keys = ["blog", "gear", "2048", "osu", "qmarkdownx"];
          if (url.searchParams.get("gis") === "1") keys.push("gis");
          const [uv, ...others] = await Promise.all([
            readCounts(env, date),
            ...keys.map((k) => readSiteCounts(env, k, date)),
          ]);
          const sites = { universe: uv };
          keys.forEach((k, i) => { sites[k] = others[i]; });
          return json({ ok: true, date: date, ...uv, counted: false, sites }, 200, cors);
        } catch (e) {
          return json({ ok: false, date: date, error: "kv unavailable" }, 503, cors);
        }
      }
      if (siteParam && siteParam !== "universe") {
        if (!CLUSTER_SITES[siteParam]) {
          return json({ ok: false, error: "unknown site" }, 400, cors);
        }
        try {
          const sc = await readSiteCounts(env, siteParam, date);
          return json({ ok: true, site: siteParam, date: date, ...sc, counted: false }, 200, cors);
        } catch (e) {
          return json({ ok: false, site: siteParam, date: date, error: "kv unavailable" }, 503, cors);
        }
      }
      const c = await readCounts(env, date);
      return json({ ok: true, date: date, ...c, counted: false }, 200, cors);
    }

    if (request.method !== "POST") {
      return json({ ok: false, error: "method not allowed" }, 405, cors);
    }

    /* 兄弟站上报：严格校验 Origin 必须与声明的 site 域名一一对应，防止外部站刷数 */
    if (siteParam && siteParam !== "universe") {
      const expectOrigin = CLUSTER_SITES[siteParam];
      if (!expectOrigin) {
        return json({ ok: false, error: "unknown site" }, 400, cors);
      }
      const reqOrigin = request.headers.get("Origin") || "";
      if (reqOrigin !== expectOrigin) {
        return json({ ok: false, error: "forbidden origin" }, 403, cors);
      }
      const ip = request.headers.get("CF-Connecting-IP") || "unknown";
      const seenKey = "seen:" + siteParam + ":" + date + ":" + (await ipHash(ip));
      let counted = false;
      try {
        const already = await env.UV_VISITS.get(seenKey);
        if (!already) {
          const cur = await readSiteCounts(env, siteParam, date);
          const next = {
            total: cur.total + 1,
            today: cur.today + 1,
            days: cur.today === 0 ? cur.days + 1 : cur.days,
            date: date,
          };
          await Promise.all([
            env.UV_VISITS.put("site:" + siteParam, JSON.stringify(next)),
            env.UV_VISITS.put(seenKey, "1", {
              expirationTtl: secondsUntilLocalMidnight(now),
            }),
          ]);
          counted = true;
          return json({ ok: true, site: siteParam, date: date, total: next.total, today: next.today, days: next.days, counted: true }, 200, cors);
        }
        const c = await readSiteCounts(env, siteParam, date);
        return json({ ok: true, site: siteParam, date: date, ...c, counted: false }, 200, cors);
      } catch (e) {
        return json({ ok: false, site: siteParam, date: date, counted: counted, error: "kv unavailable" }, 503, cors);
      }
    }

    /* universe 主站计数（保持原键结构 total / <YYYY-MM-DD> / days / seen:<date>:<h> 不变） */
    const ip = request.headers.get("CF-Connecting-IP") || "unknown";
    const seenKey = "seen:" + date + ":" + (await ipHash(ip));

    let counted = false;
    try {
      const already = await env.UV_VISITS.get(seenKey);
      if (!already) {
        const cur = await readCounts(env, date);
        const isNewDay = cur.today === 0;
        await Promise.all([
          env.UV_VISITS.put("total", String(cur.total + 1)),
          env.UV_VISITS.put(date, String(cur.today + 1)),
          env.UV_VISITS.put("days", String(isNewDay ? cur.days + 1 : cur.days)),
          /* 去重标记：TTL 到当日结束，过了午夜自动失效 ——
             这样「同一天同一人只算一次」不需要额外的清理任务 */
          env.UV_VISITS.put(seenKey, "1", {
            expirationTtl: secondsUntilLocalMidnight(now),
          }),
        ]);
        counted = true;
      }
    } catch (e) {
      /* KV 抖动不应该让页面报错 —— 计数失败就退回只读结果。
         ⚠️ 必须同时给出**失败状态码**：只返回 200 + ok:false 是不够的，
         因为前端的 fetch 判据天然按 HTTP 状态分支（r.ok），而一个 200 的
         响应体里 total 仍是**数字 0**，会被当成「今天真的一位访客都没有」
         渲染出来 —— 那就成了编数字，与「不编造数字」的承诺相反。
         5xx 让它走 catch 分支：徽标保持隐藏。 */
      const c = await readCounts(env, date).catch(() => ({ total: 0, today: 0, days: 0 }));
      return json({ ok: false, date: date, ...c, counted: false, error: "kv unavailable" }, 503, cors);
    }

    /* 读回最新计数。⚠️ 这一步**不能**省掉 catch —— 前面写成功了但读失败时，
       未捕获的异常会让整个响应变成 Cloudflare 的 500 错误页（非 JSON），
       前端拿到的是解析失败而不是可判别的失败。降级为 503 + JSON 更可控。 */
    let c;
    try {
      c = await readCounts(env, date);
    } catch (e) {
      return json({ ok: false, date: date, counted: counted, error: "kv unavailable" }, 503, cors);
    }
    return json({ ok: true, date: date, ...c, counted: counted }, 200, cors);
  },
};
