import express from "express";
import { env } from "./env.js";
import { openSocket } from "./baileys.js";
import { runBirthdayJob } from "./run.js";
import { supabase } from "./supabase.js";

const app = express();
app.use(express.json());

// Estado en memoria para el flujo de QR (solo mientras vinculas)
let currentQr: string | null = null;
let linkInProgress = false;
let linkError: string | null = null;

function auth(req: express.Request, res: express.Response, next: express.NextFunction) {
  const header = req.header("authorization") || "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  const queryToken = typeof req.query.secret === "string" ? req.query.secret : "";
  if (token !== env.cronSecret && queryToken !== env.cronSecret) {
    res.status(401).json({ error: "No autorizado" });
    return;
  }
  next();
}

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.get("/status", auth, async (_req, res) => {
  const { data, error } = await supabase.from("baileys_meta").select("*").eq("id", 1).single();
  if (error) {
    res.status(500).json({ error: error.message });
    return;
  }
  res.json({
    meta: data,
    linkInProgress,
    hasQr: Boolean(currentQr),
    linkError,
  });
});

app.get("/qr", auth, (_req, res) => {
  if (!currentQr) {
    res.status(404).json({ error: "No hay QR activo. Llama POST /link primero." });
    return;
  }
  res.json({ qr: currentQr });
});

/**
 * Inicia vinculación: Baileys se conecta solo para emitir QR / completar login,
 * luego puedes cerrar con POST /link/stop o se cierra al quedar open.
 */
app.post("/link", auth, async (_req, res) => {
  if (linkInProgress) {
    res.json({ ok: true, message: "Vinculación ya en curso", hasQr: Boolean(currentQr) });
    return;
  }

  linkInProgress = true;
  currentQr = null;
  linkError = null;
  res.json({ ok: true, message: "Vinculación iniciada" });

  try {
    const linked = await openSocket({
      onQr: async ({ dataUrl }) => {
        currentQr = dataUrl;
      },
    });
    await linked.waitUntilReady();
    await linked.saveCreds();
    await new Promise((r) => setTimeout(r, 2000));
    await linked.close();
    currentQr = null;
  } catch (err) {
    linkError = err instanceof Error ? err.message : String(err);
  } finally {
    linkInProgress = false;
  }
});

app.post("/run", auth, async (_req, res) => {
  try {
    const result = await runBirthdayJob();
    res.json({ ok: true, result });
  } catch (err) {
    res.status(500).json({
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    });
  }
});

app.listen(env.port, () => {
  console.log(`[worker] Escuchando en :${env.port} (solo para pruebas locales)`);
  console.log("[worker] Producción usa GitHub Actions: npm run cron");
  console.log("[worker] Baileys NO está conectado en idle. Solo en /link o /run.");
});
