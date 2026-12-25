import { pool } from "../db/connection";
import { buildKnowledge, Document } from "./knowledge";
import { createHash } from "node:crypto";
import { logger } from "../logger";

let busy = false;
let previous = "";
export async function syncLibrary() {
  if (busy) return;
  busy = true;
  try {
    const { rows } = await pool.query<{external_id:string; headline:string; summary:string|null; source:string; url:string; published_at:Date}>(`
      SELECT external_id, headline, summary, source, url, published_at FROM news_events
      WHERE category='地区冲突' AND external_id NOT LIKE 'DEMO-%'
        AND published_at BETWEEN UTC_TIMESTAMP(3) - INTERVAL 6 MONTH AND UTC_TIMESTAMP(3)
        AND url REGEXP '^https?://' AND TRIM(headline)<>'' AND TRIM(source)<>''
      ORDER BY published_at DESC, external_id`);
    if (!rows.length) return;
    const docs: Document[] = rows.map(row => ({id:row.external_id, title:row.headline,
      text:[row.headline,row.summary?.trim()].filter(Boolean).join("。"), source:row.source, url:row.url,
      publishedAt:new Date(row.published_at).toISOString(), permission:"本地检索用报道索引，原文归发布方所有"}));
    const fingerprint = createHash("sha256").update(JSON.stringify(docs)).digest("hex");
    if (fingerprint === previous) return;
    const kb = await buildKnowledge(docs);
    previous = fingerprint;
    logger.info(`新闻资料库已更新 ${kb.documents} 篇 · ${kb.version}`);
  } catch (error) {
    logger.error("新闻同步失败，保留上次资料并在下一轮重试", (error as Error).message);
  } finally { busy = false; }
}
