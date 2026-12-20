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
     5c. 星空极简星座彩蛋（2026-12-20）
         摒弃立绘与像素挂件：仅在夜空 #uvStars 背后以极简星点与星轨连线，
         为已解锁的角色分配互不重叠的随机天区，并异步随机错峰点亮。
         零图片请求；纯 Canvas + 设置弹窗纯矢量 SVG 迷你星图。
     --------------------------------------------------------- */
  var AI_ORDER = ["gpt", "gemini", "deepseek", "claude", "glm", "qwen", "grok", "kimi"];

  var AI_CONSTELLATIONS = {
    gpt: {
      id: "gpt", name: "GPT", zh: "龙娘", color: "#cfc4ff", rgb: "207, 196, 255",
      notes: [523.25, 659.25, 783.99],
      aliases: ["gpt", "chatgpt", "openai", "龙娘", "gpt4", "gpt5"],
      stars: [[-0.237,-1.0,3],[-0.387,-0.263,1],[-0.632,0.016,2],[-0.456,0.01,2],[-0.517,0.237,1],[-0.332,0.445,1],[-0.413,0.776,1],[-0.551,0.917,1],[-0.373,0.965,1],[-0.142,0.862,1],[-0.047,1.0,1],[0.03,0.862,2],[0.039,0.988,1],[0.165,0.908,1],[0.505,0.954,1],[0.632,0.58,1],[0.468,0.289,1],[0.563,0.203,1],[0.494,-0.027,2],[0.632,0.004,2],[0.367,-0.295,1],[0.275,-0.997,3],[0.134,-0.853,2],[-0.019,-1.0,2],[-0.134,-0.847,3]]
    },
    gemini: {
      id: "gemini", name: "Gemini", zh: "双子猫娘", color: "#c098ff", rgb: "192, 152, 255",
      notes: [587.33, 739.99, 880.0],
      aliases: ["gemini", "双子", "猫娘", "双子猫娘", "google ai"],
      stars: [[-0.057,-1.0,3],[-0.13,-0.845,2],[-0.362,-0.88,2],[-0.432,-0.514,1],[-0.327,-0.306,1],[-0.584,-0.142,1],[-0.666,0.224,1],[-0.616,0.379,1],[-0.49,0.376,1],[-0.476,0.754,3],[-0.435,0.458,1],[-0.198,0.438,1],[-0.148,1.0,1],[-0.037,0.962,1],[-0.019,0.429,2],[0.116,1.0,2],[0.209,0.763,1],[0.136,0.429,2],[0.4,0.529,1],[0.391,0.754,2],[0.584,0.646,1],[0.514,0.414,1],[0.654,0.353,1],[0.654,-0.107,1],[0.35,-0.4,1],[0.397,-0.646,1],[0.256,-0.962,2],[-0.054,-0.871,3]]
    },
    deepseek: {
      id: "deepseek", name: "DeepSeek", zh: "鲸鱼女仆", color: "#5cb8ff", rgb: "92, 184, 255",
      notes: [392.0, 493.88, 587.33],
      aliases: ["deepseek", "ds", "鲸鱼", "深度求索", "白米饭", "女仆"],
      stars: [[-0.202,-1.0,3],[-0.32,-0.912,1],[-0.395,-0.505,1],[-0.491,-0.419,3],[-0.384,-0.355,2],[-0.534,-0.173,1],[-0.598,0.074,1],[-0.491,0.13,1],[-0.51,0.25,1],[-0.556,0.633,1],[-0.232,0.778,1],[-0.189,1.0,3],[-0.119,0.797,2],[0.05,1.0,2],[0.095,0.775,1],[0.395,0.622,1],[0.598,0.234,2],[0.416,0.159,2],[0.523,-0.023,1],[0.47,-0.162,1],[0.309,-0.376,2],[0.416,-0.451,2],[0.213,-0.783,1],[0.007,-0.906,1]]
    },
    claude: {
      id: "claude", name: "Claude", zh: "雏菊学者", color: "#ff9e57", rgb: "255, 158, 87",
      notes: [440.0, 554.37, 659.25],
      aliases: ["claude", "anthropic", "雏菊"],
      stars: [[-0.058,-1.0,3],[-0.293,-0.74,2],[-0.315,-0.347,1],[-0.548,0.175,2],[-0.368,0.25,2],[-0.55,0.697,1],[-0.368,0.818,1],[-0.162,0.842,1],[-0.119,1.0,3],[-0.039,0.871,2],[0.098,1.0,3],[0.141,0.853,1],[0.368,0.818,1],[0.529,0.719,1],[0.529,0.566,1],[0.344,0.25,2],[0.561,0.106,1],[0.518,-0.098,1],[0.411,-0.205,1],[0.304,-0.473,1],[0.261,-0.858,2],[0.1,-0.989,2]]
    },
    glm: {
      id: "glm", name: "GLM", zh: "黑狐", color: "#b8d8cc", rgb: "184, 216, 204",
      notes: [493.88, 587.33, 739.99],
      aliases: ["glm", "zhipu", "智谱", "清言", "黑狐"],
      stars: [[-0.1,-1.0,2],[-0.486,-0.811,3],[-0.341,-0.699,2],[-0.311,-0.439,1],[-0.453,-0.155,1],[-0.551,0.144,1],[-0.431,0.261,2],[-0.584,0.535,1],[-0.595,0.669,1],[-0.45,0.792,1],[-0.187,0.828,1],[-0.146,1.0,3],[-0.062,0.836,2],[0.059,1.0,2],[0.111,0.825,1],[0.373,0.781,1],[0.584,0.636,1],[0.584,0.305,1],[0.409,0.196,2],[0.475,0.031,1],[0.256,-0.483,1],[0.234,-0.718,2],[0.387,-0.844,3]]
    },
    qwen: {
      id: "qwen", name: "Qwen", zh: "青花通义", color: "#79a8ff", rgb: "121, 168, 255",
      notes: [523.25, 587.33, 783.99],
      aliases: ["qwen", "千问", "通义", "通义千问"],
      stars: [[0.018,-1.0,2],[-0.223,-0.924,2],[-0.302,-0.781,1],[-0.242,-0.475,1],[-0.405,-0.242,1],[-0.627,-0.24,3],[-0.448,-0.164,2],[-0.551,-0.001,1],[-0.453,0.085,1],[-0.605,0.399,1],[-0.562,0.705,2],[-0.445,0.424,3],[-0.486,0.727,1],[-0.104,0.851,1],[-0.061,1.0,1],[0.442,0.737,1],[0.461,0.451,2],[0.537,0.751,2],[0.627,0.478,1],[0.475,0.104,1],[0.562,-0.001,1],[0.451,-0.153,2],[0.616,-0.24,3],[0.421,-0.253,1],[0.226,-0.813,1]]
    },
    grok: {
      id: "grok", name: "Grok", zh: "暗黑叛逆", color: "#ff6e7f", rgb: "255, 110, 127",
      notes: [329.63, 415.3, 493.88],
      aliases: ["grok", "xai", "马斯克"],
      stars: [[-0.097,-1.0,2],[-0.171,-0.788,1],[-0.573,-0.425,3],[-0.416,-0.432,2],[-0.65,-0.014,1],[-0.539,0.22,1],[-0.662,0.26,2],[-0.533,0.386,1],[-0.364,0.201,3],[-0.588,0.653,1],[-0.425,0.803,1],[-0.143,0.803,1],[-0.106,1.0,1],[0.054,0.791,1],[0.118,1.0,2],[0.161,0.779,1],[0.386,0.806,1],[0.404,0.926,2],[0.588,0.641,1],[0.373,0.284,3],[0.521,0.398,1],[0.637,0.284,1],[0.521,0.207,1],[0.662,0.023,1],[0.429,-0.444,2],[0.613,-0.518,2],[0.462,-0.68,1],[0.278,-0.853,1]]
    },
    kimi: {
      id: "kimi", name: "Kimi", zh: "月光棱镜", color: "#9cb0ff", rgb: "156, 176, 255",
      notes: [659.25, 783.99, 987.77],
      aliases: ["kimi", "moonshot", "月之暗面", "月光"],
      stars: [[-0.081,-1.0,2],[-0.334,-0.799,2],[-0.367,-0.381,1],[-0.576,-0.128,1],[-0.653,0.128,1],[-0.587,0.469,3],[-0.527,0.362,3],[-0.554,0.7,1],[-0.389,0.802,1],[-0.177,0.772,2],[-0.133,1.0,3],[-0.073,0.777,2],[0.067,1.0,2],[0.133,0.761,2],[0.323,0.813,1],[0.543,0.656,1],[0.477,0.516,1],[0.576,0.309,1],[0.653,0.103,1],[0.587,-0.161,1],[0.367,-0.436,1],[0.378,-0.799,2],[0.153,-0.934,1]]
    }
  };

  var aiDexRendered = false;
  var aiSkySlots = []; /* [{ id, x, y, r, rot, state, t, dur, ph, forced }] */
  var aiSkyPtr = { x: -9999, y: -9999, nx: 0, ny: 0 };
  var aiSkyDims = { w: window.innerWidth || 1280, h: window.innerHeight || 800 };
  var aiSkyRedrawHook = null;

  window.addEventListener("pointermove", function (ev) {
    aiSkyPtr.x = ev.clientX;
    aiSkyPtr.y = ev.clientY;
    var w = window.innerWidth || 1280;
    var h = window.innerHeight || 800;
    aiSkyPtr.nx = (ev.clientX / w - 0.5) * 2;
    aiSkyPtr.ny = (ev.clientY / h - 0.5) * 2;
  }, { passive: true });

  function loadAiList(key) {
    try {
      var raw = localStorage.getItem(key);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      var out = [];
      for (var i = 0; i < arr.length; i++) {
        if (Object.prototype.hasOwnProperty.call(AI_CONSTELLATIONS, arr[i]) && out.indexOf(arr[i]) < 0) {
          out.push(arr[i]);
        }
      }
      return out;
    } catch (e) { return []; }
  }

  function saveAiList(key, arr) {
    try { localStorage.setItem(key, JSON.stringify(arr)); } catch (e) {}
  }

  function loadAiDex() { return loadAiList("uvAiDex"); }
  function loadAiSky() { return loadAiList("uvAiSky"); }

  /* 清理历史遗留的像素伴游键（如有） */
  try { localStorage.removeItem("uvAiPet"); } catch (e) {}

  function playStarChime(id) {
    var ac = getAeroAudioCtx();
    if (!ac) return;
    var notes = (AI_CONSTELLATIONS[id] && AI_CONSTELLATIONS[id].notes) || [523.25, 659.25, 783.99];
    try {
      var now = ac.currentTime;
      for (var i = 0; i < notes.length; i++) {
        var o = ac.createOscillator();
        var g = ac.createGain();
        o.type = "sine";
        var t0 = now + i * 0.095;
        o.frequency.setValueAtTime(notes[i], t0);
        g.gain.setValueAtTime(0.0008, t0);
        g.gain.linearRampToValueAtTime(0.036, t0 + 0.024);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + 0.85);
        o.connect(g);
        g.connect(ac.destination);
        o.start(t0);
        o.stop(t0 + 0.88);
      }
    } catch (e) {}
  }

  function constellationRadius(W, H) {
    var base = Math.min(W, H);
    if (W <= 640) return Math.round(Math.max(42, Math.min(54, base * 0.125)));
    return Math.round(Math.max(64, Math.min(82, base * 0.090)));
  }

  /* 读取屏幕上四团星云的实际渲染区域，让星座优先落在开阔暗夜空，不压星云亮核 */
  function getNebulaZones() {
    var zones = [];
    var cores = document.querySelectorAll(".cluster-core");
    for (var i = 0; i < cores.length; i++) {
      var core = cores[i];
      var vid = core.querySelector(".neb-vid");
      var rect = (vid || core).getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) rect = core.getBoundingClientRect();
      if (rect.width < 20 || rect.height < 20) continue;
      zones.push({
        cx: rect.left + rect.width * 0.5,
        cy: rect.top + rect.height * 0.5,
        rad: Math.max(rect.width, rect.height) * 0.5
      });
    }
    return zones;
  }

  function isBlockedZone(x, y, r, W, H, nebZones, nebMode) {
    var padX = r * 0.78 + 18;
    var padY = r + 18;
    if (x < padX || x > W - padX || y < Math.max(padY, 76 + r * 0.72) || y > H - padY) return true;
    /* 避开顶部搜索框 */
    if (Math.abs(x - W * 0.5) < Math.min(285, W * 0.44) + r * 0.65 && y < 174 + r * 0.75) return true;
    /* 避开底部中央「点击任意星团展开卫星 / 流星联络」文字区 */
    if (Math.abs(x - W * 0.5) < 155 + r * 0.6 && y > H - 138 - r * 0.78) return true;
    /* 避开左下角网络/访客徽标与右下角 Aero 胶囊 */
    if (x < 210 + r * 0.65 && y > H - 122 - r * 0.72) return true;
    if (x > W - 205 - r * 0.65 && y > H - 82 - r * 0.72) return true;
    /* 避开四团星云（nebMode: 2 严格避开完整云雾；1 避开明亮核心；0 不限） */
    if (nebMode > 0 && nebZones && nebZones.length) {
      var isMob = W <= 640;
      var nebScale = nebMode === 2 ? (isMob ? 0.80 : 0.90) : (isMob ? 0.58 : 0.68);
      var selfPad = nebMode === 2 ? (isMob ? 0.72 : 0.86) : 0.55;
      for (var i = 0; i < nebZones.length; i++) {
        var nz = nebZones[i];
        var minD = nz.rad * nebScale + r * selfPad;
        var dx = x - nz.cx;
        var dy = y - nz.cy;
        if (dx * dx + dy * dy < minD * minD) return true;
      }
    }
    return false;
  }

  function pickNonOverlappingSpot(existing, r, W, H, nebZones) {
    var zones = nebZones || getNebulaZones();
    /* 三阶段随机采样：严格避星云 -> 避星云亮核 -> 全天安全区，始终严格保证任意两人不重叠 */
    var passes = [
      { nebMode: 2, tries: 260, gap: r * 2.15 + 22 },
      { nebMode: 1, tries: 220, gap: r * 2.04 + 16 },
      { nebMode: 0, tries: 200, gap: r * 1.98 + 12 }
    ];
    for (var p = 0; p < passes.length; p++) {
      var ps = passes[p];
      for (var t = 0; t < ps.tries; t++) {
        var rx = r + 20 + Math.random() * Math.max(20, W - 2 * (r + 20));
        var ry = 80 + r * 0.74 + Math.random() * Math.max(20, H - (80 + r * 1.78));
        if (isBlockedZone(rx, ry, r, W, H, zones, ps.nebMode)) continue;
        var clash = false;
        for (var j = 0; j < existing.length; j++) {
          var dx = rx - existing[j].x;
          var dy = ry - existing[j].y;
          if (dx * dx + dy * dy < ps.gap * ps.gap) { clash = true; break; }
        }
        if (!clash) return { x: Math.round(rx), y: Math.round(ry) };
      }
    }
    /* 极窄屏兜底：在安全区内挑离现有星座最远的空位 */
    var bestPt = { x: Math.round(W * 0.5), y: Math.round(H * 0.55) };
    var bestMinD = -1;
    for (var k = 0; k < 64; k++) {
      var fx = r + 18 + Math.random() * Math.max(10, W - 2 * (r + 18));
      var fy = 84 + r * 0.7 + Math.random() * Math.max(10, H - (96 + r * 1.6));
      var md = 1e9;
      for (var m = 0; m < existing.length; m++) {
        var d2 = Math.hypot(fx - existing[m].x, fy - existing[m].y);
        if (d2 < md) md = d2;
      }
      if (md > bestMinD) { bestMinD = md; bestPt = { x: Math.round(fx), y: Math.round(fy) }; }
    }
    return bestPt;
  }

  function findSkySlot(id) {
    for (var i = 0; i < aiSkySlots.length; i++) {
      if (aiSkySlots[i].id === id) return aiSkySlots[i];
    }
    return null;
  }

  function ensureSkySlot(id, igniteNow, initialOffset) {
    var existing = findSkySlot(id);
    if (existing) {
      if (igniteNow) {
        existing.state = "igniting";
        existing.t = 0;
        existing.dur = 2.05;
        existing.forced = true;
      }
      return existing;
    }
    var W = aiSkyDims.w || window.innerWidth || 1280;
    var H = aiSkyDims.h || window.innerHeight || 800;
    var r = constellationRadius(W, H);
    var pt = pickNonOverlappingSpot(aiSkySlots, r, W, H);
    var slot = {
      id: id,
      x: pt.x,
      y: pt.y,
      r: r,
      rot: (Math.random() - 0.5) * 0.14, /* 轻微自然天文倾角 ±4° */
      state: igniteNow ? "igniting" : "dormant",
      t: 0,
      dur: igniteNow ? 2.05 : (initialOffset != null ? initialOffset : (3.5 + Math.random() * 14)),
      ph: Math.random() * Math.PI * 2,
      forced: !!igniteNow
    };
    aiSkySlots.push(slot);
    return slot;
  }

  function layoutAiConstellations(W, H) {
    aiSkyDims.w = W;
    aiSkyDims.h = H;
    if (!aiSkySlots.length) return;
    var r = constellationRadius(W, H);
    var zones = getNebulaZones();
    var placed = [];
    for (var i = 0; i < aiSkySlots.length; i++) {
      var s = aiSkySlots[i];
      s.r = r;
      /* 若原坐标仍在安全暗空且不压星云、不与已放好的重叠，则保留原位；否则重新随机分配不重叠天区 */
      var ok = !isBlockedZone(s.x, s.y, r, W, H, zones, 2);
      if (ok) {
        var minGap = r * 2.0 + 16;
        for (var j = 0; j < placed.length; j++) {
          if (Math.hypot(s.x - placed[j].x, s.y - placed[j].y) < minGap) { ok = false; break; }
        }
      }
      if (!ok) {
        var pt = pickNonOverlappingSpot(placed, r, W, H, zones);
        s.x = pt.x;
        s.y = pt.y;
      }
      placed.push(s);
    }
  }

  /* 异步独立步进与绘制：各角色按各自随机周期错峰点亮、呼吸、归星，绝不同步闪烁 */
  function stepAndDrawAiConstellations(ctx, W, H, dt, light, aero, reduced) {
    if (!aiSkySlots.length) return;
    var litCount = 0;
    for (var c = 0; c < aiSkySlots.length; c++) {
      var st0 = aiSkySlots[c].state;
      if (st0 === "igniting" || st0 === "glowing") litCount++;
    }
    var maxLit = aiSkySlots.length >= 6 ? 3 : 2;

    for (var i = 0; i < aiSkySlots.length; i++) {
      var s = aiSkySlots[i];
      var cfg = AI_CONSTELLATIONS[s.id];
      if (!cfg) continue;
      s.ph += dt * 1.7;

      if (!reduced) {
        s.t += dt;
        if (s.state === "dormant") {
          if (s.t >= s.dur) {
            if (litCount < maxLit) {
              s.state = "igniting";
              s.t = 0;
              s.dur = 2.0 + Math.random() * 0.8;
              s.forced = false;
              litCount++;
            } else {
              /* 已有星座在夜空发光时错峰延后，避免扎堆同步点亮 */
              s.t = 0;
              s.dur = 2.4 + Math.random() * 4.8;
            }
          }
        } else if (s.state === "igniting") {
          if (s.t >= s.dur) {
            s.state = "glowing";
            s.t = 0;
            s.dur = 6.2 + Math.random() * 5.2;
          }
        } else if (s.state === "glowing") {
          if (s.t >= s.dur) {
            s.state = "fading";
            s.t = 0;
            s.dur = 2.4 + Math.random() * 0.9;
          }
        } else if (s.state === "fading") {
          if (s.t >= s.dur) {
            s.state = "dormant";
            s.t = 0;
            /* 休眠随机 8~22 秒后再择机点亮；人越多拉长单人间隔让夜空保持克制 */
            s.dur = (aiSkySlots.length <= 2 ? 7.0 : 10.5) + Math.random() * (aiSkySlots.length <= 2 ? 9.0 : 15.0);
            s.forced = false;
          }
        }
      }

      /* 计算鼠标微视差与靠近增亮 */
      var cx = s.x - aiSkyPtr.nx * 4.5;
      var cy = s.y - aiSkyPtr.ny * 3.5;
      var distPtr = Math.hypot(aiSkyPtr.x - cx, aiSkyPtr.y - cy);
      var nearBoost = distPtr < s.r * 1.45 ? (1 - distPtr / (s.r * 1.45)) : 0;

      var stars = cfg.stars;
      var N = stars.length;
      var cosR = Math.cos(s.rot);
      var sinR = Math.sin(s.rot);

      /* 若处于休眠期，只留 3 颗极淡主星像普通背景星轻轻呼吸（鼠标靠近略显轮廓） */
      if (s.state === "dormant" && !reduced) {
        var dormAlpha = 0.14 + nearBoost * 0.24;
        for (var di = 0; di < N; di++) {
          if (stars[di][2] < 3) continue;
          var dpx = cx + (stars[di][0] * cosR - stars[di][1] * sinR) * s.r;
          var dpy = cy + (stars[di][0] * sinR + stars[di][1] * cosR) * s.r;
          var tw = 0.65 + 0.35 * Math.sin(s.ph + di * 1.3);
          ctx.fillStyle = light
            ? "rgba(115, 92, 62, " + (dormAlpha * tw * 0.6).toFixed(3) + ")"
            : (aero ? "rgba(255, 255, 255, " + (dormAlpha * tw).toFixed(3) + ")" : "rgba(" + cfg.rgb + ", " + (dormAlpha * tw).toFixed(3) + ")");
          ctx.beginPath();
          ctx.arc(dpx, dpy, 1.35, 0, Math.PI * 2);
          ctx.fill();
        }
        continue;
      }

      var p = reduced ? 1 : Math.min(1, s.t / Math.max(0.01, s.dur));
      var lineMaster = 1;
      var starMaster = 1;
      if (!reduced) {
        if (s.state === "igniting") {
          lineMaster = 1;
          starMaster = 1;
        } else if (s.state === "glowing") {
          var breathe = 0.88 + 0.12 * Math.sin(s.ph * 1.15);
          lineMaster = breathe;
          starMaster = breathe;
        } else if (s.state === "fading") {
          /* 细线先化开，星点随后轻隐归于夜空 */
          lineMaster = Math.pow(Math.max(0, 1 - p * 1.25), 1.6);
          starMaster = Math.pow(Math.max(0, 1 - p), 1.35);
        }
      }

      /* 投影各星屏幕坐标 */
      var pts = new Array(N);
      var maxY = -1e9;
      for (var k = 0; k < N; k++) {
        var sx = stars[k][0], sy = stars[k][1];
        var px = cx + (sx * cosR - sy * sinR) * s.r;
        var py = cy + (sx * sinR + sy * cosR) * s.r;
        pts[k] = { x: px, y: py, mag: stars[k][2] };
        if (py > maxY) maxY = py;
      }

      var lineRgb = light ? "115, 92, 62" : (aero ? "255, 255, 255" : cfg.rgb);
      var baseLineA = (light ? 0.24 : (aero ? 0.36 : 0.30)) + nearBoost * 0.16;

      /* 1. 极细星轨连线（点亮期逐段牵连） */
      ctx.lineWidth = light ? 0.85 : 0.78;
      ctx.lineCap = "round";
      var edgeTotal = N;
      for (var e = 0; e < edgeTotal; e++) {
        var ep = 1;
        if (!reduced && s.state === "igniting") {
          var edgeHead = p * (edgeTotal + 1.2) - 0.6;
          ep = Math.max(0, Math.min(1, edgeHead - e));
          if (ep <= 0) continue;
        }
        var a0 = pts[e];
        var a1 = pts[(e + 1) % N];
        var ea = baseLineA * lineMaster * (ep < 1 ? (0.45 + 0.55 * ep) : 1);
        if (ea <= 0.008) continue;
        ctx.strokeStyle = "rgba(" + lineRgb + ", " + ea.toFixed(3) + ")";
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(a0.x + (a1.x - a0.x) * ep, a0.y + (a1.y - a0.y) * ep);
        ctx.stroke();
      }

      /* 2. 极简星点（点亮期逐星依次绽放，一等星带细微十字星芒） */
      for (var j = 0; j < N; j++) {
        var sp = 1;
        var bloom = 0;
        if (!reduced && s.state === "igniting") {
          var starHead = p * (N + 1.5);
          sp = Math.max(0, Math.min(1, (starHead - j) * 0.95));
          if (sp <= 0) continue;
          if (sp < 0.95) bloom = Math.sin(sp * Math.PI);
        }
        var pt = pts[j];
        var twk = 0.78 + 0.22 * Math.sin(s.ph * 1.4 + j * 1.73);
        var sa = starMaster * sp * twk;
        if (sa <= 0.01) continue;

        /* 外层柔光晕 */
        var glowR = (pt.mag === 3 ? 11.5 : (pt.mag === 2 ? 7.0 : 4.2)) + bloom * 5.0 + nearBoost * 3.0;
        var gg = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, glowR);
        var ga = (pt.mag === 3 ? 0.52 : (pt.mag === 2 ? 0.34 : 0.20)) * sa + bloom * 0.26;
        gg.addColorStop(0, "rgba(" + lineRgb + ", " + Math.min(0.95, ga).toFixed(3) + ")");
        gg.addColorStop(1, "rgba(" + lineRgb + ", 0)");
        ctx.fillStyle = gg;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, glowR, 0, Math.PI * 2);
        ctx.fill();

        /* 中心高光星核 */
        var coreR = (pt.mag === 3 ? 1.85 : (pt.mag === 2 ? 1.3 : 0.9)) + bloom * 0.65;
        ctx.fillStyle = light
          ? "rgba(92, 70, 42, " + Math.min(0.92, sa * 0.85).toFixed(3) + ")"
          : "rgba(255, 255, 255, " + Math.min(1, (pt.mag === 1 ? 0.72 : 0.96) * sa).toFixed(3) + ")";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, coreR, 0, Math.PI * 2);
        ctx.fill();

        /* 一等特征星（耳尖/龙角/尾尖等）加极细十字星芒 */
        if (pt.mag === 3 && sa > 0.25) {
          var arm = (6.8 + bloom * 4.5 + nearBoost * 2.5) * sa;
          ctx.strokeStyle = "rgba(" + lineRgb + ", " + (0.62 * sa).toFixed(3) + ")";
          ctx.lineWidth = 0.85;
          ctx.beginPath();
          ctx.moveTo(pt.x - arm, pt.y);
          ctx.lineTo(pt.x + arm, pt.y);
          ctx.moveTo(pt.x, pt.y - arm);
          ctx.lineTo(pt.x, pt.y + arm);
          ctx.stroke();
        }
      }

      /* 3. 极克制的星图铭文（成型后淡淡浮现于星轨下方） */
      var lblA = 0;
      if (reduced) lblA = 0.42;
      else if (s.state === "igniting") lblA = Math.max(0, (p - 0.62) / 0.38) * 0.42;
      else if (s.state === "glowing") lblA = (0.40 + nearBoost * 0.32) * lineMaster;
      else if (s.state === "fading") lblA = 0.40 * lineMaster;
      if (lblA > 0.02) {
        ctx.save();
        ctx.font = "500 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillStyle = "rgba(" + lineRgb + ", " + Math.min(0.85, lblA).toFixed(3) + ")";
        ctx.fillText(cfg.name.toUpperCase(), cx, maxY + 10);
        ctx.restore();
      }
    }
  }

  /* ── 设置弹窗内 8/8 纯矢量星图图鉴（零图片请求） ── */
  function buildConstellationSvg(id) {
    var cfg = AI_CONSTELLATIONS[id];
    var stars = cfg.stars;
    var ptsStr = stars.map(function (pt) { return pt[0] + "," + pt[1]; }).join(" ");
    var dots = stars.map(function (pt) {
      var rad = pt[2] === 3 ? 0.09 : (pt[2] === 2 ? 0.062 : 0.044);
      return '<circle class="cs-dot' + (pt[2] === 3 ? ' is-mag3' : '') + '" cx="' + pt[0] + '" cy="' + pt[1] + '" r="' + rad + '"/>';
    }).join("");
    return '<svg class="ai-const-svg" viewBox="-1.18 -1.18 2.36 2.36" aria-hidden="true">' +
      '<polygon class="cs-line" points="' + ptsStr + '"/>' +
      dots +
    '</svg>';
  }

  function renderAiDex() {
    var grid = $("#aiDexGrid");
    var cnt = $("#aiDexCount");
    var actions = $("#aiDexActions");
    var allBtn = $("#aiAllSkyBtn");
    var clearBtn = $("#aiClearSkyBtn");
    if (!grid) return;

    var dex = loadAiDex();
    var sky = loadAiSky();
    var isEn = document.documentElement.lang === "en";
    if (cnt) {
      cnt.textContent = dex.length + " / 8";
      cnt.classList.toggle("is-complete", dex.length >= AI_ORDER.length);
    }

    if (!aiDexRendered) {
      aiDexRendered = true;
      grid.innerHTML = AI_ORDER.map(function (id) {
        var g = AI_CONSTELLATIONS[id];
        return (
          '<button type="button" class="ai-dex-slot" role="listitem" data-ai-id="' + id + '"' +
          ' style="--ai-c:' + g.color + ';--ai-rgb:' + g.rgb + '" disabled>' +
            '<span class="ai-dex-dot" aria-hidden="true"></span>' +
            buildConstellationSvg(id) +
            '<span class="ai-dex-name">???</span>' +
          "</button>"
        );
      }).join("");
      grid.addEventListener("click", function (ev) {
        var btn = ev.target && ev.target.closest ? ev.target.closest(".ai-dex-slot.is-unlocked") : null;
        if (!btn) return;
        var tid = btn.getAttribute("data-ai-id");
        if (tid && AI_CONSTELLATIONS[tid]) summonConstellation(tid);
      });
    }

    var slots = grid.querySelectorAll(".ai-dex-slot");
    for (var i = 0; i < slots.length; i++) {
      var slot = slots[i];
      var sid = slot.getAttribute("data-ai-id");
      var g = AI_CONSTELLATIONS[sid];
      var unlocked = dex.indexOf(sid) >= 0;
      var inSky = sky.indexOf(sid) >= 0;
      slot.classList.toggle("is-unlocked", unlocked);
      slot.classList.toggle("is-in-sky", inSky);
      slot.disabled = !unlocked;
      var nm = slot.querySelector(".ai-dex-name");
      if (nm) nm.textContent = unlocked ? g.name : "???";
      slot.title = unlocked
        ? (isEn ? ("Illuminate " + g.name + " in the sky") : ("在夜空点亮 " + g.name + " · " + g.zh))
        : (isEn ? "Undiscovered — enter her name above" : "未收集 — 在上方输入她的名字解锁");
    }

    var hasMore = dex.length >= 2 && sky.length < dex.length;
    var hasSky = sky.length > 0;
    if (allBtn) allBtn.hidden = !hasMore;
    if (clearBtn) clearBtn.hidden = !hasSky;
    if (actions) actions.hidden = !(hasMore || hasSky);
  }

  function summonConstellation(id) {
    if (!AI_CONSTELLATIONS[id]) return "miss";
    var dex = loadAiDex();
    if (dex.indexOf(id) < 0) { dex.push(id); saveAiList("uvAiDex", dex); }
    var sky = loadAiSky();
    if (sky.indexOf(id) < 0) { sky.push(id); saveAiList("uvAiSky", sky); }
    closeSettingsModal();
    ensureSkySlot(id, true, 0);
    playStarChime(id);
    if (aiSkyRedrawHook) aiSkyRedrawHook();
    if (aiDexRendered) renderAiDex();
    return "ai";
  }

  function scatterSkyConstellations(unlockAll) {
    var ids = unlockAll ? AI_ORDER.slice() : loadAiDex();
    if (!ids.length) return "miss";
    if (unlockAll) saveAiList("uvAiDex", ids);
    saveAiList("uvAiSky", ids);
    closeSettingsModal();
    /* 随机打乱错峰点亮：立刻点亮其中 1 位，其余错开在不同随机延迟后各自点缀夜空 */
    var shuffled = ids.slice().sort(function () { return Math.random() - 0.5; });
    for (var i = 0; i < shuffled.length; i++) {
      ensureSkySlot(shuffled[i], i === 0, 4.0 + i * 3.8 + Math.random() * 2.5);
    }
    playStarChime(shuffled[0]);
    if (aiSkyRedrawHook) aiSkyRedrawHook();
    if (aiDexRendered) renderAiDex();
    return "ai_sky";
  }

  function clearAiSky() {
    if (!aiSkySlots.length && !loadAiSky().length) return "again";
    aiSkySlots = [];
    try { localStorage.removeItem("uvAiSky"); } catch (e) {}
    if (aiSkyRedrawHook) aiSkyRedrawHook();
    if (aiDexRendered) renderAiDex();
    return "ai_bye";
  }

  var aiAllSkyBtn = $("#aiAllSkyBtn");
  if (aiAllSkyBtn) aiAllSkyBtn.addEventListener("click", function () { scatterSkyConstellations(false); });
  var aiClearSkyBtn = $("#aiClearSkyBtn");
  if (aiClearSkyBtn) {
    aiClearSkyBtn.addEventListener("click", function () {
      clearAiSky();
      setMsg("ai_bye");
    });
  }
  document.addEventListener("uv:lang", function () {
    if (aiDexRendered) renderAiDex();
  });

  /* 刷新后若用户已激活夜空星座，按随机错峰间隔悄然排入夜空（默认未解锁访客零开销） */
  (function restoreSavedSky() {
    var saved = loadAiSky();
    if (!saved.length) return;
    var shuffled = saved.slice().sort(function () { return Math.random() - 0.5; });
    for (var i = 0; i < shuffled.length; i++) {
      ensureSkySlot(shuffled[i], false, 2.2 + i * 5.2 + Math.random() * 4.0);
    }
  })();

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
    "sky": function () { return scatterSkyConstellations(true); },
    "stars": function () { return scatterSkyConstellations(true); },
    "all": function () { return scatterSkyConstellations(true); },
    "party": function () { return scatterSkyConstellations(true); },
    "星海": function () { return scatterSkyConstellations(true); },
    "全员": function () { return scatterSkyConstellations(true); },
    "bye": clearAiSky,
    "clear": clearAiSky,
    "dismiss": clearAiSky,
    "熄灭": clearAiSky,
    "收起": clearAiSky
  };
  for (var aiIdx = 0; aiIdx < AI_ORDER.length; aiIdx++) {
    (function (charId) {
      var aliases = AI_CONSTELLATIONS[charId].aliases;
      for (var al = 0; al < aliases.length; al++) {
        EASTER_EGGS[aliases[al]] = function () { return summonConstellation(charId); };
      }
    })(AI_ORDER[aiIdx]);
  }

  /* 反馈文案：两种语言各一份，跟着 data-zh/data-en 的当前语言走。 */
  var MSG = {
    ok:       { zh: "彩蛋已触发 —— 欢迎回到 2007。",       en: "Unlocked — welcome back to 2007." },
    switched: { zh: "已经在 Frutiger Aero 中，已为你切换场景。", en: "Already in Frutiger Aero — switched backdrop." },
    exit:     { zh: "气泡已戳破 —— 退潮返回深空。",       en: "Bubble popped — returning to deep space." },
    ai:       { zh: "星轨已点亮 —— 抬头看夜空。",          en: "Constellation lit — look up at the night sky." },
    ai_sky:   { zh: "八座星座已散布夜空，将不时错峰浮现。", en: "All 8 constellations scattered across the sky." },
    ai_bye:   { zh: "夜空星轨已收起。",                   en: "Sky constellations cleared." },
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
      layoutAiConstellations(W, H);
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
    var lastTs = 0;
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

    function draw(now) {
      var ts = typeof now === "number" ? now : performance.now();
      var dt = lastTs ? Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000)) : 0.016;
      lastTs = ts;
      ctx.clearRect(0, 0, W, H);
      if (isAeroActive()) {
        drawAeroBubbles();
        stepAndDrawAiConstellations(ctx, W, H, dt, false, true, reduced);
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

      stepAndDrawAiConstellations(ctx, W, H, dt, light, false, reduced);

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
    aiSkyRedrawHook = function () { if (reduced) draw(); };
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
  window.uvConstellations = function () { return aiSkySlots.map(function (s) { return { id: s.id, x: s.x, y: s.y, r: s.r, state: s.state, t: +s.t.toFixed(2), dur: +s.dur.toFixed(2) }; }); };
})();
