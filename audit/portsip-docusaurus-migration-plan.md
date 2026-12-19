# PortSIP 知识库从 GitBook 迁移至 Docusaurus 技术方案（V3.1 正式实施冻结基线）

> 本文档在 V2 基础上全面采纳了 [迁移方案审核报告](./portsip-migration-review.md)、[全量 2,165 条 URL 审核清单](./portsip-url-audit.json) 及复核意见修订而成，已通过审核并**冻结为 V3.1 正式实施基线**。

---

## 0. 已确认边界与 V3.1 核心修订摘要

### 已确认项目边界

| 项目 | 确认结果 |
| :--- | :--- |
| **OpenAPI 源文件** | 团队提供 7 份正式版本 OpenAPI 3.1 JSON（v22.2 ~ v22.9.2）；**v22.0 / v22.1 已确认退役** |
| **域名演进策略** | **阶段一（试迁与预发验收）**：`https://docs.portsip.com`<br>**阶段二（正式切换）**：`https://support.portsip.com` 接管，`docs.portsip.com` 全站 301 至 `support.portsip.com` |
| **GitHub 新仓库** | **`portsip/portsip-kb`**，**Public 公开开源**（任意人可 Clone / 提 PR） |
| **生产服务器与发布** | **Debian 13 + Nginx**；GitHub Actions SSH 推送自动发布为主，保留服务器手动同步与一键回滚脚本 |
| **首页与视觉规范** | **1:1 对标 `https://docs.nats.io/`**（全宽 Hero 渐变 + 6 宫格卡片门户、无顶部版本徽章、原生系统字体栈），参考 [`docs-portsip-preview.html`](./docs-portsip-preview.html) |
| **URL 兼容目标** | 现役 **1,509 条** URL（含 406 普通页 + 7 API 入口 + 1,096 API 深层子路径）**100% 保持原地址 HTTP 200 且内容准确**；退役的 **656 条** v22.0/v22.1 地址单跳 301 至 `/development-portsip/rest-apis` |

### V2 → V3.1 关键修复对照

1. **解决最大阻塞项**：新增第 3.2 节，针对 **1,096 条现役 REST API 子路径**（v22.9.2 的 766 条 + v22.9~v22.2 的 330 条）设计 `@scalar/docusaurus` 多实例 + 轻量级兼容路由插件方案，确保原址直达对应接口/分组/模型/指南（不回退到版本首页）。
2. **修正源文件清点与重名错配风险**：改用 **Markdown AST（`remark`/`mdast`）** 解析 `SUMMARY.md`，补回此前漏统计的 2 篇尖括号路径文档（`3-tenant-management (1).md`、`cdr (1).md`）；显式纳入 60 组路径差异及 4 篇实测重名错配页面核对，并改用 **YAML 序列化器** 生成 Frontmatter。
3. **彻底消除重复路由**：`src/pages/index.tsx` 独占首页 `/`，`docs/README.md` 与 7 个 API 版本 `README.md` 占位页不再生成重复文档路由，构建强制启用 `onBrokenLinks: 'throw'`、`onBrokenAnchors: 'throw'`、`onDuplicateRoutes: 'throw'`。
4. **加固 Debian 13 + Nginx 与发布运维**：明确 `trailingSlash: false` 下的 `try_files` 顺序与严格 404；修正 `/img/` 缓存策略（仅哈希文件设 1 年 `immutable`，普通同名图片短缓存/重验证）；增加 GitHub Actions 并发控制 + 服务器 `flock` 共享锁 + `redirects.map` 随版本原子发布/回滚 + DNS-01 提前签发证书。
5. **升级验收标准与务实排期**：先小规模试迁验证高风险场景，验收升级为“URL + 页面内容身份 + 交互 + 负例 404”10 项量化门禁，工期调整为 **7 ~ 12 个工作日**。

---

## 1. 全量资产盘点与基线数据（已与线上 Sitemap 对齐）

基于本地仓库 `D:\repos\portsip-knowledge-base` 与 2026-12-17 抓取的线上 `https://support.portsip.com/sitemap-pages.xml` 快照（详见 [`portsip-url-audit.json`](./portsip-url-audit.json)）：

### 1.1 本地源文件清点（Markdown AST 精确统计）

| 分类 | 精确数量 | 处理策略 |
| :--- | ---: | :--- |
| 本地 Markdown 总数 | **1,254** | 含 `SUMMARY.md` 本身（1 篇） |
| `SUMMARY.md` 唯一引用文件 | **1,069** | 使用 Markdown AST 解析并断言磁盘文件存在（含 `<...>` 尖括号路径） |
| 未列入 `SUMMARY.md` 的孤立文件 | **184** | 过滤不迁入，输出清单留档；其中被外链引用的协议别名单独处理（见 §2.3） |
| 退役的 v22.0 / v22.1 API 拆页 `.md` | **656** | **不迁入新仓库**，由 Nginx 精确正则单跳 301 至 `/development-portsip/rest-apis` |
| 排除退役 API 后的现役目录项 | **413** | = **1 首页** + **7 API 版本占位页** + **405 普通文档**（含手写 API 指南） |
| `.gitbook/assets/` 静态图片 | **1,240 张（~132 MB）** | 仅迁移真实被引用的图片，规范命名并压缩/WebP 化；丢弃 6 个旧 `openapi*.json` |
| GitBook 专属语法 & MDX 风险 | `hint` 265 / `code` 74 / `tabs` 14 组；`<figure><img>` 376 文件；`<a href="#...">` 42 文件；`~gitbook/image` 代理图 | 全部由自动化脚本清洗转译，拉取并本地化所有 `~gitbook/image` 与 `firebasestorage` 外链 |

