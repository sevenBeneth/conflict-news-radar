# 实验7 新闻问答原型

核心价值：用户按地区及报道日期查阅新闻，通过带引用的回答减少逐篇阅读。聚焦一个能力，不扩展自动发帖、实时事实认证或任意Agent操作。

配置：`backend/src/services/ai-config.ts`；输入检查：`answer-input.ts`；主链路：`answer.ts`；本地检索：`knowledge.ts`。已有主页面和 `/demo` 可展示真实输出，使用根目录 `.env` 的 DeepSeek 配置，密钥不入库。

```powershell
npm run dev:demo --prefix backend
npm run dev --prefix frontend
npm run evaluate:prototype --prefix backend -- v2
npm run test:rag --prefix backend
```

固定12题为 `cases.json`，沿用原项目可核验来源的要求并扩展日期、地区和提示词注入边界。无AI基线为同一检索器返回原始摘要，0次模型调用，用户自行综合。初版和修订版均使用同一题集；评测生成 `backend/data/experiment7/<label>.json`，包含每题输出、规则、耗时、Token、估算费用、错误和待人工评分栏。

初版Tag为 `experiment7-v1`（v3 Prompt），修订版为 `experiment7-v2`（v4，空检索由程序处理）。`statusMatch`只是自动状态匹配，不等于答案语义正确率；引用编号检查也不能证明论据完全支持结论。人工评分保留待填写，不伪造同学反馈。费用按代码中2026-10-20历史单价估算，不是当前账单。

本次开发实际日期为2026-11-30。两个版本是当日两个技术阶段，不能表述为已完成两周实践；按课程要求补充后续实际日期和阶段演示记录。独立归档将同时保存Git标签和源码ZIP，归档不包含密钥、node_modules和新闻数据，运行前需安装依赖及准备本地知识库。
