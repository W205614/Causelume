# Linux 单实例小团队接入手册

## 同一组织内的多团队接入

升级后的现有服务和账号归入默认团队。平台管理员可以管理全局账号、团队、权限和数据源绑定。团队管理员负责本队成员、服务设置与派工。移除成员时可指定本队接手人。尚未交接的工单出现在待分派队列，改进项可在原工单内重派。

共享观测后端时，在平台管理的 Prometheus 采集配置与 Loki 写入端加上 `team`，其值使用团队固定标识。将对应源注册为 `"teamScoped": true`，然后由平台管理员为每队服务重新绑定。检测和取证都使用 `team`、`service`、`environment` 三个条件。共享后端的所有访问入口均需配置团队范围，包括默认团队使用的入口。采集端要保证标签来源可信，禁止队内被观测服务替其他团队设置该标签。默认团队仍可用独立的旧数据源和 Checkout 演示源。

新增 Alertmanager 接入时，将下面这种 JSON 文件作为应用服务的只读秘密挂载，并把 `ALERTMANAGER_REGISTRY_FILE` 设为容器内路径。每个接入使用不同的随机 Bearer 凭据。Alertmanager receiver 指向 `/api/integrations/alertmanager/<id>`，设置 `send_resolved: true`，并通过 `credentials_file` 引用该 receiver 的独立秘密。告警标签的 `team` 必须与接入绑定一致。服务标签或环境无法匹配时，按 webhook 拒收结果修正配置。原 `ALERTMANAGER_TOKEN` 和 `ALERTMANAGER_INTEGRATION_ID` 指向默认团队。

~~~json
[
  {"id": "settlement", "team": "settlement", "token": "<替换为团队独立随机秘密>"},
  {"id": "catalog", "team": "catalog", "token": "<使用另一份随机秘密>"}
]
~~~

### 从 V9 升级与回退

先停止旧应用的写入并确认没有进行中的操作。H2 保存可校验的冷备、逻辑导出和旧镜像摘要。PostgreSQL 使用现有加密备份流程保存数据库和部署配置，在独立实例验证恢复。启动候选版后检查 V10、默认团队成员、原业务记录及一个旧工单的详情和调查读回。启用团队接入前，用两个同名服务验证各自的告警和证据。

如果验收失败且尚未恢复业务写入，停止新应用，从升级前备份恢复到独立数据卷或数据库，使用旧镜像启动并确认读回，再切换。V10 库需搭配 V10 应用。恢复写入后的回退需先保护升级后业务变更，再决定恢复时点。

本手册包含主机准备、外部服务配置、备份恢复和版本更新步骤。准备主机、域名、SMTP、异地仓库和外部探测后，按对应章节接入。部署前确认团队成员、服务归属、受信任的观测标签及证据共享范围。

## 首次主机准备

