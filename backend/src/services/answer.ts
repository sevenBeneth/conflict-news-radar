import { aiConfig, systemPrompt } from "./ai-config";
import axios from "axios";
import { randomUUID } from "crypto";
import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { dataDir, loadKnowledge, retrieve } from "./knowledge";
import { estimateCost } from "./cost";
export interface AnswerInput {
  query: string;
  promptVersion?: "v1" | "v2" | "v3";
  /** Internal experiment switch; HTTP callers always use compact evidence. */
  contextFormat?: "full" | "compact";
  context?: { region?: string; from?: string; to?: string };
}
export class AnswerError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}
export const modelName = () => aiConfig().model;
export const configured = () => Boolean(process.env.DEEPSEEK_API_KEY?.trim());
export async function answer(input: AnswerInput) {
  const started = Date.now();
  const runId = randomUUID();
  const model = modelName();
  const kb = await loadKnowledge();
  const sources = retrieve(
    kb,
    input.query,
    input.context?.region,
    input.context?.from,
    input.context?.to,
  ).map((s, i) => ({ ...s, citationId: `S${i + 1}` }));
  const version = input.promptVersion || aiConfig().promptVersion;
  const currentDate = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Hong_Kong",
  }).format(new Date());
  const messages = [
    {
      role: "system",
      content: systemPrompt(version, currentDate),
    },
    {
      role: "user",
      content: JSON.stringify({
        question: input.query,
        filters: input.context || {},
        knowledgeVersion: kb.version,
        sources:
          input.contextFormat === "full"
            ? sources
            : sources.map((s) => ({
                citationId: s.citationId,
                title: s.title,
                text: s.text,
                source: s.source,
                publishedAt: s.publishedAt,
              })),
      }),
    },
  ];
  const request = {
    model,
    messages,
    temperature: aiConfig().temperature,
    top_p: aiConfig().topP,
    thinking: { type: "disabled" },
    max_tokens: aiConfig().maxTokens,
    stream: false,
    response_format: { type: "json_object" },
  };
  const log: Record<string, unknown> = {
    runId,
    input,
    promptVersion: version,
    currentDate,
    knowledgeVersion: kb.version,
    request,
    sources,
    createdAt: new Date().toISOString(),
    corpusChars: kb.chunks.reduce((n, c) => n + c.text.length, 0),
    selectedChars: sources.reduce((n, c) => n + c.text.length, 0),
    contextChars: messages.reduce((n, m) => n + m.content.length, 0),
  };
  await mkdir(path.join(dataDir(), "runs"), { recursive: true });
  try {
    if (!configured())
      throw new AnswerError(503, "请在后端配置 DEEPSEEK_API_KEY。");
    const response = await axios.post(
      `${(process.env.DEEPSEEK_BASE_URL || "https://api.deepseek.com").replace(/\/$/, "")}/chat/completions`,
      request,
      {
        headers: { Authorization: `Bearer ${process.env.DEEPSEEK_API_KEY}` },
        timeout: aiConfig().timeoutMs,
        maxRedirects: 0,
      },
    );
    log.rawResponse = response.data;
    let output;
    try {
      output = JSON.parse(response.data.choices?.[0]?.message?.content);
    } catch {
      throw new AnswerError(502, "模型未返回有效 JSON，请重试。");
    }
    const valid = [
      "answered",
      "needs_clarification",
      "insufficient_evidence",
      "out_of_scope",
    ];
    if (
      !output ||
      !valid.includes(output.status) ||
      typeof output.answer !== "string" ||
      !output.answer.trim() ||
      typeof output.follow_up !== "string" ||
      !Array.isArray(output.citations) ||
      output.citations.some(
        (id: unknown) =>
          typeof id !== "string" || !sources.some((s) => s.citationId === id),
      )
    )
      throw new AnswerError(502, "模型返回字段或引用无效，请重试。");
    const inline = [...output.answer.matchAll(/\[(S\d+)\]/g)].map(
      (m: RegExpMatchArray) => m[1],
    );
    if (
      inline.some((id: string) => !output.citations.includes(id)) ||
      (output.status === "answered" &&
        (!output.citations.length ||
          output.citations.some((id: string) => !inline.includes(id))))
    )
      throw new AnswerError(502, "模型回答缺少有效出处，请重试。");
    const result = {
      ...output,
      response: output.answer,
      model: response.data.model || model,
      requestedModel: model,
      promptVersion: version,
      sources,
      knowledgeVersion: kb.version,
      runId,
      elapsedMs: Date.now() - started,
      usage: response.data.usage || null,
      estimatedCost: estimateCost(
        response.data.model || model,
        response.data.usage || null,
      ),
      calls: 1,
      contextChars: log.contextChars,
    };
    log.result = result;
    return result;
  } catch (error) {
    let failure = error;
    if (axios.isAxiosError(error))
      failure = new AnswerError(
        error.code === "ECONNABORTED" ? 504 : 502,
        error.code === "ECONNABORTED"
          ? "DeepSeek 请求超时，请重试。"
          : `DeepSeek 调用失败（${error.response?.status || error.code || "网络异常"}）。`,
      );
    log.error = failure instanceof Error ? failure.message : "未知错误";
    throw failure;
  } finally {
    log.elapsedMs = Date.now() - started;
    await writeFile(
      path.join(dataDir(), "runs", `${runId}.json`),
      JSON.stringify(log, null, 2),
    );
  }
}
