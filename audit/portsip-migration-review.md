# PortSIP 文档迁移方案 V2 审核意见

2026-12-17 · [原方案](portsip-docusaurus-migration-plan.md) · [URL 审核清单](portsip-url-audit.json)

**建议有条件通过技术选型，先做小规模试迁。** 保留 Docusaurus v3、单文档实例、多侧边栏、显式 slug、Scalar 和 Debian 13 + Nginx。V2 尚未说明如何保住 1,096 条现役 API 子路径，迁移统计也漏了两篇文档。建议先解决下列三项阻塞问题，再承诺切换日期。

## 一、切换前必须解决

### 1. 保留 API 子路径（原方案 §2.4、§3）

从旧站 [sitemap 索引](https://support.portsip.com/sitemap.xml) 获取[页面清单](https://support.portsip.com/sitemap-pages.xml)，按路径去重，首页计为 `/`。本次快照分布如下。

| 路径类别 | 数量 | 建议验收条件 |
| --- | ---: | --- |
| 首页及版本入口以外的普通页面，含手写 API 指南 | 406 | 原址 200，页面身份正确，首页单独验证 |
| 七个保留版本入口 | 7 | 原址 200，Scalar 加载对应版本，能导航和下载 JSON |
| 七个保留版本的子路径 | 1,096 | 原址 200，直达对应指南、分组、操作或模型 |
| 退役的 v22.0、v22.1 全部路径 | 656 | 单跳 301 到 `/development-portsip/rest-apis`，终点 200 |
| **合计** | **2,165** | **1,509 条保留原址，656 条按批准规则跳转** |

子路径分别为 v22.9.2 的 766 条、v22.9 的 57 条、v22.8 的 51 条、v22.6 的 57 条、v22.5 的 56 条、v22.3 的 56 条和 v22.2 的 53 条。实测 [Schema](https://support.portsip.com/development-portsip/rest-apis/version-22.9.2/get-started/schema)、[Retrieve Network Configurations](https://support.portsip.com/development-portsip/rest-apis/version-22.9.2/administrations/retrieve-network-configurations) 和 [v22.9 Administrations](https://support.portsip.com/development-portsip/rest-apis/version-22.9/administrations) 均返回 200。

建议先用 v22.9.2 和 v22.9 验证两种层级。每个版本按 [Scalar 多实例说明](https://scalar.com/products/api-references/integrations/docusaurus) 设置独立的插件 ID 和路由。另建旧路径与版本、内容类型、目标标识的映射。操作按版本及 HTTP 方法和 API 路径核对，指南和模型单独核对。为旧路径生成轻量入口，复用对应版本的渲染组件。没有等价目标的指南保留正文。浏览器测试直接打开、刷新及站内跳转后选中的内容，统一落到版本首页应判失败。

退役规则只匹配完整版本段，例如 Nginx `map` 对 `$uri` 使用 `~^/development-portsip/rest-apis/version-22[.][01](?:/|$)`。测试 v22.1 本身、子页及未来 v22.10，防止误跳。概览页源文件只有标题，应补上七版入口和手写指南链接，便于旧书签用户继续查阅。

### 2. 修正源文件清点与路由归属（§1、§2.1、§2.3、§4.1）

本地共 1,254 个 Markdown 文件。去掉 SUMMARY.md 本身，目录引用 1,069 个不同文件，另有 184 个未列入目录。排除退役版本后剩 413 项，其中 7 项是版本占位页，1 项是首页，另有 405 项普通文档。建议用 Markdown 语法树提取链接并断言文件存在。

| SUMMARY.md 行号 | 源文件末段 | 旧站实际页面 | 路径末段 |
| ---: | --- | --- | --- |
| 27 | `3-tenant-management (1).md` | [Managing Tenants](https://support.portsip.com/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management) | `3-tenant-management` |
| 29 | `3-tenant-management.md` | [Password and Sign-In Security](https://support.portsip.com/portsip-communications-solution/portsip-pbx-administration-guide/3-tenant-management/3-tenant-management-1) | `3-tenant-management-1` |
| 110 | `cdr.md` | [Call History](https://support.portsip.com/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/call-history) | `call-history` |
| 111 | `cdr (1).md` | [CDR](https://support.portsip.com/portsip-communications-solution/portsip-pbx-administration-guide/20-cdr-and-call-recordings/cdr) | `cdr` |

以上四页已抽查线上标题。第 27、111 行的目标用尖括号包裹，简单提取会漏掉。按文件名生成路径，还可能把另外两篇放在错误地址，HTTP 检查却照常通过。

- 附件的 413 组候选对应关系中，有 60 组与简单文件路径推导结果不同。先复核这 60 组，再对全部页面核对标题、章节和关键锚点。目录顺序仅用于提出候选映射，不能直接用于生产。
- 首页只由 `src/pages/index.tsx` 生成，把旧版 What is PortSIP? 内容整合进首页或提供清晰的阅读入口。七个版本 README 只作目录元数据。构建开启 `onDuplicateRoutes: 'throw'`，防止首页和版本页被重复生成。参见 [Docusaurus 首页规则](https://docusaurus.io/docs/docs-introduction#docs-only-mode)与[配置说明](https://docusaurus.io/docs/api/docusaurus-config#onduplicateroutes)。
- §2.3 示例中的标题应写成 `title: "Backup and Restore: An Essential Guide"`。使用 YAML 序列化器生成 frontmatter，避免标题中的冒号破坏解析。
- 抽查旧版 [EULA](https://support.portsip.com/license-agreement/portsip-software-end-user-license-agreement) 和 [SDK 协议](https://support.portsip.com/license-agreement/portsip-sdk-license-agreement) 均为 307，指向各自 FAQ 正文。两条旧地址应独立列入验收清单，按项目要求保留可访问路径，明确规范页。避免两份协议分别维护。

### 3. 按真实 Nginx 环境验收（§2.4、§5.4）

[Docusaurus 的 trailingSlash 配置](https://docusaurus.io/docs/api/docusaurus-config#trailingslash)设为 false 后，普通页面通常输出为 `foo.html`。建议单独处理首页，在页面 location 用 [try_files](https://nginx.org/en/docs/http/ngx_http_core_module.html#try_files) 查找 `$uri.html` 和实际文件，未命中返回 404。测试既有同名目录又有 HTML 的父页、含点号版本号、图片、JSON 及不存在的路径。不要把所有请求回退到首页。

预发布就应加载生产同款重定向表。校验脚本先禁用自动跟随，核对首跳状态和 Location，再检查终点、页面身份、canonical 和锚点。加入随机不存在的路径作为负例。切换前冻结旧站快照并复扫增量，切换后继续使用已归档基线，避免新站拿自己的 sitemap 自证完整。

## 二、上线前的运维和内容检查

| 项目 | 建议 |
| --- | --- |
| HTTPS 与切换 | DNS 仍指向 GitBook 时，提前落实 [DNS-01 验证](https://letsencrypt.org/docs/challenge-types/#dns-01-challenge)或现有有效证书。用正式域名定向访问新服务器，验证 TLS、canonical、sitemap、robots 和跳转，再改 DNS。保留旧站观察一周，分别演练新站版本回滚与 DNS 回切。 |
| 测试站收录 | 按要求同时使用禁止抓取和 noindex 响应头。Google [说明](https://developers.google.com/search/docs/crawling-indexing/block-indexing)指出禁止抓取可能令爬虫看不到 noindex。若要求严格限制公开访问，增加访问控制。切换后检查正式站允许抓取，测试域名 301 保留路径和查询参数。 |
| 发布一致性 | [GitHub Actions 并发控制](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/control-workflow-concurrency)配合服务器共享锁，覆盖自动、手动和回滚。激活前校验产物和提交版本。记录当前与前一成功版本，健康检查通过后再清理，保留最近五版并保护正在使用的目录。 |
| Nginx 规则与缓存 | 方案只上传 build/，还需说明 deploy/redirects.map 如何安装、校验、重载和回滚。仅带内容哈希的文件设一年 immutable，同名更新的图片应重新验证。保留旧页面仍会请求的哈希资源，测试跨版本打开旧标签页。 |
| 内容与搜索 | 构建应无断链、重复路由和失效锚点。用真实生产构建测试 Ctrl+K，覆盖 22.x、16.x、12.x、同名标题和 API 操作。确认动态 API 内容能被检索。另查图片离线可用性、代码复制、表格和标签页。 |
| 公开仓库 | 首次公开前检查 Markdown、截图、JSON 示例和下载链接中的凭证与客户数据。外部 PR 构建不接触部署密钥。七份规范到位后验证下载内容与版本一致，交互测试使用隔离环境和测试凭证。 |

## 三、建议的试迁通过条件

先验证上述四篇重名页面、首页、一个含标签页的长文、两个版本的 API 深链和一个退役地址。用实际 Nginx 静态服务验收直达、刷新、搜索、发布与回滚。试迁通过后再全量转换，用实测耗时修订 V2 的 4 至 5 天排期。正式切换前要求清单无未映射项、无错误落页、无意外重定向或 404，且七个版本全部通过交互和下载检查。

**审核边界**　本次核对了 V2、本地旧库和完整旧站 sitemap，抽查了部分线上页面。附件记录了旧站路径和候选源文件，未逐页验证全部正文。当前目录没有可构建的站点、七份正式 JSON 或新站 Nginx 配置，尚未执行新站构建和切换验收。
