# 安全报告

安全修复针对最新发布版本及 `main` 分支评估；旧版本请先升级或提供可在当前版本复现的步骤。项目没有独立的长期支持版本。

本仓库已启用 GitHub 私密漏洞报告。发现认证、权限、数据访问或其他安全问题时，请使用 [Report a vulnerability](https://github.com/WangJinyangX/Causelume/security/advisories/new) 提交，便于私下复现和协作修复。

报告请包含：

- 受影响的提交号或镜像摘要、部署模式。
- 触发条件、最小复现步骤和预期影响。
- 脱敏的请求或日志，以及已尝试的缓解方式。

请在自己拥有或获授权的环境使用合成数据复现，附件中的凭据和个人信息先脱敏。后续补充和修复沟通在 GitHub 私密报告中进行。

认证、Origin、限流和调查任务机制见 [技术安全说明](backend/SECURITY.md)；HTTPS、凭据与备份接入见 [生产接入手册](docs/production-setup.md)。
