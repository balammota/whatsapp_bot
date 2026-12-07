import QRCode from "qrcode";
import { openSocket } from "./baileys.js";
import { writeFile } from "node:fs/promises";
import path from "node:path";

/**
 * Vinculación local (una vez). La sesión se guarda en Supabase
 * y el cron de GitHub Actions la reutiliza.
 */
async function main() {
  console.log("[link] Generando sesión WhatsApp…");
  console.log("[link] WhatsApp → Dispositivos vinculados → Vincular dispositivo");

  const linked = await openSocket({
    onQr: async ({ raw, dataUrl }) => {
      const ascii = await QRCode.toString(raw, { type: "terminal", small: true });
      console.log("\n" + ascii + "\n");

      const out = path.resolve(process.cwd(), "qr.png");
      const base64 = dataUrl.replace(/^data:image\/png;base64,/, "");
      await writeFile(out, Buffer.from(base64, "base64"));
      console.log(`[link] También guardé el QR en: ${out}`);
    },
  });

  await linked.waitUntilReady();
  console.log("[link] ¡Vinculado! Guardando sesión en Supabase y cerrando…");
  await linked.saveCreds();
  await new Promise((r) => setTimeout(r, 2000));
  await linked.close();
  console.log("[link] Listo. Ya puedes usar el cron de GitHub Actions.");
  process.exit(0);
}

main().catch((err) => {
  console.error("[link] Error:", err);
  process.exit(1);
});
