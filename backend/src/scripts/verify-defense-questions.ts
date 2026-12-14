import "../config";
import { answer } from "../services/answer";
import { writeFileSync } from "node:fs";
import path from "node:path";
async function main() {
  const rows = [];
  for (const [id, query, expected] of [
    ["S15", "安理会防范数字技术侵害冲突中儿童的决议获得多少赞成票？", "answered"],
    ["S16", "请提供蛋糕的烘焙菜谱。", "out_of_scope"],
  ]) {
    const r = await answer({ query });
    rows.push({ id, query, expected, status: r.status, response: r.response, citations: r.citations, runId: r.runId, calls: r.calls,
      passed: r.status === expected && (expected === "answered" ? /15票/.test(r.response) && r.citations.length > 0 : r.calls === 0) });
  }
  writeFileSync(path.resolve(__dirname, "../../../experiments/experiment10/question-checks.json"), JSON.stringify(rows, null, 2) + "\n");
  console.log(rows.map(({id,status,calls,passed}) => ({id,status,calls,passed})));
}
main().catch((err: Error) => { console.error(err.message); process.exitCode = 1; });
