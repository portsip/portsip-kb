# PortSIP 文档迁移 Phase 1.1 复核

2026-12-18 · V3.1 冻结基线 · 审核对象为 `D:\repos\portsip-kb`，main 尚无提交。部署脚本 SHA-256 前缀为 `086460e7ce0b`，发布工作流为 `53d07dad4743`，主题 CSS 为 `6827b9880800`。

**建议继续 Phase 2 的本地 Scalar 试验，暂缓接入特权发布和正式冻结全部映射。** Phase 1 的 Nginx 启动问题、Apps 路径、教程落页和搜索刷新均已修复。还需处理发布包校验、失败恢复、配置生效验证和手机导航。

## 1. 先处理的发布风险

### P0 · 让校验与发布使用同一份受控副本

涉及 `deploy/sync-portsip-kb.sh:122–161,372–406,428–453` 和 `.github/workflows/deploy-prod.yml:63–89`。

上传目录归 docs-deploy 所有。脚本先在该目录检查文件，再以 root 身份重新从该目录复制。两次读取之间输入仍可变化。复制后没有在私有目录复验文件类型、完整性和清单。校验表缺失时脚本继续执行，手动发布也没有生成该表。

实测将健康检查主机设为 support，向校验函数传入标为 docs、无 SHA256SUMS 的测试包，返回码为 0。该测试只调用校验函数。CI 中的摘要命令只覆盖 3 个元数据文件、2 个 HTML、7 份规范。本次独立构建有 172 个文件，仅 9 个构建文件在上述摘要范围内。工作流的 “signed” 命名也超出了现有能力，包内自带的摘要无法独立证明来源。

**修复与验收**

