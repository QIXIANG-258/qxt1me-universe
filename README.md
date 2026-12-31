# universe_proj

憩想的个人站群总入口（**universe**）—— blog 摄影博客只是其中一个子站。

本目录是 **startpage 模板的「换皮」**：结构、类名、交互沿用上游，
只替换配色 / 排版 / 质感，让每个子站看起来是同一个人的东西。

| | |
|---|---|
| 线上 | <https://universe.qxtime.dev/>（2026-12-03 由 `universe.qxt1me.dpdns.org` 迁入） |
| 仓库 | <https://github.com/QIXIANG-258/qxt1me-universe> |

> 🆕 **2026-12-31 现状**：
> - **五重 NASA / JWST 真星云导航**（非对称五角星图，共 33 颗去重星标，全站采用 M3 Expressive 空间节律与双轨 `linear()` 弹簧）：
>   1. **站点（7 颗星）**：`blog` / `gear` / `2048` / `osu` / `Qmarkdownx` / `CleanPlate` / `Bebop 丝网工坊`（蟹状星云）；
>   2. **外站（7 颗星）**：WorldVectorLogo / xicons / Pexels / SearchGal / Anitabi / KHInsider / acg.rip（环状星云）；
>   3. **Git 项目（5 颗星）**：`cleanplate` / `color-your-day` / `Qmarkdownx` / `dsh-theme-flandre` / `cowboy_bebop_style`（玫瑰红星云）；
>   4. **云计算笔记本（5 颗星）**：osu! AI 制谱 / AI 绘画工作流 / Qmarkdownx FIM 微调 / 模型量化 / CleanPlate 去杂物（**Google Flow · 哈勃猫眼星云 NGC 6543** 透明循环 `cloud.webm`）；
>   5. **Vibe Coding 灵感（9 颗星）**：Landing.love / Land-book / Awwwards / One Page Love / Lapa Ninja / 21st.dev / Siteinspire / Material Design 3 / Apple HIG · Layout（**Google Flow · JWST MIRI 幻影星系 M74** 紫罗兰旋涡透明循环 `vibe.webm`）。
> - **Hub-and-Spoke 唯一星港拓扑**：站群全部 7 个子域名收敛为仅返回 `universe.qxtime.dev`，不再互相横向交叉引流；
> - **服务端 Worker**：`/api/visits`（汇总全站 8 域每日去重访客，含 `cleanplate` / `bebop`）与 `/api/ping` 边缘延迟探测；
> - **媒体与缓存**：`cloud` / `vibe` 星云视频（448×448 VP9 `yuva420p` 透明通道 + MP4 兜底）及首帧 WebP 均带 SHA-1 内容指纹 `?v=` 绕过 30 天缓存；`og-cover.png` 已重绘为五重星云 7 子站 `universe.qxtime.dev` 分享卡。日常发布走 `deploy.py prep universe`。

---

## 基座与许可