1. 安装维护中的 Linux、Python 3.13、Docker Engine 和 Compose v2，启用主机时间同步。工作目录设为 /opt/causelume。Python 用于配置初始化及发布脚本；运行 app/agent 镜像无需宿主 Java、Maven 或 Node。发布脚本还会从源码构建备份/恢复维护镜像，需保留完整源码及联网构建条件。
2. 防火墙只向外开放 SSH（限制来源）及 80/443。PostgreSQL、Agent、Holmes、Prometheus、Loki、Alertmanager 与管理指标端口通过内部网络访问。
3. 获取 `v1.3.1` Tag 或经过审核的其他版本完整源码，复制 production.env.example 为 production.env。以专用部署用户运行 `python scripts/init_production.py`。Linux 上 `secrets/` 权限为 0700，其他宿主用户无法遍历。内部凭据文件权限为 0444，Compose 按服务授权单独只读挂载，使容器中不同 UID 能读取所需文件。备份服务另有整个目录的归档权限。将该目录置于部署用户控制、未公开共享的路径下。
4. 下载 [v1.3.1 的镜像清单](https://github.com/W205614/Causelume/releases/download/v1.3.1/images.json)。将 `images.app.version.registryReference`、`images.agent.version.registryReference` 分别填入 `APP_IMAGE`、`AGENT_IMAGE`，将清单中的 `commit` 填入 `APP_RELEASE`。启用 Holmes 时，将 `images.holmes.version.registryReference` 填入 `HOLMES_IMAGE`。部署其他版本时使用该版本 Release 的镜像清单。
5. 编辑外部凭据及域名，先运行 Compose config --quiet，再使用 sh scripts/release.sh。部署依赖的角色、数据库和内部网络由配置创建。

~~~sh
docker compose --env-file production.env -f compose.production.yaml -f compose.observability.yaml config --quiet
sh scripts/release.sh
~~~

平台与被监控项目共用主机时，按实际采集量测量内存、CPU、IO及磁盘增长，再调整配置中的资源上限。示例服务提供可复现故障，接入实际项目后可按需停用。

<details>
<summary>维护者发布新版本：两阶段镜像工作流</summary>

镜像工作流仅支持手动触发；创建源码 Tag 或 Release 不会推送镜像。第一次将 `candidate_run_id` 留空，构建、全部严重级别扫描、离线闭环并采集对应源码，输出七天保留的 `release-candidate`。检查同一提交所需 CI 后再次触发并填写成功候选运行 ID；推广加载原镜像，核对 config 摘要和有序解压层，推送完整提交号及 `v版本` 两个标签，不覆盖同标签的不同内容、不重新构建。随后实际拉取默认 Compose 镜像并运行离线闭环。

发布包为 `causelume-app`、`causelume-agent` 和 `causelume-holmes`，均位于 `ghcr.io/w205614`。维护者将对应源码及校验材料随版本 Release 发布，以 `images.json` 关联实际镜像，完成公开获取、真实接入及约定日常环境验收。普通使用者直接获取已发布版本，不需要执行这段流程。若另有经确认的私有目标，其访问权限与登录要求另行核对；不改变既定公开包的可见性。

</details>

## 域名和 HTTPS

APP_DOMAIN 填域名，不带 https://；非标准端口需显式设置相应入口。ACME_EMAIL 填证书维护邮箱。DNS A/AAAA 必须指向可达主机，80/443 应从外部到达 Caddy。APP_PUBLIC_ORIGIN 由编排生成，生产会话强制 Secure 与 MFA。

首次使用环境中的 APP_ADMIN_PASSWORD/APP_OPERATOR_PASSWORD 初始化账户。进入账户安全绑定验证器、保存单次恢复码，再设置通知邮箱。已有数据库的密码通过账户维护操作修改。部署使用专用模型密钥，已公开或共享过的密钥先完成轮换。

在实际域名下检查证书链、HTTP跳转、MFA/恢复码、退出登录和停用会话，并从机外验证访问结果。

## SMTP 与通知

production.env 配置 SMTP_HOST、SMTP_PORT、SMTP_USERNAME、SMTP_FROM，secrets/SMTP_PASSWORD 填服务商授权凭据。填写外部凭据时可临时 `chmod u+w secrets/SMTP_PASSWORD`，写入后重新运行 `python scripts/init_production.py` 还原权限；脚本保留现有值。其他外部凭据采用相同步骤。默认使用587端口并要求 STARTTLS、校验证书主机名，connect/read/write 各5秒超时。服务商使用465隐式TLS时，在主机 compose.site.yaml 的 app.environment 中配置 SPRING_MAIL_PROPERTIES_MAIL_SMTP_SSL_ENABLE="true"、STARTTLS_ENABLE="false"、STARTTLS_REQUIRED="false"（三个完整属性均保留 MAIL_SMTP 前缀），SSL_CHECKSERVERIDENTITY 保持开启；按服务商文档选择协议。收件邮箱在账户安全页维护。SMTP_RECIPIENT_DOMAINS 留空时使用 SMTP_FROM 的域。使用专用邮件供应商域发件时，按部署审批填写逗号分隔的收件域。邮件中的工单详情需登录后查看。

投递过程有站内记录。临时拒绝按10秒、1分钟、5分钟最多重试三次；明确永久拒绝终止，发送结果不明不自动重发。管理员在通知中心的「邮件投递管理」查看失败与未知记录。人工重发可能产生重复，需填写依据。

Mailpit用于本地SMTP协议和业务记录测试。配置服务商后，验证实际收件、垃圾邮件归类和发送限额。

## 真实应用与观测

部署配置位于 deployment/observability。为应用增加 Prometheus/Micrometer 入口和日志采集路径，统一 service/environment 标签。Prom 抓取配置、Alloy 文件路径及标签可以用配置接入。注册数据源仅由服务端维护，服务目录只选择批准的 sourceId。不同 Compose 项目接入时使用 [专用网络和只读日志卷示例](../deployment/observability/README.md)，主机配置保存为 deployment/observability/compose.site.yaml，发布脚本会自动加载并随备份保存。

生产 Agent 通过查询网关访问数据源；该网络没有 Loki 写入端点直连。网关仅允许固定GET查询与健康路径，实际查询仍受标签、时段、记录数和响应上限约束。数据库及模型密钥不进入浏览器。

服务编辑绑定环境、sourceId、serviceLabel 与负责人，先做连接检测。随后触发一次受控实际故障，验证告警、邮件、调查和人工恢复。告警恢复不会自行关闭工单。没有样本或来源不可达时应保留失败/不完整证据。

## 模型和预算

默认 `AGENT_MODE=offline`。准备有效凭据后，将 `OPENAI_API_KEY` 写入专用 secret，设置 `AGENT_MODE=holmes` 和 `COMPOSE_PROFILES=holmes`。重建相应容器后，从工单人工发起。先由数据所有者批准服务和来源标识、时间窗口、指标与脱敏事件的外发，核对供应商留存和费用限制。

在 `production.env` 用 `HOLMES_MODEL` 选择模型，默认 `openai/gpt-6.1-sol`。取值必须与部署版本的模型清单键完全一致。更改后沿用当前生产 Compose 文件及覆盖配置，重新创建 Agent。上下文限制为 16384，输出限制为 1200，最多 4 步。 [模型清单](../agent/holmes-models.yaml) · [调查调用契约](../agent/README.md#模型与费用)

`MODEL_DAILY_BUDGET_USD` 留空时，应用不限制每日额度，仍写入待核对的费用记录。需要启用每日预算时，同时填写 `MODEL_DAILY_BUDGET_USD` 和 `MODEL_RESERVATION_USD`。Java 在提交事务中写入模型调用授权，切换至 Holmes 模式前创建且没有授权记录的任务仍会被 Agent 拒绝。平台管理员在「模型预算 → 按模型统计」查看当天 UTC 账本日的调用、输入和输出 token、估算及已记录的实际费用，再按供应商账单核对未知费用。

## 初始化和启用异地备份

配置 RESTIC_REPOSITORY、RESTIC_PASSWORD 和存储服务凭据。仓库应位于独立于该主机的位置，凭据权限只覆盖专属备份前缀。仓库加密密码和恢复操作说明另存离线副本，避免主机丢失后无法解密。

首次初始化专属仓库，已有仓库跳过 init：

~~~sh
docker compose --env-file production.env -f compose.production.yaml --profile maintenance build backup
docker compose --env-file production.env -f compose.production.yaml --profile maintenance run --rm backup init
docker compose --env-file production.env -f compose.production.yaml --profile maintenance run --rm backup
~~~

备份在共享暂存卷上使用flock互斥，重叠任务返回失败，正在生成的备份保持原状。获得锁后注册退出清理，普通成功和失败路径都清除暂存明文；强制终止遗留的暂存用于排查，恢复使用通过归档摘要和隔离恢复校验的完整恢复集。恢复使用单事务导入，并重新撤销业务账号对迁移历史的写权限。

备份包含一致 pg_dump、摘要和版本记录。定时备份记录配置的 APP_RELEASE。升级前备份从当前或已停的旧 app 容器读取镜像摘要，记录为 `pre-upgrade:<旧镜像摘要>`；使用标签启动的旧容器记录实际镜像 ID。旧 app 容器已移除时标记 `pre-upgrade:unknown`。每个快照的 `/config` 包含备份当时的 production.env、两份生产 Compose 文件、heartbeat.env、secrets/、deployment/（包括主机定制的采集目标、日志标签和数据源）及 agent/holmes-observations.yaml。灾难恢复时将这些文件按原路径放回发布目录，再运行密钥初始化脚本校正权限并保留恢复值。配置内容敏感，即便是加密归档也需限制访问。工作卷使用固定暂存文件；restic历史快照不自动prune。保留/清理先预览并按所有者确认的策略执行。

安装 deployment/systemd 中 causelume-backup.service、causelume-backup.timer，启用后每12小时触发。BACKUP_HEARTBEAT_URL 指向独立的备份检查，只有备份与仓库校验成功后才发送心跳。

## 隔离恢复和回退

~~~sh
docker compose --env-file production.env -f compose.production.yaml --profile restore build restore-check
docker compose --env-file production.env -f compose.production.yaml --profile restore run --rm restore-check
docker compose --env-file production.env -f compose.production.yaml --profile restore stop restore-postgres
~~~

恢复任务只连接独立 restore 网络的临时PostgreSQL。它先校验加密仓库和归档摘要，恢复到独立库，使用迁移角色建表并验证应用角色可读取核心业务表计数。scratch数据库与恢复目录使用临时内存存储，较大备份应提前调整容量。脚本不会替换在线数据库。

首次和每月使用同一流程演练，并检查关键工单、证据和反馈。主机灾难恢复时，从备份恢复配置和secret到受限路径，初始化独立角色，恢复匹配版本数据库，通过应用登录/只读/API验证后再切换入口。使用异地仓库在新主机上演练，记录最近可恢复时间与恢复耗时，核对RPO24小时、RTO2小时的目标。

数据库已应用新迁移后，旧镜像是否可用取决于兼容性。回退需采用已验证的兼容版本或一整套恢复集，保留原失败现场。

## 机外探测

初始化脚本从 deployment/systemd/heartbeat.env.example 创建 /opt/causelume/heartbeat.env，保留已有值。填真实 PUBLIC_HEALTH_URL、EXTERNAL_HEARTBEAT_URL，权限0600。DISK_CHECK_PATH 指向实际 Docker 数据目录（用 docker info --format 检查 DockerRootDir），MIN_FREE_DISK_KIB 默认为5 GiB。安装 causelume-heartbeat.service/timer，按服务商要求设置周期和宽限。探测脚本先检查主机该分区空间、公网TLS/数据库健康，再发送心跳；任何检查失败都不发送成功心跳。应用容器的磁盘指标覆盖其工作目录所在文件系统，其他宿主分区按路径单独检查。备份年龄由独立备份心跳的周期和宽限监控，需在机外服务设定不超过24小时的告警窗口。

在独立于平台主机的探测服务中配置通知，覆盖整机停电或网络中断。分别停止平台和备份心跳，确认告警能送达。

外部资源配置完成且首次手工备份/恢复通过后，安装并启用定时任务：

~~~sh
sudo install -m 644 deployment/systemd/causelume-*.service deployment/systemd/causelume-*.timer /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable --now causelume-backup.timer causelume-restore.timer causelume-heartbeat.timer
systemctl list-timers 'causelume-*'
~~~

启用后，用 `journalctl -u causelume-backup.service`、`journalctl -u causelume-restore.service` 检查结果，并验证机外服务的漏心跳通知。

管理员可在控制台「备份与恢复」查看最近一次执行结果、最近一次成功时间和最后一次备份心跳发送状态。升级后，维护镜像需要按上面的命令重建，状态会在下一次维护任务完成后出现。生产 Compose 的 `recovery-status` 卷仅保存脱敏状态，应用以只读方式挂载。若备份距最后一次成功已超过 24 小时，页面会标记超期。实际漏报通知、收件人及整机断联由机外服务验收。

## 发布与升级

每次升级先核对目标 Release 的 `images.json`、安全扫描与数据迁移结果。脚本先按当前源码构建备份/恢复维护镜像，失败时不停止业务。随后停止app进入备份窗口，备份失败时保留停机状态且不执行迁移，由操作者排查后恢复。应用升级时，独立migrate任务先完成迁移及权限收紧，运行进程不持迁移密码。切换代码和 production.env 前，保留与旧版本对应的配置快照。release.sh 按 Compose 解析出的 PostgreSQL 数据卷名称判断是否首装。无卷且无运行中的数据库时直接拉取；有卷、数据库正在使用该卷时，即便 app 已停也先执行加密备份，备份成功后才拉取并更新。若数据库已停或挂载不匹配，脚本在拉取和迁移前中止。用旧版本兼容的 PostgreSQL 恢复数据库服务，核对挂载和数据后再执行升级。维护中安排停止业务写入，检查未知调查与通知。发布后核对历史数据和MFA，记录实际使用提交和镜像摘要。定期扫描依赖与镜像，补丁更新重跑直接影响的恢复与业务验收。

## 镜像发布权限排障

发布工作流使用仓库 GITHUB_TOKEN 的 packages:write 权限，镜像附带本仓库 source/revision 标签。若 GHCR 返回 denied，由包所有者在 GitHub Packages 的包设置中核对关联仓库为 W205614/Causelume，并在 Manage Actions access 中授予该仓库 Write。具体步骤见 [GitHub官方权限说明](https://docs.github.com/en/packages/working-with-a-github-packages-registry/working-with-the-container-registry)。凭据通过GitHub Secrets或标准输入提供，发布流程保留安全扫描；推送成功后，从发布工作流的 `release-manifest` 制品取得 `images.json`，将其中的完整摘要引用填入生产配置。