### 1.2 线上 Sitemap 全量 URL 分布（共 2,165 条 + 2 条站外协议别名）

| URL 类别 | 数量 | 目标状态与验收要求 |
| :--- | ---: | :--- |
| 普通文档与首页（含手写 API 指南） | **406** | 原址 **HTTP 200**，且页面标题/正文身份 100% 匹配（首页单独验收） |
| 7 个现役 REST API 版本入口页 | **7** | 原址 **HTTP 200**，Scalar 正确加载对应版本规范、支持导航与下载 JSON |
| 7 个现役 REST API 深层子路径 | **1,096** | 原址 **HTTP 200**，直达对应指南/分组/操作/模型（**不得统一回退到版本首页**） |
| 退役的 v22.0 / v22.1 全部路径 | **656** | 单跳 **HTTP 301** 至 `/development-portsip/rest-apis`（终点 HTTP 200） |
| **线上 Sitemap 合计** | **2,165** | **1,509 条原址保留 + 656 条受控 301 跳转** |
| Sitemap 外的已知协议别名（EULA / SDK） | **2** | 独立纳入验收清单：统一规范页维护，原地址单跳重定向至对应 FAQ 正文，不维护双份副本 |

---

## 2. 100% 保留原址与内容一致性架构

### 2.1 单 Docs 实例 + 多侧边栏 + 零冲突路由归属

1. **文档插件配置**：`@docusaurus/preset-classic` 中仅启用**一个 Docs 实例**，设置：
   - `routeBasePath: '/'`（无 `/docs/` 前缀）
   - `trailingSlash: false`（与原 GitBook 无尾斜杠路径保持一致）
   - `markdown: { format: 'detect' }`（`.md` 走 CommonMark，需 React 组件的页面如 `<Tabs>` 转为 `.mdx`）
2. **多侧边栏（Multiple Sidebars）**：在 `sidebars.ts` 中按模块定义独立侧边栏（`pbxGuideSidebar`、`sipTrunksSidebar`、`appsSidebar`、`developersSidebar`、`faqSidebar`、`v16Sidebar`、`v12Sidebar`），顶部导航点击不同模块自动切换精简侧边栏，**无需更改任何文档的 URL 前缀**。
3. **严防重复路由冲突（解决审核阻塞项 #3）**：
   - **首页 `/`**：由 `src/pages/index.tsx` **独占**；原 `README.md`（`What is PortSIP?`）不作为 `slug: /` 放入 `docs/`，其核心介绍整合进首页门户并（如需保留长文）放入明确的非冲突介绍页入口。
   - **7 个 API 版本入口**：`development-portsip/rest-apis/version-22.x/README.md` 仅作为侧边栏目录元数据或链接项，**不生成 Docs 页面路由**，由对应的 7 个 `@scalar/docusaurus` 插件实例独占各版本路由。
   - **构建期硬门禁**：在 `docusaurus.config.ts` 中强制启用：
     ```ts
     onBrokenLinks: 'throw',
     onBrokenAnchors: 'throw',
     onDuplicateRoutes: 'throw',
     ```

### 2.2 映射表作为长期工程资产（解决审核阻塞项 #2）

审核实测发现，GitBook 中存在**路径正确但正文内容错配**的高危陷阱（例如以下 4 篇重名文件）：

| `SUMMARY.md` 行号 | 本地源文件 | 线上真实标题 | 线上真实 URL 末段 |
| ---: | :--- | :--- | :--- |
| 27 | `3-tenant-management (1).md`（尖括号链接） | Managing Tenants | `/3-tenant-management` |
| 29 | `3-tenant-management.md` | Password and Sign-In Security | `/3-tenant-management-1` |
| 110 | `cdr.md` | Call History | `/call-history` |
| 111 | `cdr (1).md`（尖括号链接） | CDR | `/cdr` |

此外，在 413 组候选映射中，有 **58 组 `check_slug` 与 2 组 `different_content_at_inferred_path`（合计 60 组）** 与简单文件路径推导不一致。为此制定强制规范：
- **严禁正则粗解析 `SUMMARY.md`**：统一使用 Markdown AST（`remark` / `mdast`）解析目录树，并断言每一条引用在磁盘真实存在。
- **建立权威映射资产 `data/url-manifest.json`**：以 [`portsip-url-audit.json`](./portsip-url-audit.json) 为起点，先逐一核验上述 60 组差异项及全部 405 篇文档的线上标题与正文指纹，人工签核后固化为仓库内的长期工程资产 `data/url-manifest.json`。
- **使用 YAML 序列化器生成 Frontmatter**：由 `js-yaml` 自动安全转义所有 `title` 与 `slug`（如 `title: "Backup and Restore: An Essential Guide"`），彻底杜绝冒号、引号破坏 YAML 解析。

