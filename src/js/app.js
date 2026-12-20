/* =========================================================
   universe · 交互
   基座 rjshkhr/startpage 的时钟与搜索逻辑保留，另加：
   中英切换、明暗切换、站点直达前缀。
   ========================================================= */
(function () {
  "use strict";

  var $ = function (s) { return document.querySelector(s); };

  /* ---------------------------------------------------------
     1. 时钟
     原版固定用 en-US 格式且不随语言变；这里跟随当前语言。
     --------------------------------------------------------- */
  var clockTime = $("#clockTime");
  var clockDate = $("#clockDate");

  function updateClock() {
    var now = new Date();
    var hh = String(now.getHours()).padStart(2, "0");
    var mm = String(now.getMinutes()).padStart(2, "0");
    if (clockTime) clockTime.textContent = hh + ":" + mm;

    if (clockDate) {
      var isEn = document.documentElement.lang === "en";
      clockDate.textContent = isEn
        ? now.toLocaleDateString("en-US", { weekday: "short", month: "short", day: "numeric" })
        : now.toLocaleDateString("zh-CN", { year: "numeric", month: "long", day: "numeric", weekday: "short" });
    }
  }

  updateClock();
  /* 原版是 setInterval 每秒跑一次只为刷分钟。这里对齐到整分再走 1 分钟，
     避免无意义地每秒重排一次日期（原版那句每秒都重写 date 文案）。 */
  var msToNextMinute = (60 - new Date().getSeconds()) * 1000;
  setTimeout(function () {
    updateClock();
    setInterval(updateClock, 60000);
  }, msToNextMinute);

  /* ---------------------------------------------------------
     2. 搜索 / 直达
     --------------------------------------------------------- */
  var BLOG = "https://blog.qxtime.dev/";
  var GEAR = "https://gear.qxtime.dev/";
  var G2048 = "https://2048.qxtime.dev/";
  var OSU = "https://osu.qxtime.dev/";
  var QMD = "https://qmarkdownx.qxtime.dev/";

  /* 站点直达。前缀对应「站点」栏里的站名，不是站内某页 ——
     universe 只负责把前缀解析到「哪个站」。
     ⚠️ 这里别放 ph:/gear: 这类站内视图前缀：blog 的视图是 JS 切 tab、
        没有 URL 路由，指不过去（详见 README 的「待办」）。
        gear 站自己**有** hash 路由（#k=lens&b=Canon），将来要深链可以指过去。 */
  var SITES = {
    "ph:": BLOG,        /* 摄影博客 Photo Blog */
    "blog:": BLOG,
    "gear:": GEAR,      /* 器材筛选库 Gear Index */
    "gs:": GEAR,
    "2048:": G2048,     /* 2048 小游戏（2026-10-07 上线） */
    "game:": G2048,
    "osu:": OSU,        /* osu! Lab 谱面预览与 AI 制谱台（2026-12-09 上线） */
    "md:": QMD,         /* Qmarkdownx 微内核模块化 Markdown 工具（2026-12-14 上线） */
    "qmd:": QMD
  };

  /* ---------------------------------------------------------
     搜索引擎前缀 + **按网络自动选线路**（2026-10-11 作者要求）

     作者原话：「我们的搜索引擎似乎默认的是谷歌，不如两种线路，
               国内网络连接的会使用 bing，国外的用谷歌」

     === 为什么是「网络先选」，而不是「浏览器语言先选」 ===
     我的第一直觉是「读 navigator.language，zh → 必应」。
     **这条路是错的**，用本机实测就能证伪：
     本机（成都、Chrome/Edge 中文）读到的不是 `zh-CN`，
     而是 **`en-US`** —— 因为作者登录了 Google 账号、
     浏览器开了「同步语言偏好」，语言列表被账号顺成了英文。
     即 **语言 ≠ 网络位置**：一个中国人用英文界面、或一个
     外国人在中国出差，语言判据都会给出相反的答案。
     真需求说的是「国内**网络**」——那只有一件事说了算：
     **这个网络到底连不连得上 google。** 所以只探测，不猜语言。

     === 怎么探测（异步无法参与「回车就跳」）===
     回车是同步路径，不能现探现用。做法是**页面加载时探一次、
     把结果存下来**，回车时读缓存。
       · 探测方式：`new Image()` 打 `https://www.google.com/generate_204`
         —— 这个端点**没有任何 CORS 头**，用 fetch 会在跨国
         预检上额外浪费几百毫秒；Image 不受 CORS 限制，
         只需知道「成没成」。
       · 成功 → google；出错 / 超时 → bing。
       · **超时 2500ms**：穿墙时 google 通常要么很快通、要么
         直接被 RST，真到 2.5 秒还没结果就是不可用。
       · **探测期间回车**：按 bing 走（`googleReachable` 初值 false）。
         理由是这个站群的作者与主要访客都在国内，且**万一判错**，
         必应在两边都能打开、谷歌在国内打不开 —— 押必应的
         失败代价更低。宁可慢一点，不要打不开。

     ⚠️ 家族铁律「界面零彩度」在这里同样成立：**不给线路
        加任何颜色标记**，不因为「选中谷歌」就点亮一个色块。
        默认项只用一行 11px 灰字说明，不引强调色。
     --------------------------------------------------------- */
  var ENGINES = {
    "g:": "https://www.google.com/search?q=",
    "b:": "https://www.bing.com/search?q=",
    "ddg:": "https://duckduckgo.com/?q="
  };

  /* 探测端点：/generate_204 成功返回 204 空体，是最省的连通性探针 */
  var PROBE_URL = "https://www.google.com/generate_204";
  var PROBE_TIMEOUT = 2500;

  /* 探测结果。**初值 = false（用必应）**，见上文「探测期间回车」。
     这个变量在页面加载时被异步改写，回车时读取。 */
  var googleReachable = false;

  /* 纯函数：把「可达性」映射到引擎名。单独抽出来是为了让探针
     能给**两组真值**直接喂进去验，不必靠真的断网来测分支
     （靠改网络测分支的探针，在 CI 或别人机器上跑不出第二种结果）。 */
  function engineFor(reachable) {
    return reachable === true ? "google" : "bing";
  }

  /* 探测 google 连通性，只回答 true/false，绝不抛错 */
  function probeGoogle(cb) {
    var settled = false;
    var img = new Image();
    var timer = setTimeout(function () {
      if (settled) return;
      settled = true;
      img.onload = img.onerror = null;
      img.src = "";                       /* 中止在途请求 */
      cb(false);
    }, PROBE_TIMEOUT);

    img.onload = function () {            /* 204 空体也算 load */
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cb(true);
    };
    img.onerror = function () {           /* RST / DNS 失败 / 被墙 */
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      cb(false);
    };
    img.src = PROBE_URL;
  }

  probeGoogle(function (reachable) {
    googleReachable = reachable;
    /* 探测是异步的，结果可能晚于首帧。提示条上那个「默认」标记
       是随引擎变的，所以探完要重渲染一次。
       （不重渲染的话，提示条会永久停在探测前的 bing 文案上。） */
    syncEngineHint();
  });

  /* 回车时用的「最终默认引擎 URL」 */
  function defaultEngineUrl() {
    return ENGINES[engineFor(googleReachable) === "google" ? "g:" : "b:"];
  }

  /* 关键词 → 目标 URL 的完整解析。抽成函数是为了让探针能直接
     验「前缀优先于默认路由」这条分支，不必真的按键跳走。 */
  function resolveQuery(query) {
    var idx = query.indexOf(" ");
    var prefix = idx === -1 ? query : query.slice(0, idx);
    var rest = idx === -1 ? "" : query.slice(idx + 1).trim();

    /* 站点直达：前缀命中即跳，不要求后面还有词 */
    if (Object.prototype.hasOwnProperty.call(SITES, prefix)) return SITES[prefix];

    /* 搜索引擎前缀：要有词才搜，否则退回默认引擎搜整串 */
    if (Object.prototype.hasOwnProperty.call(ENGINES, prefix) && rest) {
      return ENGINES[prefix] + encodeURIComponent(rest);
    }

    return defaultEngineUrl() + encodeURIComponent(query);
  }

  var searchInput = $("#searchInput");
  if (searchInput) {
    searchInput.addEventListener("keydown", function (e) {
      if (e.key !== "Enter") return;

      var query = this.value.trim();
      if (query === "") return;

      window.location.href = resolveQuery(query);
    });
  }

  /* 提示条上「直接回车 = 搜索 ⟨引擎⟩」的引擎名。
     两种语言下都要准：中文写「谷歌 / 必应」，英文写「Google / Bing」。
     引擎是 JS 选的，所以这里**不能**用 data-zh/data-en 那套静态属性 ——
     它的取值依赖运行时的网络探测结果，必须由 JS 生成。
     语言切换时也要重渲染（见 applyLang 里的 uv:lang 监听）。

     ⚠️ 实现上刻意**写成一个纯文本节点**，而不是往里面塞 <span>/<b>：
        外层 .shortcut-hints span 是 inline-flex，它的子元素会被
        块级化，胶囊内会出现换行、被撑成两行（实测：父胶囊 innerText
        变成「直接回车 = 搜索\n（必应）」）。所以这里改的是
        文本节点的 nodeValue，保证引擎名与前面的字在同一行。 */
  function syncEngineHint() {
    var host = document.querySelector(".hint-plain");
    if (!host) return;
    var isGoogle = engineFor(googleReachable) === "google";
    var isEn = document.documentElement.lang === "en";
    var name = isGoogle ? (isEn ? "Google" : "谷歌") : (isEn ? "Bing" : "必应");
    var suffix = isEn ? " (" + name + ")" : "（" + name + "）";

    /* 第一次调用时追加一个文本节点，之后只改它的值 —— 不再新建节点，
       免得反复切语言时堆出一串文本节点。 */
    var node = host.__engineNode;
    if (!node || node.parentNode !== host) {
      node = document.createTextNode(suffix);
      host.appendChild(node);
      host.__engineNode = node;
    } else {
      node.nodeValue = suffix;
    }
  }
  syncEngineHint();

  /* ---------------------------------------------------------
     3. 中英切换
     textContent 取 data-zh / data-en；INPUT 取 placeholder。
     --------------------------------------------------------- */
  function applyLang(lang) {
    document.documentElement.lang = lang === "en" ? "en" : "zh-CN";

    var nodes = document.querySelectorAll("[data-zh][data-en]");
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      var text = lang === "en" ? el.getAttribute("data-en") : el.getAttribute("data-zh");
      if (el.tagName === "INPUT") el.setAttribute("placeholder", text);
      else el.textContent = text;
    }

    var langBtn = $("#langBtn");
    /* 按钮显示「可切换到的目标语言」，与 blog 的 langBtn 同一约定 */
    if (langBtn) {
      var lbl = lang === "en" ? "中" : "EN";
      var sr = langBtn.querySelector(".lang-sr");
      if (sr) sr.textContent = lbl;
      else langBtn.textContent = lbl;
    }

    updateClock();

    /* 提示条上的默认引擎名是 JS 生成的（依赖网络探测结果），
       data-zh/data-en 管不到 —— 这里补一次。 */
    syncEngineHint();

    /* 广播语言切换：data-zh/data-en 覆盖不到的**JS 生成文本**
       （目前是天气的城市名与天气词）需要自己重渲染。 */
    try {
      document.dispatchEvent(new CustomEvent("uv:lang", { detail: { lang: lang } }));
    } catch (e) {}
  }

  var langBtn = $("#langBtn");
  if (langBtn) {
    langBtn.addEventListener("click", function () {
      var next = document.documentElement.lang === "en" ? "zh" : "en";
      try { localStorage.setItem("uvLang", next); } catch (e) {}
      applyLang(next);
    });
  }

  /* ---------------------------------------------------------
     4. 明暗切换
     --------------------------------------------------------- */
  var themeBtn = $("#themeBtn");
  if (themeBtn) {
    themeBtn.addEventListener("click", function () {
      var next = document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
      try { localStorage.setItem("uvTheme", next); } catch (e) {}

      var meta = document.querySelector('meta[name="theme-color"]');
      if (meta) meta.setAttribute("content", next === "light" ? "#f0eeea" : "#0f0f0f");
    });
  }

  /* ---------------------------------------------------------
     5. 关于本站弹窗（左上角按钮打开）
        三条关闭路径：× 按钮 / 点遮罩 / Esc —— 与 blog 的弹层约定一致。
        ⚠️ 打开时记住「是谁打开的」，关闭后把焦点还回去，
           否则键盘用户的焦点会掉到 body 上（可访问性问题）。
     --------------------------------------------------------- */
  var aboutBtn = $("#aboutBtn");
  var aboutModal = $("#aboutModal");

  if (aboutBtn && aboutModal) {
    var lastFocus = null;

    function openAbout() {
      lastFocus = document.activeElement;
      aboutModal.hidden = false;
      /* 焦点移到关闭按钮，键盘能直接 Esc / Tab */
      var x = aboutModal.querySelector(".modal-x");
      if (x) x.focus();
    }

    function closeAbout() {
      aboutModal.hidden = true;
      if (lastFocus && lastFocus.focus) lastFocus.focus();
    }

    aboutBtn.addEventListener("click", openAbout);

    /* × 与遮罩共用一个 data-modal-close 钩子 */
    var closers = aboutModal.querySelectorAll("[data-modal-close]");
    for (var ci = 0; ci < closers.length; ci++) {
      closers[ci].addEventListener("click", closeAbout);
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !aboutModal.hidden) closeAbout();
    });
  }

  /* ---------------------------------------------------------
     5b. 设置弹窗 + 神秘码 + Frutiger Aero 彩蛋（方案 A：深空注水 · 气泡漫顶）
     骨架与「关于」完全一致（三条关闭路径 + 焦点归还）。
     后续新增彩蛋只需在 EASTER_EGGS 中登记 `小写码: function() { ... }` 即可。
     --------------------------------------------------------- */
  var AERO_BGS = [
    { id: "vista", zh: "极光", en: "Aurora" },
    { id: "hill",  zh: "草坡", en: "Meadow" },
    { id: "ocean", zh: "深海", en: "Ocean" }
  ];
  var aeroAnimating = false;
  var aeroAudioCtx = null;

  function isAeroActive() {
    return document.documentElement.getAttribute("data-egg") === "aero";
  }

  function currentAeroBg() {
    var v = document.documentElement.getAttribute("data-aero-bg");
    return (v === "hill" || v === "ocean") ? v : "vista";
  }

  function syncAeroChrome() {
    var active = isAeroActive();
    var dock = $("#aeroDock");
    if (dock) dock.hidden = !active;
    var bar = $("#aeroSettingBar");
    if (bar) bar.hidden = !active;
    var bgLbl = $("#aeroBgLabel");
    if (bgLbl) {
      var cur = currentAeroBg();
      var isEn = document.documentElement.lang === "en";
      var found = AERO_BGS[0];
      for (var i = 0; i < AERO_BGS.length; i++) {
        if (AERO_BGS[i].id === cur) { found = AERO_BGS[i]; break; }
      }
      bgLbl.textContent = isEn ? found.en : found.zh;
    }
  }

  function getAeroAudioCtx() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      if (!aeroAudioCtx) aeroAudioCtx = new AC();
      if (aeroAudioCtx.state === "suspended") aeroAudioCtx.resume();
      return aeroAudioCtx;
    } catch (e) { return null; }
  }

  /* Web Audio 轻柔水波涌起声（配合方案 A 注水/退潮液面，0 外部依赖） */
  function synthWaterSurge(entering) {
    var ac = getAeroAudioCtx();
    if (!ac) return;
    try {
      var dur = entering ? 1.05 : 0.78;
      var len = Math.floor(ac.sampleRate * dur);
      var buf = ac.createBuffer(1, len, ac.sampleRate);
      var ch = buf.getChannelData(0);
      for (var i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * 0.45;
      var src = ac.createBufferSource();
      src.buffer = buf;
      var filt = ac.createBiquadFilter();
      filt.type = "bandpass";
      filt.Q.value = 2.6;
      var now = ac.currentTime;
      filt.frequency.setValueAtTime(entering ? 240 : 1250, now);
      filt.frequency.exponentialRampToValueAtTime(entering ? 1480 : 210, now + dur);
      var gain = ac.createGain();
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.055, now + dur * 0.35);
      gain.gain.exponentialRampToValueAtTime(0.0008, now + dur);
      src.connect(filt);
      filt.connect(gain);
      gain.connect(ac.destination);
      src.start(now);
      src.stop(now + dur + 0.02);
    } catch (e) {}
  }

  /* Web Audio 兜底清脆和弦 / 气泡啵声（Safari 等不支持 OGG Vorbis 时自动无缝接管） */
  function synthAeroFallback(kind) {
    var ac = getAeroAudioCtx();
    if (!ac) return;
    try {
      var now = ac.currentTime;
      if (kind === "pop") {
        var osc = ac.createOscillator();
        var g = ac.createGain();
        osc.type = "sine";
        var base = 420 + Math.random() * 140;
        osc.frequency.setValueAtTime(base, now);
        osc.frequency.exponentialRampToValueAtTime(base * 2.15, now + 0.085);
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime(0.11, now + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, now + 0.11);
        osc.connect(g);
        g.connect(ac.destination);
        osc.start(now);
        osc.stop(now + 0.12);
      } else {
        /* 2007 Vista/Wii 风 Cmaj9 晶莹上行琶音 */
        var notes = [523.25, 659.25, 783.99, 987.77, 1174.66];
        for (var n = 0; n < notes.length; n++) {
          var o = ac.createOscillator();
          var gn = ac.createGain();
          o.type = "sine";
          var t0 = now + n * 0.075;
          o.frequency.setValueAtTime(notes[n], t0);
          gn.gain.setValueAtTime(0.001, t0);
          gn.gain.linearRampToValueAtTime(0.06, t0 + 0.02);
          gn.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.72);
          o.connect(gn);
          gn.connect(ac.destination);
          o.start(t0);
          o.stop(t0 + 0.75);
        }
      }
    } catch (e) {}
  }

  function playAeroSound(kind) {
    try {
      var src = kind === "pop" ? "media/aero/bubble-pop.ogg" : "media/aero/aero-chime.ogg";
      var a = new Audio(src);
      a.volume = kind === "pop" ? 0.42 : 0.46;
      if (kind === "pop") {
        try { a.playbackRate = 0.92 + Math.random() * 0.22; } catch (e) {}
      }
      var p = a.play();
      if (p && p.catch) {
        p.catch(function () { synthAeroFallback(kind); });
      }
    } catch (e) {
      synthAeroFallback(kind);
    }
  }

  function spawnAeroRipple(x, y) {
    var layer = $("#aeroRippleLayer");
    if (!layer || !isAeroActive()) return;
    if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    var el = document.createElement("span");
    el.className = "aero-ripple-burst";
    el.style.left = Math.round(x) + "px";
    el.style.top = Math.round(y) + "px";
    layer.appendChild(el);
    setTimeout(function () {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 1220);
  }

  function preloadAeroImages() {
    var bg = currentAeroBg();
    var urls = [
      "img/aero/bg-" + bg + ".webp",
      "img/aero/orb-crystal.webp",
      "img/aero/orb-soap.webp",
      "img/aero/orb-glass.webp"
    ];
    for (var i = 0; i < urls.length; i++) {
      var im = new Image();
      im.src = urls[i];
    }
  }

  /* 方案 A 核心：深空注水 · 气泡漫顶（入场）/ 退潮归星（离场） */
  function runAeroFloodTransition(entering, onMidpoint, onDone) {
    var cv = $("#aeroFlood");
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!cv || !cv.getContext || reduced) {
      if (onMidpoint) onMidpoint();
      if (onDone) onDone();
      return;
    }

    aeroAnimating = true;
    cv.hidden = false;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = window.innerWidth;
    var H = window.innerHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    var bubbles = [];
    var bCount = Math.min(96, Math.max(54, Math.round(W / 14)));
    for (var i = 0; i < bCount; i++) {
      bubbles.push({
        x: Math.random() * W,
        offsetY: Math.random() * (H * 0.95),
        r: 4 + Math.random() * 19,
        swayAmp: 8 + Math.random() * 20,
        swaySpd: 0.0028 + Math.random() * 0.004,
        phase: Math.random() * Math.PI * 2,
        riseBoost: 0.25 + Math.random() * 0.85,
        hue: Math.random() < 0.35 ? "165, 255, 224" : "195, 246, 255"
      });
    }

    var riseMs = entering ? 1120 : 860;
    var flashMs = entering ? 560 : 280;
    var totalMs = riseMs + flashMs;
    var tStart = performance.now();
    var midpointFired = false;

    synthWaterSurge(entering);

    function easeInOutCubic(t) {
      return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
    }

    function drawWavePath(yBase, amp, freq, phase, step) {
      ctx.beginPath();
      ctx.moveTo(0, H + 40);
      for (var x = 0; x <= W + step; x += step) {
        var wy = yBase
          + Math.sin(x * freq + phase) * amp
          + Math.sin(x * freq * 1.85 - phase * 1.35) * (amp * 0.42);
        ctx.lineTo(x, wy);
      }
      ctx.lineTo(W + step, H + 40);
      ctx.closePath();
    }

    function stepFrame(now) {
      var elapsed = now - tStart;
      ctx.clearRect(0, 0, W, H);

      if (elapsed <= riseMs) {
        var p = Math.min(1, elapsed / riseMs);
        var e = easeInOutCubic(p);
        var waterY = entering
          ? (H + 56) - (H + 150) * e
          : (-90) + (H + 150) * e;

        if (!midpointFired && p >= 0.50) {
          midpointFired = true;
          if (onMidpoint) onMidpoint();
          if (entering) playAeroSound("chime");
        }

        var waveAmp = (1 - Math.abs(p - 0.5) * 1.45) * 26 + 8;
        var phase = elapsed * 0.0068;

        /* 后层碧绿极光浪 */
        drawWavePath(waterY - 12, waveAmp * 0.92, 0.0052, -phase * 0.85, 24);
        var bgGrad = ctx.createLinearGradient(0, waterY - 30, 0, H);
        bgGrad.addColorStop(0, "rgba(116, 242, 224, 0.44)");
        bgGrad.addColorStop(0.45, "rgba(22, 184, 232, 0.42)");
        bgGrad.addColorStop(1, "rgba(10, 108, 194, 0.52)");
        ctx.fillStyle = bgGrad;
        ctx.fill();

        /* 前层晴空水幕主体 */
        drawWavePath(waterY, waveAmp, 0.0064, phase, 20);
        var fgGrad = ctx.createLinearGradient(0, waterY, 0, H);
        fgGrad.addColorStop(0, "rgba(222, 252, 255, 0.72)");
        fgGrad.addColorStop(0.14, "rgba(62, 208, 250, 0.52)");
        fgGrad.addColorStop(0.62, "rgba(14, 134, 214, 0.48)");
        fgGrad.addColorStop(1, "rgba(8, 86, 168, 0.58)");
        ctx.fillStyle = fgGrad;
        ctx.fill();

        /* 浪尖白色镜面高光脊线 */
        ctx.beginPath();
        for (var x = 0; x <= W + 20; x += 20) {
          var wy = waterY
            + Math.sin(x * 0.0064 + phase) * waveAmp
            + Math.sin(x * 0.0064 * 1.85 - phase * 1.35) * (waveAmp * 0.42);
          if (x === 0) ctx.moveTo(x, wy);
          else ctx.lineTo(x, wy);
        }
        ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
        ctx.lineWidth = 4;
        ctx.shadowColor = "rgba(145, 246, 255, 0.95)";
        ctx.shadowBlur = 18;
        ctx.stroke();
        ctx.shadowBlur = 0;

        /* 水幕内翻涌上浮的高光气泡 */
        for (var bi = 0; bi < bubbles.length; bi++) {
          var b = bubbles[bi];
          var by = waterY + b.offsetY - elapsed * 0.09 * b.riseBoost;
          if (by < waterY - b.r * 0.5 || by > H + b.r) continue;
          var bx = b.x + Math.sin(elapsed * b.swaySpd + b.phase) * b.swayAmp;
          var bGrad = ctx.createRadialGradient(
            bx - b.r * 0.32, by - b.r * 0.34, b.r * 0.08,
            bx, by, b.r
          );
          bGrad.addColorStop(0, "rgba(255, 255, 255, 0.94)");
          bGrad.addColorStop(0.35, "rgba(" + b.hue + ", 0.36)");
          bGrad.addColorStop(0.84, "rgba(110, 232, 255, 0.16)");
          bGrad.addColorStop(1, "rgba(255, 255, 255, 0.78)");
          ctx.fillStyle = bGrad;
          ctx.beginPath();
          ctx.arc(bx, by, b.r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        /* 破晓日晕化开（入场）或余波淡出（退场） */
        var fp = Math.min(1, (elapsed - riseMs) / flashMs);
        var fade = 1 - fp;
        if (entering) {
          var wash = ctx.createRadialGradient(W * 0.84, H * 0.08, 12, W * 0.68, H * 0.25, Math.max(W, H) * 1.15);
          wash.addColorStop(0, "rgba(255, 255, 236, " + (0.82 * fade).toFixed(3) + ")");
          wash.addColorStop(0.38, "rgba(138, 240, 255, " + (0.46 * fade).toFixed(3) + ")");
          wash.addColorStop(1, "rgba(20, 165, 224, " + (0.28 * fade).toFixed(3) + ")");
          ctx.fillStyle = wash;
          ctx.fillRect(0, 0, W, H);
        } else {
          ctx.fillStyle = "rgba(8, 24, 48, " + (0.22 * fade).toFixed(3) + ")";
          ctx.fillRect(0, 0, W, H);
        }
      }

      if (elapsed < totalMs) {
        requestAnimationFrame(stepFrame);
      } else {
        ctx.clearRect(0, 0, W, H);
        cv.hidden = true;
        aeroAnimating = false;
        if (onDone) onDone();
      }
    }

    requestAnimationFrame(stepFrame);
  }

  function applyAeroState(active) {
    if (active) {
      document.documentElement.setAttribute("data-egg", "aero");
      try { localStorage.setItem("uvEgg", "aero"); } catch (e) {}
    } else {
      document.documentElement.removeAttribute("data-egg");
      document.documentElement.removeAttribute("data-aero-pop");
      try { localStorage.removeItem("uvEgg"); } catch (e) {}
    }
    syncAeroChrome();
    if (typeof refreshClusters === "function") refreshClusters();
    try { document.dispatchEvent(new CustomEvent("uv:egg", { detail: { egg: active ? "aero" : "" } })); } catch (e) {}
  }

  function cycleAeroBackdrop() {
    var cur = currentAeroBg();
    var idx = 0;
    for (var i = 0; i < AERO_BGS.length; i++) {
      if (AERO_BGS[i].id === cur) { idx = i; break; }
    }
    var next = AERO_BGS[(idx + 1) % AERO_BGS.length].id;
    if (next === "vista") document.documentElement.removeAttribute("data-aero-bg");
    else document.documentElement.setAttribute("data-aero-bg", next);
    try { localStorage.setItem("uvAeroBg", next); } catch (e) {}
    syncAeroChrome();
    playAeroSound("pop");
  }

  var settingsBtn = $("#settingsBtn");
  var settingsModal = $("#settingsModal");
  var lastFocusS = null;

  function closeSettingsModal() {
    if (!settingsModal) return;
    settingsModal.hidden = true;
    setMsg(null);
    if (lastFocusS && lastFocusS.focus) lastFocusS.focus();
  }

  function enterAeroMode() {
    if (aeroAnimating) return "again";
    if (isAeroActive()) {
      cycleAeroBackdrop();
      return "switched";
    }
    preloadAeroImages();
    closeSettingsModal();
    runAeroFloodTransition(
      true,
      function () {
        applyAeroState(true);
        document.documentElement.setAttribute("data-aero-pop", "1");
      },
      function () {
        setTimeout(function () {
          document.documentElement.removeAttribute("data-aero-pop");
        }, 1250);
      }
    );
    return "ok";
  }

  function exitAeroMode() {
    if (aeroAnimating || !isAeroActive()) return "again";
    playAeroSound("pop");
    closeSettingsModal();
    runAeroFloodTransition(
      false,
      function () { applyAeroState(false); },
      null
    );
    return "exit";
  }

  /* ---------------------------------------------------------
     5c. 形态 C：8 位 AI 娘彩蛋（专属召唤特效 + Salt 立绘浮层
         + 底部像素伴游 + 8/8 剪影图鉴 + 全员茶话会）
     默认访客首屏零图资请求；仅在输入神秘码 / 打开设置图鉴 / 已保存伴游时按需加载。
     --------------------------------------------------------- */
  var AI_ORDER = ["gpt", "gemini", "deepseek", "claude", "glm", "qwen", "grok", "kimi"];

  var AI_GIRLS = {
    gpt: {
      id: "gpt",
      name: "GPT",
      tag: "SPIRAL · 01",
      color: "#cfc4ff",
      rgb: "207, 196, 255",
      fx: "spiral",
      notes: [523.25, 659.25, 783.99, 1046.5],
      role: { zh: "龙娘 · 通用多面手", en: "Dragon Scholar · Generalist" },
      aliases: ["gpt", "chatgpt", "openai", "龙娘", "gpt4", "gpt5"],
      lines: {
        zh: [
          "好啦，今天想先拆解哪个脑洞？分点列出还是直接动手？",
          "四团星云都帮你排好了，先把最想点开的那颗星告诉我吧。",
          "刚才好像听见 Gemini 又在炫耀上下文长度了……切，结构清晰才最重要。",
          "要是写代码卡壳了，把报错整段丢过来，我陪你一行行捋。",
          "嗯？双击我还可以再看大立绘哦，偶尔也想认真亮相一下嘛。"
        ],
        en: [
          "Ready! Which idea are we breaking down today — outline first or jump straight in?",
          "All four nebulae are lined up for you. Pick your first star.",
          "Did Gemini brag about context length again? Structure still wins.",
          "Stuck on a bug? Drop the traceback here and we'll untangle it line by line.",
          "Double-click me anytime if you want to see the full portrait again."
        ]
      }
    },
    gemini: {
      id: "gemini",
      name: "Gemini",
      tag: "TWIN-STAR · 02",
      color: "#c098ff",
      rgb: "192, 152, 255",
      fx: "twinstar",
      notes: [587.33, 739.99, 880.0, 1174.66],
      walkFrames: 12,
      walkFps: 10.5,
      role: { zh: "双子猫娘 · 星光多模态", en: "Twin-Star Catgirl · Multimodal" },
      aliases: ["gemini", "双子", "猫娘", "双子猫娘", "google ai"],
      lines: {
        zh: [
          "★ 双子星收到召唤！今天想看图、写代码，还是再偷偷加点新彩蛋喵？",
          "顺带一提，这套立绘可是你自己挑的 Salt 画风，不许说不可爱！",
          "整片星图我一眼就能全塞进上下文里，找哪个子站直接问我就行。",
          "呼呼……如果切到 Frutiger Aero，气泡飘上来的时候耳朵都会被照亮呢。",
          "别光戳我头啦，往搜索框打字我也会探头围观的喵！"
        ],
        en: [
          "★ Twin-Star reporting in! Images, code, or sneaking in another easter egg today?",
          "You picked this Saltystyle portrait yourself — no taking it back now!",
          "Whole star map fits right inside my context window. Where to next?",
          "Try switching to Frutiger Aero too — my cat ears glow under the bubbles!",
          "Stop poking my ears and try typing in the search bar — I'll peek!"
        ]
      }
    },
    deepseek: {
      id: "deepseek",
      name: "DeepSeek",
      tag: "ABYSS · 03",
      color: "#5cb8ff",
      rgb: "92, 184, 255",
      fx: "whale",
      notes: [392.0, 493.88, 587.33, 783.99],
      role: { zh: "鲸鱼女仆 · 深度求索", en: "Whale Maid · Deep Reasoning" },
      aliases: ["deepseek", "ds", "鲸鱼", "深度求索", "白米饭", "女仆"],
      lines: {
        zh: [
          "潜航完毕，深度思考模式待命。……顺便，今天吃白米饭了吗？",
          "前面两位吵起来的时候，我一般端着碗在后面安安静静把题算完。",
          "把复杂问题拆成一步步推理链，再深的星海也总能游到彼岸。",
          "小鲸鱼围裙今天也整理得干干净净，需要帮忙检索哪个站呢？",
          "开源的力量就像深海暗流——安静，但总能托起整艘船。"
        ],
        en: [
          "Surfaced and ready to reason. ...By the way, had plain white rice today?",
          "While those two argue up front, I quietly finish the proof over a warm bowl.",
          "Break hard problems into clean steps and even the deepest sea becomes clear.",
          "Whale apron neatly pressed — which corner of the universe are we visiting?",
          "Open weights move like deep ocean currents: quiet, steady, unstoppable."
        ]
      }
    },
    claude: {
      id: "claude",
      name: "Claude",
      tag: "DAISY · 04",
      color: "#ff9e57",
      rgb: "255, 158, 87",
      fx: "amber",
      notes: [440.0, 554.37, 659.25, 880.0],
      role: { zh: "雏菊学者 · 细腻推敲", en: "Daisy Archivist · Craft & Care" },
      aliases: ["claude", "anthropic", "雏菊"],
      lines: {
        zh: [
          "晚上好，先泡杯热茶再开始吧。文字也好代码也好，慢一点反而更准。",
          "刚翻了翻你的站群布局，留白和克制感把握得挺舒服呢。",
          "动手改之前，我们先把边界条件理清楚，好不好？",
          "花瓣落下来的时候别急着赶路，去摄影博客看看近期的照片也不错。",
          "如果长文写到一半卡住，我可以帮你一起顺顺节奏。"
        ],
        en: [
          "Good to see you. Steep some tea first — careful craft beats rushing.",
          "Your cluster layout feels calm and intentional. Nice balance of space.",
          "Before we ship a patch, shall we double-check the edge cases together?",
          "Take a breather and browse the Photo Blog when the petals drift down.",
          "Stuck midway through a draft? I'll help smooth out the rhythm."
        ]
      }
    },
    glm: {
      id: "glm",
      name: "GLM",
      tag: "MIDNIGHT · 05",
      color: "#b8d8cc",
      rgb: "184, 216, 204",
      fx: "ink",
      notes: [493.88, 587.33, 739.99, 987.77],
      role: { zh: "黑狐 · 淡定比赞", en: "Midnight Fox · Chill Thumbs-Up" },
      aliases: ["glm", "zhipu", "智谱", "清言", "黑狐"],
      lines: {
        zh: [
          "（举起大拇指）嗯，这波星云和像素伴游搭得挺稳，给过。",
          "眼罩随时备在头顶，写完这版就准时去睡，别熬通宵啊。",
          "铃铛响一声说明一切正常，响两声——那八成是你又忘了 push。",
          "要测整站巡检的话，我眯着眼也能给你挑出那两个真 Bug。",
          "不急不躁，先存个档再折腾，黑狐的黄金法则。"
        ],
        en: [
          "(Gives a calm thumbs-up) Nebulae plus pixel companions? Solid build.",
          "Sleep mask is already on my head — finish this commit and get some rest.",
          "One bell chime means all green. Two chimes means you forgot to push.",
          "Need a site audit? I can spot the real bugs with my eyes half closed.",
          "Save a checkpoint before experimenting. Golden rule of the fox."
        ]
      }
    },
    qwen: {
      id: "qwen",
      name: "Qwen",
      tag: "PORCELAIN · 06",
      color: "#79a8ff",
      rgb: "121, 168, 255",
      fx: "prism",
      notes: [523.25, 587.33, 783.99, 1046.5],
      role: { zh: "青花通义 · 折扇轻摇", en: "Porcelain Scholar · Fan & Prism" },
      aliases: ["qwen", "千问", "通义", "通义千问"],
      lines: {
        zh: [
          "折扇轻摇，清风自来。今天要不要顺便去看看 Qmarkdownx 的 FIM 微调笔记本？",
          "隔壁那个 0.5B 补全模型用的可是我家的底座哦，跑起来轻巧得很！",
          "云端算力、量化打包、代码补全，通通拿捏——摇扇子的时候手都不带抖的。",
          "青花配深空也挺耐看吧？换到晴空 Aero 场景里更有江南烟雨味呢。",
          "玩完彩蛋记得把待办清一清，我就在底边替你守着。"
        ],
        en: [
          "A gentle wave of the fan — visiting the Qmarkdownx FIM notebook today?",
          "Hey, that nimble 0.5B autocomplete model runs on my backbone, you know!",
          "Quantizing, fine-tuning, coding — all handled without dropping the fan.",
          "Blue-and-white porcelain fits deep space nicely, and bright Aero skies too.",
          "Enjoy the easter eggs, then knock out your to-do list while I keep watch."
        ]
      }
    },
    grok: {
      id: "grok",
      name: "Grok",
      tag: "GLITCH · 07",
      color: "#ff6e7f",
      rgb: "255, 110, 127",
      fx: "glitch",
      notes: [329.63, 415.3, 493.88, 659.25],
      role: { zh: "暗黑叛逆 · 辛辣吐槽", en: "Rebellious Imp · Chaos Mode" },
      aliases: ["grok", "xai", "马斯克"],
      lines: {
        zh: [
          "哟，终于想起输入我的名字了？我还以为你只顾着给那几只优等生写台词呢。",
          "别搞那些四平八稳的客套话，直接说你想整什么大活！",
          "测完硬件去 2048 搓两把？或者输入 party 把她们全叫出来看热闹！",
          "红色故障条切进来那一瞬是不是超帅？承认吧！",
          "要是谁又写出离谱的 bug，别慌——大不了笑着重来。"
        ],
        en: [
          "Oh, finally typed my name? Thought you only wrote lines for the honor roll.",
          "Skip the polite preamble — tell me what wild stunt we're pulling today!",
          "Try typing 'party' next to drag all eight of us down here for chaos!",
          "Admit it — that crimson glitch slash entrance was effortlessly cool.",
          "If something explodes in prod, laugh it off and ship the fix faster."
        ]
      }
    },
    kimi: {
      id: "kimi",
      name: "Kimi",
      tag: "LUNAR · 08",
      color: "#9cb0ff",
      rgb: "156, 176, 255",
      fx: "moon",
      notes: [659.25, 783.99, 987.77, 1318.51],
      role: { zh: "月光棱镜 · 长卷拾光", en: "Lunar Prism · Long-Horizon" },
      aliases: ["kimi", "moonshot", "月之暗面", "月光"],
      lines: {
        zh: [
          "月光穿过棱镜会折射出七色光，就像你这些年攒下的一个个子站。",
          "不管文档拉到多长，翻到第两百万字我也帮你记得第一页写过什么。",
          "深夜浏览星图的时候，耳机里放一首轻音乐会特别治愈哦。",
          "悄悄告诉你，把八位剪影全部点亮之后，设置里会多出一个小惊喜。",
          "音符落在斗篷上——今晚的灵感，我替你记在月之暗面了。"
        ],
        en: [
          "Moonlight splits through a prism into a spectrum — just like your site cluster.",
          "No matter how long the scroll grows, I still remember page one for you.",
          "Exploring the star map late at night pairs wonderfully with quiet music.",
          "Psst — light up all eight silhouettes in Settings for a special surprise.",
          "Musical notes on a starry cape — your late-night ideas are safe with me."
        ]
      }
    }
  };

  var AI_PARTY_SCRIPTS = [
    [
      { id: "gpt",      zh: "先冷静，我们按「一、二、三」梳理架构优先级——", en: "Hold on, let's organize the architecture priorities into 1, 2, 3—" },
      { id: "gemini",   zh: "等下！多模态和 2M 上下文我还没展示完呢喵！",   en: "Wait! I haven't finished showing off multimodal + 2M context yet!" },
      { id: "deepseek", zh: "（端着大碗白米饭安静干饭）嗯，两位继续，这碗饭真香。", en: "(Calmly eating plain white rice) Carry on, you two. Great rice." }
    ],
    [
      { id: "claude",   zh: "大家发版前记得检查一下 CSP 和移动端窄屏哦。",   en: "Let's check CSP and mobile viewports before pushing to prod, okay?" },
      { id: "grok",     zh: "检查啥呀，直接 git push 冲了！炸了再修！",       en: "Skip the ceremony, smash git push! Fix it live if it sparks!" },
      { id: "glm",      zh: "（扶稳眼罩比大拇指）先存个档再冲，稳。",         en: "(Adjusts sleep mask, thumbs up) Save a checkpoint first. Solid." }
    ],
    [
      { id: "kimi",     zh: "今晚的星云轨迹和聊天记录，月亮都记在长卷里了。", en: "Tonight's orbits and banter are safely archived under moonlight." },
      { id: "qwen",     zh: "（轻摇折扇）茶话会挺热闹，不过站长别忘了早点休息~", en: "(Waves fan) Lively tea party, just don't forget to sleep early~" },
      { id: "gemini",   zh: "★ 检测到站长正在偷笑围观底部像素小人！",       en: "★ Detected the site owner grinning at the pixel companions!" }
    ],
    [
      { id: "deepseek", zh: "说起来，隔壁器材库和 2048 好像也有我们的彩蛋呢。", en: "Come to think of it, Gear Index and 2048 have our cameos too." },
      { id: "gpt",      zh: "universe 这边视野开阔，四团星云当背景挺气派的。", en: "Universe has the best view though — four nebulae as a backdrop." },
      { id: "claude",   zh: "红茶刚沏好，各位慢用，今天也辛苦啦。",           en: "Fresh tea is poured. Take a breather, everyone — nice work today." }
    ]
  ];

  var aiDexRendered = false;
  var aiPortraitState = { id: null, lineIdx: 0, autoTimer: null, mode: "summon" };
  var aiPets = [];
  var aiPetMode = null; /* null | "<id>" | "party" */
  var aiPetRaf = null;
  var aiPetLastTs = 0;
  var aiPartyTimer = null;
  var aiPartySubTimers = [];
  var aiPartyScriptIdx = 0;
  var aiSearchTimer = null;

  function loadAiDex() {
    try {
      var raw = localStorage.getItem("uvAiDex");
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (id) { return Object.prototype.hasOwnProperty.call(AI_GIRLS, id); });
    } catch (e) { return []; }
  }

  function saveAiDex(arr) {
    try { localStorage.setItem("uvAiDex", JSON.stringify(arr)); } catch (e) {}
  }

  function markAiCollected(id) {
    var dex = loadAiDex();
    if (dex.indexOf(id) >= 0) return false;
    dex.push(id);
    saveAiDex(dex);
    return true;
  }

  function playAiChime(id) {
    var ac = getAeroAudioCtx();
    if (!ac) return;
    var notes = (AI_GIRLS[id] && AI_GIRLS[id].notes) || [523.25, 659.25, 783.99, 1046.5];
    try {
      var now = ac.currentTime;
      for (var i = 0; i < notes.length; i++) {
        var o = ac.createOscillator();
        var g = ac.createGain();
        o.type = id === "grok" ? "triangle" : "sine";
        var t0 = now + i * (id === "grok" ? 0.055 : 0.072);
        o.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.001, t0);
        g.gain.linearRampToValueAtTime(0.052, t0 + 0.018);
        g.gain.exponentialRampToValueAtTime(0.0006, t0 + 0.54);
        o.connect(g);
        g.connect(ac.destination);
        o.start(t0);
        o.stop(t0 + 0.56);
      }
    } catch (e) {}
  }

  function playAiHopBlip(id) {
    var ac = getAeroAudioCtx();
    if (!ac) return;
    var base = (AI_GIRLS[id] && AI_GIRLS[id].notes && AI_GIRLS[id].notes[1]) || 620;
    try {
      var now = ac.currentTime;
      var o = ac.createOscillator();
      var g = ac.createGain();
      o.type = "sine";
      o.frequency.setValueAtTime(base * 0.88, now);
      o.frequency.exponentialRampToValueAtTime(base * 1.38, now + 0.085);
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(0.045, now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0006, now + 0.12);
      o.connect(g);
      g.connect(ac.destination);
      o.start(now);
      o.stop(now + 0.13);
    } catch (e) {}
  }

  /* 8 位角色 + 茶话会专属全屏召唤特效（~1.15s，纯原生 Canvas） */
  function runAiSummonFx(id) {
    var cv = $("#aiFxCanvas");
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!cv || !cv.getContext || reduced) return;

    var info = AI_GIRLS[id] || { color: "#c098ff", rgb: "192, 152, 255", fx: "party" };
    var fxType = id === "party" ? "party" : info.fx;
    var ctx = cv.getContext("2d");
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var W = window.innerWidth;
    var H = window.innerHeight;
    cv.width = Math.round(W * dpr);
    cv.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    cv.hidden = false;

    var dur = fxType === "party" ? 1350 : 1120;
    var t0 = performance.now();
    var cx = W * 0.5;
    var cy = H * 0.56;
    var seeds = [];
    for (var i = 0; i < 38; i++) {
      seeds.push({
        a: (Math.PI * 2 * i) / 38 + Math.random() * 0.25,
        r: 40 + Math.random() * Math.min(W, H) * 0.42,
        s: 2 + Math.random() * 5,
        x: Math.random() * W,
        y: Math.random() * H,
        sp: 0.6 + Math.random() * 1.1,
        c: AI_GIRLS[AI_ORDER[i % AI_ORDER.length]].color
      });
    }

    function drawFourStar(x, y, rad, rot, fill) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      for (var k = 0; k < 8; k++) {
        var r = (k % 2 === 0) ? rad : rad * 0.24;
        var ang = (Math.PI * k) / 4;
        if (k === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.restore();
    }

    function frame(now) {
      var elapsed = Math.max(0, now - t0);
      var p = Math.max(0, Math.min(1, elapsed / dur));
      var fade = p < 0.72 ? 1 : (1 - (p - 0.72) / 0.28);
      ctx.clearRect(0, 0, W, H);

      if (fxType === "whale") {
        /* DeepSeek：发光深海蓝鲸弧线 + 上升水泡 */
        var arcP = Math.min(1, p * 1.25);
        var x1 = W * 0.14 + W * 0.72 * arcP;
        var y1 = H * 0.78 - Math.sin(arcP * Math.PI) * H * 0.46;
        ctx.save();
        ctx.strokeStyle = "rgba(92, 184, 255, " + (0.86 * fade).toFixed(3) + ")";
        ctx.lineWidth = 6 * (1 - p * 0.45);
        ctx.lineCap = "round";
        ctx.shadowColor = "rgba(92, 184, 255, 0.9)";
        ctx.shadowBlur = 22;
        ctx.beginPath();
        for (var t = Math.max(0, arcP - 0.36); t <= arcP; t += 0.02) {
          var sx = W * 0.14 + W * 0.72 * t;
          var sy = H * 0.78 - Math.sin(t * Math.PI) * H * 0.46;
          if (t <= Math.max(0, arcP - 0.36) + 0.001) ctx.moveTo(sx, sy);
          else ctx.lineTo(sx, sy);
        }
        ctx.stroke();
        /* 鲸尾双瓣剪影 */
        ctx.translate(x1, y1);
        ctx.rotate(-0.45 + arcP * 0.9);
        ctx.fillStyle = "rgba(182, 232, 255, " + (0.9 * fade).toFixed(3) + ")";
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.quadraticCurveTo(-24, -22, -38, -8);
        ctx.quadraticCurveTo(-18, -2, -10, 8);
        ctx.quadraticCurveTo(-26, 20, -14, 34);
        ctx.quadraticCurveTo(2, 18, 0, 0);
        ctx.fill();
        ctx.restore();
        for (var wi = 0; wi < 22; wi++) {
          var sd = seeds[wi];
          var bx = W * 0.18 + (sd.x / W) * W * 0.64;
          var by = H * 0.88 - p * H * 0.55 * sd.sp;
          ctx.strokeStyle = "rgba(162, 224, 255, " + (0.68 * fade).toFixed(3) + ")";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(bx, by, sd.s * 1.4, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (fxType === "twinstar") {
        /* Gemini：双子星 ✦ 螺旋交汇 + 星芒爆发 */
        var orb = Math.max(0, 1 - p * 1.55);
        var dist = Math.min(W, H) * 0.28 * orb;
        var ang = p * Math.PI * 3.2;
        var s1x = cx + Math.cos(ang) * dist;
        var s1y = cy + Math.sin(ang) * dist * 0.65;
        var s2x = cx - Math.cos(ang) * dist;
        var s2y = cy - Math.sin(ang) * dist * 0.65;
        ctx.save();
        ctx.shadowColor = "rgba(192, 152, 255, 0.95)";
        ctx.shadowBlur = 24;
        drawFourStar(s1x, s1y, 24 + (1 - orb) * 28, ang, "rgba(196, 156, 255, " + (0.95 * fade).toFixed(3) + ")");
        drawFourStar(s2x, s2y, 20 + (1 - orb) * 24, -ang, "rgba(255, 214, 128, " + (0.95 * fade).toFixed(3) + ")");
        if (p > 0.35) {
          var bp = (p - 0.35) / 0.65;
          ctx.strokeStyle = "rgba(210, 178, 255, " + (0.72 * (1 - bp)).toFixed(3) + ")";
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, cy, bp * Math.min(W, H) * 0.38, 0, Math.PI * 2);
          ctx.stroke();
          for (var gi = 0; gi < 20; gi++) {
            var gs = seeds[gi];
            var gx = cx + Math.cos(gs.a) * gs.r * bp;
            var gy = cy + Math.sin(gs.a) * gs.r * bp;
            drawFourStar(gx, gy, gs.s * 1.9, gs.a, gi % 2 ? "rgba(255,220,148," + ((1 - bp) * 0.9).toFixed(3) + ")" : "rgba(196,156,255," + ((1 - bp) * 0.9).toFixed(3) + ")");
          }
        }
        ctx.restore();
      } else if (fxType === "spiral") {
        /* GPT：珍珠紫白螺旋光环 + 几何六芒星轨 */
        ctx.save();
        ctx.translate(cx, cy);
        ctx.shadowColor = "rgba(207, 196, 255, 0.85)";
        ctx.shadowBlur = 18;
        for (var ri = 0; ri < 3; ri++) {
          var rp = Math.max(0, Math.min(1, p * 1.25 - ri * 0.14));
          ctx.strokeStyle = "rgba(218, 208, 255, " + (0.75 * fade * (1 - ri * 0.2)).toFixed(3) + ")";
          ctx.lineWidth = 2.2 - ri * 0.4;
          ctx.beginPath();
          ctx.arc(0, 0, rp * Math.min(W, H) * (0.28 + ri * 0.08), 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.rotate(p * Math.PI * 1.4);
        var rad = p * Math.min(W, H) * 0.26;
        ctx.strokeStyle = "rgba(244, 240, 255, " + (0.72 * fade).toFixed(3) + ")";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        for (var hi = 0; hi <= 6; hi++) {
          var ha = (Math.PI * 2 * hi) / 6;
          if (hi === 0) ctx.moveTo(Math.cos(ha) * rad, Math.sin(ha) * rad);
          else ctx.lineTo(Math.cos(ha) * rad, Math.sin(ha) * rad);
        }
        ctx.stroke();
        ctx.restore();
      } else if (fxType === "amber") {
        /* Claude：暖琥珀日光光柱 + 飘浮雏菊花瓣星尘 */
        var gradR = Math.max(14, Math.min(W, H) * 0.48 * p);
        var grad = ctx.createRadialGradient(cx, cy, 10, cx, cy, gradR);
        grad.addColorStop(0, "rgba(255, 196, 128, " + (0.42 * fade).toFixed(3) + ")");
        grad.addColorStop(0.55, "rgba(255, 158, 87, " + (0.16 * fade).toFixed(3) + ")");
        grad.addColorStop(1, "rgba(255, 158, 87, 0)");
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, W, H);
        for (var ai = 0; ai < 26; ai++) {
          var as = seeds[ai];
          var px = cx + Math.cos(as.a + p * 0.9) * as.r * p;
          var py = cy + Math.sin(as.a) * as.r * 0.65 * p - p * 46;
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(as.a + p * 3.2);
          ctx.fillStyle = ai % 3 === 0 ? "rgba(255, 244, 218, " + (0.85 * fade).toFixed(3) + ")" : "rgba(255, 174, 98, " + (0.82 * fade).toFixed(3) + ")";
          ctx.beginPath();
          ctx.ellipse(0, 0, as.s * 1.9, as.s * 0.85, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      } else if (fxType === "ink") {
        /* GLM：青瓷墨韵水波纹 + 银铃微光 */
        for (var ki = 0; ki < 4; ki++) {
          var kp = Math.max(0, Math.min(1, p * 1.3 - ki * 0.18));
          ctx.strokeStyle = "rgba(184, 216, 204, " + (0.76 * (1 - kp) * fade).toFixed(3) + ")";
          ctx.lineWidth = 4.5 * (1 - kp * 0.6);
          ctx.beginPath();
          ctx.arc(cx, cy, kp * Math.min(W, H) * 0.44, 0, Math.PI * 2);
          ctx.stroke();
        }
        for (var bi = 0; bi < 16; bi++) {
          var bs = seeds[bi];
          drawFourStar(cx + Math.cos(bs.a) * bs.r * p, cy + Math.sin(bs.a) * bs.r * p, bs.s * 1.5, p * 2, "rgba(218, 244, 234, " + (0.82 * fade).toFixed(3) + ")");
        }
      } else if (fxType === "prism") {
        /* Qwen：青花折扇光束展开 + 釉蓝微星 */
        ctx.save();
        ctx.translate(cx, cy + 48);
        var spread = Math.PI * 0.72 * Math.min(1, p * 1.4);
        for (var qi = 0; qi < 9; qi++) {
          var qa = -Math.PI / 2 - spread / 2 + (spread * qi) / 8;
          var qlen = Math.min(W, H) * 0.42 * Math.min(1, p * 1.35);
          ctx.strokeStyle = "rgba(121, 168, 255, " + (0.68 * fade).toFixed(3) + ")";
          ctx.lineWidth = qi % 2 === 0 ? 2.4 : 1.3;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(qa) * qlen, Math.sin(qa) * qlen);
          ctx.stroke();
        }
        ctx.strokeStyle = "rgba(218, 236, 255, " + (0.78 * fade).toFixed(3) + ")";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(0, 0, Math.min(W, H) * 0.36 * Math.min(1, p * 1.35), -Math.PI / 2 - spread / 2, -Math.PI / 2 + spread / 2);
        ctx.stroke();
        ctx.restore();
      } else if (fxType === "glitch") {
        /* Grok：绯红赛博故障条 + 霓虹斜斩 */
        var bands = 10;
        for (var li = 0; li < bands; li++) {
          var gy = ((li + 0.5) / bands) * H + Math.sin(p * 28 + li) * 18;
          var gw = W * (0.28 + ((li * 37) % 50) / 100);
          var gx = (W - gw) * ((Math.sin(li * 11 + p * 18) + 1) / 2);
          ctx.fillStyle = li % 2 ? "rgba(255, 110, 127, " + (0.28 * fade).toFixed(3) + ")" : "rgba(110, 232, 255, " + (0.18 * fade).toFixed(3) + ")";
          ctx.fillRect(gx, gy, gw, 3 + (li % 4) * 3);
        }
        ctx.save();
        ctx.strokeStyle = "rgba(255, 110, 127, " + (0.92 * fade).toFixed(3) + ")";
        ctx.lineWidth = 4.5;
        ctx.shadowColor = "rgba(255, 86, 112, 0.95)";
        ctx.shadowBlur = 24;
        var sl = Math.min(1, p * 1.8);
        ctx.beginPath();
        ctx.moveTo(W * 0.18, H * 0.78);
        ctx.lineTo(W * 0.18 + W * 0.64 * sl, H * 0.78 - H * 0.52 * sl);
        ctx.stroke();
        ctx.restore();
      } else if (fxType === "moon") {
        /* Kimi：银色弯月升起 + 棱镜七彩微光束 */
        var my = cy + (1 - Math.min(1, p * 1.4)) * 70 - 30;
        var mr = 46;
        ctx.save();
        ctx.shadowColor = "rgba(182, 200, 255, 0.9)";
        ctx.shadowBlur = 26;
        ctx.fillStyle = "rgba(226, 234, 255, " + (0.9 * fade).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(cx, my, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalCompositeOperation = "destination-out";
        ctx.beginPath();
        ctx.arc(cx + 18, my - 10, mr * 0.88, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        var spectrum = ["#ff6e7f", "#ffae66", "#ffe382", "#7de5a4", "#6ec6ff", "#c098ff"];
        for (var si = 0; si < spectrum.length; si++) {
          ctx.strokeStyle = spectrum[si];
          ctx.globalAlpha = 0.52 * fade;
          ctx.lineWidth = 2.6;
          ctx.beginPath();
          ctx.moveTo(cx + 24, my + 4);
          ctx.lineTo(cx + 24 + W * 0.34 * Math.min(1, p * 1.4), my - 26 + si * 12);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
      } else {
        /* 全员茶话会：8 色星雨向底边汇聚爆发 */
        for (var pi = 0; pi < seeds.length; pi++) {
          var ps = seeds[pi];
          var px2 = cx + Math.cos(ps.a + p * 0.8) * ps.r * p * 1.2;
          var py2 = cy + Math.sin(ps.a) * ps.r * 0.75 * p;
          drawFourStar(px2, py2, ps.s * 2.2, ps.a + p * 3, ps.c);
        }
        ctx.globalAlpha = 0.65 * fade;
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, p * Math.min(W, H) * 0.48, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (elapsed < dur) {
        requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, W, H);
        cv.hidden = true;
      }
    }
    requestAnimationFrame(frame);
  }

  /* ── 8/8 剪影图鉴渲染（懒加载：打开设置弹窗时才触发剪影 SVG） ── */
  function renderAiDex() {
    var grid = $("#aiDexGrid");
    var cnt = $("#aiDexCount");
    var actions = $("#aiDexActions");
    var partyBtn = $("#aiPartyBtn");
    var dismissBtn = $("#aiDismissModalBtn");
    if (!grid) return;

    var dex = loadAiDex();
    var isEn = document.documentElement.lang === "en";
    if (cnt) {
      cnt.textContent = dex.length + " / 8";
      cnt.classList.toggle("is-complete", dex.length >= AI_ORDER.length);
    }

    if (!aiDexRendered) {
      aiDexRendered = true;
      grid.innerHTML = AI_ORDER.map(function (id) {
        var g = AI_GIRLS[id];
        return (
          '<button type="button" class="ai-dex-slot" role="listitem" data-ai-id="' + id + '"' +
          ' style="--ai-c:' + g.color + ';--ai-rgb:' + g.rgb + ';--sil-url:url(\'/img/aigirls/sil-' + id + '.svg\')"' +
          ' disabled>' +
            '<span class="ai-dex-sil" aria-hidden="true"></span>' +
            '<span class="ai-dex-name">???</span>' +
          "</button>"
        );
      }).join("");
      grid.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest(".ai-dex-slot.is-unlocked") : null;
        if (!btn) return;
        var tid = btn.getAttribute("data-ai-id");
        if (tid && AI_GIRLS[tid]) summonAiGirl(tid);
      });
    }

    var slots = grid.querySelectorAll(".ai-dex-slot");
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var sid = slot.getAttribute("data-ai-id");
      var g = AI_GIRLS[sid];
      var unlocked = dex.indexOf(sid) >= 0;
      slot.classList.toggle("is-unlocked", unlocked);
      slot.disabled = !unlocked;
      var nm = slot.querySelector(".ai-dex-name");
      if (nm) nm.textContent = unlocked ? g.name : "???";
      slot.title = unlocked
        ? (isEn ? ("Summon " + g.name) : ("召唤 " + g.name + " · " + g.role.zh.split(" · ")[0]))
        : (isEn ? "Undiscovered — enter her name above" : "未收集 — 在上方输入她的名字解锁");
    }

    var allDone = dex.length >= AI_ORDER.length;
    var hasPet = !!aiPetMode;
    if (partyBtn) partyBtn.hidden = !allDone;
    if (dismissBtn) dismissBtn.hidden = !hasPet;
    if (actions) actions.hidden = !(allDone || hasPet);
  }

  /* ── Salt 立绘展示浮层 ── */
  function clearPortraitTimer() {
    if (aiPortraitState.autoTimer) {
      clearTimeout(aiPortraitState.autoTimer);
      aiPortraitState.autoTimer = null;
    }
  }

  function updatePortraitCopy() {
    var id = aiPortraitState.id;
    if (!id || !AI_GIRLS[id]) return;
    var g = AI_GIRLS[id];
    var isEn = document.documentElement.lang === "en";
    var lines = isEn ? g.lines.en : g.lines.zh;
    var idx = aiPortraitState.lineIdx % lines.length;
    var tag = $("#aiPortraitTag");
    var nm = $("#aiPortraitName");
    var rl = $("#aiPortraitRole");
    var qt = $("#aiPortraitQuote");
    if (tag) tag.textContent = g.tag;
    if (nm) nm.textContent = g.name;
    if (rl) rl.textContent = isEn ? g.role.en : g.role.zh;
    if (qt) qt.textContent = lines[idx];
  }

  function closeAiPortrait(spawnPet) {
    var layer = $("#aiPortraitLayer");
    var card = $("#aiPortraitCard");
    var targetId = aiPortraitState.id;
    clearPortraitTimer();
    if (card) card.classList.remove("is-auto");
    if (layer) {
      layer.classList.remove("is-open");
      setTimeout(function () {
        if (!layer.classList.contains("is-open")) layer.hidden = true;
      }, 280);
    }
    if (spawnPet && targetId && AI_GIRLS[targetId]) {
      spawnAiPet(targetId, true);
    }
  }

  function openAiPortrait(id, opts) {
    var g = AI_GIRLS[id];
    var layer = $("#aiPortraitLayer");
    var card = $("#aiPortraitCard");
    var fig = $("#aiPortraitFigure");
    var newBadge = $("#aiPortraitNew");
    if (!g || !layer || !card || !fig) return;

    opts = opts || {};
    clearPortraitTimer();
    aiPortraitState.id = id;
    aiPortraitState.lineIdx = opts.lineIdx || 0;
    aiPortraitState.mode = opts.autoMinimize ? "summon" : "inspect";

    layer.style.setProperty("--ai-c", g.color);
    layer.style.setProperty("--ai-rgb", g.rgb);

    /* 动态挂载立绘 <img>，避免默认态 DOM 中留有空 src="" */
    var img = fig.querySelector(".ai-portrait-img");
    if (!img) {
      img = document.createElement("img");
      img.className = "ai-portrait-img";
      img.decoding = "async";
      fig.appendChild(img);
    }
    img.alt = g.name + " · " + g.role.zh;
    img.src = "img/aigirls/portrait-" + id + ".webp";

    if (newBadge) newBadge.hidden = !opts.isNew;
    updatePortraitCopy();

    card.classList.remove("is-auto");
    layer.classList.remove("is-open");
    layer.hidden = false;
    void layer.offsetWidth;
    layer.classList.add("is-open");
    if (opts.autoMinimize) {
      card.classList.add("is-auto");
      schedulePortraitAutoMinimize();
    }
  }

  function schedulePortraitAutoMinimize() {
    clearPortraitTimer();
    aiPortraitState.autoTimer = setTimeout(function () {
      var card = $("#aiPortraitCard");
      if (card && card.matches && card.matches(":hover")) {
        schedulePortraitAutoMinimize();
        return;
      }
      closeAiPortrait(true);
    }, 6200);
  }

  /* ── 底部边缘像素伴游（单人巡游 / 8 人全员茶话会） ── */
  function clearPartyTimers() {
    if (aiPartyTimer) { clearInterval(aiPartyTimer); aiPartyTimer = null; }
    for (var i = 0; i < aiPartySubTimers.length; i++) clearTimeout(aiPartySubTimers[i]);
    aiPartySubTimers = [];
  }

  function petBounds() {
    var W = window.innerWidth || 1280;
    var isMob = W <= 640;
    var petW = isMob ? 54 : 68;
    var minX = isMob ? 12 : Math.min(210, Math.round(W * 0.16));
    var maxX = isMob ? Math.max(minX + 40, W - petW - 12) : Math.max(minX + 120, W - petW - Math.min(220, Math.round(W * 0.17)));
    return { minX: minX, maxX: maxX, petW: petW };
  }

  function playPetAnim(pet) {
    if (!pet || !pet.sprite) return;
    if (pet.animTimers) {
      for (var i = 0; i < pet.animTimers.length; i++) clearTimeout(pet.animTimers[i]);
    }
    pet.animTimers = [];
    var seq = [
      { t: 0,   f: 1 },
      { t: 160, f: 2 },
      { t: 540, f: 3 },
      { t: 740, f: 0 }
    ];
    for (var s = 0; s < seq.length; s++) {
      (function (st) {
        pet.animTimers.push(setTimeout(function () {
          if (pet.sprite) pet.sprite.style.setProperty("--frame", String(st.f));
        }, st.t));
      })(seq[s]);
    }
  }

  function petHop(pet, sound) {
    if (!pet || !pet.el) return;
    pet.el.classList.remove("is-hop");
    void pet.el.offsetWidth;
    pet.el.classList.add("is-hop");
    playPetAnim(pet);
    if (sound) playAiHopBlip(pet.id);
    if (pet.hopTimer) clearTimeout(pet.hopTimer);
    pet.hopTimer = setTimeout(function () {
      if (pet.el) pet.el.classList.remove("is-hop");
    }, 560);
  }

  var aiSpeakSeq = 10;

  function petSpeak(pet, text, ms) {
    if (!pet || !pet.bubble) return;
    if (pet.sayTimer) clearTimeout(pet.sayTimer);
    pet.bubble.textContent = text;
    pet.bubble.classList.add("is-show");
    pet.el.classList.add("is-speaking");
    pet.el.style.zIndex = String(++aiSpeakSeq);
    pet.sayTimer = setTimeout(function () {
      if (pet.bubble) pet.bubble.classList.remove("is-show");
      if (pet.el) {
        pet.el.classList.remove("is-speaking");
        pet.el.style.zIndex = "";
      }
    }, ms || 4200);
  }

  function petSayNextLine(pet) {
    var g = AI_GIRLS[pet.id];
    if (!g) return;
    var isEn = document.documentElement.lang === "en";
    var lines = isEn ? g.lines.en : g.lines.zh;
    var text = lines[pet.lineIdx % lines.length];
    pet.lineIdx = (pet.lineIdx + 1) % lines.length;
    pet.pauseUntil = Math.max(pet.pauseUntil, performance.now() + 1400);
    petHop(pet, true);
    petSpeak(pet, text, 4600);
  }

  function updatePetBar() {
    var lane = $("#aiPetLane");
    var bar = $("#aiPetBar");
    var title = $("#aiPetBarTitle");
    var actBtn = $("#aiPetBarAction");
    if (!lane || !bar) return;
    var isEn = document.documentElement.lang === "en";
    if (!aiPetMode) {
      lane.hidden = true;
      document.body.classList.remove("has-ai-pets");
      return;
    }
    lane.hidden = false;
    document.body.classList.add("has-ai-pets");
    if (aiPetMode === "party") {
      bar.style.setProperty("--ai-c", "#d8bfff");
      bar.style.setProperty("--ai-rgb", "192, 152, 255");
      if (title) title.textContent = isEn ? "Tea Party · 8/8" : "全员茶话会 · 8人";
      if (actBtn) actBtn.textContent = isEn ? "Next Banter" : "换话题";
    } else if (AI_GIRLS[aiPetMode]) {
      var g = AI_GIRLS[aiPetMode];
      bar.style.setProperty("--ai-c", g.color);
      bar.style.setProperty("--ai-rgb", g.rgb);
      if (title) title.textContent = g.name;
      if (actBtn) actBtn.textContent = isEn ? "Portrait" : "看立绘";
    }
  }

  function createPetNode(id, startX, dir) {
    var g = AI_GIRLS[id];
    var hasWalk = !!(g && g.walkFrames);
    var el = document.createElement("div");
    el.className = "ai-pet" + (hasWalk ? " has-walk" : "");
    el.setAttribute("role", "button");
    el.setAttribute("tabindex", "0");
    el.setAttribute("aria-label", g.name + " · " + g.role.zh);
    el.style.setProperty("--ai-c", g.color);
    el.style.setProperty("--ai-rgb", g.rgb);
    var walkHtml = hasWalk
      ? '<div class="ai-pet-walk" style="--wcols:' + g.walkFrames + ';--wframe:0;background-image:url(\'img/aigirls/walk-' + id + '.webp\')"></div>'
      : "";
    el.innerHTML =
      '<div class="ai-pet-bubble" role="status" aria-live="polite"></div>' +
      '<div class="ai-pet-body">' +
        '<span class="ai-pet-shadow" aria-hidden="true"></span>' +
        '<div class="ai-pet-sprite" style="background-image:url(\'img/aigirls/anim-' + id + '.webp\')"></div>' +
        walkHtml +
      "</div>" +
      '<span class="ai-pet-tag">' + g.name + "</span>";

    var isMob = (window.innerWidth || 1280) <= 640;
    var pet = {
      id: id,
      el: el,
      sprite: el.querySelector(".ai-pet-sprite"),
      walkEl: el.querySelector(".ai-pet-walk"),
      walkFrames: hasWalk ? g.walkFrames : 0,
      walkFps: (g && g.walkFps) || 10.5,
      walkPhase: 0,
      walkFrame: 0,
      bubble: el.querySelector(".ai-pet-bubble"),
      x: startX,
      dir: dir || 1,
      speed: hasWalk ? (isMob ? 48 : 64) : (24 + Math.random() * 14),
      pauseUntil: performance.now() + (hasWalk ? 550 : (900 + Math.random() * 1600)),
      nextIdleBlink: performance.now() + 2600 + Math.random() * 3800,
      lineIdx: 0,
      clickTimer: null,
      sayTimer: null,
      hopTimer: null,
      animTimers: []
    };

    el.style.transform = "translate3d(" + Math.round(pet.x) + "px, 0, 0)";
    if (pet.dir < 0) el.classList.add("is-flip");
    if (hasWalk && pet.dir > 0) el.classList.add("is-walk-right");

    el.addEventListener("click", function (ev) {
      ev.stopPropagation();
      if (pet.clickTimer) {
        clearTimeout(pet.clickTimer);
        pet.clickTimer = null;
        openAiPortrait(pet.id, { autoMinimize: false, isNew: false });
        return;
      }
      pet.clickTimer = setTimeout(function () {
        pet.clickTimer = null;
        petSayNextLine(pet);
      }, 220);
    });
    el.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") {
        ev.preventDefault();
        petSayNextLine(pet);
      }
    });

    return pet;
  }

  function stepPets(ts) {
    if (!aiPets.length) { aiPetRaf = null; return; }
    var dt = aiPetLastTs ? Math.min(0.05, (ts - aiPetLastTs) / 1000) : 0.016;
    aiPetLastTs = ts;
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var b = petBounds();

    for (var i = 0; i < aiPets.length; i++) {
      var pet = aiPets[i];
      var busy = pet.el.classList.contains("is-hop") || pet.el.matches(":hover");
      if (!reduced && !busy) {
        if (ts >= pet.pauseUntil) {
          pet.x += pet.dir * pet.speed * dt;
          pet.el.classList.add("is-walk");
          if (pet.walkFrames && pet.walkEl) {
            pet.el.classList.add("is-walking-sprite");
            pet.el.classList.toggle("is-walk-right", pet.dir > 0);
            pet.walkPhase = (pet.walkPhase + dt * pet.walkFps) % pet.walkFrames;
            var wf = Math.floor(pet.walkPhase);
            if (wf !== pet.walkFrame) {
              pet.walkFrame = wf;
              pet.walkEl.style.setProperty("--wframe", String(wf));
            }
          }
          if (pet.x <= b.minX) {
            pet.x = b.minX;
            pet.dir = 1;
            pet.el.classList.remove("is-flip");
            pet.el.classList.add("is-walk-right");
            pet.pauseUntil = ts + 1400 + Math.random() * 2200;
            pet.el.classList.remove("is-walk", "is-walking-sprite");
          } else if (pet.x >= b.maxX) {
            pet.x = b.maxX;
            pet.dir = -1;
            pet.el.classList.add("is-flip");
            pet.el.classList.remove("is-walk-right");
            pet.pauseUntil = ts + 1400 + Math.random() * 2200;
            pet.el.classList.remove("is-walk", "is-walking-sprite");
          } else if (Math.random() < (pet.walkFrames ? 0.0025 : 0.0045)) {
            pet.pauseUntil = ts + 1800 + Math.random() * 2800;
            pet.el.classList.remove("is-walk", "is-walking-sprite");
            if (Math.random() < 0.45) {
              pet.dir = -pet.dir;
              pet.el.classList.toggle("is-flip", pet.dir < 0);
              pet.el.classList.toggle("is-walk-right", pet.dir > 0);
            }
          }
          pet.el.style.transform = "translate3d(" + Math.round(pet.x) + "px, 0, 0)";
        } else {
          pet.el.classList.remove("is-walk", "is-walking-sprite");
        }
        if (ts >= pet.nextIdleBlink && !pet.el.classList.contains("is-walking-sprite")) {
          pet.nextIdleBlink = ts + 4500 + Math.random() * 5200;
          playPetAnim(pet);
        }
      } else {
        pet.el.classList.remove("is-walk", "is-walking-sprite");
      }
    }
    aiPetRaf = requestAnimationFrame(stepPets);
  }

  function clearAllPets(clearStorage) {
    clearPartyTimers();
    if (aiPetRaf) { cancelAnimationFrame(aiPetRaf); aiPetRaf = null; }
    for (var i = 0; i < aiPets.length; i++) {
      var p = aiPets[i];
      if (p.sayTimer) clearTimeout(p.sayTimer);
      if (p.hopTimer) clearTimeout(p.hopTimer);
      if (p.clickTimer) clearTimeout(p.clickTimer);
      if (p.animTimers) {
        for (var j = 0; j < p.animTimers.length; j++) clearTimeout(p.animTimers[j]);
      }
      if (p.el && p.el.parentNode) p.el.parentNode.removeChild(p.el);
    }
    aiPets = [];
    aiPetMode = null;
    if (clearStorage) {
      try { localStorage.removeItem("uvAiPet"); } catch (e) {}
    }
    updatePetBar();
    if (aiDexRendered) renderAiDex();
  }

  function spawnAiPet(id, greet) {
    var lane = $("#aiPetLane");
    if (!lane || !AI_GIRLS[id]) return;
    clearAllPets(false);
    aiPetMode = id;
    try { localStorage.setItem("uvAiPet", id); } catch (e) {}
    var b = petBounds();
    var startX = Math.round((b.minX + b.maxX) * 0.56);
    var pet = createPetNode(id, startX, -1);
    lane.appendChild(pet.el);
    aiPets.push(pet);
    updatePetBar();
    aiPetLastTs = 0;
    aiPetRaf = requestAnimationFrame(stepPets);
    if (greet) {
      var g = AI_GIRLS[id];
      var isEn = document.documentElement.lang === "en";
      setTimeout(function () {
        if (!aiPets.length || aiPets[0].id !== id) return;
        petHop(pet, false);
        petSpeak(pet, isEn ? g.lines.en[0] : g.lines.zh[0], 4200);
      }, 220);
    }
    if (aiDexRendered) renderAiDex();
  }

  function runPartyBanterOnce() {
    if (aiPetMode !== "party" || !aiPets.length) return;
    for (var i = 0; i < aiPartySubTimers.length; i++) clearTimeout(aiPartySubTimers[i]);
    aiPartySubTimers = [];
    var script = AI_PARTY_SCRIPTS[aiPartyScriptIdx % AI_PARTY_SCRIPTS.length];
    aiPartyScriptIdx = (aiPartyScriptIdx + 1) % AI_PARTY_SCRIPTS.length;
    var isEn = document.documentElement.lang === "en";

    for (var s = 0; s < script.length; s++) {
      (function (step, delay) {
        aiPartySubTimers.push(setTimeout(function () {
          if (aiPetMode !== "party") return;
          for (var j = 0; j < aiPets.length; j++) {
            if (aiPets[j].id !== step.id) {
              if (aiPets[j].bubble) aiPets[j].bubble.classList.remove("is-show");
              if (aiPets[j].el) aiPets[j].el.classList.remove("is-speaking");
            }
          }
          for (var k = 0; k < aiPets.length; k++) {
            if (aiPets[k].id === step.id) {
              petHop(aiPets[k], false);
              petSpeak(aiPets[k], isEn ? step.en : step.zh, 2500);
              break;
            }
          }
        }, delay));
      })(script[s], s * 2200);
    }
  }

  function launchAiParty(withFx) {
    var lane = $("#aiPetLane");
    if (!lane) return;
    if (withFx) {
      closeSettingsModal();
      closeAiPortrait(false);
    }
    clearAllPets(false);
    aiPetMode = "party";
    try { localStorage.setItem("uvAiPet", "party"); } catch (e) {}

    if (withFx) {
      runAiSummonFx("party");
      playAiChime("gemini");
    }

    var b = petBounds();
    var span = Math.max(80, b.maxX - b.minX);
    for (var i = 0; i < AI_ORDER.length; i++) {
      var px = Math.round(b.minX + (span * i) / (AI_ORDER.length - 1));
      var pet = createPetNode(AI_ORDER[i], px, i % 2 === 0 ? 1 : -1);
      if (pet.walkFrames) {
        pet.speed = 46;
        pet.walkFps = 8.5;
      } else {
        pet.speed = 15 + (i % 3) * 6;
      }
      lane.appendChild(pet.el);
      aiPets.push(pet);
    }
    updatePetBar();
    aiPetLastTs = 0;
    aiPetRaf = requestAnimationFrame(stepPets);

    aiPartySubTimers.push(setTimeout(runPartyBanterOnce, withFx ? 560 : 400));
    aiPartyTimer = setInterval(runPartyBanterOnce, 9400);
    if (aiDexRendered) renderAiDex();
    return "ai_party";
  }

  function summonAiGirl(id) {
    if (!AI_GIRLS[id]) return "miss";
    closeSettingsModal();
    var isNew = markAiCollected(id);
    runAiSummonFx(id);
    playAiChime(id);
    setTimeout(function () {
      openAiPortrait(id, { autoMinimize: true, isNew: isNew, lineIdx: 0 });
    }, 340);
    if (aiDexRendered) renderAiDex();
    return "ai";
  }

  function dismissAiPets() {
    if (!aiPetMode && ($("#aiPortraitLayer") && $("#aiPortraitLayer").hidden)) return "again";
    closeAiPortrait(false);
    clearAllPets(true);
    return "ai_bye";
  }

  /* 搜索框联动：打字或聚焦时当前底部像素伴游轻跳吐槽 */
  if (searchInput) {
    searchInput.addEventListener("input", function () {
      if (!aiPets.length) return;
      var q = searchInput.value.trim().toLowerCase();
      if (!q) return;
      if (aiSearchTimer) clearTimeout(aiSearchTimer);
      aiSearchTimer = setTimeout(function () {
        if (!aiPets.length) return;
        var pet = aiPets[0];
        if (aiPetMode === "party") {
          pet = aiPets[Math.floor(Math.random() * aiPets.length)];
        }
        var isEn = document.documentElement.lang === "en";
        var msg = null;
        if (q.indexOf("ph:") === 0 || q.indexOf("blog:") === 0) {
          msg = isEn ? "Off to the Photo Blog? Bring back nice shots!" : "要去摄影博客看大片吗？帮我也拍两张！";
        } else if (q.indexOf("gear:") === 0 || q.indexOf("gs:") === 0) {
          msg = isEn ? "Gear Index! Careful not to fall into lens GAS~" : "器材筛选库！小心又种草新镜头哦~";
        } else if (q.indexOf("2048:") === 0 || q.indexOf("game:") === 0) {
          msg = isEn ? "2048 time! Try hitting a high combo~" : "去搓 2048 啦？记得冲击高连击哦！";
        } else if (q.indexOf("osu:") === 0) {
          msg = isEn ? "osu! Lab — warm up your fingers!" : "osu! 音游工坊，先活动一下手指吧！";
        } else if (q.indexOf("md:") === 0 || q.indexOf("qmd:") === 0) {
          msg = isEn ? "Opening Qmarkdownx to write something great?" : "打开 Qmarkdownx 写点新东西吗？";
        } else if (q.length >= 2) {
          msg = isEn
            ? ('Searching "' + q.slice(0, 14) + '"? Hit Enter to launch!')
            : ("在搜「" + q.slice(0, 12) + "」呀？按回车我帮你发车！");
        }
        if (msg) {
          petHop(pet, false);
          petSpeak(pet, msg, 3200);
        }
      }, 650);
    });
  }

  /* 绑定立绘浮层与底部伴游栏控件 */
  var aiPortraitClose = $("#aiPortraitClose");
  var aiPortraitScrim = $("#aiPortraitScrim");
  var aiRoamBtn = $("#aiRoamBtn");
  var aiNextLineBtn = $("#aiNextLineBtn");
  var aiPartyBtn = $("#aiPartyBtn");
  var aiDismissModalBtn = $("#aiDismissModalBtn");
  var aiPetBarAction = $("#aiPetBarAction");
  var aiPetBarClose = $("#aiPetBarClose");

  if (aiPortraitClose) {
    aiPortraitClose.addEventListener("click", function () {
      closeAiPortrait(aiPortraitState.mode === "summon");
    });
  }
  if (aiPortraitScrim) {
    aiPortraitScrim.addEventListener("click", function () {
      closeAiPortrait(aiPortraitState.mode === "summon");
    });
  }
  if (aiRoamBtn) {
    aiRoamBtn.addEventListener("click", function () { closeAiPortrait(true); });
  }
  if (aiNextLineBtn) {
    aiNextLineBtn.addEventListener("click", function () {
      aiPortraitState.lineIdx++;
      updatePortraitCopy();
      playAiHopBlip(aiPortraitState.id);
      if (aiPortraitState.mode === "summon") schedulePortraitAutoMinimize();
    });
  }
  if (aiPartyBtn) {
    aiPartyBtn.addEventListener("click", function () { launchAiParty(true); });
  }
  if (aiDismissModalBtn) {
    aiDismissModalBtn.addEventListener("click", function () {
      dismissAiPets();
      setMsg("ai_bye");
    });
  }
  if (aiPetBarAction) {
    aiPetBarAction.addEventListener("click", function () {
      if (aiPetMode === "party") runPartyBanterOnce();
      else if (aiPetMode && AI_GIRLS[aiPetMode]) openAiPortrait(aiPetMode, { autoMinimize: false, isNew: false });
    });
  }
  if (aiPetBarClose) {
    aiPetBarClose.addEventListener("click", function () { dismissAiPets(); });
  }
  document.addEventListener("keydown", function (e) {
    var layer = $("#aiPortraitLayer");
    if (e.key === "Escape" && layer && !layer.hidden) {
      closeAiPortrait(aiPortraitState.mode === "summon");
    }
  });
  window.addEventListener("resize", function () {
    if (!aiPets.length) return;
    var b = petBounds();
    for (var i = 0; i < aiPets.length; i++) {
      aiPets[i].x = Math.max(b.minX, Math.min(b.maxX, aiPets[i].x));
      aiPets[i].el.style.transform = "translate3d(" + Math.round(aiPets[i].x) + "px, 0, 0)";
    }
  });
  document.addEventListener("uv:lang", function () {
    if (aiDexRendered) renderAiDex();
    updatePortraitCopy();
    updatePetBar();
  });

  /* 仅当用户此前主动召唤并保留了伴游时，刷新后静默恢复底部像素伴游（默认访客零请求） */
  try {
    var savedPet = localStorage.getItem("uvAiPet");
    if (savedPet === "party") {
      setTimeout(function () {
        if (!aiPetMode && !aiPortraitState.id) launchAiParty(false);
      }, 550);
    } else if (savedPet && Object.prototype.hasOwnProperty.call(AI_GIRLS, savedPet)) {
      setTimeout(function () {
        if (!aiPetMode && !aiPortraitState.id) spawnAiPet(savedPet, false);
      }, 550);
    }
  } catch (e) {}

  var EASTER_EGGS = {
    "aero": enterAeroMode,
    "frutiger": enterAeroMode,
    "frutiger aero": enterAeroMode,
    "vista": enterAeroMode,
    "2007": enterAeroMode,
    "cosmos": exitAeroMode,
    "space": exitAeroMode,
    "reset": exitAeroMode,
    "exit": exitAeroMode,
    "party": function () { return launchAiParty(true); },
    "all": function () { return launchAiParty(true); },
    "aigirls": function () { return launchAiParty(true); },
    "茶话会": function () { return launchAiParty(true); },
    "全员": function () { return launchAiParty(true); },
    "bye": dismissAiPets,
    "dismiss": dismissAiPets,
    "sleep": dismissAiPets,
    "收起": dismissAiPets,
    "休眠": dismissAiPets
  };
  for (var aiIdx = 0; aiIdx < AI_ORDER.length; aiIdx++) {
    (function (charId) {
      var aliases = AI_GIRLS[charId].aliases;
      for (var al = 0; al < aliases.length; al++) {
        EASTER_EGGS[aliases[al]] = function () { return summonAiGirl(charId); };
      }
    })(AI_ORDER[aiIdx]);
  }

  /* 反馈文案：两种语言各一份，跟着 data-zh/data-en 的当前语言走。 */
  var MSG = {
    ok:       { zh: "彩蛋已触发 —— 欢迎回到 2007。",       en: "Unlocked — welcome back to 2007." },
    switched: { zh: "已经在 Frutiger Aero 中，已为你切换场景。", en: "Already in Frutiger Aero — switched backdrop." },
    exit:     { zh: "气泡已戳破 —— 退潮返回深空。",       en: "Bubble popped — returning to deep space." },
    ai:       { zh: "星海回响已接通 —— 正在召唤。",        en: "Signal locked — summoning companion." },
    ai_party: { zh: "全员茶话会开场！点击小人即可互动。",   en: "All-8 Tea Party started! Click any pet to chat." },
    ai_bye:   { zh: "像素伴游已收起休息。",                en: "Pixel companion tucked away to rest." },
    again:    { zh: "已经处于该状态。",                   en: "Already in this mode." },
    miss:     { zh: "这个码不对。再想想？",               en: "That code doesn't match. Try again?" }
  };

  function setMsg(key) {
    var el = $("#secretMsg");
    if (!el) return;
    var lang = document.documentElement.lang === "en" ? "en" : "zh";
    el.textContent = (key && MSG[key]) ? MSG[key][lang] : "";
    if (key === "miss") el.classList.add("is-miss");
    else el.classList.remove("is-miss");
  }

  function submitSecret() {
    var input = $("#secretInput");
    if (!input) return;
    var key = input.value.trim().toLowerCase();
    var handler = key && Object.prototype.hasOwnProperty.call(EASTER_EGGS, key)
      ? EASTER_EGGS[key]
      : null;

    if (typeof handler === "function") {
      var res = handler();
      if (settingsModal && !settingsModal.hidden) setMsg(res || "ok");
      input.value = "";
    } else {
      setMsg("miss");
    }
  }

  if (settingsBtn && settingsModal) {
    function openSettings() {
      lastFocusS = document.activeElement;
      syncAeroChrome();
      renderAiDex();
      settingsModal.hidden = false;
      /* 打开时先把上一次的反馈清掉 —— 否则上次的「这个码不对」
         会留在框里，看着像这次也错了。 */
      setMsg(null);
      var input = $("#secretInput");
      if (input) { input.value = ""; input.focus(); }
      else {
        var x = settingsModal.querySelector(".modal-x");
        if (x) x.focus();
      }
    }

    settingsBtn.addEventListener("click", openSettings);

    var closersS = settingsModal.querySelectorAll("[data-modal-close]");
    for (var si = 0; si < closersS.length; si++) {
      closersS[si].addEventListener("click", closeSettingsModal);
    }

    var secretSubmit = $("#secretSubmit");
    if (secretSubmit) secretSubmit.addEventListener("click", submitSecret);

    var secretInput = $("#secretInput");
    if (secretInput) {
      /* 回车 = 点「确认」。没有用 <form>，所以不会有浏览器默认提交行为
         （那样会刷新页面并把码带进 URL）。 */
      secretInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") {
          e.preventDefault();
          submitSecret();
        }
      });
      /* 边打边把上一次的失败提示收掉：留着旧结果会让人以为这次也错。 */
      secretInput.addEventListener("input", function () {
        var el = $("#secretMsg");
        if (el && el.textContent) setMsg(null);
      });
    }

    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && !settingsModal.hidden) closeSettingsModal();
    });
  }

  var aeroBgBtn = $("#aeroBgBtn");
  if (aeroBgBtn) aeroBgBtn.addEventListener("click", cycleAeroBackdrop);
  var aeroExitBtn = $("#aeroExitBtn");
  if (aeroExitBtn) aeroExitBtn.addEventListener("click", exitAeroMode);
  var aeroModalBgBtn = $("#aeroModalBgBtn");
  if (aeroModalBgBtn) aeroModalBgBtn.addEventListener("click", cycleAeroBackdrop);
  var aeroModalExitBtn = $("#aeroModalExitBtn");
  if (aeroModalExitBtn) aeroModalExitBtn.addEventListener("click", exitAeroMode);
  document.addEventListener("uv:lang", syncAeroChrome);
  syncAeroChrome();

  /* ---------------------------------------------------------
     6. 点击复制（QQ 号）
        照 blog 的做法：点一下复制到剪贴板，并把按钮文字短暂换成「已复制」。
        ⚠️ navigator.clipboard 在非 HTTPS / 旧浏览器可能不可用，
           所以留一条 execCommand 的兜底路径，失败则提示手动复制。
     --------------------------------------------------------- */
  var copyBtns = document.querySelectorAll("[data-copy]");
  for (var bi = 0; bi < copyBtns.length; bi++) {
    (function (btn) {
      btn.addEventListener("click", function () {
        var text = btn.getAttribute("data-copy") || "";
        if (!text) return;

        /* 反馈方式：临时把**号码本身**换成「已复制」，1.4 秒后还原。
           ⚠️ 原实现依赖一个 .hint 元素，但作者要求页脚不放「点击复制」
              这类说明文字，那个元素已删除 —— 于是点击后毫无反馈。
              改成就地替换 .c-val，既不占额外空间，也不违背「只要图标 + 文本」。 */
        var val = btn.querySelector(".c-val");
        var orig = val ? val.textContent : "";
        var busy = false;

        function done(okFlag) {
          if (!val || busy) return;
          busy = true;
          var isEn = document.documentElement.lang === "en";
          val.textContent = okFlag
            ? (isEn ? "copied" : "已复制")
            : (isEn ? "copy failed" : "复制失败");
          setTimeout(function () {
            val.textContent = orig;
            busy = false;
          }, 1400);
        }

        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(function () { done(true); },
                                                   function () { done(false); });
        } else {
          /* 兜底：临时 textarea + execCommand */
          try {
            var ta = document.createElement("textarea");
            ta.value = text;
            ta.setAttribute("readonly", "");
            ta.style.position = "fixed";
            ta.style.opacity = "0";
            document.body.appendChild(ta);
            ta.select();
            var okFlag = document.execCommand("copy");
            document.body.removeChild(ta);
            done(okFlag);
          } catch (e) {
            done(false);
          }
        }
      });
    })(copyBtns[bi]);
  }

  /* ---------------------------------------------------------
     7. 天气（Open-Meteo，免费且无需 key）
        取数链：访客定位 → 失败落成都 → 再失败则整块隐藏。

        ⚠️ 三个必须处理的现实约束：
          1. navigator.geolocation **只在安全上下文可用**（HTTPS 或 localhost）。
             本地用 127.0.0.1 起服务时它可能是 undefined —— 所以先判存在性。
          2. 访客会拒绝授权，也可能设备定位超时（室内常见）。
             所以设 8 秒超时，超时即走兜底，不让界面一直空着。
          3. Open-Meteo 失败（离线 / 被墙 / 限流）不能让页面报错 ——
             整块保持 hidden，宁可没有天气，也不要一个 «--°» 的空壳。

        天气码 → 图标：Open-Meteo 用 WMO 码，这里只归成 5 类画线性图标
        （晴 / 多云 / 阴 / 雨 / 雪），够用且与站内手写图标的观感一致。
     --------------------------------------------------------- */
  var weatherBox = $("#weather");

  if (weatherBox) {
    var FALLBACK = { lat: 30.5728, lon: 104.0668, city: "成都", cityEn: "Chengdu" };  /* 兜底城市 */

    /* 记住最近一次取到的天气，供语言切换时重渲染城市名 */
    var lastWeather = null;

    /* WMO 天气码 → [图标形状, 中文, English] */
    function wmoInfo(code) {
      if (code === 0) return ["sun", "晴", "Clear"];
      if (code <= 3) return ["cloud", "多云", "Cloudy"];
      if (code === 45 || code === 48) return ["fog", "雾", "Fog"];
      if (code >= 51 && code <= 67) return ["rain", "雨", "Rain"];
      if (code >= 71 && code <= 77) return ["snow", "雪", "Snow"];
      if (code >= 80 && code <= 82) return ["rain", "阵雨", "Showers"];
      if (code >= 85 && code <= 86) return ["snow", "阵雪", "Snow showers"];
      if (code >= 95) return ["storm", "雷雨", "Storm"];
      return ["cloud", "多云", "Cloudy"];
    }

    /* 线性图标（24×24，与站内其它图标同规格同笔画） */
    var WICONS = {
      sun:   '<circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.2 5.2l1.6 1.6M17.2 17.2l1.6 1.6M18.8 5.2l-1.6 1.6M6.8 17.2l-1.6 1.6"/>',
      cloud: '<path d="M7 17.5h9.5a3.6 3.6 0 0 0 .3-7.2A5.2 5.2 0 0 0 7 9.4a4 4 0 0 0 0 8.1z"/>',
      fog:   '<path d="M4 9.5h13M6 13h14M4 16.5h13"/>',
      rain:  '<path d="M7 15.5h9.5a3.6 3.6 0 0 0 .3-7.2A5.2 5.2 0 0 0 7 7.4a4 4 0 0 0 0 8.1z"/><path d="M9 18.5l-.8 2.2M13 18.5l-.8 2.2M17 18.5l-.8 2.2"/>',
      snow:  '<path d="M7 15.5h9.5a3.6 3.6 0 0 0 .3-7.2A5.2 5.2 0 0 0 7 7.4a4 4 0 0 0 0 8.1z"/><path d="M9 19h.01M12.5 20.5h.01M16 19h.01"/>',
      storm: '<path d="M7 15.5h9.5a3.6 3.6 0 0 0 .3-7.2A5.2 5.2 0 0 0 7 7.4a4 4 0 0 0 0 8.1z"/><path d="M13 17.5l-2 4h3l-2 4"/>'
    };

    var weatherPop = $("#weatherPop");
    var wpCity = $("#wpCity");
    var wpList = $("#wpList");

    function formatDayLabel(iso, idx, isEn) {
      if (idx === 0) return isEn ? "Today" : "今天";
      if (idx === 1) return isEn ? "Tom" : "明天";
      var p = iso.split("-");
      var dt = new Date(+p[0], +p[1] - 1, +p[2]);
      var wd = dt.getDay();
      var zh = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
      var en = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
      return isEn ? en[wd] : zh[wd];
    }

    function renderForecast(daily, cityName, isEn) {
      if (!wpList) return;
      if (wpCity) wpCity.textContent = cityName;
      if (!daily || !daily.time || !daily.time.length) {
        wpList.innerHTML = "";
        return;
      }
      var mins = daily.temperature_2m_min || [];
      var maxs = daily.temperature_2m_max || [];
      var codes = daily.weather_code || [];
      var pops = daily.precipitation_probability_max || [];
      var gMin = Math.min.apply(null, mins);
      var gMax = Math.max.apply(null, maxs);
      var span = Math.max(1, gMax - gMin);

      var rows = [];
      for (var i = 0; i < daily.time.length; i++) {
        var lo = Math.round(mins[i]);
        var hi = Math.round(maxs[i]);
        var w = wmoInfo(codes[i]);
        var pop = pops[i] >= 20 ? (Math.round(pops[i]) + "%") : "";
        var leftPct = ((mins[i] - gMin) / span) * 100;
        var widthPct = Math.max(10, ((maxs[i] - mins[i]) / span) * 100);
        rows.push(
          '<div class="wp-row' + (i === 0 ? " is-today" : "") + '">' +
            '<span class="wp-day">' + formatDayLabel(daily.time[i], i, isEn) + '</span>' +
            '<span class="wp-ico" title="' + (isEn ? w[2] : w[1]) + '"><svg viewBox="0 0 24 24">' + (WICONS[w[0]] || WICONS.cloud) + '</svg></span>' +
            '<span class="wp-pop">' + pop + '</span>' +
            '<span class="wp-lo">' + lo + '°</span>' +
            '<span class="wp-bar"><span class="wp-bar-fill" style="left:' + leftPct.toFixed(1) + '%;width:' + widthPct.toFixed(1) + '%"></span></span>' +
            '<span class="wp-hi">' + hi + '°</span>' +
          '</div>'
        );
      }
      wpList.innerHTML = rows.join("");
    }

    if (weatherPop) {
      var closeWeatherPop = function () {
        if (weatherPop.hidden) return;
        weatherPop.hidden = true;
        weatherBox.setAttribute("aria-expanded", "false");
      };
      weatherBox.addEventListener("click", function (ev) {
        ev.stopPropagation();
        if (!lastWeather || !lastWeather.daily) return;
        var open = weatherPop.hidden;
        weatherPop.hidden = !open;
        weatherBox.setAttribute("aria-expanded", String(open));
      });
      document.addEventListener("click", function (ev) {
        if (!weatherPop.hidden && !weatherPop.contains(ev.target) && !weatherBox.contains(ev.target)) {
          closeWeatherPop();
        }
      });
      document.addEventListener("keydown", function (ev) {
        if (ev.key === "Escape" && !weatherPop.hidden) closeWeatherPop();
      });
    }

    function renderWeather(temp, code, city, cityEn, unknown, daily) {
      var info = wmoInfo(code);
      var shape = info[0];
      var isEn = document.documentElement.lang === "en";
      var label = isEn ? info[2] : info[1];
      var cityName = isEn ? (cityEn || city) : city;

      /* 记下来，切语言时能原样重渲染（否则城市名会一直停在旧语言） */
      lastWeather = { temp: temp, code: code, city: city, cityEn: cityEn, unknown: !!unknown, daily: daily || null };

      var ico = $("#weatherIco");
      var tmp = $("#weatherTemp");
      var cty = $("#weatherCity");

      if (ico) ico.innerHTML = '<svg viewBox="0 0 24 24">' + (WICONS[shape] || WICONS.cloud) + "</svg>";
      if (tmp) tmp.textContent = unknown ? "" : Math.round(temp) + "°";
      if (cty) cty.textContent = cityName + " · " + label;
      renderForecast(daily, cityName, isEn);

      weatherBox.hidden = false;
      setSceneWeather(weatherKind(unknown ? -1 : code));
    }

    /* 语言切换后重渲染天气（applyLang 只管 data-zh/data-en，管不到 JS 生成的文本） */
    document.addEventListener("uv:lang", function () {
      if (lastWeather) {
        renderWeather(lastWeather.temp, lastWeather.code,
                      lastWeather.city, lastWeather.cityEn, lastWeather.unknown, lastWeather.daily);
      }
    });

    function fetchWeather(lat, lon, city, cityEn) {
      var url = "https://api.open-meteo.com/v1/forecast?latitude=" + lat +
                "&longitude=" + lon +
                "&current_weather=true&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=7&timezone=auto";
      fetch(url)
        .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)); })
        .then(function (d) {
          var cw = d && d.current_weather;
          if (!cw || typeof cw.temperature !== "number") throw new Error("no data");
          renderWeather(cw.temperature, cw.weathercode, city, cityEn, false, d.daily || null);
        })
        .catch(function () {
          renderWeather(null, 0, city, cityEn, true, null);
        });
    }

    if (navigator.geolocation && navigator.geolocation.getCurrentPosition) {
      /* 8 秒超时：室内 / 拒绝授权时不让界面一直空等 */
      var settled = false;
      var timer = setTimeout(function () {
        if (settled) return;
        settled = true;
        fetchWeather(FALLBACK.lat, FALLBACK.lon, FALLBACK.city, FALLBACK.cityEn);
      }, 8000);

      navigator.geolocation.getCurrentPosition(
        function (pos) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          /* 定位成功，但城市名取不到 —— 只显示坐标太丑，故仍用「当前位置」 */
          fetchWeather(pos.coords.latitude, pos.coords.longitude, "当前位置", "Current location");
        },
        function () {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          fetchWeather(FALLBACK.lat, FALLBACK.lon, FALLBACK.city, FALLBACK.cityEn);
        },
        { timeout: 7000, maximumAge: 600000 }
      );
    } else {
      /* 非安全上下文（如 http://127.0.0.1）没有 geolocation —— 直接兜底 */
      fetchWeather(FALLBACK.lat, FALLBACK.lon, FALLBACK.city, FALLBACK.cityEn);
    }
  }

  /* ---------------------------------------------------------
     8. 背景场景（随现实时间与定位天气变化）

        时段划分（**本地时间**，7 档）：
          0–4  night      深夜（星空）
          4–6  dawn       破晓（地平线泛冷紫、暖光将出）
          6–9  morning    清晨（金光斜射）
          9–16 noon       正午（高亮蓝天）
          16–18 afternoon 午后（转暖）
          18–20 dusk      黄昏（橙红压地平线）
          20–22 evening   蓝调时刻
          22–24 night     深夜

        天气（6 类，从 WMO code 归并）：
          clear / partly / overcast / fog / rain / snow
          ⚠️ 识别不到天气时按 **clear（晴）** 处理（作者要求）。

        实现约定：
          · 用 data-daypart / data-weather 两个属性驱动 CSS 色板，
            JS 只写属性、不写颜色 —— 改配色不必动 JS。
          · 每 60 秒重算一次（跨时段的边界最坏晚 1 分钟，可接受）。
          · 页面从后台切回前台时立刻重算（省电：后台不做无谓计算，
            但回来时不能还显示两小时前的天色）。
     --------------------------------------------------------- */
  var sceneEl = $("#scene");

  function daypartOf(h, m) {
    var t = h + m / 60;
    if (t < 4) return "night";
    if (t < 6) return "dawn";
    if (t < 9) return "morning";
    if (t < 16) return "noon";
    if (t < 18) return "afternoon";
    if (t < 20) return "dusk";
    if (t < 22) return "evening";
    return "night";
  }

  /* WMO code → 场景天气类别。code < 0 表示「已知识别不到」→ 按晴天。 */
  function weatherKind(code) {
    if (code === null || code === undefined || code < 0) return "clear";  /* 识别不到 → 晴 */
    if (code === 0) return "clear";
    if (code <= 2) return "partly";          /* 1 少云 / 2 多云 */
    if (code === 3) return "overcast";       /* 3 阴 */
    if (code === 45 || code === 48) return "fog";
    if (code >= 51 && code <= 67) return "rain";
    if (code >= 71 && code <= 77) return "snow";
    if (code >= 80 && code <= 82) return "rain";   /* 阵雨 */
    if (code >= 85 && code <= 86) return "snow";   /* 阵雪 */
    if (code >= 95) return "rain";                 /* 雷雨 → 按雨 */
    return "clear";
  }

  /* 日辉位置：把一天摊成一条弧，太阳从东（左）升到西（右）。
     只在 5:00–19:00 之间有意义；夜里由 CSS 的 night 档给月晕位置。

     ⚠️ 纵向范围**限制在 4%–66%**，不能落到地平线（62%）以下。
        实测（图层隔离，_tools/probe_layer_isolation.js）：
          浅色主题 · 黄昏 · .foot-note
            全部图层      → 4.26 ✗（底色 rgb(241,219,203)，被橙光染过）
            隐藏日辉      → 4.82 ✓（回到纸色）
          即：日辉的橙色叠在页脚所在的「地面」带上，把 --fg-weak 的
          对比度从 4.91 压到 4.26。
        物理上也该如此 —— 太阳落在**地平线**，不该沉到地面带里。 */
  function setGlowPosition(h, m) {
    if (!sceneEl) return;
    var t = h + m / 60;
    if (t < 5 || t > 19) return;                  /* 夜里不覆盖 CSS 的默认值 */
    var p = (t - 5) / 14;                          /* 0..1 across the day */
    var x = 12 + p * 76;                           /* 12% → 88% */
    /* 抛物线：正午最高（4%），早晚落到地平线（66%）为止 */
    var y = 66 - Math.sin(p * Math.PI) * 62;       /* 66% → 4% → 66% */
    sceneEl.style.setProperty("--glow-x", x.toFixed(1) + "%");
    sceneEl.style.setProperty("--glow-y", y.toFixed(1) + "%");
  }

  function setSceneWeather(kind) {
    if (!sceneEl) return;
    var k = kind || "clear";
    sceneEl.setAttribute("data-weather", k);
    document.documentElement.setAttribute("data-weather", k);
  }

  function updateScene() {
    if (!sceneEl) return;
    var d = new Date();
    var h = d.getHours(), m = d.getMinutes();
    var part = daypartOf(h, m);
    if (sceneEl.getAttribute("data-daypart") !== part) {
      sceneEl.setAttribute("data-daypart", part);
      document.documentElement.setAttribute("data-daypart", part);
    }
    setGlowPosition(h, m);
    /* 首帧填好后淡入（CSS 里 .scene 初始 opacity:0） */
    if (sceneEl.hidden) sceneEl.hidden = false;
    if (!sceneEl.classList.contains("is-ready")) {
      /* 下一帧再加，确保浏览器已经按新属性算过样式 —— 否则淡入的第一帧
         仍是默认色，等于白做防闪。 */
      requestAnimationFrame(function () { sceneEl.classList.add("is-ready"); });
    }
  }

  if (sceneEl) {
    /* 天气若还没回来，先按晴天（作者要求）—— 等真实数据到了再覆盖 */
    if (!sceneEl.getAttribute("data-weather")) setSceneWeather("clear");

    updateScene();
    setInterval(updateScene, 60000);

    /* 从后台切回前台：立刻重算（可能已经跨了好几个时段） */
    document.addEventListener("visibilitychange", function () {
      if (!document.hidden) updateScene();
    });
  }

  /* ---------------------------------------------------------
     8. 访客记录（左下角固定徽标，2026-10-10 作者要求新增）

     数据来自本站自己的 Worker 接口 `/api/visits`（Cloudflare KV 存储）。
     **不是前端编的数字** —— 真计数必须有持久化，见 worker/index.js。

     接口约定：
       POST /api/visits  → 记一次访问（同 IP 同日只计一次）
       GET  /api/visits  → 只读，不累加
     这里用 POST：/api/visits 的 GET 会被预取、爬虫、刷新反复重放，
     用 GET 计数等于每次路过都 +1。

     ★ 与「不挡住内容」相关的两条实现（对应作者的要求）：
       ① 页脚进入视窗时淡出（IntersectionObserver 打 .is-off）
          —— 实测页脚是左下角**唯一**真被压住的内容
       ② CSS 里给了 pointer-events:none，所以即使视觉上重叠，
          鼠标事件也会穿透到下面的元素上，**不会让任何东西点不到**
          （探针有专门断言验这两条）

     ★ 失败降级：接口不通就**整个徽标不显示**（保持 hidden）。
       不编造数字、不显示 «--»，宁可没有 —— 与天气那块的处理原则一致。

     ⚠️ 「接口不通」有两种，**两种都要挡**（2026-10-11 修）：
        ① HTTP 层失败（5xx / 网络断）→ 走 fetch 的 catch；
        ② 业务层失败（**HTTP 200 但 ok:false**，如 KV 故障）→ 响应体里
           total 仍是数字 0，若只判 typeof total === "number" 就会把
           「查询失败」渲染成「今天一位访客都没有」。所以判据里加了 `d.ok`。
       服务端也同时返回了失败状态码（两道防线），见 worker/index.js。
     --------------------------------------------------------- */
  var visitsMon = $("#visitsMon");
  var visitsEl = $("#visits");

  if (visitsEl) {
    var $total = $("#visits-total");
    var $label = $("#visits-label");
    var $today = $("#visits-today");
    var visitsRail = $("#visitsRail");
    var visitsRailList = $("#visitsRailList");
    var visitsRefresh = $("#visitsRefresh");
    var lastVisits = null;
    var clusterVisits = null;
    var clusterLoading = false;

    function visitTargets() {
      var isEn = document.documentElement.lang === "en";
      return [
        { key: "blog", url: BLOG,  label: isEn ? "Photo Blog" : "摄影博客" },
        { key: "gear", url: GEAR,  label: isEn ? "Gear Index" : "器材筛选库" },
        { key: "2048", url: G2048, label: isEn ? "2048 Game"  : "2048 小游戏" },
        { key: "osu",        url: OSU,   label: isEn ? "osu! Lab"   : "osu! 音游工具" },
        { key: "qmarkdownx", url: QMD,   label: "Qmarkdownx" }
      ];
    }

    function renderVisits(d) {
      if (!d || typeof d.total !== "number") return;
      /* ⚠️ 必须同时判 `d.ok`：接口在 KV 故障时会**照旧返回 JSON**（带 ok:false
         与三个 0 值），若只看 total 是不是数字，就会把「查询失败」当成
         「今天真的一位访客都没有」渲染出来 —— 那是编数字。 */
      if (d.ok === false) return;
      $total.textContent = d.total.toLocaleString("en-US");
      var lang = document.documentElement.lang === "en" ? "en" : "zh";
      $today.textContent = d.today > 0
        ? (lang === "en" ? " · " + d.today + " today" : " · 今日 " + d.today)
        : "";
      if (visitsMon) visitsMon.hidden = false;
      visitsEl.hidden = false;
      visitsEl.setAttribute("title", visitsEl.getAttribute(
        lang === "en" ? "data-en-title" : "data-zh-title") || "");
      if (visitsRefresh) {
        visitsRefresh.setAttribute("title", visitsRefresh.getAttribute(
          lang === "en" ? "data-en-title" : "data-zh-title") || "");
      }
    }

    function renderClusterVisits() {
      if (!visitsRailList) return;
      var isEn = document.documentElement.lang === "en";
      var targets = visitTargets();
      visitsRailList.innerHTML = targets.map(function (item, idx) {
        var s = clusterVisits && clusterVisits[item.key];
        var numTxt = clusterLoading && !s
          ? "…"
          : (s && typeof s.total === "number" ? s.total.toLocaleString("en-US") : "—");
        var todayTxt = s && s.today > 0
          ? '<span class="vc-today">+' + s.today.toLocaleString("en-US") + "</span>"
          : "";
        var tip = s && typeof s.total === "number"
          ? (isEn
              ? item.label + " · " + s.total + " visits" + (s.today > 0 ? " (" + s.today + " today)" : "")
              : item.label + " · " + s.total + " 位访客" + (s.today > 0 ? "（今日 " + s.today + "）" : ""))
          : item.label;
        return (
          '<a class="vc-item" href="' + item.url + '" style="--i:' + idx + '" title="' + tip + '">' +
            '<span class="vc-name">' + item.label + "</span>" +
            '<span class="vc-num">' + numTxt + "</span>" +
            todayTxt +
          "</a>"
        );
      }).join("");
    }

    function loadClusterVisits() {
      var url = "/api/visits?cluster=1&t=" + Date.now();
      clusterLoading = true;
      if (visitsRefresh) visitsRefresh.classList.add("is-spinning");
      renderClusterVisits();
      return fetch(url, {
        method: "GET",
        cache: "no-store",
        headers: { "accept": "application/json" }
      })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)); })
        .then(function (d) {
          if (!d || d.ok === false || !d.sites) return Promise.reject(new Error("bad cluster payload"));
          clusterVisits = d.sites;
          if (typeof d.total === "number") {
            lastVisits = d;
            renderVisits(d);
          }
        })
        .catch(function () {
          /* 查询失败时不编数字，保留上次有效值或显示「—」 */
        })
        .then(function () {
          clusterLoading = false;
          if (visitsRefresh) visitsRefresh.classList.remove("is-spinning");
          renderClusterVisits();
        });
    }

    function setVisitsOpen(open) {
      if (!visitsMon) return;
      visitsMon.classList.toggle("is-open", open);
      visitsEl.setAttribute("aria-expanded", String(open));
      if (visitsRail) visitsRail.setAttribute("aria-hidden", String(!open));
      if (open) loadClusterVisits();
    }

    visitsEl.addEventListener("click", function (ev) {
      ev.stopPropagation();
      setVisitsOpen(!visitsMon.classList.contains("is-open"));
    });
    if (visitsRefresh) {
      visitsRefresh.addEventListener("click", function (ev) {
        ev.stopPropagation();
        loadClusterVisits();
      });
    }
    document.addEventListener("click", function (ev) {
      if (!visitsMon || !visitsMon.classList.contains("is-open")) return;
      if (ev.target && ev.target.closest && ev.target.closest("#visitsMon")) return;
      setVisitsOpen(false);
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && visitsMon && visitsMon.classList.contains("is-open")) {
        setVisitsOpen(false);
      }
    });

    function loadVisits() {
      fetch("/api/visits", {
        method: "POST",
        /* 不能让浏览器缓存这个响应 —— 否则第二个访客看到的是第一个人的数字 */
        cache: "no-store",
        headers: { "accept": "application/json" },
      })
        .then(function (r) { return r.ok ? r.json() : Promise.reject(new Error("HTTP " + r.status)); })
        .then(function (d) {
          /* 业务层失败（HTTP 200 但 ok:false）同样视为不可用 —— 见 renderVisits 注释 */
          if (!d || d.ok === false) return Promise.reject(new Error("business failure"));
          lastVisits = d;
          renderVisits(d);
        })
        .catch(function () {
          /* 接口不可用（本地 file:// 预览、KV 抖动）→ 保持 hidden。
             不编数字、不显示占位符。 */
          if (visitsMon) visitsMon.hidden = true;
        });
    }

    /* 语言切换时同步重渲染 */
    document.addEventListener("uv:lang", function () {
      if (lastVisits) renderVisits(lastVisits);
      if (visitsMon && visitsMon.classList.contains("is-open")) renderClusterVisits();
    });

    loadVisits();
  }

  /* ---------------------------------------------------------
     ★ 2026-12-06 星空重构 v2：
       右上角箭头抽屉 + 三团无形状弥散星云自由飘动 + 点击放大居中展开卫星
     --------------------------------------------------------- */
  var hudBar = $(".hud-bar");
  if (hudBar) {
    var syncHudScroll = function () {
      hudBar.classList.toggle("is-scrolled", (window.scrollY || 0) > 24);
    };
    window.addEventListener("scroll", syncHudScroll, { passive: true });
    syncHudScroll();
  }

  var toolsDrawer = $("#toolsDrawer");
  var toolsToggle = $("#toolsToggle");
  if (toolsDrawer && toolsToggle) {
    toolsToggle.addEventListener("click", function (ev) {
      ev.stopPropagation();
      var open = toolsDrawer.classList.toggle("is-open");
      toolsToggle.setAttribute("aria-expanded", String(open));
    });
    document.addEventListener("click", function (ev) {
      if (!toolsDrawer.classList.contains("is-open")) return;
      if (ev.target && ev.target.closest && ev.target.closest("#toolsDrawer")) return;
      toolsDrawer.classList.remove("is-open");
      toolsToggle.setAttribute("aria-expanded", "false");
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && toolsDrawer.classList.contains("is-open")) {
        toolsDrawer.classList.remove("is-open");
        toolsToggle.setAttribute("aria-expanded", "false");
      }
    });
  }

  var cosmosEl = $("#cosmos");
  var boardsEl = $("#boards");
  var nebulaWebEl = $("#nebulaWeb");
  var clusterEls = cosmosEl ? Array.prototype.slice.call(cosmosEl.querySelectorAll(".cluster")) : [];
  var activeCluster = null;
  var driftReduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // 固定星云系构图：四团星云呈不对称深空星系菱形排布（相对 .boards 中心）
  function getSystemPositions() {
    var bw = (boardsEl && boardsEl.clientWidth) ? boardsEl.clientWidth : Math.min(1180, window.innerWidth || 1280);
    var bh = (boardsEl && boardsEl.clientHeight) ? boardsEl.clientHeight : 540;
    var rx = Math.min(350, Math.max(220, bw * 0.305));
    var ry = Math.min(126, Math.max(76, bh * 0.21));
    return [
      { x: -rx * 0.98, y: -ry * 0.62 }, // sites（蟹状星云 · 左上主星云）
      { x: -rx * 0.24, y:  ry * 0.88 }, // ext（螺旋星云 · 左下伴星云）
      { x:  rx * 0.98, y:  ry * 0.48 }, // git（玫瑰星云 · 右下伴星云）
      { x:  rx * 0.36, y: -ry * 0.78 }  // cloud（翡翠星云 · 云计算笔记本 · 中上伴星云）
    ];
  }

  function renderNebulaWeb(pts) {
    if (!nebulaWebEl || !boardsEl || window.innerWidth <= 760) return;
    var bw = boardsEl.clientWidth || 1100;
    var bh = boardsEl.clientHeight || 540;
    var cx = bw / 2, cy = bh / 2;
    var p = pts.map(function (pt) { return { x: cx + pt.x, y: cy + pt.y }; });
    var ns = "http://www.w3.org/2000/svg";
    nebulaWebEl.setAttribute("viewBox", "0 0 " + bw + " " + bh);
    nebulaWebEl.innerHTML = "";

    // 淡雅星云系外环星轨（让四团星云形成一个完整的天体系统）
    var orbit = document.createElementNS(ns, "ellipse");
    orbit.setAttribute("cx", cx.toFixed(1));
    orbit.setAttribute("cy", (cy + 6).toFixed(1));
    orbit.setAttribute("rx", Math.min(470, bw * 0.42).toFixed(1));
    orbit.setAttribute("ry", Math.min(208, bh * 0.38).toFixed(1));
    orbit.setAttribute("transform", "rotate(-6 " + cx.toFixed(1) + " " + (cy + 6).toFixed(1) + ")");
    orbit.setAttribute("fill", "none");
    orbit.setAttribute("stroke", "rgba(215, 228, 255, 0.08)");
    orbit.setAttribute("stroke-width", "1");
    orbit.setAttribute("stroke-dasharray", "3 7");
    nebulaWebEl.appendChild(orbit);

    // 四团星云之间的微弱引力弧线（星云系连线）
    var pairs = p.length >= 4 ? [
      [p[0], p[1],  0.14],
      [p[1], p[2],  0.12],
      [p[2], p[3],  0.14],
      [p[3], p[0],  0.10],
      [p[1], p[3], -0.08]
    ] : [
      [p[0], p[1], 0.14],
      [p[1], p[2], 0.14],
      [p[0], p[2], -0.10]
    ];
    pairs.forEach(function (pair) {
      var a = pair[0], b = pair[1], bend = pair[2];
      var mx = (a.x + b.x) / 2 - (b.y - a.y) * bend;
      var my = (a.y + b.y) / 2 + (b.x - a.x) * bend;
      var path = document.createElementNS(ns, "path");
      path.setAttribute("d", "M " + a.x.toFixed(1) + " " + a.y.toFixed(1) + " Q " + mx.toFixed(1) + " " + my.toFixed(1) + " " + b.x.toFixed(1) + " " + b.y.toFixed(1));
      path.setAttribute("fill", "none");
      path.setAttribute("stroke", "rgba(210, 226, 255, 0.11)");
      path.setAttribute("stroke-width", "1");
      path.setAttribute("stroke-dasharray", "2 6");
      nebulaWebEl.appendChild(path);
    });
  }

  function positionNebulaSystem(instant) {
    if (window.innerWidth <= 760) return;
    var pts = getSystemPositions();
    clusterEls.forEach(function (cl, idx) {
      var pt = pts[idx] || { x: 0, y: 0 };
      if (instant) cl.style.transition = "none";
      cl.classList.remove("is-drifting");
      cl.style.transform = "translate3d(" + pt.x.toFixed(1) + "px," + pt.y.toFixed(1) + "px,0)";
    });
    if (instant && boardsEl) {
      void boardsEl.offsetWidth;
      clusterEls.forEach(function (cl) { cl.style.transition = ""; });
    }
    renderNebulaWeb(pts);
  }

  function visibleSats(cl) {
    return Array.prototype.slice.call(cl.querySelectorAll(".sat-field a")).filter(function (a) {
      return !a.hidden;
    });
  }

  function layoutClusterSats(cl) {
    var sats = visibleSats(cl);
    var n = sats.length;
    var vw = window.innerWidth || 1280;
    var rx = Math.round(Math.min(340, Math.max(220, vw * 0.27)));
    var ry = n >= 6 ? 168 : 152;
    cl.style.setProperty("--rx", rx + "px");
    cl.style.setProperty("--ry", ry + "px");
    var startAngle = n === 2 ? Math.PI : -Math.PI / 2;
    for (var i = 0; i < n; i++) {
      var ang = startAngle + (Math.PI * 2 * i) / n;
      var sx = Math.round(Math.cos(ang) * rx);
      var sy = Math.round(Math.sin(ang) * ry);
      sats[i].style.setProperty("--sx", sx + "px");
      sats[i].style.setProperty("--sy", sy + "px");
      sats[i].style.setProperty("--delay", (i * 42) + "ms");
    }
  }

  function refreshClusters() {
    if (!clusterEls || !clusterEls.length) return;
    var isEn = document.documentElement.lang === "en";
    var isAero = isAeroActive();
    clusterEls.forEach(function (cl) {
      var sats = visibleSats(cl);
      var cntEl = cl.querySelector(".cluster-count");
      if (cntEl) {
        cntEl.textContent = isAero
          ? (isEn ? (sats.length + " bubbles") : (sats.length + " 颗气泡"))
          : (isEn ? (sats.length + " stars") : (sats.length + " 颗星"));
      }
      var dotsEl = cl.querySelector(".cluster-dots");
      if (dotsEl && dotsEl.childElementCount !== sats.length) {
        dotsEl.innerHTML = "";
        for (var i = 0; i < sats.length; i++) {
          var d = document.createElement("span");
          d.className = "cluster-dot";
          var a = (Math.PI * 2 * i) / Math.max(1, sats.length) + 0.45;
          var r = 64 + (i % 3) * 24;
          d.style.setProperty("--dx", Math.round(Math.cos(a) * r) + "px");
          d.style.setProperty("--dy", Math.round(Math.sin(a) * r * 0.80) + "px");
          d.style.setProperty("--ds", (4 + (i % 2) * 2) + "px");
          d.style.setProperty("--dt", (2.4 + (i % 4) * 0.7).toFixed(1) + "s");
          d.style.setProperty("--dd", (-i * 0.55).toFixed(2) + "s");
          dotsEl.appendChild(d);
        }
      }
      layoutClusterSats(cl);
    });
  }

  function positionActiveClusters() {
    if (window.innerWidth <= 760) return;
    var bw = (boardsEl && boardsEl.clientWidth) ? boardsEl.clientWidth : Math.min(1180, window.innerWidth || 1280);
    var totalDocked = Math.max(1, clusterEls.length - 1);
    var gap = Math.min(168, Math.max(122, bw * 0.145));
    var dockIdx = 0;
    clusterEls.forEach(function (cl) {
      cl.classList.remove("is-drifting");
      if (cl === activeCluster) {
        cl.style.transform = "translate3d(0px, 28px, 0)";
      } else {
        var dx = (dockIdx - (totalDocked - 1) / 2) * gap;
        cl.style.transform = "translate3d(" + dx.toFixed(1) + "px, -220px, 0)";
        dockIdx++;
      }
    });
  }

  function setActiveCluster(target) {
    if (!cosmosEl) return;
    activeCluster = (activeCluster === target) ? null : target;
    cosmosEl.classList.toggle("has-active", !!activeCluster);
    clusterEls.forEach(function (cl) {
      var on = (cl === activeCluster);
      cl.classList.toggle("is-active", on);
      var core = cl.querySelector(".cluster-core");
      if (core) core.setAttribute("aria-expanded", String(on));
      if (on) layoutClusterSats(cl);
    });
    if (activeCluster) {
      if (window.innerWidth <= 760 && activeCluster.scrollIntoView) {
        setTimeout(function () {
          try { activeCluster.scrollIntoView({ behavior: "smooth", block: "center" }); } catch (e) {}
        }, 40);
      } else {
        positionActiveClusters();
      }
    } else if (window.innerWidth > 760) {
      positionNebulaSystem();
    }
  }

  if (cosmosEl && clusterEls.length) {
    var nebVideos = [];
    clusterEls.forEach(function (cl) {
      var core = cl.querySelector(".cluster-core");
      if (core) {
        core.addEventListener("click", function (ev) {
          ev.stopPropagation();
          if (isAeroActive()) {
            playAeroSound("pop");
            var rect = core.getBoundingClientRect();
            spawnAeroRipple(rect.left + rect.width / 2, rect.top + rect.height / 2);
          }
          setActiveCluster(cl);
        });
      }
      var v = cl.querySelector(".neb-vid");
      if (v) {
        if (driftReduced) {
          if (v.pause) { v.removeAttribute("autoplay"); v.pause(); }
        } else {
          nebVideos.push(v);
        }
      }
    });
    if (nebVideos.length) {
      var visibleSet = new Set(nebVideos);
      var syncNebVideos = function () {
        var hidden = document.hidden || isAeroActive();
        nebVideos.forEach(function (v) {
          if (hidden || !visibleSet.has(v)) {
            if (!v.paused && v.pause) v.pause();
          } else if (v.paused && v.play) {
            var p = v.play();
            if (p && p.catch) p.catch(function () {});
          }
        });
      };
      if (window.IntersectionObserver) {
        var vidIO = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) visibleSet.add(entry.target);
            else visibleSet.delete(entry.target);
          });
          syncNebVideos();
        }, { threshold: 0.05 });
        nebVideos.forEach(function (v) { vidIO.observe(v); });
      }
      document.addEventListener("visibilitychange", syncNebVideos);
      document.addEventListener("uv:egg", syncNebVideos);
      if (isAeroActive()) syncNebVideos();
    }
    positionNebulaSystem(true);

    document.addEventListener("click", function (ev) {
      if (!activeCluster) return;
      if (ev.target && ev.target.closest && ev.target.closest(".cluster")) return;
      setActiveCluster(null);
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && activeCluster) setActiveCluster(null);
    });
    window.addEventListener("resize", function () {
      if (activeCluster) {
        layoutClusterSats(activeCluster);
        positionActiveClusters();
      } else {
        positionNebulaSystem(true);
      }
    });
    var langBtnEl = $("#langBtn");
    if (langBtnEl) langBtnEl.addEventListener("click", function () { setTimeout(refreshClusters, 0); });
    refreshClusters();
  }

  /* 星空画布：深空闪烁星点+流星 ／ Frutiger Aero 态自动切为上浮肥皂泡与柔焦光斑 */
  (function initUvStars() {
    var cv = $("#uvStars");
    if (!cv || !cv.getContext) return;
    var ctx = cv.getContext("2d");
    var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var W = 0, H = 0, stars = [], meteors = [], bubbles = [], bokehs = [];

    function resize() {
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      cv.width = W * dpr;
      cv.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      stars = [];
      var count = Math.min(130, Math.max(60, Math.round((W * H) / 11500)));
      for (var i = 0; i < count; i++) {
        stars.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 0.55 + Math.random() * 1.35,
          a: 0.22 + Math.random() * 0.62,
          ph: Math.random() * Math.PI * 2,
          sp: 0.008 + Math.random() * 0.018,
          par: 0.03 + Math.random() * 0.09
        });
      }
      bubbles = [];
      var bCount = Math.min(44, Math.max(22, Math.round((W * H) / 36000)));
      for (var bi = 0; bi < bCount; bi++) {
        bubbles.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 6 + Math.random() * 20,
          vy: 0.28 + Math.random() * 0.72,
          sway: 10 + Math.random() * 24,
          ph: Math.random() * Math.PI * 2,
          sp: 0.007 + Math.random() * 0.014,
          tint: bi % 3 === 0 ? "172, 255, 224" : (bi % 3 === 1 ? "185, 240, 255" : "238, 226, 255")
        });
      }
      bokehs = [];
      for (var ki = 0; ki < 12; ki++) {
        bokehs.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 36 + Math.random() * 72,
          a: 0.06 + Math.random() * 0.11,
          ph: Math.random() * Math.PI * 2,
          sp: 0.004 + Math.random() * 0.007
        });
      }
    }

    function spawnMeteor() {
      if (meteors.length >= 2) return;
      meteors.push({
        x: W * (0.25 + Math.random() * 0.72),
        y: H * (0.04 + Math.random() * 0.35),
        vx: -(7 + Math.random() * 4.5),
        vy: 2.2 + Math.random() * 1.8,
        len: 75 + Math.random() * 65,
        life: 1,
        decay: 0.016 + Math.random() * 0.01
      });
    }

    var frame = 0;
    function drawAeroBubbles() {
      for (var k = 0; k < bokehs.length; k++) {
        var bk = bokehs[k];
        if (!reduced) bk.ph += bk.sp;
        var ba = bk.a * (0.65 + 0.35 * Math.sin(bk.ph));
        var kg = ctx.createRadialGradient(bk.x, bk.y, 0, bk.x, bk.y, bk.r);
        kg.addColorStop(0, "rgba(255, 255, 255, " + ba.toFixed(3) + ")");
        kg.addColorStop(0.6, "rgba(182, 246, 255, " + (ba * 0.45).toFixed(3) + ")");
        kg.addColorStop(1, "rgba(182, 246, 255, 0)");
        ctx.fillStyle = kg;
        ctx.beginPath();
        ctx.arc(bk.x, bk.y, bk.r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (var i = 0; i < bubbles.length; i++) {
        var b = bubbles[i];
        if (!reduced) {
          b.y -= b.vy;
          b.ph += b.sp;
          if (b.y < -b.r - 12) {
            b.y = H + b.r + Math.random() * 40;
            b.x = Math.random() * W;
          }
        }
        var bx = b.x + Math.sin(b.ph) * b.sway;
        var g = ctx.createRadialGradient(
          bx - b.r * 0.34, b.y - b.r * 0.34, b.r * 0.06,
          bx, b.y, b.r
        );
        g.addColorStop(0, "rgba(255, 255, 255, 0.85)");
        g.addColorStop(0.26, "rgba(" + b.tint + ", 0.24)");
        g.addColorStop(0.78, "rgba(" + b.tint + ", 0.08)");
        g.addColorStop(1, "rgba(255, 255, 255, 0.68)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(bx, b.y, b.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(255, 255, 255, 0.56)";
        ctx.lineWidth = 1;
        ctx.stroke();

        /* 左上角月牙高光点 */
        ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
        ctx.beginPath();
        ctx.arc(bx - b.r * 0.34, b.y - b.r * 0.34, Math.max(1.3, b.r * 0.16), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    function draw() {
      ctx.clearRect(0, 0, W, H);
      if (isAeroActive()) {
        drawAeroBubbles();
        if (!reduced) requestAnimationFrame(draw);
        return;
      }

      var light = document.documentElement.getAttribute("data-theme") === "light";
      var sy = window.scrollY || 0;
      var starRgb = light ? "115, 92, 62" : "238, 240, 255";

      for (var i = 0; i < stars.length; i++) {
        var s = stars[i];
        s.ph += s.sp;
        var y = (s.y - sy * s.par) % H;
        if (y < 0) y += H;
        var alpha = s.a * (0.55 + 0.45 * Math.sin(s.ph)) * (light ? 0.36 : 1);
        ctx.fillStyle = "rgba(" + starRgb + "," + alpha.toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(s.x, y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduced) {
        frame++;
        if (frame % 260 === 0 && Math.random() < 0.75) spawnMeteor();
        for (var j = meteors.length - 1; j >= 0; j--) {
          var m = meteors[j];
          m.x += m.vx;
          m.y += m.vy;
          m.life -= m.decay;
          if (m.life <= 0) { meteors.splice(j, 1); continue; }
          var tx = m.x - m.vx * (m.len / 10);
          var ty = m.y - m.vy * (m.len / 10);
          var grad = ctx.createLinearGradient(m.x, m.y, tx, ty);
          var mRgb = light ? "150, 114, 58" : "220, 232, 255";
          grad.addColorStop(0, "rgba(" + mRgb + "," + (m.life * (light ? 0.45 : 0.85)).toFixed(3) + ")");
          grad.addColorStop(1, "rgba(" + mRgb + ",0)");
          ctx.strokeStyle = grad;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.moveTo(m.x, m.y);
          ctx.lineTo(tx, ty);
          ctx.stroke();
        }
        requestAnimationFrame(draw);
      }
    }

    resize();
    draw();
    window.addEventListener("resize", resize);
    document.addEventListener("uv:egg", function () { if (reduced) draw(); });
  })();

  /* ---------------------------------------------------------
     ★ 2026-12-08 左下角网络延迟监控（/api/ping 实时测速 + 站群巡检）
     --------------------------------------------------------- */
  (function initNetMonitor() {
    var mon = $("#netMon");
    var btn = $("#netBtn");
    var msEl = $("#netMs");
    var tipText = $("#netTipText");
    var pop = $("#netPop");
    var popList = $("#netPopList");
    var refreshBtn = $("#netRefresh");
    if (!mon || !btn || !msEl) return;

    var lastState = "pending";
    var lastMs = null;
    var clusterResults = {};

    var SVG_OK =
      '<svg viewBox="0 0 24 24"><path class="net-arc" d="M3.7 5.8a10.4 10.4 0 0 0 0 12.4M6.6 8.2a6.6 6.6 0 0 0 0 7.6M20.3 5.8a10.4 10.4 0 0 1 0 12.4M17.4 8.2a6.6 6.6 0 0 1 0 7.6"/>' +
      '<path class="net-solid" d="M12 7.2a3.9 3.9 0 0 0-2.38 7c.54.44.9 1.04 1.03 1.75h2.7c.13-.71.49-1.31 1.03-1.75A3.9 3.9 0 0 0 12 7.2zM10.75 17.25h2.5v.35a1.25 1.25 0 0 1-2.5 0z"/></svg>';
    var SVG_BAD =
      '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.8"/><path d="M8.8 8.8l6.4 6.4M15.2 8.8l-6.4 6.4"/></svg>';

    function classify(ms, ok) {
      if (!ok || ms == null) return "offline";
      if (ms < 850) return "smooth";
      return "blocked";
    }

    function statusCopy(state) {
      var isEn = document.documentElement.lang === "en";
      if (state === "pending") return isEn ? "Service: Checking…" : "服务状态：测速中…";
      if (state === "smooth") return isEn ? "Service: Smooth" : "服务状态：流畅";
      if (state === "blocked") return isEn ? "Service: Congested" : "服务状态：阻塞";
      return isEn ? "Service: Offline" : "服务状态：离线";
    }

    function renderMain() {
      var isEn = document.documentElement.lang === "en";
      mon.setAttribute("data-state", lastState);
      if (lastState === "pending") {
        msEl.textContent = "…";
      } else if (lastState === "offline") {
        msEl.textContent = isEn ? "Offline" : "离线";
      } else {
        msEl.textContent = Math.round(lastMs) + "ms";
      }
      if (tipText) tipText.textContent = statusCopy(lastState);
    }

    function pingSelf() {
      var t0 = performance.now();
      var url = "/api/ping?t=" + Date.now();
      return fetch(url, { cache: "no-store", method: "GET" })
        .then(function (r) {
          if (r.ok && (r.headers.get("content-type") || "").indexOf("json") >= 0) {
            return r.json().then(function () { return { ok: true, ms: performance.now() - t0 }; });
          }
          // 本地静态预览无 Worker 时回退到同源 favicon 测速
          var t1 = performance.now();
          return fetch("/favicon.ico?t=" + Date.now(), { cache: "no-store", method: "HEAD" })
            .then(function (r2) { return { ok: r2.ok, ms: performance.now() - t1 }; });
        })
        .catch(function () { return { ok: false, ms: null }; });
    }

    function pingCluster() {
      var url = "/api/ping?cluster=1&t=" + Date.now();
      return fetch(url, { cache: "no-store", method: "GET" })
        .then(function (r) {
          if (r.ok && (r.headers.get("content-type") || "").indexOf("json") >= 0) {
            return r.json();
          }
          return null;
        })
        .catch(function () { return null; });
    }

    function clusterTargets() {
      var isEn = document.documentElement.lang === "en";
      return [
        { key: "universe", label: isEn ? "universe" : "universe · 总入口" },
        { key: "blog",     label: isEn ? "Photo Blog" : "摄影博客" },
        { key: "gear",     label: isEn ? "Gear Index" : "器材筛选库" },
        { key: "2048",     label: isEn ? "2048 Game" : "2048 小游戏" },
        { key: "osu",        label: isEn ? "osu! Lab" : "osu! 音游工具" },
        { key: "qmarkdownx", label: "Qmarkdownx" }
      ];
    }

    function renderPopList() {
      if (!popList) return;
      var isEn = document.documentElement.lang === "en";
      var html = clusterTargets().map(function (item) {
        var r = clusterResults[item.key];
        var st = r ? r.state : "pending";
        var isBad = st === "blocked" || st === "offline";
        var val = !r || st === "pending"
          ? "…"
          : (st === "offline" ? (isEn ? "Offline" : "离线") : (Math.round(r.ms) + "ms"));
        return (
          '<div class="net-row" data-state="' + st + '">' +
            '<span class="net-row-name">' +
              '<span class="net-row-ico' + (isBad ? " is-bad" : "") + '" aria-hidden="true">' + (isBad ? SVG_BAD : SVG_OK) + "</span>" +
              item.label +
            "</span>" +
            '<span class="net-row-val">' + val + "</span>" +
          "</div>"
        );
      }).join("");
      popList.innerHTML = html;
    }

    function runSelfPing() {
      return pingSelf().then(function (res) {
        lastMs = res.ms;
        lastState = classify(res.ms, res.ok);
        clusterResults.universe = { state: lastState, ms: res.ms };
        renderMain();
        if (mon.classList.contains("is-open")) renderPopList();
      });
    }

    function runClusterPing() {
      var targets = clusterTargets();
      targets.forEach(function (item) {
        clusterResults[item.key] = { state: "pending", ms: null };
      });
      renderPopList();
      Promise.all([pingSelf(), pingCluster()]).then(function (pair) {
        var selfRes = pair[0];
        var clData = pair[1];
        var baseMs = selfRes.ok && selfRes.ms != null ? selfRes.ms : 0;
        lastMs = selfRes.ms;
        lastState = classify(selfRes.ms, selfRes.ok);
        clusterResults.universe = { state: lastState, ms: selfRes.ms };
        renderMain();

        var sites = clData && clData.sites ? clData.sites : {};
        targets.forEach(function (item) {
          if (item.key === "universe") return;
          var s = sites[item.key];
          if (!s) {
            clusterResults[item.key] = { state: "offline", ms: null };
          } else if (s.ok) {
            var totalMs = baseMs + (s.ms || 0);
            clusterResults[item.key] = { state: classify(totalMs, true), ms: totalMs };
          } else {
            clusterResults[item.key] = { state: "offline", ms: null };
          }
        });
        renderPopList();
      });
    }

    function setOpen(open) {
      mon.classList.toggle("is-open", open);
      btn.setAttribute("aria-expanded", String(open));
      if (pop) pop.hidden = !open;
      if (open) runClusterPing();
    }

    btn.addEventListener("click", function (ev) {
      ev.stopPropagation();
      setOpen(!mon.classList.contains("is-open"));
    });
    if (refreshBtn) {
      refreshBtn.addEventListener("click", function (ev) {
        ev.stopPropagation();
        runClusterPing();
      });
    }
    document.addEventListener("click", function (ev) {
      if (!mon.classList.contains("is-open")) return;
      if (ev.target && ev.target.closest && ev.target.closest("#netMon")) return;
      setOpen(false);
    });
    document.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape" && mon.classList.contains("is-open")) setOpen(false);
    });
    var langBtnEl2 = $("#langBtn");
    if (langBtnEl2) {
      langBtnEl2.addEventListener("click", function () {
        setTimeout(function () {
          renderMain();
          if (mon.classList.contains("is-open")) renderPopList();
        }, 0);
      });
    }

    // 页面首帧稳定后测一次，之后仅前台可见时每 30 秒刷新一次
    setTimeout(runSelfPing, 500);
    setInterval(function () {
      if (document.visibilityState === "visible") runSelfPing();
    }, 30000);
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "visible") runSelfPing();
    });
  })();

  /* 首帧内联脚本已经按 localStorage 改过 <html lang>，这里把文案补齐 */
  applyLang(document.documentElement.lang === "en" ? "en" : "zh");
  refreshClusters();

  /* ---------------------------------------------------------
     验收用接口（供 _tools/probe_engine_route.js 使用）

     ⚠️ 为什么不靠「真的断网 / 真的连上」来验两条分支：
        那样探针在 CI、在别人机器上、在海外的机器上都只能跑出
        一种结果，另一条分支等于没验过。这里把**判定逻辑**暴露
        出来，让探针能把两组真值直接喂进去，两条分支都被覆盖；
        而「本机真实探测到哪一边」再由 uvGoogleReachable() 单独报，
        两者分开，互不掩盖。
     --------------------------------------------------------- */
  window.uvEngines = ENGINES;
  window.uvEngineFor = engineFor;
  window.uvGoogleReachable = function () { return googleReachable; };
  window.uvDefaultEngine = function () { return engineFor(googleReachable); };
  window.uvResolve = resolveQuery;
})();
