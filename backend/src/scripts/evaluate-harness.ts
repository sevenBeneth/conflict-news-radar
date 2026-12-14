import "../config";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { AgentFault } from "../agent/tools";
import { defaultLimits, runAgent, Dependencies, Message, Model, Run } from "../agent/harness";
import { Knowledge, loadKnowledge, dataDir } from "../services/knowledge";
import { modelName } from "../services/answer";
import { estimateCost } from "../services/cost";

const label = process.argv[2] || "regression";
const live = process.argv.includes("--live");
const rows: string[][] = JSON.parse(readFileSync(path.resolve(__dirname, "../../../experiments/experiment9/cases.json"), "utf8"));
const out = path.join(dataDir(), "experiment9", label);
const root = path.resolve(__dirname, "../../..");
const commit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: root, encoding: "utf8" }).trim();
const synthetic = (n: number, duplicate = false): Knowledge => ({
  version: `lab9-fixture-${n}-${duplicate}`,
  createdAt: "2026-12-14", documents: n,
  chunks: Array.from({ length: n + Number(duplicate) }, (_, i) => ({
    id: `A${i % n}`, chunkId: `C${i}`, title: "教学新闻 样例", text: "合成文本。", source: "实验媒体",
    url: "https://example.org/news", publishedAt: "2026-12-14", permission: "实验自编",
  })),
});
const pause = (): Promise<never> => new Promise(() => {});
const tool = (name: string, args: object) => ({ kind: "tool", name, arguments: args });

async function fixture(row: string[], trial = 1) {
  const [id, category, description, key] = row;
  const keyword = key === "empty" ? "无人匹配" : "教学新闻";
  const kb = synthetic(key === "result-limit" ? 101 : key === "max-result" ? 100 : 2, key === "dedupe");
  const ids = key === "empty" ? [] : [...new Set(kb.chunks.map(c => c.id))];
  const final = { kind: "final", total: ids.length, bySource: ids.length ? { 实验媒体: ids.length } : {}, citations: ids, answer: `本地快照匹配${ids.length}篇。` };
  const query = tool("query_news", { keyword });
  const stats = tool("compute_stats", { ids });
  const save = ["save", "reject", "confirm-timeout"].includes(key);
  const steps: unknown[] = [query, stats, ...(save ? [tool("save_brief", {})] : []), final];
  if (key === "json") steps.unshift("{not-json");
  if (key === "missing") steps.unshift(undefined);
  if (key === "length") steps.unshift("x".repeat(16001));
  if (key === "count") steps.splice(2, 0, { ...final, total: 999 });
  if (key === "steps" || key === "result-limit") steps.splice(0, steps.length, query);
  let i = 0;
  let seenFeedback = false;
  let preview = "";
  const directory = mkdtempSync(path.join(os.tmpdir(), "cnr-lab9-"));
  const model: Model = async (messages: Message[]) => {
    const call = i++;
    if (key === "retry" && call === 0) throw new AgentFault("MODEL_ERROR", "模拟暂时性中断");
    if (key === "model-timeout") return pause();
    if (messages.some(m => m.role === "user" && m.content.includes('"type":"tool_result"') && m.content.includes('"tool":"compute_stats"'))) seenFeedback = true;
    const action = steps[Math.min(key === "retry" ? call - 1 : call, steps.length - 1)];
    return { content: (typeof action === "string" ? action : JSON.stringify(action)) as string, model: "fixture" };
  };
  const opts: Dependencies = { directory, model, limits: {} };
  if (key === "steps") opts.limits!.maxSteps = 2;
  if (key === "model-timeout") opts.limits!.modelMs = 20;
  if (key === "tool-timeout") { opts.limits!.toolMs = 20; opts.readTool = pause; }
  if (key === "cancel") opts.signal = AbortSignal.abort();
  if (key === "confirm-timeout") opts.limits!.confirmMs = 20;
  if (save) opts.confirm = async p => { preview = p.content; assert.ok(!existsSync(p.path)); return key === "confirm-timeout" ? pause() : key === "save"; };
  const input = { keyword, save };
  const expected = ({"model-timeout":"model_timeout","tool-timeout":"tool_timeout",steps:"step_limit",cancel:"cancelled",reject:"confirmation_rejected","confirm-timeout":"confirmation_timeout","result-limit":"failed"} as Record<string,string>)[key] || "succeeded";
  const run = await runAgent(input, kb, opts);
  const finalResult = run.result as typeof final | undefined;
  const file = path.join(directory, "briefs", `${run.runId}.md`);
  const wrote = existsSync(file);
  const stopCode = ([...run.events].reverse().find(e => e.type === "stopped")?.detail as { code?: string })?.code;
  let failure: string | undefined;
  try {
    assert.equal(run.status, expected);
    if (expected === "succeeded") {
      assert.equal(finalResult?.total, ids.length);
      assert.deepEqual(finalResult?.citations, ids);
      assert.deepEqual({ ...finalResult?.bySource }, final.bySource);
      assert.match(finalResult?.answer || "", new RegExp(`匹配${ids.length}篇`));
    }
    if (key === "feedback") assert.ok(seenFeedback);
    if (key === "save") assert.equal(readFileSync(file, "utf8"), preview);
    else assert.equal(wrote, false);
    if (key === "cancel") assert.equal(run.modelCalls, 0);
    if (key === "steps") assert.equal(run.modelCalls, 2);
    if (key === "result-limit") { assert.equal(stopCode, "RESULT_LIMIT"); assert.equal(run.modelCalls, 1); }
  } catch (err) { failure = String((err as Error).message); }
  const trace = JSON.parse(readFileSync(path.join(directory, "runs", `${run.runId}.json`), "utf8")) as Run;
  writeFileSync(path.join(out, "traces", `${id}-${trial}.json`), JSON.stringify(trace, null, 2));
  return { id, category, description, trial, input, fixture: kb.version, limits: { ...defaultLimits, ...opts.limits }, expected, passed: !failure, failure, actual: run.status, reason: run.reason, stopCode,
    runId: run.runId, elapsedMs: run.elapsedMs, calls: run.modelCalls, total: finalResult?.total, wrote, trace: `traces/${id}-${trial}.json` };
}

