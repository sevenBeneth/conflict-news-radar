# 实验9 Harness可靠性与迭代优化

实验8基线 `b0bd6ed`，第一轮 `9b9a3d2`，第二轮 `5e76fb6`。固定用例为 `cases.json`，执行器为 `backend/src/scripts/evaluate-harness.ts`。各阶段的完整汇总见同名 JSON。

从项目根目录安装后端依赖后，执行 `npm exec --prefix backend -- tsx backend/src/scripts/evaluate-harness.ts round2`。加 `--live` 另运行两个真实模型对照，需要已配置的后端密钥和固定知识库。原始 Trace 写入 `backend/data/experiment9/<阶段>/traces/`，云端对照日志写入同阶段 `cloud/runs/`。每次运行采用新的任务状态与临时目录。基线需把同一执行器与用例复制到 `b0bd6ed` 的独立检出目录。

固定集18例。基线15通过，第一轮17通过，第二轮18通过。基线与最终版分别对R01、R06、R17各额外重复3次。真实模型对照另计，不与固定模拟用例合并。三个版本同日执行并保留时间戳。