| | |
|---|---|
| 上游 | [rjshkhr/startpage](https://github.com/rjshkhr/startpage) |
| 上游许可 | **GPL-3.0** |
| 本项目许可 | **GPL-3.0**（派生作品，义务同源） |
| 改动范围 | 设计令牌、字体层级、图标实现、内容文案、少量结构与交互 |

许可证全文见 [LICENSE](LICENSE)，派生关系与第三方字体说明见 [NOTICE](NOTICE)。

> **为什么必须是 GPL-3.0：** 上游是 GPL-3.0，而 GPL 是传染性（copyleft）许可 ——
> 派生作品再分发时须以同一许可发布，并提供完整源码。
> 本站已公开可访问，这构成分发行为；本仓库公开即履行了源码提供义务。
>
> **如果你要拿这份代码做自己的站**，同样需要以 GPL-3.0 开源。
> 若不想受此约束，只有两条路：照自己的设计重写一个单页入口（结构简单，约 200 行），
> 或换用宽松许可的基座（如 `xvvvyz/tilde` 是 Unlicense 公有领域式）。

---

## 目录

```
src/
  index.html        页面（内联线性 SVG 图标，无外部 CDN）
  privacy.html      隐私说明（与站群其余四站同一套事实，由 项目要点/04-站群工具/make_privacy.py 生成）
  404.html          404（也有一小段主题防闪内联脚本 —— CSP 的 hash 必须跟着它更新）
  css/fonts.css     字体声明 —— 从 blog 机械抽取，勿手改
  css/style.css     设计令牌 + 排版 + 质感
  js/app.js         时钟 / 搜索 / 中英切换 / 明暗切换 / **访客记录**
  fonts/            与 blog 同一批 woff2（QX Serif 4 片 + Great Vibes）
worker/
  index.js          **唯一的服务端代码**：/api/visits 访客计数（用 KV UV_VISITS）
_tools/
  extract_fonts.py      从 blog 的 style.css 抽字体声明过来
  run_probes.py         分层单入口（static / api / online）
  README-probes.md      探针套件说明与实测基线
  probe_universe.js     浏览器验收探针（本地 138 项 / 线上 139）
  probe_visits.js       访客记录专项（25 项：固定 / 不挡内容 / 零彩度）
  probe_engine_route.js 搜索引擎线路专项（22 项：判定真值表 / 前缀优先 / 提示条）
  _inject_google_reachable.js 故障注入：伪造 google 可达，验另一条分支
  _verify_hint_lang.js  提示条中英切换一致性
  _serve_with_headers.js 会读 _headers 的静态服务（本地就验安全头/缓存头）
_shots/                 探针产出的截图与日志
```

---

## 配色映射（这是「不反差」的关键）

上游用 **RGB 三元组**而非十六进制，因为 hover 要写 `rgba(var(--x-rgb), .05)`。
所以本页也保留三元组 —— 改成十六进制会让那些 `rgba()` 全部失效。

| 上游变量 | 上游取值 | 本页取值 | 来源（blog 的令牌） |
|---|---|---|---|
| `--bg-alt-rgb`（页底） | `29,35,38` 冷灰 | `15,15,15` | `--bg` `#0f0f0f` |
| `--bg-rgb`（卡片） | `36,43,45` 冷灰 | `24,24,24` | `--card` `#181818` |
| `--fg-rgb`（主文字） | `230,231,230` 冷白 | `242,241,237` | `--ink` `#f2f1ed` |
| `--fg-alt-rgb` | `206,211,220` | `181,180,174` | `--ink-2` `#b5b4ae` |
| `--fg-weak-rgb` | （无） | `165,164,157` | `--ink-3` `#82817a` |
| `--primary-rgb` | `126,154,171` 雾蓝 | `242,241,237` | `--ink` |
| `--secondary-rgb` | `188,143,125` 陶土 | `181,180,174` | `--ink-2` |
| `--tertiary-rgb` | `150,176,136` 鼠尾草 | `165,164,157` | `--ink-3` |

> ⚠️ `--fg-weak-rgb` **不是**直接照抄 `--ink-3 #82817a`：2026-10-28 逐像素实测发现
> 它在较亮天空／页脚渐晕不足处会掉到 3.79–4.41（需 4.5），故按实测最差底反解提到
> `165,164,157`（最差 4.84），浅色主题提到 `95,94,87`（最差 5.13）。
> 提到「主 242 / 次 181 / 弱 165」之后三档仍然分得开，不是把弱档提成了次档。

### 三个决定性的改动

1. **三色降成同色系明度梯。** 上游的三个分类色（雾蓝 / 陶土 / 鼠尾草）是和 blog 反差的最大来源：
   blog 的界面**零彩度**，颜色全部来自照片与色卡本身。所以这里只用「明度」区分三个分类
   （一级最亮 → 三级最弱），界面不再引入任何色相。
2. **页底与卡片的明暗方向翻过来。** 上游是「页底比卡片亮」（页 `#242B2D` / 卡 `#1D2326`），
   blog 是「页底更深、卡片浮起」。这里跟 blog。
3. **发丝描边 + 重投影。** 上游只靠一层极轻的阴影、没有描边；blog 大量使用
   `1px rgba(255,255,255,.13)` 的发丝线配更深更散的阴影。这里补上。

---

## 字体层级（照抄 blog，不是整站衬线）

blog 的实际层级是「**正文无衬线 + 标题衬线**」，不是整站衬线：

| 用途 | 字体 | 备注 |
|---|---|---|
| 正文 / 导航 / 链接 | `--f-cn` 系统无衬线 | 与 blog `body` 一致 |
| 时钟数字 / 三栏标题 / 页脚署名 | `QX Serif`（自托管衬线） | 对应 blog `.sec-title` / `.month-date` / `.foot-name` |
| 日期小字 | `--f-serif` 系统衬线栈 | 对应 blog 的 eyebrow（13px / 字距 .24em） |
| 英文站名署名 | `Great Vibes`（花体） | 对应 blog 英文态站名 |

> ⚠️ **花体只能用在固定为拉丁的文本上。** Great Vibes 仅含 latin 字形，
> 套到含中文或需要阅读的信息上会掉字形 / 读不出来。
> 这里只给页脚的 `universe` 用；探针有一条守卫专门盯它（曾把日期套错，已修）。

---

## 与上游的其它差异

| 项 | 上游 | 本页 | 原因 |
|---|---|---|---|
| 图标 | Font Awesome 6.5.1，走 **cdnjs 外部 CDN**，实心 | 内联线性 SVG（24×24 / `currentColor`） | blog 零第三方请求；实心图标与克制风不符 |
| 全局过渡 | `* { transition: .2s ease-in-out }` **全属性** | 收窄到 `background-color / color / border-color` | 全属性过渡会让 width/height/box-shadow 也参与，悬停触发布局重算 |
| 圆角 | `1em` / `0.5em` | `5px` / `4px` | blog 控件 `--r: 5px` |
| 悬停 | 低透明度分类色叠一层 | **反色胶囊**（`--hl` 底 / `--hl-ink` 字） | blog 的 `::selection` 就是这一对，沿用同一语义 |
| 时钟字号 | `5rem` 固定 | `clamp(3rem, 11vw, 5rem)` | 5rem 在窄屏会顶出横向滚动条 |
| 搜索 | 仅 Google | **按网络自动选线路**：直连得上 google → Google，否则 → 必应；另有 `g:` / `b:` / `ddg:` 前缀可强制指定，`ph:` 直达摄影博客 | 国内网络直连 google `000`（实测），写死 Google 等于搜索框对国内访客不可用 |
| 布局 | 固定三栏（General / Social / Dev） | **单栏、一行式条目**（左图标 + 站名 …… 右说明） | 只有一个真站；三栏是硬凑，一行式把横向空间用起来 |
| 主题 | 无 | 明暗双主题 + 中英双语，首帧防闪 | 与 blog 一致 |
| 页脚 | 无 | 补一条落款 | — |

---

## 本地预览

```bash
cd src
python -m http.server 8801 --bind 127.0.0.1
# 打开 http://127.0.0.1:8802/
```

## 验收（浏览器探针，141 项）
```bash
# 需要 src 已在跑（同上），并已装 ws（Node 的 WebSocket 客户端）
set NODE_PATH=<放 ws 的 node_modules 目录>
node _tools/probe_universe.js
```

> ⚠️ **本地验收请用 `_tools\_serve_with_headers.js`（起在 8820），不要用 `python -m http.server`**。
> 后者不读 `_headers`，会让「robots.txt / sitemap.xml 缓存 1 小时」两条
> 得到 `no-store` 而报假红（2026-11-28 实测：8802 上 139/141，8820 上 141/141）。

**验线上**（这个才是真验收）：

```bash
set PROBE_URL=https://universe.qxtime.dev/
node _tools/probe_universe.js
```

> ⚠️ 探针会按 `PROBE_URL` 自动决定挂不挂代理：目标是本机就不挂，
> 是线上就挂 `127.0.0.1:7897`（本机直连 `workers.dev` 与自定义域会失败）。
> 用 `PROBE_PROXY` 可覆盖。

### 2026-11-28 补：触控热区（`@media (pointer: coarse)` 内，视觉尺寸不动）

外部报告量的是按钮的视觉尺寸，判「可点区域 30–36px」。实际按命中区补到了 44：

| 元素 | 视觉 | 热区 |
|---|---|---|
| `.tool-btn`（右上工具钮） | 39 | 47（`::after{inset:-4px}`） |
| `.contact-btn` / `.contact-a` | 34.2 | 46（纵向 `inset:-6px 0`，横向本就够） |
| `.foot-contact` 行距 | `.1em`（≈1.4px） | coarse 下 14px |

> 最后一条是必须的：两个 44px 热区在 1.4px 行距下会上下互压，
> 实测下方按钮的向下命中半径只有 16px（被上面那颗挡住）。
> `inset` 的参照是**内边距盒**不是边框盒；`<select>` 不渲染伪元素（本站无此问题）。
> 验收：`D:\dsh_blog_proj\_probe_touch_hit.js hit <url> ...`。

### 搜索引擎线路专项（`_tools/probe_engine_route.js`，22 项）

2026-10-12 新增。搜索框默认引擎按**网络连通性**选：直连得上 google → Google，
否则 → 必应（`src/js/app.js` 的 `engineFor()`，纯函数）。

```bash
set PROBE_URL=http://127.0.0.1:8802/
node _tools/probe_engine_route.js
```

覆盖 6 组：判定真值表（`true→google` / `false`、`undefined`、`null→bing`）、
引擎前缀表、**显式前缀优先于默认路由**（`g:` 在网络不通时也强制 Google）、
本机真实探测结果与默认一致、提示条文案与实际默认一致 + **胶囊内无换行**、
零彩度 / `aria-label` / 未横向溢出回归。

> ⚠️ **必须做故障注入，否则等于没验**：本机（成都）google 直连 `000`，
> 不注入就只能验到**必应这一条分支** —— 代码里写成恒返回 bing 也照样全绿。
>
> ```bash
> node _tools/_inject_google_reachable.js   # 拦 *generate_204* 回一张 1×1 PNG
> node _tools/_verify_hint_lang.js          # 提示条中英切换
> ```
>
> 注入应答必须是 **HTTP 200 + 真实 PNG 实体**。实测三种形态：
> `200 + 真实 PNG` → `Image.onload`；`200 + 空体` → `onerror`；
> `204 + 空体` → `onerror`。即 `<img>` 的 onload 要求真的解码出一张图，
> 空体不是「成功的空图片」而是**不合法的图片**。

> ⚠️ **提示条的引擎名只能用文本节点承载**：`.shortcut-hints` 是 flex 容器，
> 它的子元素一律被块级化（`<b>` / `<span>` 实测 computed `display` 都是
> `block`），结果是胶囊内出现换行 —— 父胶囊 `innerText` 从
> `直接回车 = 搜索（必应）` 变成 `直接回车 = 搜索\n（必应）`。
> 所以 `index.html` 里 `.hint-plain` **内部只能有纯文本**，
> 注释也要写在元素外面（HTML 注释是真实节点，会让 `childNodes` 多一个）。


2026-10-10 新增。**必须打有 `/api/visits` 的地址**（`wrangler dev` 或线上）：

```bash
# 线上
set PROBE_URL=https://universe.qxt1me.dpdns.org/
node _tools/probe_visits.js
# 本地：先 npx.cmd --yes wrangler@4 dev --port 8799 --local，然后
set PROBE_URL=http://127.0.0.1:8799/
node _tools/probe_visits.js
```

它对应作者提的三条要求，逐条量化：
**固定在我们视角**（沿整条滚动区间取 7 档，视口坐标**极差恒为 0**；
相对文档绝对位置等量变化，证明它没跟着文档走）、
**不挡内容**（`pointer-events:none` 穿透实证：重叠区鼠标命中的是下层元素）、
**风格搭配**（零彩度：R/G/B 极差 ≤12、字族是 `--f-cn`、毛玻璃同「关于」弹窗）。

> ⚠️ **这条需求前后理解错过一次，值得留档**：
> 起初把「固定」实现成「与页脚重叠时抬升让位」，结果徽标在滚动中**飘移了 136px**
> （实测 scrollY 0→136 时视口 top 从 823 走到 687）——那满足「不挡页脚」，
> 但违背了作者的本意：**它应该是"屏幕上的元素"，不是"会自己找空位的元素"**。
> 更糟的是当时**判据被写成迁就实现的样子**（「只在抬升量不变的两点间比较」），
> 等于把错误方向固化进了验收。
> 现在抬升逻辑已整体移除，位置纯由 CSS `position:fixed` 决定，
> 判据也恢复成最直白的「全程视口坐标极差为 0」。
> **教训：先确认「固定」还是「自适应」，再写判据 —— 判据不该迁就实现。**

### 想在本机验 `_headers`（安全头 / 缓存头）？

`python -m http.server` **不读 `_headers`**，所以以前这类判据只能等部署后才验
（本地一律走「跳过」分支）。用这支替代服可以本地真验：

```bash
node _tools/_serve_with_headers.js 8820
set PROBE_URL=http://127.0.0.1:8820/
node _tools/probe_universe.js
```

它按 Workers/Pages 的 `_headers` 语法解析并**每次请求现读**（不缓存）——
所以「改 `_headers` → 立刻重跑探针」就能做**注入故障实证**，不必先部署。
> ⚠️ 这条很重要：`_headers` 的判据如果不做注入实证，很容易写出假绿。
> 2026-10-08 就踩过一次：Permissions-Policy 把自家天气定位掐死
> （`geolocation=()`），而探针**当时完全没有 `_headers` 判据**，
> 线上功能已退化、探针却全绿。现已补上 4 条并做通注入实证。

探针的判据**现读** blog 的 `style.css` 取令牌再比对，
不写死颜色常量 —— 所以它验的是「是否真的与 blog 匹配」，不是对着自己的抄件打勾。

覆盖：深浅两套配色是否等于 blog 令牌、字体层级、三栏明度梯、WCAG 对比度、
图标不塌、悬停反色、零第三方请求、过渡收窄、零未捕获异常、中英切换、
手机视口不横向溢出。截图输出到 `_shots/`。

## 同步字体声明

blog 那边换了字体，跑一次即可同步过来（勿手抄 unicode-range，一个码位写错会被浏览器静默丢弃整条声明）：

```bash
python _tools\extract_fonts.py
```

## 部署

> 📘 **完整操作流程见 [`docs/手动上线操作手册.md`](docs/手动上线操作手册.md)** ——
> 含三步法、改什么的注意事项、三套探针的跑法、以及本站特有的坑。

universe 原来是**纯静态、无构建步骤**（`src/` 里就是最终产物）。
**2026-10-10 起加了一个极小的 Worker 入口**（`worker/index.js`）—— 为左下角的
**访客记录**提供真实计数（见下节）。其余不变：`assets.directory` 仍指向 `./src`，
**依旧没有构建步骤**，Worker 名 `qxt1me-universe`。

### 访客记录（2026-10-10 新增）

| | |
|---|---|
| 前端 | `src/index.html` 的 `#visits` + `src/css/style.css` 的 `.visits` + `src/js/app.js` 第 8 节 |
| 后端 | `worker/index.js`（只处理 `/api/visits`） |
| 存储 | KV 命名空间 `UV_VISITS`（id `c6631cf23aeb427f97f2c22d84eb5d0b`） |
| 探针 | `_tools/probe_visits.js`（25 项） |

**为什么需要 KV**：真实计数必须有持久化，前端算不出来。
家族铁律「零第三方依赖」仍然成立 —— 计数用本账号自己的 KV，
**没有**引不蒜子之类的公共计数服务。

**接口**：`POST /api/visits` 记一次（同 IP 同日去重）；`GET` 只读不累加。
为什么必须 POST：GET 会被浏览器预取、爬虫、刷新**自动重放**，
用 GET 计数等于每次路过都 +1。IP 只存哈希（当日去重用途），不存明文。

**⚠️ 改动 `wrangler.jsonc` 时注意**：`assets.run_worker_first` 必须包含 `/api/*`，
否则这些路径会先落到静态资源兜底上，**返回 404 页而不是 JSON**。

```powershell
# 本地跑（带 KV 模拟），会真发 /api/visits
npx.cmd --yes wrangler@4 dev --port 8799 --local
# 注意：用 python -m http.server 起的话没有 /api，徽标会**保持隐藏**（这是设计的降级行为）
```

**「固定在视角」与「不挡住内容」的取舍**（2026-10-11 定稿）：

本站内容垂直居中且铺满视窗，左下角在**任何**视口下都压着东西
（实测 7 视口 × 6 套候选方案，**没有一个能做到零遮挡**，最小的 22px 圆点也压到 25 个采样点）。
被压的顺序是：1440 → 只压 skip-link（平时在视窗外，无害）；多数视口 → 纯容器；
**滚到底 → 页脚文字**。

作者的口径是「**它是我们滑动时在屏幕上的元素**」，所以定稿取：
**位置绝对固定（CSS `position:fixed`，不含任何 JS 位移），重叠靠 `pointer-events:none` 消解** ——
视觉上可能压住页脚左角一小块，但鼠标事件**穿透**到下层，
页脚上的链接照样可点，且页面任何东西都不被挡到点不到。

> ⚠️ 中间走过一段弯路并已回退：曾实现成「与页脚重叠时抬升让位」，
> 那让徽标在滚动中飘移 136px，**违背「固定在视角」**。
> 抬升相关的 `--visits-lift` 变量与 `computeLift()` 已彻底移除；
> `probe_visits.js` 里有一条断言专门盯着「不该再出现 `--visits-lift`」，
> 防止以后有人走回头路。

两条路，任选：

### 路线 A：本地直发（最快，不碰 git）

Cloudflare 凭据本机已登录（`%APPDATA%\xdg.config\.wrangler\config\default.toml` 里有 OAuth token），
所以直接：

```bash
cd /d D:\universe_proj
npx --yes wrangler@4 deploy
```

产出 `https://qxt1me-universe.2088801789.workers.dev`（Workers 预览入口），
自定义域 `universe.qxt1me.dpdns.org` 已在控制台绑定。

> ⚠️ **必须钉住 `@4`，不要只写 `npx wrangler`。**
> 本机 npx 缓存里同时存在 wrangler **3.114.17** 和 **4.147.0**。
> v3 **不支持 `assets` 配置** —— 它不会报错，会**静默跳过整个资源目录**，
> 只上传一个 376 字节的空 Worker（症状：部署显示成功，打开站点是 404 或裸 HTML）。
> 判据：正确运行时会打印 `✨ Read N files from the assets directory`（本项目 N=24，
> 21 个文件 + 3 个目录 —— 2026-10-08 实测；此前这里写 N=13，是加了字体/图标/
> robots/sitemap/og-cover 之前的旧值，已按 `Get-ChildItem` 实数更正），
> v3 没有这一行。`package.json` 里也钉了 `wrangler ^4.147.0`。
>
> ⚠️ 这个数会随站点增删文件而变 —— **别把它当常量背**，改完文件数就现数一遍：
> `(Get-ChildItem -Recurse -File).Count + (Get-ChildItem -Recurse -Directory).Count`。

> ⚠️ **在 cmd 里切盘符必须用 `cd /d`。** 只写 `cd <盘符>:\<路径>` 在 cmd 中
> **不会换盘**（且不报错），prompt 仍停在原盘符，wrangler 于是在用户主目录里
> 找不到配置、转入自动配置流程，把 Windows 用户名当成 Worker 名。
> 判断有没有进对目录：看 prompt 是否变成项目所在盘符，以及输出里有没有那行 `Read N files`。

### 自动部署（可选）

仓库已公开。若要 `git push` 即上线，在 Cloudflare 控制台
→ Workers → 连接 Git 仓库 → 选 `qxt1me-universe`，
**构建命令留空**，输出目录填 `src`。

---

## Git 注意事项（这台机器特有，踩过）

| 事项 | 说明 |
|---|---|
| **必须显式配代理** | 直连 `github.com` 返回 **403**（实测 2026-10-06）；走 `127.0.0.1:7897` 返回 **200**。git 只靠 Windows 系统代理会报 `CONNECT tunnel failed 502`，**必须** `git config http.proxy http://127.0.0.1:7897` |
| **没有 gh CLI** | 建仓库走 `api.github.com`（直连也通，实测 200） |
| **写不进 `refs/remotes/origin/*`** | `git fetch` 会打印新建 `origin/main` 但引用留不下来；要用 `git reset --mixed "$(head -1 .git/FETCH_HEAD \| cut -f1)"` |
| **别用 heredoc 写含中文的提交信息** | 会被截断；单行用 `-m`，多段用 Write 写文件后 `git commit -F` |
| **推送结果核实** | 别信 `Everything up-to-date`（那是推送前的探测输出）；用 `git ls-remote origin -h refs/heads/main` 比 sha |

---


## 待办 / 已知限制

> ⚠️ **2026-10-09 更正**：本节此前停留在「只有一站」的时代（写着「现在只有『站点』一栏」
> 和「器材库未上线」），与现状严重不符 —— 本站现在是**三个板块并列**、
> 五个站全部在线。已按下述实测改写。**看旧版交接文档时注意这条已过时。**
>
> 实测（2026-10-09，读 `src/index.html`）：板块 3 个
> （`social-container` 站点 / `ext-container` 外站 / `git-container` Git 项目），
> **`.soon` 占位 0 个**。

1. **现在是三个板块并列**：站点（我的站）/ 外站（别人的站）/ Git 项目（我的 public 仓库）。
   早期「内容 / 关于」两栏因**七条链接全部指向 blog 首页**（同一个站写七遍）被整栏删除，
   决定来自作者：*「内容入口可以去掉，因为找的是同一个网站」*。
   探针里有守卫盯着：**页面上不允许出现重复的 URL**。
2. **加一个新站时**：在「站点」栏加一条 `<a>`（模板见文件内注释）。
   未上线的站用 `<span class="soon">` 而不是死链。
   ⚠️ 三个板块**共用 `.social-container` 这个类**（复用版式），
   所以任何「限定在某一板块内」的探针判据都必须显式排除另两块 ——
   正确写法是 `.social-container:not(.ext-container):not(.git-container)`。
   （这个坑 2026-10-08 一天内改了 4 处判据，详见 `_tools/probe_universe.js` 里的说明。）
3. ~~器材库未上线~~ → **已于 2026-10-06 上线**（`gear-search.qxt1me.dpdns.org`）。
4. ~~域名未定~~ → **已定为 `universe.qxt1me.dpdns.org`**，
   五个站的自定义域已用 API 逐个核对全部 `enabled=True`（2026-10-09）。
   ⚠️ `gallery.qxt1me.dpdns.org` 是 CF 隧道站、依赖作者本机开机，**不要**作为对外子站列进来。
   ⚠️ `img.qxt1me.dpdns.org` 是 R2 媒体域、根路径没有 index（404 属正常），它是资源域不是站，
   同样不该出现在导航栏里。
5. **GPL-3.0 传染**（见上）。
6. `_shots/` 是探针产物，可按需清理。
7. **三板块的版心是 70em**（量出来的，不是拍的）：三块 `max-content` 固有宽度最宽 356px，
   `3 × 356 + 2 × 22.4(gap) ≈ 1113px ≈ 70em`。窄了会把长域名挤断。

## 缓存与隐私（2026-10-29）

### `?v=` 指纹 + 一年 immutable

`/css/*` 与 `/js/*` 现在是 `max-age=31536000, immutable`，前提是**引用都带 `?v=`**：

```
css/fonts.css?v=d88428743c
css/style.css?v=55a2cb6c05
js/app.js?v=d36118ead5
```

改完 css/js 必须跑一次：

```powershell
python ..\项目要点\04-站群工具\fingerprint_assets.py
```

它会按内容算 sha1 前 10 位补进 HTML，并**先检查**「immutable 路径的引用是否都带了指纹」——
顺序很重要：检查放在改写之后，工具会自己补齐缺口再检查，永远绿（阴性对照一次都没红过）。

> ⚠️ 改内联脚本后还要跑 `update_csp_hashes.py`，否则 CSP 的 sha256 白名单对不上，
> 脚本被**静默拦掉**：页面还在、内容也在，只是那段功能永远不跑。
> 本站有**两段**内联脚本（`index.html` 与 `404.html` 各一段防闪），两份 hash 都要在。

### `/privacy` 页

五站统一有 `https://universe.qxt1me.dpdns.org/privacy`，内容依据
`项目要点/04-站群工具/probe_privacy_facts.js` 的**实测输出**（第三方请求 / Cookie / localStorage 清单），
不凭印象写。本站特有事实：`api.open-meteo.com`（天气）、`www.google.com/generate_204`
（连通性探针，**失败是预期结果**）、`/api/visits`（访客计数，IP 走 FNV-1a 假名化哈希、当日 24:00 过期）。

改了第三方请求就要同时改 `/privacy` 与 `_headers` 的 CSP —— 三者是同一件事的三个面。

## 天空遮罩与页脚：两个只在特定视口才暴露的几何坑

> 2026-10-28 修，两处都是「文字压在亮天空上」但成因完全不同。共同点是
> **桌面 1440×900 全绿、换个体型就 1.5:1** —— 所以只在一个视口下量过一次是不算验过的。

1. **遮罩平带的下边界不能只写百分比。** `.scene::after` 的暗带是
   `0 → max(26%, 260px)`，顶部那簇文字（时钟 / 日期 / 天气）是固定 px 排的
   （实测下沿最大 239px）。只写 26% 时，视口一变矮平带就跟着变矮，天气那行滑进
   渐隐区。实测 8 视口 × 7 时段 × 2 主题 = 1022 条：900 高 0 条，768/700/640 高共 33 条，
   最差 2.16:1。
   ⚠️ 改的时候**必须留一条纯百分比的兜底声明在它前面** —— 浏览器不认 `max()` 时
   整条 `background` 会失效，遮罩**整个消失**，比修之前更糟。

2. **短视口（横屏手机）地平线会正好落在天气那一行后面。** `.scene-sky` 的停点是
   百分比（38%/62%/80%），在 360–430px 高的视口里 62% 落在 y=214–223，最亮的天光
   直接压在最小的字后面。修法是 `@media (max-height:480px)` 把天空改成 **px 锚定**
   （地平线 300px、地面 420px）。
   **不要靠加重遮罩解决**：实测要 `--veil-top: .72` 才够，而平带在 360 高的屏上就是
   72% 的屏幕 —— 为一行字把整片天空压成灰黑，对以天空为主体的页面是明显损失。
   地平线本来就不该在文字背后。

3. **页脚是透明底直接压在天空上。** `.scene` 是 `position:fixed`，天空按**视口**分布、
   不随滚动走，所以页脚滚到哪里就吃天空哪一段。矮视口页高是视口的 4–5 倍，滚到底时
   `.foot-note` 压在 `rgb(184,206,225)` 上只有 **1.45:1**，把字色提到最亮也只有 1.45,
   救不回来。修法是给 `.foot::before` 一层**作用域内**渐晕（顶部透明、20% 处 .78），
   而不是调 `--veil-bottom`（那会把每个视口底部 20% 的天空都压掉）。
   浅色主题不启用（天空本来就浅，压暗反而脏）。
   ⚠️ 渐晕会不会在页脚顶边留下硬边，是量出来的不是看出来的：沿竖直方向逐行算平均亮度，
   跨边界最大相邻行差 **0.8**（那个 17.1 的尖峰是 `.foot` 原有的 `border-top` 1px 细线）。
   响应式**逐级折行**：≤1180px 两列、≤880px 一列。