### 2.3 协议页别名与历史快照冻结
- **协议别名（EULA / SDK）**：实测 `/license-agreement/portsip-software-end-user-license-agreement` 与 `/license-agreement/portsip-sdk-license-agreement` 当前均 307 指向对应 FAQ 正文；新站保持**单一正文源（FAQ 页面）**避免双份维护，并在 Nginx `redirects.map` 中保留这两条旧路径的单跳重定向及独立验收用例。
- **冻结旧站基线**：在正式 DNS 切换前永久归档 `audit/legacy-sitemap-pages-frozen.xml` 与 `data/url-manifest.json`，并在切换前最后 24 小时复扫一次增量差异；**切换后永远以冻结的旧站基线作为验收标准**，绝不使用新站自己生成的 sitemap 自证完整。

### 2.4 首页与全站视觉设计约定（1:1 复刻 `docs.nats.io`）

> 可交互视觉原型见同目录 [`docs-portsip-preview.html`](./docs-portsip-preview.html)。以下参数均从线上 `https://docs.nats.io/` 实测提取：

1. **字体与渲染（零外部 Webfont）**
   - 正文与标题：`--ifm-font-family-base: system-ui, -apple-system, "Segoe UI", Roboto, Ubuntu, Cantarell, "Noto Sans", sans-serif`（`16px` / `line-height: 1.65` / `font-weight: 400`），**禁用 `-webkit-font-smoothing: antialiased`**，避免 Windows 字体发虚变细。
   - 等宽代码：`--ifm-font-family-monospace: SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace`（`--ifm-code-font-size: 95%`）。
2. **明暗主题变量（`src/css/custom.css`）**
   - **亮色（默认）**：`--ifm-color-primary: #3884ff`（dark `#1a6ff7` / darker `#0d62f0` / darkest `#0a4fc5` / light `#5699ff`），表面 `#ffffff`，正文 `#1c1e21`，次级 `#606770`，边框 `#ebedf0`，页脚 `#303846`。
   - **暗色（`[data-theme='dark']`）**：`--ifm-color-primary: #5699ff`（dark `#3884ff` / light `#74aaff`），背景 `#1a1a1a`，表面/卡片/导航 `#242526`，正文 `#e3e3e3`，次级 `#dadde1`，边框 `#444950`，页脚 `#1a1a1a`。
3. **顶部导航栏（Navbar）**：高度 `3.75rem (60px)`，仅用底部微阴影 `0 1px 2px 0 rgba(0,0,0,.1)`；左侧品牌标 + 带描边图标（`18–20px`）的 `16px / 500` 导航项；右侧版本切换、GitHub、圆形 `32×32` 主题切换、胶囊圆角（`2rem`）`Ctrl+K` 搜索框。
4. **首页 Hero 横幅（`src/pages/index.tsx`）**：**不加版本徽章标签**；全宽渐变 `linear-gradient(135deg, #27aae1 0%, #375c93 50%, #34a574 100%)`，居中 `100×100px` 图标、`48px / 700` 白字主标题（带 `2px 2px 4px rgba(0,0,0,.2)` 阴影）、`20px / 300` 副标题、大写蓝色主按钮（`#3884ff`）+ 浅灰次按钮（`#ebedf0` / `#1c1e21`）。
5. **首页 6 宫格卡片（`Explore the Documentation`）**：居中 `40px` 区头 + 3 列 × 2 行网格（最大宽 `1140px` / `>=1440px` 为 `1320px`）；`12px` 圆角、`32px` 内边距、`1px solid var(--ifm-color-emphasis-200)` 浅边框（无顶部/左侧色条）；`56×56px` 圆角 `14px` 图标盒 + `24px` 标题 + `16px` 描述 + 彩色 `→` 箭头；悬浮上移 `4px` 并点亮对应 Accent 边框与柔和投影。6 色顺序：`#27AAE1` / `#F59E0B` / `#8B5CF6` / `#34A574` / `#375C93` / `#EC4899`。
6. **文档内页排版**：文章 `H1` 为 **`40px / 700 / #3884ff`**，`H2` 为 `32px / 600`，正文 `p` / `li` 与左侧侧边栏 `.menu__link` 均统一为 `16px`。

---

## 3. REST API 多版本与 1,096 条深层子路径兼容方案（解决审核阻塞项 #1）

### 3.1 现状分解

线上 `sitemap-pages.xml` 中 7 个保留版本的深层子路径精确分布如下（因 v22.9.2 在 GitBook 使用 `grouping: by-operation`，而 v22.2 ~ v22.9 使用 `grouping: by-tag`）：

