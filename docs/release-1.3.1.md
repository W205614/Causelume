# v1.3.1 HolmesGPT 安全与兼容性补丁

本版提供基于 HolmesGPT 0.49.0 的独立补丁镜像。冻结日志和指标工具分别检查同一对证据头，任一头缺失或格式无效时，两项工具均拒绝输出。镜像更新了选定的 Alpine 和 Python 依赖，并移除了冻结证据工具未使用的 Argo CD、Helm 和 kubectl CLI。发布附件提供依赖摘要与对应源码。

离线调查仍是默认模式。启用可选模型调查时，使用本版的 Compose、只读工具配置和镜像；可从本版镜像清单取得相应的不可变摘要。升级沿用原部署项目与数据卷。

[快速开始](../README.md#快速开始) · [Agent 配置](../agent/README.md) · [Linux 部署](production-setup.md) · [对应源码](../deployment/licenses/SOURCES.md)
