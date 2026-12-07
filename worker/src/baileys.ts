import makeWASocket, {
  DisconnectReason,
  fetchLatestBaileysVersion,
  makeCacheableSignalKeyStore,
  type WASocket,
} from "@whiskeysockets/baileys";
import { Boom } from "@hapi/boom";
import pino from "pino";
import QRCode from "qrcode";
import { useSupabaseAuthState } from "./auth-state.js";
import { supabase } from "./supabase.js";

const logger = pino({ level: process.env.LOG_LEVEL || "silent" });

export type LinkedSocket = {
  sock: WASocket;
  saveCreds: () => Promise<void>;
  waitUntilReady: () => Promise<void>;
  close: () => Promise<void>;
};

async function markLinked(linked: boolean) {
  await supabase.from("baileys_meta").upsert({
    id: 1,
    linked,
    ...(linked ? { last_connected_at: new Date().toISOString() } : {}),
    updated_at: new Date().toISOString(),
  });
}

/**
 * Abre sesión Baileys, espera conexión (o QR), y permite cerrar después.
 * markOnlineOnConnect: false — no quedar "en línea" de más.
 */
export async function openSocket(options?: {
  onQr?: (payload: { raw: string; dataUrl: string }) => void | Promise<void>;
  requireExistingSession?: boolean;
}): Promise<LinkedSocket> {
  const { state, saveCreds, clearAuth } = await useSupabaseAuthState();
  const { version } = await fetchLatestBaileysVersion();

  if (options?.requireExistingSession && !state.creds.me) {
    throw new Error(
      "WhatsApp no está vinculado. En local corre: npm run link (carpeta worker)."
    );
  }

  let resolveReady!: () => void;
  let rejectReady!: (err: Error) => void;
  let settled = false;
  const readyPromise = new Promise<void>((resolve, reject) => {
    resolveReady = () => {
      if (!settled) {
        settled = true;
        resolve();
      }
    };
    rejectReady = (err) => {
      if (!settled) {
        settled = true;
        reject(err);
      }
    };
  });

  let closed = false;
  let sock: WASocket;

  const start = () => {
    sock = makeWASocket({
      version,
      logger,
      printQRInTerminal: false,
      auth: {
        creds: state.creds,
        keys: makeCacheableSignalKeyStore(state.keys, logger),
      },
      markOnlineOnConnect: false,
      syncFullHistory: false,
      getMessage: async () => undefined,
    });

    sock.ev.on("creds.update", saveCreds);

    sock.ev.on("connection.update", async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr && options?.onQr) {
        const dataUrl = await QRCode.toDataURL(qr);
        await options.onQr({ raw: qr, dataUrl });
      }

      if (connection === "open") {
        await markLinked(true);
        resolveReady();
      }

      if (connection === "close") {
        const statusCode = (lastDisconnect?.error as Boom | undefined)?.output
          ?.statusCode;
        const loggedOut = statusCode === DisconnectReason.loggedOut;

        if (loggedOut) {
          await clearAuth();
          rejectReady(
            new Error("Sesión cerrada en el teléfono. Vuelve a vincular el QR.")
          );
          return;
        }

        if (closed || settled) return;

        // Reintento corto mientras aún esperamos estar listos
        try {
          sock.end(undefined);
        } catch {
          // ignore
        }
        setTimeout(() => {
          if (!closed && !settled) start();
        }, 1500);
      }
    });
  };

  start();

  return {
    get sock() {
      return sock;
    },
    saveCreds,
    waitUntilReady: () =>
      Promise.race([
        readyPromise,
        new Promise<void>((_, reject) =>
          setTimeout(
            () =>
              reject(new Error("Timeout esperando conexión de WhatsApp (90s).")),
            90_000
          )
        ),
      ]),
    close: async () => {
      closed = true;
      try {
        sock?.end(undefined);
      } catch {
        // ignore
      }
    },
  };
}
