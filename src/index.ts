import express, { type Request, type Response } from "express";
import { fileURLToPath } from "node:url";
import { buildRefineComment, evaluateAction } from "./refine.js";
import { extractContextIds, hasExistingCommentForDelivery, listComments, postComment, verifyAgentScopes } from "./heystax.js";
import { verifyHookTunnelSignature } from "./signature.js";
import type { RefinePayload } from "./types.js";

const app = express();

app.use(
  express.json({
    verify: (req, _res, buf) => {
      (req as Request & { rawBody?: string }).rawBody = buf.toString("utf8");
    }
  })
);

function boolEnv(name: string, fallback = false) {
  const value = process.env[name]?.trim().toLowerCase();
  if (!value) return fallback;
  return value === "1" || value === "true" || value === "yes";
}

function log(level: "info" | "error", message: string, extra?: Record<string, unknown>) {
  const line = extra ? `${message} ${JSON.stringify(extra)}` : message;
  if (level === "error") {
    console.error(line);
    return;
  }
  console.log(line);
}

app.get("/health", (_req: Request, res: Response) => {
  res.json({
    ok: true,
    service: "@refine",
    mode: "external-agent",
    comment_on_pass: boolEnv("COMMENT_ON_PASS", false)
  });
});

app.post("/webhook", async (req: Request & { rawBody?: string }, res: Response) => {
  const payload = (req.body ?? {}) as RefinePayload;
  const deliveryId = req.get("x-hooktunnel-delivery-id") ?? null;
  const eventId = req.get("x-hooktunnel-event-id") ?? payload.event_id ?? null;
  const signingSecret = process.env.HOOKTUNNEL_SIGNING_SECRET?.trim() ?? "";
  const rawBody = req.rawBody ?? JSON.stringify(payload);

  try {
    if (signingSecret) {
      const verified = verifyHookTunnelSignature({
        secret: signingSecret,
        header: req.get("x-hooktunnel-signature") ?? null,
        deliveryId,
        body: rawBody
      });
      if (!verified) {
        res.status(401).json({ ok: false, error: "Invalid HookTunnel signature" });
        return;
      }
    }

    const { staxId, actionId } = extractContextIds(payload);
    if (!staxId || !actionId || !payload.action?.content?.trim()) {
      res.status(400).json({ ok: false, error: "Missing stax/action context in payload" });
      return;
    }

    const authz = await verifyAgentScopes(staxId);
    const comments = await listComments(actionId);
    if (hasExistingCommentForDelivery(comments, deliveryId, eventId)) {
      res.json({
        ok: true,
        duplicate: true,
        deliveryId,
        eventId
      });
      return;
    }

    const verdict = evaluateAction(payload);
    if (verdict.pass && !boolEnv("COMMENT_ON_PASS", false)) {
      res.json({
        ok: true,
        verdict: "pass",
        authz
      });
      return;
    }

    const content = buildRefineComment(payload, verdict);
    const comment = await postComment(actionId, content, {
      source_agent: "@refine",
      source_event_id: eventId,
      source_delivery_id: deliveryId,
      verdict: verdict.pass ? "pass" : "needs_input",
      failed_checks: verdict.failedChecks,
      scores: verdict.scores,
      suggestion: verdict.suggestion
    });

    log("info", "refine comment posted", {
      staxId,
      actionId,
      deliveryId,
      eventId,
      commentId: comment.id,
      verdict: verdict.pass ? "pass" : "needs_input"
    });

    res.json({
      ok: true,
      verdict: verdict.pass ? "pass" : "needs_input",
      commentId: comment.id,
      suggestion: verdict.suggestion
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    log("error", "refine webhook failed", {
      deliveryId,
      eventId,
      error: message
    });
    res.status(500).json({ ok: false, error: message });
  }
});

export default app;

const isDirectRun = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];

if (isDirectRun) {
  const port = Number.parseInt(process.env.PORT ?? "8787", 10);
  app.listen(port, () => {
    log("info", "heystax-agent-refine listening", { port });
  });
}
