# PortSIP 文档迁移 Phase 1 审核

2026-12-18 · V3.1 冻结基线 · 审核对象为 `D:\repos\portsip-kb` 的本地工作树，当时 main 尚无提交。

**站点骨架和本地构建通过。部署链路暂缓验收。** 可以并行开发 Scalar 试验组件。先修复 Nginx 启动、回滚和权限问题，再接入真实服务器。正式生成 API 映射前确认版本差异。保留真实 Debian 13 试迁门禁。

## 1. 真实部署前的阻塞项

### P0 · 按手册安装，Nginx 无法加载重定向表

涉及 `deploy/DEBIAN13_SETUP.md:50–69`、`deploy/redirects.map:10–19`、`deploy/nginx-staging.conf:34`、`deploy/nginx-prod.conf:37`。

检查 [Debian 13 nginx-common 软件包](https://deb.debian.org/debian/pool/main/n/nginx/) 的 1.26.3-3+deb13u12 默认配置，发现它加载 `conf.d/*.conf` 和 `sites-enabled/*`。手册安装的文件以 `.map` 结尾，两份站点配置都直接访问其中定义的变量。用相同版本的 Windows Nginx 在本机重现如下。

| 临时配置 | nginx -t 结果 |
| --- | --- |
| 按手册将表装在 conf.d，保留 *.conf 匹配规则 | 失败，unknown "portsip_redirect_target" variable |
| 显式加载表，默认桶大小 32 | 失败，could not build map_hash |
| 显式设置桶大小 64 | 同样失败 |
| 显式加载表，桶大小 128 | 通过 |

建议在可信的服务器配置中安装一个由 root 管理的 `/etc/nginx/conf.d/portsip-kb-map.conf`，在 http 上下文里加载一次。若主配置已设置桶大小，直接调整现有设置。参见 [Nginx map 模块](https://nginx.org/en/docs/http/ngx_http_map_module.html#map_hash_bucket_size)。

```nginx
map_hash_bucket_size 128;
include /etc/nginx/conf.d/portsip-kb-redirects.map;
```

这段配置解决加载问题。真实发布前还应按下文隔离上传权限，避免特权进程直接加载可由上传账号改写的配置。

### P0 · 失败路径会留下错误的 current 或丢失 previous

涉及 `deploy/sync-portsip-kb.sh:119–155`。在 Git Bash 中保留切换与健康检查的控制流，用内存变量代替链接，用模拟函数代替系统服务、文件操作和 HTTP。已有版本时初始状态为 current=A、previous=B、map=A，候选为 C。

| 模拟场景 | 脚本退出后的状态 | 影响 |
| --- | --- | --- |
| 正常发布 | C / A / C | 正常 |
| 有旧版本，nginx -t 失败 | A / B / A | 原状态保留 |
| systemctl reload nginx 返回失败 | C / A / C | 进程退出，未进入回滚，旧进程可能仍持有旧规则 |
| 新版首页返回 500 | A / A / A | 首页恢复，原有回滚目标 B 丢失 |
| 首次发布，nginx -t 失败 | 无 / 无 / C | 启动时的原始表未恢复 |
| 首次发布，健康检查失败 | C / 无 / C | 失败版本仍生效，日志却称已回滚 |

建议在变更前记录三处链接及首次安装时的普通文件状态。把链接替换、重载失败、健康检查失败纳入同一恢复逻辑。成功并确认实际响应版本后再更新 previous。恢复后重复检查，失败时单独告警。首次发布无可用旧版时回到预置维护页或未激活状态。使用 A → B 成功、C 故障、再回滚的演练验证结果。Nginx [重载期间可能同时存在新旧工作进程](https://nginx.org/en/docs/control.html#reconfiguration)，建议通过随构建发布的版本标识确认响应归属。

### P0 · 缩小发布账号的权限范围

涉及 `deploy/DEBIAN13_SETUP.md:17–20,47–60`、`deploy/sync-portsip-kb.sh:42–52,128,159–198`。手册将整个发布目录交给上传账号，同时允许它免密以 root 调用脚本全部子命令。脚本直接加载该账号可改写的 Nginx 配置，手动同步还可能以 root 执行项目安装和构建。

建议上传账号仅写独立 incoming 目录。由受限、root 管理的激活程序校验 release ID、真实路径、文件类型、元数据与校验值，复制到上传账号不能改写的正式版本目录。重定向表宜由可信模板和受限的源路径、目标路径数据生成。构建交给非特权账号，自动发布仅授予必要的激活权限。验收时确认上传账号不能修改已激活版本、Nginx 指令和回滚目标。

## 2. 路由、搜索与页面

以下 HTTP 结果来自临时加入上述 map 配置后的本地 Nginx。未改写仓库。

| 检查 | 结果与建议 |
| --- | --- |
| 种子页 | 9 篇中 8 篇的 slug 在冻结清单中。旧站 [Apps 正式地址](https://support.portsip.com/apps-guides/portsip-one-desktop-app) 返回 200，新构建原址 404。多一层目录的 [旧别名](https://support.portsip.com/apps-guides/portsip-one-app/portsip-one-desktop-app) 在线返回 307，本地却是 200。修正 `docs/apps-guides/portsip-one-app/portsip-one-desktop-app.md:3` 和 `docusaurus.config.ts:174`。磁盘路径和 sidebar 的文档 ID 可以保留。另将实测别名列入补充回归。 |
| 首页导航 | `src/pages/index.tsx:55–58` 的 Tutorials & Integrations 打开 Desktop App。建议补一个 `/portsip-communications-solution/tutorials` 种子页并链接过去。Developers 与 REST API 目前也指向同一页。 |
| 搜索 | 浏览器 Ctrl+K → Twilio → 查看全部 → Twilio SIP Trunk 成功。插件生成 `/search/?q=Twilio`，直接请求返回 404，`/search?q=Twilio` 返回 200。实际产物为 search.html。两套站点配置可加下方精确重写。 |
| 退役 API | 656 条实际 HEAD 请求均返回 301，Location 指向正确的同站 REST 概览，概览返回 200。v22.10 和随机地址均为真实 404。另对 1,509 条保留路径离线匹配退役正则，误命中 0 条。 |
| 协议别名 | 2 条均返回 301，两个 FAQ 终点目前均为 404。作为后续内容迁移待办，在全量验收前补齐单一正文。 |
| 测试站响应头 | 首页、Apps 种子页、REST 概览、JS、图片、OpenAPI JSON、301 和 404 均观察到 noindex, nofollow。哈希 JS 一年缓存、图片一小时缓存、HTML 和规范 no-cache 符合预期。 |

临时验证通过的搜索修复如下。浏览器保留原始查询串，实测 GET 返回 200、内容与 search.html 相同，且带测试站响应头。

```nginx
location = /search/ {
    rewrite ^ /search last;
}
```

**视觉检查。** 浏览器中 1440px 视口为 1320px 容器、三列两行、48px 首页标题。390px 为单列。Twilio 文章标题为 40px、品牌蓝，正文 16px。亮暗切换有效。1024px 时 PBX Guide、SIP Trunks、REST API 链接换行，链接高约 61px，固定导航栏高 60px。建议提早折叠导航或收起搜索框。对照原型，顶部六个入口缺少描边图标，`src/css/custom.css:52–61` 只设置了导航高度和字重。

## 3. OpenAPI 版本核对

七份 JSON 的团队原件、仓库文件、构建副本均逐字节一致，均声明 OpenAPI 3.1.0。与旧站各版本引用的 GitBook 规范相比，三份逐字节一致，四份存在差异。v22.2 按旧库 SUMMARY.md 的规范标识取得，另六份来自对应页面的公开下载链接。

| 版本及旧站规范 | 旧站 / 本地 info.version | 旧站 / 本地操作数 | 比较结果 |
| --- | --- | ---: | --- |
| [22.9.2](https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/22-9-2.json) | 22.9 / 22.9 | 709 / 709 | 完全一致 |
| [22.9](https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/version22-9.json) | 22.8 / 22.9 | 707 / 709 | 本地多两个 CDR POST 操作，另有 33 个共有操作的定义不同 |
| [22.8](https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/pbx228.json) | 22.8 / 22.8 | 698 / 698 | 完全一致 |
| [22.6](https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/Version226.json) | 22.6 / 22.6 | 674 / 674 | 完全一致 |
| [22.5](https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/225.json) | 22.4 / 22.5 | 657 / 657 | GET /ms365/groups/{id}/members 与 GET /ms365/groups/{id}/{type} 不同，另有 4 个共有操作定义不同 |
| [22.3](https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/v2230113.json) | 22.3 / 22.3 | 638 / 638 | GET /ivrs 的 responses 不同 |
| [22.2](https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/22-2-7-2.json) | 22.0 / 22.2 | 567 / 568 | 本地多 GET /user/sessions。327 个共有操作有字段差异，其中 249 个仅 x-subcategory 不同 |

[机器可读的逐接口差异及完整 SHA-256](portsip-phase1-openapi-diff.json)以方法和路径配对。字段差异包括说明文字与扩展字段，不直接等于破坏性变更。

**建议保留团队原件，记录版本选择依据。** 两个本地 22.9 系列文件都匹配线上 22.9.2。旧站 22.9 和 22.9.2 的规范确实不同。先由 API 负责人确认四份差异是否属于有意发布的修订，再锁定各版本哈希、对外版本名和下载内容。不要单靠 info.version 生成路由。冻结清单中的 v22.9.2 有 709 条操作候选路径，与本地操作总数相同，仍需逐项核对方法、路径和实际定位。

## 4. 发布链路的后续修正

- **健康检查与生产域名。** `deploy/sync-portsip-kb.sh:23–25,67–92,169` 默认探测 docs 域名并要求首页 200。正式配置第 21 行会将该域名跳转至 support，照默认值会触发误回滚。测试站启用 Basic Auth 也需要安排受控探测。按服务器可信环境选择域名并核对 RELEASE_META.json，恢复 TLS 验证，检查 Location、终点、版本标识、正文与 API 样本。
- **工作流输入与主机校验。** `.github/workflows/deploy-prod.yml:8–11,43,54–63,75` 手动参数默认为测试域名，会覆盖环境变量。限定允许的环境和分支，将值通过环境变量交给 JSON 序列化器。用预先核验的服务器公钥校验 SSH 主机身份。参见 [GitHub Actions 安全建议](https://docs.github.com/en/actions/reference/security/secure-use) 和 [OpenSSH 手册](https://man.openbsd.org/ssh-keyscan.1)。
- **历史资源与清理。** `deploy/sync-portsip-kb.sh:55–64,95–116` 每次复制上一版全部资源，上一版也含更早的资源，会逐代累积。按构建时的资产清单保留一代。清理只统计成功发布的版本，排除上传中和失败目录。status 当前为无锁读取。
- **仓库文档。** 三份审核与方案文件已归档在 audit/，与原件一致。AGENTS.md 第 11–14 行仍链接到仓库根目录，原型文件也未随仓库提供。建议改为可访问的位置，并为 shell 脚本指定 LF。
- **公开前检查。** 初筛在六份规范的示例、描述与地址字段发现私网地址格式，不能据此判断为真实客户信息。发布前完成来源核对和脱敏审查。此次初筛不能替代完整的敏感数据审计。

## 5. 验证范围

在隔离副本使用 Node 26.15.1、npm 11.21.3 和正式域名执行 npm ci、npm run typecheck、npm run build，均成功。正式构建及现有测试构建各 12 个 HTML 的 canonical 均指向各自域名。构建未报告断链、坏锚点或重复路由。Git Bash 语法检查和两个工作流 YAML 解析通过。

HTTP 检查使用经[官方签名](https://nginx.org/en/pgp_keys.html)验证的 [Nginx for Windows 1.26.3](https://nginx.org/en/download.html)，临时适配本机文件路径、回环 HTTP 监听和站点配置通配符，省略 TLS，保留站点路由逻辑。没有运行真实 GitHub Actions、Debian 13、systemd、SSH 部署、TLS 或 DNS 切换。正式验收仍需在目标环境完成。
