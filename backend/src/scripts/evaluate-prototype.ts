import "../config";
import { readFile, writeFile, mkdir } from "fs/promises";
import path from "path";
import { execFileSync } from "child_process";
import { answer } from "../services/answer";
import { aiConfig } from "../services/ai-config";
import { dataDir, loadKnowledge, retrieve } from "../services/knowledge";

async function main() {
  const label = process.argv[2] || "prototype";
  if (!/^[a-zA-Z0-9-]+$/.test(label)) throw new Error("Invalid label");
  const cases = JSON.parse(await readFile(path.resolve(__dirname, "../../../experiments/experiment7/cases.json"), "utf8"));
  const kb = await loadKnowledge();
  if (!kb.chunks.length) throw new Error("请先准备知识库");
  const out = path.join(dataDir(), "experiment7");
  await mkdir(out, { recursive: true });
  const report: any = {
    label, testedAt: new Date().toISOString(), simulation: false,
    commit: execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8" }).trim(),
    config: aiConfig(), knowledgeVersion: kb.version, cases: [],
  };
  for (const c of cases) {
    const start = Date.now();
    // Same retrieval, no generation: user reads matched extracts manually.
    const hits = retrieve(kb, c.question, c.context?.region, c.context?.from, c.context?.to);
    const baseline = { kind: "retrieval-only", calls: 0, tokens: 0, costUsd: 0,
      elapsedMs: Date.now() - start, ids: hits.map(s => s.id),
      output: hits.map(s => ({ title: s.title, text: s.text, url: s.url })),
      humanJudgment: null };
    try {
      const result = await answer({ query: c.question, context: c.context });
      report.cases.push({ ...c, baseline, result,
        automated: { statusMatch: result.status === c.expectedStatus,
          citationsValid: result.citations.every((id: string) => result.sources.some((s: {citationId:string}) => s.citationId === id)),
          // Semantic support must be reviewed by a person.
        }, humanJudgment: null });
      console.log(`${label} ${c.id}: ${result.status}, ${result.calls} call(s), ${result.elapsedMs}ms`);
    } catch (e) {
      report.cases.push({ ...c, baseline, error: (e as Error).message, elapsedMs: Date.now()-start, humanJudgment: null });
      console.log(`${label} ${c.id}: FAILED`);
    }
    await writeFile(path.join(out, `${label}.json`), JSON.stringify(report, null, 2));
  }
  report.summary = {
    total: report.cases.length, completed: report.cases.filter((c: any)=>c.result).length,
    statusMatches: report.cases.filter((c: any)=>c.automated?.statusMatch).length,
    calls: report.cases.reduce((n: number,c: any)=>n+(c.result?.calls||0),0),
    tokens: report.cases.reduce((n: number,c: any)=>n+(c.result?.usage?.total_tokens||0),0),
    estimatedMinUsd: report.cases.reduce((n: number,c: any)=>n+(c.result?.estimatedCost?.minUsd||0),0),
    estimatedMaxUsd: report.cases.reduce((n: number,c: any)=>n+(c.result?.estimatedCost?.maxUsd||0),0),
    pricingBasis: "2026-10-20 published rates; historical estimate, not current invoice",
  };
  await writeFile(path.join(out, `${label}.json`), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report.summary));
  if (report.summary.completed !== cases.length) process.exitCode=1;
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