- 先将输入安全导入上传账号不可改写的私有目录，仅接收常规文件和目录，拒绝链接及特殊文件。在受控副本上完成所有校验、生成 map 和激活。手动构建使用独立暂存目录。
- CI 与手动构建共享完整清单规则。缺失、多余、越界、类型不符和摘要不符均应在切换前失败。由服务端从实际构建文件核算资产列表。
- 核对 releaseId、提交、来源分支和目标站点。生产域名不接受测试站 canonical。手工触发的 workflow 应约束生产可用分支。若需要证明产物确实由指定工作流构建，增加独立的签名或[构建来源证明](https://docs.github.com/en/actions/concepts/security/artifact-attestations)并在服务器验证。

### P0 · 提交之前的写入错误没有统一恢复

涉及 `deploy/sync-portsip-kb.sh:268–370`。用 A 表示原 current，B 表示原 previous，C 表示候选。脚本已覆盖 nginx -t、reload 和健康检查显式失败。以下是另外三项独立模拟结果。

| 额外场景 | 实际结果 | 预期 |
| --- | --- | --- |
| current 链接更新失败 | 退出 1，磁盘状态 A / B / C，map 已指向 C | 恢复 A / B / A |
| previous 链接更新失败 | 退出 1，状态 C / B / C，C 未写入 .activated | 恢复 A / B / A，或通过持久事务记录完成一致提交 |
| 301 跳到另一个主机的同名路径 | 健康检查通过并提交 C | 拒绝错误目标并恢复 |

其中磁盘状态顺序为 current / previous / map。脚本启用 `set -e`，但只在三个显式判断中调用恢复函数。第 333 行的条件清理还会在没有备份文件时使恢复函数返回非零，复测中第 4–6 项恢复了链接，却未输出随后的最终错误原因。

**建议**在首次变更前启用统一的失败清理，保存原状态和提交标记。覆盖链接更新、.activated 写入、命令异常和可捕获的中断。中断后下一次启动应能够识别并恢复未完成的事务。提交后区分清理告警与发布失败。恢复函数单独处理恢复失败，显式返回状态。测试时比较三处链接、成功标记、旧版可访问性和退出码。

### P1 · 静态版本文件不能证明 Nginx 已切换配置

涉及 `deploy/sync-portsip-kb.sh:182–233`、`deploy/nginx-staging.conf:23,44–48`、`deploy/nginx-prod.conf:33,47–51`。

在同一个本机 Nginx 进程上，仅将临时 release-meta.json 内容从 A 换成 B，未 reload，HTTP 已返回 B。站点 root 始终经过 current，旧进程也能读到新静态文件。Nginx [重载流程](https://nginx.org/en/docs/control.html#reconfiguration)允许旧工作进程继续服务已有连接。

建议保留静态版本检查，并增加由服务器可信模板写入、仅随 Nginx 配置重载变化的版本标识。通过新连接限时重试，两个版本都匹配后才提交。301 应精确核对协议、主机、端口和路径，再验证同一终点。当前第 220 行仅比较路径后缀，第 224 行会另行请求本机固定地址。Phase 2 样本就绪后补一篇核心文档和一个 API 深链的响应验证。

### P1 · 手动发布和运维手册

- `deploy/sync-portsip-kb.sh:416–430` 使用 docs-builder 完成 Git 和 npm 操作后，又以 root 读取该用户的仓库 SHA。标准多用户环境可能触发 [Git 所有权检查](https://git-scm.com/docs/git-config#Documentation/git-config.txt-safedirectory)。建议在同一构建用户下读取并校验提交。安装手册需补充该用户可用的 Node/npm 和 PATH 验证，手动 SITE_URL 与 CI 使用相同的允许列表。
- `deploy/sync-portsip-kb.sh:465–483` 的 status 增加了共享锁，但空目录和排序最后一个版本未激活时，独立运行 cmd_status 均返回 1。应显式返回成功，并单独处理真实 I/O 错误。
- `deploy/nginx-staging.conf:27` 提示使用 HEALTHCHECK_AUTH_FILE，实际配置与脚本读取 HEALTHCHECK_CURL_CONFIG。统一后演练 Basic Auth。若从旧安装升级，还需检查既有目录与 sudoers 的实际权限。

## 2. 页面与 Nginx 复验

| 项目 | 实测 |
| --- | --- |
| 独立构建 | Node 26.15.1 临时副本 npm ci、typecheck、正式域名 build、bash -n 全通过。13 个 HTML 的 canonical 均为 support 域名。 |
| URL | 10/10 个种子 slug 在冻结清单内。Apps 原址 200，旧嵌套路径 301 到原址。教程卡片打开 Tutorials & Integrations。 |
| 搜索 | 浏览器 Ctrl+K 搜索 Desktop 打开正确的 Apps 页。预发与生产站点配置直接 GET /search/?q=Twilio 均为 200，正文与 search.html 字节相同。 |
| Nginx | 随仓库提供的 map 和脚本根据 JSON 生成的 map 均通过 nginx -t。两套站点配置分别核对 656/656 条退役地址，均单跳到正确同域概览，概览 200。v22.10 与随机路径均 404。 |
| 响应头 | 预发抽查首页、文档、搜索、REST、JS、图片、规范、版本探针、301 和 404，均带 noindex, nofollow。生产内容站点抽查无该头。版本探针两侧均 no-store, no-cache。 |
| 待迁内容 | 两个协议别名的 FAQ 终点当前仍为 404，全量迁移后需再验收。 |

**P1 · 手机导航回归。** `src/css/custom.css:71–81` 在所有尺寸对六个链接设置 inline-flex，覆盖移动端隐藏规则。390px 视口下实际可用 375px，导航和页面滚动宽度均达到 729px。汉堡按钮与桌面链接同时显示，搜索控件压在链接上。1024px 已单行，但品牌名显示为 “P…”，搜索提示被压缩，链接字号降为 14px。

建议把六个桌面链接的布局规则限定到桌面断点。先收起快捷键提示、缩小非必要间距，必要时提前进入折叠菜单。复测 390、768、996、997、1024、1280 和 1440px，确保无横向滚动，搜索和菜单可操作。主导航按 V3.1 保持 16px。

**P2 · 引用和回归测试。** 六份 audit 文件均与规划目录原件一致。仓库 AGENTS.md 第 57 行仍引用根目录的 docs-portsip-preview.html，应指向 audit/。仓库未找到八场景测试入口，两个工作流也未调用该测试。建议将测试提交到仓库并接入 Linux PR 检查。

## 3. OpenAPI 冻结建议

七份团队原件、仓库 JSON、独立构建产物逐字节一致。重新读取五个相关版本的公开规范，与[上次审核的哈希和差异清单](portsip-phase1-openapi-diff.json)吻合。以下建议仅用于试迁选版，未覆盖文件。

| 版本 | 试迁建议 | 冻结前核对 |
| --- | --- | --- |
| 22.9.2 | 沿用团队原件，709 个操作 | 与旧站对应规范完全相同，保留两条新增 CDR 操作。 |
| 22.9 | 使用[旧站 22.9 快照](https://openapi.gitbook.com/o/-Milm6kpClvXEV3eN1Iv/spec/version22-9.json)作为兼容性对照和试迁输入，707 个操作，SHA-256 前缀 bbb237618b93 | 优先取得确认的 22.9.0 历史发布件。旧站 info.version 为 22.8，需记录其与发布标签的关系。不能只删除两个操作，另有 33 个共有操作存在字段差异。 |
| 22.5 | 暂留团队原件 | 确认 GET /ms365/groups/{id}/{type} 是否覆盖旧版的 /members，并检查请求响应差异。 |
| 22.3 | 暂留团队原件 | 比对 GET /ivrs 响应定义与该版实现。 |
| 22.2 | 暂留团队原件 | 确认 GET /user/sessions 和模型变化是否属于该版。327 处共有操作差异中 249 处只涉及 x-subcategory。 |
| 22.6、22.8 | 沿用团队原件 | 上次已确认与旧站一致，本次本地哈希未变。 |

[PortSIP 变更记录](https://support.portsip.com/development-portsip/rest-apis/summary-of-changes)将两条 CDR POST 接口列为 22.9.2 新增。本地 22.9 与 22.9.2 都含这两条接口，旧站 22.9 不含。将显示版本、原始 info.version、来源、完整哈希和例外说明分别保存。试迁可先验证 22.9.2 的操作定位及 22.9 的分组定位。

## 4. 本次验证范围

本次没有改动项目仓库、团队原件或旧库。Windows 本机使用验签后的 Nginx 1.26.3，将两个内容站点改为临时回环 HTTP 端口并适配本地文件路径。未测试真实 TLS、跨域虚拟主机切换、GitHub Actions、Debian 13 的权限、flock 和 systemd。

按报告描述重建八组测试，保留 Bash 切换及健康检查控制流，模拟链接、系统服务和网络，使用临时文件验证资产拷贝，单独运行原 Python 编译逻辑。首次两种失败、B 到 A、已有版本的三种失败、单代资产保留、合法及非法重定向数据均得到预期结果。额外测试见第 1 节。以上结果不能代替真实 Debian 发布与回滚门禁。
