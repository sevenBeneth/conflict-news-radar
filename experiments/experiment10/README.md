# 实验10 AI软件安全风险分析与防护

基线 `5e76fb6`，防护提交 `8ade73e`。沿用严格输入、工具清单、确认、结构校验和执行预算，新增云端上下文字段最小化及逐字符串脱敏。

从项目根目录执行以下命令复核：

    npm exec --prefix backend -- tsx --test backend/src/agent/defenses.test.ts backend/src/agent/harness.test.ts backend/src/services/rag.test.ts backend/src/services/answer-tasks.test.ts
    npm exec --prefix backend -- tsx backend/src/scripts/evaluate-harness.ts security

`defense-tests.tap` 保存了受控用例运行输出。`regression.json` 保存18个固定用例的复跑及真实模型对照。`credential-scan.json` 保存扫描范围及命中数量。`question-checks.json` 保存真实正常问答及本地超范围处理结果。确认允许、拒绝和超时由测试回调控制，文件落盘与校验真实执行。