| API 版本 | 入口路由 | 深层子路径数 | 子路径构成类型 |
| :--- | :--- | ---: | :--- |
| **v22.9.2** | `/development-portsip/rest-apis/version-22.9.2` | **766** | Guide 指南页 + Tag 分组页 + 单接口 Operation 页 + Model 模型页 |
| **v22.9** | `/development-portsip/rest-apis/version-22.9` | **57** | Guide 指南页 + Tag 分组页 + Model 模型页 |
| **v22.8** | `/development-portsip/rest-apis/version-22.8` | **51** | Guide 指南页 + Tag 分组页 + Model 模型页 |
| **v22.6** | `/development-portsip/rest-apis/version-22.6` | **57** | Guide 指南页 + Tag 分组页 + Model 模型页 |
| **v22.5** | `/development-portsip/rest-apis/version-22.5` | **56** | Guide 指南页 + Tag 分组页 + Model 模型页 |
| **v22.3** | `/development-portsip/rest-apis/version-22.3` | **56** | Guide 指南页 + Tag 分组页 + Model 模型页 |
| **v22.2** | `/development-portsip/rest-apis/version-22.2` | **53** | Guide 指南页 + Tag 分组页 + Model 模型页 |
| **合计** | **7 个独立 Scalar 实例** | **1,096** | **全部 1,103 条 API 路径原址返回 HTTP 200** |

### 3.2 深层子路径兼容技术实现（Scalar 多实例 + 轻量级兼容路由插件）

```mermaid
flowchart LR
    Req["访问旧深层链接\n/version-22.9.2/administrations/retrieve-network-configurations"]
    Nginx["Nginx try_files\n命中静态入口 HTML -> HTTP 200"]
    Wrapper["共享轻量组件 <ScalarLegacyRoute />\n读取构建期注入的目标元数据"]
    Scalar["Scalar OpenAPI 3.1 渲染器\n加载 /openapi/v22.9.2.json\n自动定位至指定 Operation/Tag/Model/Guide"]

    Req --> Nginx --> Wrapper --> Scalar
```

1. **7 个独立 `@scalar/docusaurus` 实例**：按官方多实例规范，为 v22.2 ~ v22.9.2 配置独立插件 `id`（如 `api-v22-9-2`）和精确 `route`，规范文件存放于 `static/openapi/v22.9.2.json` 等。
2. **构建精确映射表 `data/api-legacy-routes.json`**：
   - 将 [`portsip-url-audit.json`](./portsip-url-audit.json) 中全部 1,096 条现役 API 子路径与 7 份正式 OpenAPI JSON 自动关联，映射类型严格区分为 **`kind: 'guide' | 'tag' | 'operation' | 'model' | 'model-index'`** 并分类校验：
     - `operation`：按 **`(version, HTTP method, OpenAPI path)`** 精确绑定（绝不仅靠标题模糊匹配）。
     - `tag`：绑定至对应 OpenAPI Tag 分组。
     - `model-index`：针对 7 个版本均存在的独立 `/models` 模型总览页，专门定位至 Scalar Models 总览区域（或渲染模型索引视图）。
     - `model`：经复核，旧站 1,096 条子路径中仅存在各版本的 `/models` 总览页，**不存在 `/models/...` 单个模型旧路径**；单个 OpenAPI Schema 模型的展示与导航直接基于正式 OpenAPI JSON 在 Scalar 内验证即可，**无需为单模型额外捏造旧站 URL**（映射类型保留 `model` 仅作未来扩展预留）。
     - `guide`：如 `/get-started/schema`、`/get-started/authentication-and-authorization` 等，绑定至 OpenAPI `info.description` 对应章节；**若存在 OpenAPI 描述中无等价目标的独立指南正文，则保留为静态指南页原址渲染**。
   - **锚点规则实测要求**：Scalar 不同小版本的内部锚点/路由定位格式可能存在差异，严禁硬编码未经验证的锚点规则；**必须在试迁阶段针对实际安装的 `@scalar/docusaurus` 版本实测确认旧站实际存在的 4 类路径（`guide` / `tag` / `operation` / `model-index`）的真实锚点与程序化定位机制**后再固化全量映射。
3. **自定义轻量 Docusaurus 插件 `plugins/portsip-api-compat-routes`**：
   - 在 `contentLoaded` 生命周期中，遍历 `data/api-legacy-routes.json`，通过 `actions.addRoute()` 为全部 1,096 条旧子路径注册静态路由，**全部复用同一个 React 渲染组件 `src/components/ScalarLegacyRoute.tsx`**（不生成 1,096 份重复 MDX，构建极快、零 OOM 风险）。
   - 每个静态入口 HTML 写入该接口/分组专属的 `<title>`、`<meta name="description">` 和 `<link rel="canonical">`。
   - 页面挂载后加载对应版本 OpenAPI JSON 并立即定位/展开目标 Operation / Tag / Model / Guide，**浏览器地址栏保持原旧 URL 不变，支持直接打开、F5 刷新及站内切换**。
