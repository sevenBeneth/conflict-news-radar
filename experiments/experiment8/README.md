# 实验8 新闻问答任务集成

本机单用户部署，接入主界面 AI 面板及 /demo；/library 提供不调用模型的原始摘要查阅。

## 运行

在仓库根目录配置 .env 的 DEEPSEEK_API_KEY，不提交密钥。安装依赖后运行：

    npm ci --prefix backend
    npm ci --prefix frontend
    npm run dev:demo --prefix backend
    npm run dev --prefix frontend

打开 http://localhost:3000/，进入 AI 面板。dev:demo 只启动 AI 服务，不启动 MySQL 新闻采集和实时地图；完整系统使用 npm run dev --prefix backend 并配置 MySQL。独立演示使用 /demo。
知识库不在源码归档内，首次使用需通过 npm run rag --prefix backend -- import <资料JSON绝对路径> 导入已审核数据。资料字段见 knowledge.ts。当前评测使用30条历史RSS摘要，不代表实时新闻。

## 接口及状态

POST /ai/tasks 接收 UUID v4 的 id、query、context(region/from/to)，所有任务接口使用 X-Client-Token（浏览器生成的64位随机十六进制字符串）。这是一种本机能力令牌，不是账号认证，不适用于公网多用户部署。
GET /ai/tasks 列表；GET /ai/tasks/:id 详情；POST /:id/cancel、save、delete（均位于 /ai/tasks 下）。save 接收 text，原始AI结果保留。
queued -> running -> succeeded/failed；queued/running -> cancelled。重启将未完成任务标记为 failed/INTERRUPTED，不自动重复调用。
相同编号和输入幂等，编号冲突409，越权404，创建10次/分钟、全局最多4个在途任务。取消中断HTTP并阻止迟到结果落库，但不能保证云服务不计费。
任务保留至最后更新后7天，启动/读取时清理；原始运行日志用 npm run cleanup:ai --prefix backend 清理超过30天记录。清理任务不同时删除原始日志。清除浏览器本地存储会失去旧任务令牌；未保存编辑不会跨刷新恢复。

## 版本与验证

experiment8-v1 = 8353caa：持久任务、取消、人工编辑保存及主页面接入。
experiment8-v2：新增14个HTTP集成用例，人工资料页、未保存提示修复及清理命令。
实际日期：2026-11-30（Asia/Hong_Kong）。不是两周连续试用记录。

npm run test:tasks --prefix backend：14个业务用例，HTTP、检索、校验和文件持久化真实执行，模型响应、乱序和故障由测试适配器模拟。不得把它们写成14次浏览器人工操作或真实云端失败。
原有 test:rag 和 test:agent 均通过；后端编译通过。
真实浏览器完成提问、等待、查看15票答案、编辑、保存、刷新恢复；任务 c2a91ba6-417a-4b38-8094-fb8693ed3499。后续浏览器验证因桌面 GetCursorPos 拒绝访问而未完成，未保存提示与资料页仅进行构建及HTTP检查，仍需截图时人工复核。

D01：保存笔记后再次编辑，原界面仍仅显示“已保存”。原因是提示只检查 saved 对象存在；修订版比较草稿与已保存文本，显示“有未保存修改”。
D02：人工查阅链接原来返回 /，AI独立模式下新闻列表可能为空；修订为 /library，直接展示本地摘要及原文链接，不依赖模型。
首次测试的速率限制错误来自同一测试客户端超过10次/分钟，不是生产功能缺陷；集成测试注入100次限额，生产默认不变。

尚待：至少一名同学独立试用及反馈、真实两周阶段记录、人工语义评审。不得虚构试用者或日期。
