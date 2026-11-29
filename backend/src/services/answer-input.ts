import type { AnswerInput } from "./answer";
export function parseAnswerInput(body: any): AnswerInput {
  if (!body || typeof body.query !== "string" || !body.query.trim() || body.query.length > 2000)
    throw new Error("问题须为1—2000字，请编辑后重试。");
  if (body.mode !== undefined && body.mode !== "rag") throw new Error("不支持切换问答模式。");
  const c = body.context ?? {};
  if (typeof c !== "object" || Array.isArray(c)) throw new Error("筛选条件格式错误。");
  for (const k of ["region", "from", "to"]) {
    if (c[k] !== undefined && (typeof c[k] !== "string" || c[k].length > 100 ||
      (k !== "region" && c[k] && !Number.isFinite(Date.parse(c[k])))))
      throw new Error("地区或日期格式错误，请修改筛选条件。");
  }
  if(c.from && c.to && Date.parse(c.from)>Date.parse(c.to)) throw new Error("开始日期不能晚于结束日期。");
  if(body.promptVersion && !["v1","v2","v3","v4"].includes(body.promptVersion)) throw new Error("不支持的Prompt版本。");
  if(body.contextFormat !== undefined && !["full","compact"].includes(body.contextFormat)) throw new Error("不支持的上下文格式。");
  return { query:body.query.trim(), context:{region:c.region,from:c.from,to:c.to}, promptVersion:body.promptVersion, contextFormat:body.contextFormat };
}
