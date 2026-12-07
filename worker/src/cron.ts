import { runBirthdayJob } from "./run.js";

async function main() {
  console.log("[cron] Iniciando job de cumpleaños…");
  try {
    const result = await runBirthdayJob();
    console.log("[cron] Resultado:", JSON.stringify(result, null, 2));
    process.exit(0);
  } catch (err) {
    console.error("[cron] Error:", err);
    process.exit(1);
  }
}

main();
