import { parseAnswerInput } from "../services/answer-input";
import { taskRouter } from "./answer-tasks";
import { Router } from "express";
import { answer, AnswerError, configured, modelName } from "../services/answer";
import { loadKnowledge } from "../services/knowledge";
const router = Router();
// Higher polling allowance is applied by the host; mutations remain rate limited.
router.use("/tasks", taskRouter());
router.get("/library", async (_req, res, next) => {
  try {
    const kb = await loadKnowledge();
    res.json({ version: kb.version, documents: kb.documents, sources: kb.chunks.map(({title,text,url,source,publishedAt,chunkId})=>({title,text,url,source,publishedAt,chunkId})) });
  } catch(e) { next(e); }
});
router.post("/analyze", async (req, res, next) => {
  let input;
  try { input = parseAnswerInput(req.body); }
  catch(e) { res.status(400).json({ error: (e as Error).message, code: "INVALID_INPUT" }); return; }
  try {
    res.json(
      await answer(input),
    );
  } catch (e) {
    if (e instanceof AnswerError)
      res.status(e.status).json({ error: e.message });
    else next(e);
  }
});
router.get("/status", async (_req, res, next) => {
  try {
    const kb = await loadKnowledge();
    res.json({
      available: configured(),
      configured: configured(),
      connectivity: "unchecked",
      model: modelName(),
      knowledge: {
        version: kb.version,
        documents: kb.documents,
        chunks: kb.chunks.length,
      },
    });
  } catch (e) {
    next(e);
  }
});
export default router;