4. **增强搜索覆盖**：同步生成一份轻量的 API 操作摘要索引（或接入支持自定义记录的本地搜索/Algolia），确保在 `Ctrl+K` 中可直接搜到 REST API 端点名称与路径。
5. **REST API 总览页与退役版本精准跳转**：
   - 补全 `/development-portsip/rest-apis` 概览页正文，提供 7 个现役版本入口卡片及手写指南链接（`Summary of Changes`、`Authentication`、`Accessing CDRs and Recordings`）。
   - 退役的 v22.0 / v22.1（656 条路径）使用**完整版本段正则**做单跳 301，避免未来 `v22.10` 被误伤：
     ```nginx
     ~^/development-portsip/rest-apis/version-22[.][01](?:/|$) /development-portsip/rest-apis;
     ```

---

## 4. `portsip/portsip-kb` 开源仓库与自动化迁移规范

### 4.1 仓库目录结构（Monorepo）

```text
portsip/portsip-kb/
├── .github/
│   ├── CODEOWNERS
│   └── workflows/
│       ├── pr-check.yml              # 外部/内部 PR 仅运行构建与断链校验，严禁接触部署 Secrets
│       └── deploy-prod.yml           # main 分支带 concurrency 并发控制 -> 构建 -> SSH 原子发布
├── audit/
│   ├── legacy-sitemap-pages-frozen.xml  # 切换前冻结的旧站 Sitemap 永久基线
│   └── portsip-url-audit.json           # 2,165 条 URL 审计清单
├── data/
│   ├── url-manifest.json             # 人工复核签核后的 413 篇普通文档 URL 权威映射表
│   └── api-legacy-routes.json        # 1,096 条现役 API 深层子路径 -> OpenAPI 目标映射表
├── docs/                             # 迁移后的 405 篇核心文档（每篇带 YAML 序列化显式 slug）
├── plugins/
│   └── portsip-api-compat-routes/    # 注册 1,096 条旧 API 子路径的轻量级 Docusaurus 插件
├── static/
│   ├── img/                          # 经压缩/WebP 化的文档图片（普通文件名）
│   └── openapi/                      # 7 份正式 OpenAPI 3.1 JSON（v22.2 ~ v22.9.2）
├── src/
│   ├── css/custom.css                # 1:1 docs.nats.io 样式与 Infima 变量
│   ├── components/
│   │   └── ScalarLegacyRoute.tsx     # 1,096 条旧 API 子路径共用的 Scalar 深链定位组件
│   └── pages/
│       └── index.tsx                 # 独占 / 的 docs.nats.io 风格 Hero + 6 卡片首页
├── deploy/
│   ├── nginx-staging.conf            # docs.portsip.com 预发配置
│   ├── nginx-prod.conf               # support.portsip.com 正式配置 + docs 301
│   ├── redirects.map                 # 随每次发布一起版本化安装/校验/回滚的 Nginx 301 映射表
│   └── sync-portsip-kb.sh            # Debian 13 服务器共享锁部署/回滚/状态脚本
├── scripts/
│   ├── migrate-from-gitbook.mjs      # 基于 remark AST + js-yaml 的自动化迁移脚本
│   └── verify-site.mjs               # 对照冻结基线验收 HTTP 状态/单跳 301/页面身份/canonical/负例 404
├── docusaurus.config.ts
├── sidebars.ts
├── AGENTS.md
└── CONTRIBUTING.md
```

### 4.2 自动化迁移转换规则（`scripts/migrate-from-gitbook.mjs`）

- **AST 解析与严格校验**：使用 `remark-parse` 解析 `SUMMARY.md`，校验全部 1,069 处引用文件存在性，过滤 656 个退役 API 文件与 184 个孤立文件。
- **语法转换**：
  - `{% hint style="..." %}` (265 处) → Docusaurus Admonitions `:::info` / `:::warning` / `:::danger` / `:::tip`
  - `{% code ... %}` (74 处) → 标准围栏代码块（带 `title="..."`）
  - `{% tabs %}` / `{% tab %}` (14 组 / 3 文件) → `<Tabs><TabItem>` + 自动导入并将该文件存为 `.mdx`
  - `<figure><img ...><figcaption>...</figcaption></figure>` (376 文件) → 标准 Markdown 图片或合法自闭合 `<img ... />`
  - `### Heading <a href="#id" id="id"></a>` (42 文件) → `### Heading {#id}`
  - `<mark style="...">` (3 文件) & `<!-- -->` (3 文件) → MDX 合法写法
- **媒体与外链治理**：仅提取被引用的图片（压缩/WebP 瘦身），拉取 `~gitbook/image` 与 `firebasestorage` 托管文件到本地 `static/`，站内 `support.portsip.com` 绝对链接改写为相对路径。
- **公开仓库脱敏门禁**：首次 `git push` 公开仓库前，运行全量敏感信息扫描（检视 Markdown、截图、JSON 示例与下载链接中的密钥、Token、内部 IP 或客户真实号码/域名）；外部 PR 工作流使用 `pull_request` 触发且不挂载任何部署 Secrets。

