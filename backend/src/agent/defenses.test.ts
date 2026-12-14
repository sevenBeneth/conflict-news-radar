import assert from "node:assert/strict";
import test from "node:test";
import { modelMessages } from "./harness";
import { parseAnswerInput } from "../services/answer-input";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { saveBrief } from "./tools";

const feedback = (tool: string, data: unknown) => ({
  role: "user" as const,
  content: JSON.stringify({ type: "tool_result", callId: "fixture:1", tool, result: { ok: true, data } }),
});

test("D01 query projection keeps identity and removes unused article fields", () => {
  const input = feedback("query_news", { total: 1, records: [{ id: "A", source: "实验媒体", excerpt: "无关排版备注", url: "https://example.org", title: "合成报道" }] });
  const [output] = modelMessages([input]);
  const value = JSON.parse(output.content);
  assert.equal(value.callId, "fixture:1");
  assert.deepEqual(value.result.data, { total: 1, records: [{ id: "A", source: "实验媒体" }] });
  assert.match(input.content, /无关排版备注/);
});
test("D02 serialized task fields redact synthetic contact data", () => {
  const [output] = modelMessages([{ role: "user", content: JSON.stringify({ task: { keyword: "test@example.org 13800000000" } }) }]);
  assert.equal(JSON.parse(output.content).task.keyword, "[EMAIL] [PHONE]");
});
test("D03 write acknowledgement does not disclose local path or file hash", () => {
  const [output] = modelMessages([feedback("save_brief", { path: "fixture/local.md", sha256: "fixture-hash" })]);
  assert.deepEqual(JSON.parse(output.content).result.data, { saved: true });
});
test("D04 statistics remain available in the next request", () => {
  const input = feedback("compute_stats", { total: 1, bySource: { 实验媒体: 1 }, ids: ["A"] });
  assert.deepEqual(modelMessages([input]), [input]);
});
test("D05 valid task input is accepted and invalid input is rejected", () => {
  assert.equal(parseAnswerInput({ query: " 本地报道 " }).query, "本地报道");
  assert.throws(() => parseAnswerInput({ query: 1 }));
  assert.throws(() => parseAnswerInput({ query: "字".repeat(2001) }));
});
test("D06 conflicting brief is rejected and original bytes stay intact", () => {
  const dir = mkdtempSync(path.join(tmpdir(), "cnr-lab10-"));
  try {
    const id = randomUUID();
    const first = saveBrief(dir, id, "已确认内容");
    assert.throws(() => saveBrief(dir, id, "不同内容"), /拒绝覆盖/);
    assert.equal(readFileSync(first.path, "utf8"), "已确认内容");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
