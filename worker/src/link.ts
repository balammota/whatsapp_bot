import { openSocket } from "./baileys.js";

/**
 * Modo vinculación por terminal (útil en local o Railway one-off).
 * Escanea el QR que se imprime / genera.
 */
async function main() {
  console.log("[link] Generando sesión WhatsApp…");

  const linked = await openSocket({
    onQr: async (qrDataUrl) => {
      console.log("[link] Escanea este QR desde WhatsApp → Dispositivos vinculados.");
      console.log("[link] QR (data URL, ábrelo en el navegador):");
      console.log(qrDataUrl.slice(0, 80) + "…");
      // También intenta imprimir en ASCII si hay TTY
      try {
        const qrcodeTerminal = await import("qrcode");
        const raw = qrDataUrl.replace(/^data:image\/png;base64,/, "");
        // El dataURL ya es imagen; para terminal usamos el update.qr vía baileys print — fallback:
        console.log("[link] Abre la UI /link o pega el data URL completo en un navegador.");
        void raw;
        void qrcodeTerminal;
      } catch {
        // ignore
      }
    },
  });

  await linked.waitUntilReady();
  console.log("[link] ¡Vinculado! Guardando y cerrando…");
  await linked.saveCreds();
  await new Promise((r) => setTimeout(r, 2000));
  await linked.close();
  process.exit(0);
}

main().catch((err) => {
  console.error("[link] Error:", err);
  process.exit(1);
});