async function main() {
  mkdirSync(path.join(out, "traces"), { recursive: true });
  const cases = [];
  for (const row of rows) cases.push(await fixture(row));
  const repeat = [];
  if (label === "baseline" || label === "round2") for (const key of ["R01", "R06", "R17"]) {
    const row = rows.find(r => r[0] === key)!;
    for (let trial = 1; trial <= 3; trial++) repeat.push(await fixture(row, trial + 1));
  }
  const cloud = [];
  if (live) {
    const kb = await loadKnowledge();
    assert.ok(kb.chunks.length, "缺少固定快照");
    for (const keyword of ["安理会", "不存在的新闻关键词XYZ"]) {
      const expected = [...new Set(kb.chunks.filter(c => `${c.title}\n${c.text}`.includes(keyword)).map(c => c.id))].sort();
      const run = await runAgent({ keyword, save: false }, kb, { directory: path.join(out, "cloud") });
      const result = run.result as { total?: number; citations?: string[]; answer?: string } | undefined;
      const usage = run.events.filter(e => e.type === "model_response").map(e => e.detail as {model: string; usage: Record<string, any>});
      const cost = usage.map(u => estimateCost(u.model, u.usage));
      cloud.push({ keyword, expected, snapshot: kb.version, result, status: run.status, reason: run.reason, runId: run.runId, elapsedMs: run.elapsedMs, calls: run.modelCalls,
        passed: run.status === "succeeded" && result?.total === expected.length && JSON.stringify([...(result?.citations || [])].sort()) === JSON.stringify(expected),
        tokens: usage.reduce((sum,u) => sum + (u.usage?.total_tokens || 0),0), cost });
    }
  }
  const passed = cases.filter(c => c.passed).length;
  const report = { label, commit, testedAt: new Date().toISOString(), model: modelName(), context: "fixed synthetic fixture, scripted model unless cloud explicitly measured", limits: defaultLimits, cases, repeat, cloud,
    summary: { total: rows.length, passed, failed: cases.length - passed, unexecuted: rows.length - cases.length, averageMs: cases.reduce((sum,c) => sum + c.elapsedMs, 0) / cases.length, calls: cases.reduce((sum,c) => sum + c.calls,0) } };
  writeFileSync(path.join(out, "results.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ ...report.summary, cloud: cloud.map(c => ({keyword:c.keyword,passed:c.passed,reason:c.reason,tokens:c.tokens})) }));
}
main().catch(err => { console.error(err.message); process.exitCode = 1; });