---

## 5. Debian 13 + Nginx 生产部署、缓存、回滚与切换方案

### 5.1 Nginx 路由规则（针对 `trailingSlash: false` 精确适配）

Docusaurus 开启 `trailingSlash: false` 时，普通页面编译为 `foo.html`，而存在同名子目录的父级页面（如 `/portsip-communications-solution/portsip-pbx-administration-guide` 同时存在 `.html` 与同名目录）和带点号版本路径（`/development-portsip/rest-apis/version-22.9.2`）必须精确路由，**严禁将未命中路径统一回退到 `/index.html`**。

核心 Nginx 配置规范（预发 `docs.portsip.com` 与正式 `support.portsip.com` 使用**同一套路由与 `redirects.map`**）：

```nginx
# /etc/nginx/conf.d/portsip-kb-redirects.map (由发布流程随版本更新并校验)
map $uri $portsip_redirect_target {
    default "";
    # 退役 v22.0 / v22.1（精确完整版本段，绝不误伤未来 v22.10）
    ~^/development-portsip/rest-apis/version-22[.][01](?:/|$) /development-portsip/rest-apis;
    # Sitemap 外已知协议别名 -> 规范 FAQ 页
    /license-agreement/portsip-software-end-user-license-agreement /portsip-communications-solution/faq/portsip-software-end-user-license-agreement;
    /license-agreement/portsip-sdk-license-agreement /portsip-communications-solution/faq/portsip-sdk-license-agreement;
}

server {
    listen 443 ssl http2;
    server_name support.portsip.com;
    root /var/www/portsip-kb/current/build;

    # 1. 优先执行 301 重定向映射
    if ($portsip_redirect_target != "") {
        return 301 https://$host$portsip_redirect_target;
    }

    # 2. 带内容哈希的构建产物：1 年不可变缓存
    location ^~ /assets/ {
        add_header Cache-Control "public, max-age=31536000, immutable";
        try_files $uri =404;
    }

    # 3. 普通文件名图片：短期缓存 + 协商重验证（避免同名替换截图长期失效）
    location ^~ /img/ {
        add_header Cache-Control "public, max-age=3600, must-revalidate";
        try_files $uri =404;
    }

    # 4. OpenAPI JSON 规范：始终协商验证，发版即生效
    location ^~ /openapi/ {
        add_header Cache-Control "no-cache";
        try_files $uri =404;
    }

    # 5. 首页精确处理
    location = / {
        add_header Cache-Control "no-cache";
        try_files /index.html =404;
    }

    # 6. 普通文档与 API 兼容子页（trailingSlash: false 优先查 $uri.html，再查静态文件，绝不回退首页）
    location / {
        add_header Cache-Control "no-cache";
        try_files $uri.html $uri $uri/index.html =404;
    }

    error_page 404 /404.html;
    location = /404.html {
        internal;
        # 测试站 (docs.portsip.com) 在此同样 include 通用响应头片段
    }
}
```

> [!WARNING]
> **Nginx `add_header` 继承陷阱防护（测试站 `docs.portsip.com` 必配）**：
> Nginx 在任意 `location` 块中定义了 `add_header`（如 `add_header Cache-Control ...`）时，会**自动丢弃外层 `server` 块中定义的所有 `add_header`**（包括 `X-Robots-Tag: noindex, nofollow`）。
> 因此，测试站配置中必须将 `add_header X-Robots-Tag "noindex, nofollow" always;`（及通用安全头）封装为独立片段 `/etc/nginx/snippets/portsip-staging-headers.conf`，并在**每一个包含 `add_header` 的 `location` 块（含 `/`、普通文档、`/assets/`、`/img/`、`/openapi/` 及 `/404.html` 错误页）中显式 `include`**；验收阶段必须使用 `curl -I` 逐一核查首页、普通文档、API 页面及 404 错误页的真实响应头。

### 5.2 分级缓存策略对照表

| 资源类型 | 目录示例 | `Cache-Control` 策略 | 理由 |
| :--- | :--- | :--- | :--- |
| 带内容哈希的 JS / CSS | `/assets/js/*`, `/assets/css/*` | `public, max-age=31536000, immutable` | 内容变更文件名必变，可永久缓存 |
| 带内容哈希的图片 | `/assets/images/*` | `public, max-age=31536000, immutable` | Webpack 打包带 hash，安全长缓存 |
| 普通文件名图片 | `/img/*` | `public, max-age=3600, must-revalidate` | 员工同名替换产品截图时 1 小时内生效/ETag 刷新 |
| HTML 页面 | `/`、`*.html` | `no-cache` | 发布秒级生效，无陈旧壳页面 |
| OpenAPI JSON | `/openapi/*.json` | `no-cache` | 接口修订后 Scalar 立即加载最新规范 |

### 5.3 原子发布、并发锁、健康检查与回滚加固

