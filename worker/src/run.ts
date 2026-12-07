import { openSocket } from "./baileys.js";
import { getConfig, getTodaysBirthdays } from "./birthdays.js";
import { renderTemplate, toWhatsAppJid } from "./phone.js";
import { supabase } from "./supabase.js";
import type { RunResult } from "./types.js";

async function logMessage(entry: {
  persona_id: string | null;
  nombre: string;
  telefono: string;
  mensaje: string;
  status: "sent" | "error" | "skipped";
  error?: string;
}) {
  await supabase.from("message_logs").insert({
    persona_id: entry.persona_id,
    nombre: entry.nombre,
    telefono: entry.telefono,
    mensaje: entry.mensaje,
    status: entry.status,
    error: entry.error ?? null,
  });
}

async function saveRunSummary(summary: string) {
  await supabase.from("baileys_meta").upsert({
    id: 1,
    last_run_at: new Date().toISOString(),
    last_run_summary: summary,
    updated_at: new Date().toISOString(),
  });
}

/**
 * Flujo diario:
 * 1) Lee cumpleaños de hoy (CDMX)
 * 2) Si no hay, sale sin abrir WhatsApp
 * 3) Si hay: conecta → envía → confirma al dueño → desconecta
 */
export async function runBirthdayJob(): Promise<RunResult> {
  const config = await getConfig();
  const timeZone = config.timezone || "America/Mexico_City";
  const { date, people } = await getTodaysBirthdays(timeZone);

  if (people.length === 0) {
    const result: RunResult = {
      date,
      birthdayCount: 0,
      sent: [],
      errors: [],
      confirmationSent: false,
      skippedNoBirthdays: true,
    };
    await saveRunSummary(`Sin cumpleaños el ${date}. WhatsApp no se conectó.`);
    return result;
  }

  if (!config.telefono_dueno?.trim()) {
    throw new Error("Configura telefono_dueno en la UI antes de enviar.");
  }

  const linked = await openSocket({ requireExistingSession: true });

  const sent: string[] = [];
  const errors: { nombre: string; error: string }[] = [];

  try {
    await linked.waitUntilReady();

    for (const persona of people) {
      const mensaje = renderTemplate(config.mensaje_template, persona.nombre);
      try {
        await linked.sock.sendMessage(toWhatsAppJid(persona.telefono), {
          text: mensaje,
        });
        await logMessage({
          persona_id: persona.id,
          nombre: persona.nombre,
          telefono: persona.telefono,
          mensaje,
          status: "sent",
        });
        sent.push(persona.nombre);
        // Pequeña pausa para no spamear y dar tiempo a sync
        await new Promise((r) => setTimeout(r, 1500));
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        errors.push({ nombre: persona.nombre, error: message });
        await logMessage({
          persona_id: persona.id,
          nombre: persona.nombre,
          telefono: persona.telefono,
          mensaje,
          status: "error",
          error: message,
        });
      }
    }

    let confirmationSent = false;
    const lines = [
      `Cumpleaños ${date}`,
      sent.length ? `Enviados: ${sent.join(", ")}` : "Ningún envío exitoso.",
      errors.length
        ? `Errores: ${errors.map((e) => `${e.nombre} (${e.error})`).join("; ")}`
        : null,
    ].filter(Boolean);

    try {
      await linked.sock.sendMessage(toWhatsAppJid(config.telefono_dueno), {
        text: lines.join("\n"),
      });
      confirmationSent = true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push({ nombre: "confirmación-dueño", error: message });
    }

    // Espera breve para que el sync multi-device llegue al teléfono
    await new Promise((r) => setTimeout(r, 3000));
    await linked.saveCreds();

    const result: RunResult = {
      date,
      birthdayCount: people.length,
      sent,
      errors,
      confirmationSent,
      skippedNoBirthdays: false,
    };

    await saveRunSummary(
      `Fecha ${date}. Enviados: ${sent.length}. Errores: ${errors.length}. Confirmación: ${confirmationSent}`
    );

    return result;
  } finally {
    await linked.close();
  }
}
