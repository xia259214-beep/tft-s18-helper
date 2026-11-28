# ☁️ 云顶助手 · S18 自然之力

**金铲铲之战 / 云顶之弈 S18 赛季对局助手** —— 纯网页版，打开就能用，不用装 App、不用登录。

抓到什么牌点什么，实时告诉你该走哪套阵容；缺谁点谁，立刻给替代方案和转线路径；经济、血量、海克斯三条线一起算，帮你把"这局怎么赢"想清楚。

> 🌐 **在线使用**：<https://tft-s18-helper.app.workbuddy.host/?sharecode=WMGGSW3OBW>
> 📱 手机浏览器直接打开即可，也支持「添加到主屏幕」当作 App 用（PWA）。

---

## ✨ 三大功能

### 1️⃣ 作战台 · [`board.html`](https://tft-s18-helper.app.workbuddy.host/board.html?sharecode=WMGGSW3OBW)
开局引导 + 实时棋盘，是整个助手的主页面。

- **开局引导**：先决定这局怎么赢，再开始抓牌
- **实时阵容推荐**：抓到什么牌就点什么，当场告诉你该走哪套
- **缺牌替代方案**：缺谁点谁，立刻给出替代棋子和转线按钮
- 覆盖 S18「自然之力」赛季的主流阵容体系

### 2️⃣ 作战手册 · [`manual.html`](https://tft-s18-helper.app.workbuddy.host/manual.html?sharecode=WMGGSW3OBW)
一页看完全赛季的决策依据，不用再翻攻略视频。

- **阵容详表**：每套阵容的装备 / 运营节奏 / 海克斯选择 / 放弃时机
- **海克斯替换决策表**：拿错了怎么救，逐条给出替换方案
- **高频符文库** + **纹章 / 自然之力的断点规矩**
- **三阶段胜负判断**：开局先定赢法、每阶段该看什么数字、什么信号出现立刻换路子

### 3️⃣ 经济规划器 · [`econ.html`](https://tft-s18-helper.app.workbuddy.host/econ.html?sharecode=WMGGSW3OBW)
把"我这波该不该 D 牌"变成一道算术题。

- **当前局面**：填入回合 / 血量 / 金币
- **利息档位**：自动算出当前利息收入和下一档差距
- **8 回合推演**：往后推演 8 回合的经济走势
- **该怎么做**：给出 D 牌时机、连败容错次数和止损建议

---

## 🚀 使用方式

| 方式 | 操作 |
|---|---|
| 直接使用 | 打开 <https://tft-s18-helper.app.workbuddy.host/?sharecode=WMGGSW3OBW> |
| 装成 App | 手机浏览器打开 → 「添加到主屏幕」 |
| 本地运行 | `node tools/serve.mjs` 后访问 <http://127.0.0.1:5173> |

> 新版使用 ES Modules，**不能再用 `file://` 双击打开**（浏览器会拦截模块加载）。本地调试请用上面的 Node 静态服务器，零依赖。

### 数据维护

```bash
node tools/update-all.mjs          # 一键刷新统计 / 榜单 / 天赋，并校验、生成离线清单
node tools/validate-data.mjs --strict   # 数据闸门：阵容 / 站位 / 装备 / 天赋一致性
node tools/build-assets.mjs        # 重新生成 sw.js 缓存清单与版本号
```

## 📁 项目结构

```
├── index.html          # 首页：功能导航 + 留言板
├── board.html          # 作战台：开局引导 + 实时棋盘（页面壳）
├── history.html        # 我的对局：记录 / 汇总 / 复盘
├── manual.html         # 作战手册：8 套精讲 + 海克斯 / 运营决策表
├── econ.html           # 经济规划器
├── install.html        # PWA 安装引导页
├── css/                # tokens / base / components + 各页面样式
├── js/
│   ├── core/           # 配置、分享码
│   ├── data/           # 统一数据源（阵容 / 站位 / 单位 / 装备 / 统计 / 天赋）
│   ├── services/       # 推荐适配、装备、海克斯、对局记录、存储
│   ├── components/     # 底部导航等跨页组件
│   └── pages/          # board / history 页面逻辑（ES Modules）
├── tools/              # 数据抓取、校验、静态服务器、SW 生成
├── auth.js … nav.js    # 账号 / 留言 / 分享码等既有基础设施
├── sw.js               # 自动生成的离线缓存
└── app-manifest.json   # PWA 应用清单
```

## 🛠 部署

任意静态托管均可直接部署，无需构建：

- **GitHub Pages**：推送 `main` 分支即自动更新
- 其他平台（Vercel / Netlify / 自己的服务器）：把整个目录原样丢上去
- 部署前建议跑一次 `node tools/validate-data.mjs --strict` 和 `node tools/build-assets.mjs`

## 📄 许可

仅供个人学习与对局辅助使用。