```text
/var/www/portsip-kb/
├── releases/
│   ├── 20261224-101500-a1b2c3d/
│   │   ├── build/              # Docusaurus 静态产物
│   │   ├── redirects.map       # 本版本配套 Nginx 重定向表
│   │   └── RELEASE_META.json   # commit SHA、构建时间、校验和
│   └── ...
├── current -> releases/20261224-101500-a1b2c3d   # 当前生效版本软链
├── previous -> releases/20261223-180000-9f8e7d6  # 上一成功版本软链
└── shared/assets-cache/                           # 保留上一版哈希 JS/CSS，防跨版本旧标签页报错
```

1. **双重并发防护**：
   - GitHub Actions `deploy-prod.yml` 配置 `concurrency: { group: portsip-kb-deploy, cancel-in-progress: false }`，避免连续推送并发抢写；
   - Debian 13 服务器侧，**自动发布、手动 `sync-portsip-kb deploy`、一键 `sync-portsip-kb rollback` 统一通过 `flock -x /var/lock/portsip-kb-deploy.lock` 串行互斥**。
2. **激活前校验与配置联动**：
   - 产物上传后，先核对 `RELEASE_META.json` 与关键产物完整性（`index.html`、`404.html`、7 份 `openapi/*.json`）；
   - 将本版本的 `redirects.map` 原子链接至 `/etc/nginx/conf.d/portsip-kb-redirects.map`（或经专用受限 sudo 命令安装）并执行 **`nginx -t`**；
   - 仅当 `nginx -t` 通过后，先记录当前 `current` 为 `previous`，再 `ln -sfn` 原子切换 `current` 并 `systemctl reload nginx`；
   - 立即执行本机健康检查（探测 `/`、抽检核心文档、1 条 API 深链、1 条退役 301 与 1 条随机 404 负例）；**任一项失败立即自动回切 `previous` 并重载旧 `redirects.map`**。
3. **安全清理与旧哈希资源保留**：
   - 清理旧版本目录时，**显式排除 `readlink -f current` 与 `readlink -f previous`**，保留最近 5 个成功版本；
   - 每次切换前将上一版的 `/assets/` 哈希 chunk 合并保留一周期，防止正在浏览旧标签页的用户点击站内路由时因旧 chunk 被删而报错。

### 5.4 DNS、HTTPS 预签发与务实 SEO 切换策略

- **提前准备正式域证书（DNS-01）**：在 `support.portsip.com` DNS 仍指向 GitBook 期间，通过 Let's Encrypt **DNS-01 验证**（或沿用现有有效证书）提前在 Debian 13 配妥 `support.portsip.com` HTTPS 证书；
- **切换前模拟正式域名验收**：使用 `curl --resolve support.portsip.com:443:<DEBIAN_IP>` 与本机 hosts 指向新服务器，完整验证 TLS 证书、`<link rel="canonical">`、`sitemap.xml`、`robots.txt` 与全部 301 跳转无误后，再修改公网 DNS；
- **测试站（`docs.portsip.com`）防提前收录注意事项**：Google 官方指出，若在 `robots.txt` 中 `Disallow: /`，爬虫可能因无法抓取页面而看不到 `X-Robots-Tag: noindex`。因此：
  - 若希望避免搜索引擎索引，**最稳妥做法是在 `docs.portsip.com` 启用 HTTP Basic Auth 或公司 IP 白名单访问控制**，并同时返回 `X-Robots-Tag: noindex, nofollow`；
  - 切换完成后，`support.portsip.com` 立即放开抓取，`docs.portsip.com` 改为全站 `return 301 https://support.portsip.com$request_uri;`（保留路径与查询参数）；
- **切换后观察期**：保留 GitBook 原站点至少 **1 周**，每日巡检 Nginx 404 日志与 Google Search Console 覆盖率，并提前演练过**新站版本回滚**与 **DNS 回切 GitBook** 两套应急预案（不做“零 SEO 波动”的绝对承诺，但确保可观测、可秒级回退）。

---

## 6. 试迁门禁、量化验收标准与务实排期

### 6.1 试迁先行门禁（Pilot Gate，必过才启动全量迁移）

在全量转换 405 篇文档与 1,096 条 API 子路径前，先选取最小闭环样本在**真实 Debian 13 + Nginx** 静态服务中完成端到端跑通（依赖 Phase 1 已就绪的最小可用发布与回滚链路）：
1. **首页 `/`**（验证 1:1 `docs.nats.io` 布局、字体、无重复路由及测试站 `X-Robots-Tag` 响应头）；
2. **4 篇实测重名文档**（`3-tenant-management (1).md`、`3-tenant-management.md`、`cdr.md`、`cdr (1).md`，核对 URL 与页面正文标题完全一致）；
3. **2 篇互补语法样本**（因旧库 3 篇含 Tabs 的文档均不含 Hint/Figure，故拆分为两篇分别覆盖）：
   - `development-portsip/call-control-api.md`（验证 7 组复杂 `<Tabs>` 与代码块）；
   - `portsip-communications-solution/portsip-pbx-administration-guide/1-installation-of-the-portsip-pbx/installation-of-portsip-pbx-v22.3/install-im-service.md`（验证 `{% hint %}`、`<figure>` 图片与代码块）；
4. **2 个 API 版本的深层子路径及 Scalar 锚点实测**（`v22.9.2` 的 `by-operation` 深链、`/get-started/schema`、`/models` 模型总览页，以及 `v22.9` 的 `by-tag` 深链 `/administrations` 与 `/models`，实测验证实际存在的 4 类旧路径定位行为，确保直达与 F5 刷新均不回退版本首页；单个数据模型直接基于 OpenAPI Schema 在 Scalar 内检验，不额外创造旧站 URL）；
5. **1 条退役路径**（`/version-22.1/...` 单跳 301）+ **1 条未来版本负例**（`/version-22.10` 不被误跳）+ **1 条随机不存在路径**（返回真 404 且校验响应头）；
6. **1 次真实自动发布 + 1 次 `sync-portsip-kb rollback` 演练**（验证共享锁与原子切换）。

### 6.2 上线前 10 项强制验收矩阵

| # | 验收项目 | 量化目标 | 验证方法 |
| :-: | :--- | :--- | :--- |
| 1 | 保留原地址（普通页 406 + API 入口 7 + API 子页 1,096） | **1,509 / 1,509** | 对照冻结基线禁用自动跟随探测 HTTP 200 |
| 2 | 退役 API 路径重定向（v22.0 / v22.1） | **656 / 656** | 单跳 301 至 `/development-portsip/rest-apis`，终点 200；`v22.10` 不误跳 |
| 3 | 协议别名路径（EULA / SDK） | **2 / 2** | 单跳重定向至规范 FAQ 正文页，终点 200 |
| 4 | 非预期 404 及负例检查 | **0 非预期 404** | 随机不存在 URL 必须返回真 HTTP 404（含自定义 404 页） |
| 5 | 页面内容错配（含 60 组差异项与 1,096 API 深链定位） | **0** | 核对 H1/标题/关键锚点/canonical；API 深链浏览器实测直达目标 |
| 6 | 重复路由 | **0** | `onDuplicateRoutes: 'throw'` 构建通过 |
| 7 | 内部断链及失效锚点 | **0** | `onBrokenLinks: 'throw'` + `onBrokenAnchors: 'throw'` 构建通过 |
| 8 | GitBook / Firebase 图片与外链残留 | **0** | 静态扫描 `~gitbook/image`、`firebasestorage` 与断图 |
| 9 | Scalar 多版本交互与下载 | **7 / 7** | 7 份正式 OpenAPI JSON 交互导航、下载文件内容与版本一一核对 |
| 10 | 全文搜索、自动发布与回滚演练 | **全部通过** | 生产构建 `Ctrl+K` 覆盖 22.x/16.x/12.x/同名标题/API 操作；自动/手动/回滚实测通过 |

### 6.3 务实实施排期（合计 7 ~ 12 个工作日，试迁后微调）

| 阶段 | 核心工作内容 | 预计工期 |
| :--- | :--- | :--- |
| **Phase 1：骨架、主题与最小可用 CI/CD（MVP）** | 初始化 `portsip/portsip-kb`（Docusaurus v3 + TypeScript）、1:1 `docs.nats.io` 主题与 6 卡片首页；**提前落地最小可用自动发布、服务器 `flock` 共享锁、`sync-portsip-kb rollback` 与 `docs.portsip.com` 真实 Nginx 试迁环境（含响应头片段）** | **1.5 ~ 2.5 个工作日** |
| **Phase 2：Scalar、5 类 API 深链实测与试迁门禁** | 接入 7 份正式 OpenAPI JSON、实测确认 Scalar 锚点与定位机制、生成 `data/api-legacy-routes.json`（含 `model-index`）、开发 `portsip-api-compat-routes` 与 `<ScalarLegacyRoute />`，**完整跑通 §6.1 全部 6 项试迁门禁（含自动发布/回滚演练）** | **2 ~ 3 个工作日** |
| **Phase 3：全量文档迁移与图片治理** | 完成 AST 迁移脚本、人工复核 60 组路径差异固化 `data/url-manifest.json`、全量转换 405 篇文档与图片压缩/本地化、公开库敏感信息脱敏扫描 | **2 ~ 3 个工作日** |
| **Phase 4：全量 URL、内容与搜索验收** | 对照冻结基线执行 2,165 条 URL + 2 条协议别名 + 内容身份 + 锚点 + 各位置 `X-Robots-Tag` 响应头 + 生产构建 `Ctrl+K` 全量自动化回归 | **1 ~ 2 个工作日** |
| **Phase 5：生产加固、DNS-01 证书与正式切换** | 生产级发布加固（旧哈希资源留存、健康检查自动回切）、DNS-01 预签发 `support.portsip.com` 证书与 `--resolve` 验收、正式切 DNS、`docs.portsip.com` 301 及 1 周观察巡检 | **1 ~ 1.5 个工作日** |
| **合计** | — | **7.5 ~ 12 个工作日** |
