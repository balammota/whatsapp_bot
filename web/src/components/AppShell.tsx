"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { getSupabase } from "@/lib/supabase";
import type { BaileysMeta, Config, MessageLog, Persona } from "@/lib/types";

function monthDayLabel(fecha: string) {
  const d = new Date(`${fecha}T12:00:00`);
  return d.toLocaleDateString("es-MX", { day: "numeric", month: "long" });
}

function todayMonthDay() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Mexico_City",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(new Date());
  const month = parts.find((p) => p.type === "month")?.value;
  const day = parts.find((p) => p.type === "day")?.value;
  return `${month}-${day}`;
}

export default function AppShell() {
  const [personas, setPersonas] = useState<Persona[]>([]);
  const [config, setConfig] = useState<Config | null>(null);
  const [logs, setLogs] = useState<MessageLog[]>([]);
  const [meta, setMeta] = useState<BaileysMeta | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [qr, setQr] = useState<string | null>(null);
  const [linkBusy, setLinkBusy] = useState(false);
  const [runBusy, setRunBusy] = useState(false);
  const [form, setForm] = useState({
    nombre: "",
    telefono: "",
    fecha_cumple: "",
  });

  const load = useCallback(async () => {
    try {
      setError(null);
      const supabase = getSupabase();
      const [p, c, l, m] = await Promise.all([
        supabase.from("personas").select("*").order("nombre"),
        supabase.from("config").select("*").eq("id", 1).single(),
        supabase.from("message_logs").select("*").order("enviado_at", { ascending: false }).limit(30),
        supabase.from("baileys_meta").select("*").eq("id", 1).single(),
      ]);
      if (p.error) throw p.error;
      if (c.error) throw c.error;
      if (l.error) throw l.error;
      if (m.error) throw m.error;
      setPersonas(p.data as Persona[]);
      setConfig(c.data as Config);
      setLogs(l.data as MessageLog[]);
      setMeta(m.data as BaileysMeta);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const todays = useMemo(() => {
    const md = todayMonthDay();
    return personas.filter((p) => p.activo && p.fecha_cumple.slice(5) === md);
  }, [personas]);

  async function addPersona(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const supabase = getSupabase();
      const { error: insertError } = await supabase.from("personas").insert({
        nombre: form.nombre.trim(),
        telefono: form.telefono.trim(),
        fecha_cumple: form.fecha_cumple,
      });
      if (insertError) throw insertError;
      setForm({ nombre: "", telefono: "", fecha_cumple: "" });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function removePersona(id: string) {
    if (!confirm("¿Eliminar esta persona?")) return;
    const supabase = getSupabase();
    const { error: delError } = await supabase.from("personas").delete().eq("id", id);
    if (delError) {
      setError(delError.message);
      return;
    }
    await load();
  }

  async function saveConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!config) return;
    setSaving(true);
    setError(null);
    try {
      const supabase = getSupabase();
      const { error: upError } = await supabase
        .from("config")
        .update({
          mensaje_template: config.mensaje_template,
          telefono_dueno: config.telefono_dueno,
          updated_at: new Date().toISOString(),
        })
        .eq("id", 1);
      if (upError) throw upError;
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  }

  async function startLink() {
    setLinkBusy(true);
    setQr(null);
    setError(null);
    try {
      const start = await fetch("/api/worker/link", { method: "POST" });
      const startData = await start.json();
      if (!start.ok) throw new Error(startData.error || "No se pudo iniciar vinculación");

      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 2000));
        const statusRes = await fetch("/api/worker/status");
        const status = await statusRes.json();
        if (status.linkError) throw new Error(status.linkError);
        if (status.hasQr) {
          const qrRes = await fetch("/api/worker/qr");
          const qrData = await qrRes.json();
          if (qrData.qr) setQr(qrData.qr);
        }
        if (status.meta?.linked && !status.linkInProgress) {
          setQr(null);
          await load();
          break;
        }
        if (!status.linkInProgress && i > 2) {
          await load();
          break;
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setLinkBusy(false);
    }
  }

  async function runNow() {
    setRunBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/worker/run", { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Falló el envío");
      alert(
        data.result?.skippedNoBirthdays
          ? `Sin cumpleaños hoy (${data.result.date}). WhatsApp no se conectó.`
          : `Listo. Enviados: ${(data.result?.sent || []).join(", ") || "ninguno"}`
      );
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setRunBusy(false);
    }
  }

  if (loading) {
    return (
      <main className="mx-auto flex min-h-screen max-w-5xl items-center justify-center px-6">
        <p className="pulse-soft text-[var(--muted)]">Cargando…</p>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-6 py-10 md:py-14">
      <header className="rise mb-10">
        <p className="mb-2 text-sm font-semibold uppercase tracking-[0.18em] text-[var(--leaf)]">
          Automático · CDMX
        </p>
        <h1 className="text-4xl font-semibold text-[var(--ink)] md:text-5xl">
          Cumpleaños WhatsApp
        </h1>
        <p className="mt-3 max-w-2xl text-base text-[var(--muted)] md:text-lg">
          Lista de personas, un mensaje editable y un worker que solo se conecta
          el día que alguien cumple años.
        </p>
      </header>

      {error && (
        <div className="rise mb-6 border border-red-200 bg-red-50 px-4 py-3 text-sm text-[var(--danger)]">
          {error}
        </div>
      )}

      <section className="rise mb-8 grid gap-4 md:grid-cols-3" style={{ animationDelay: "60ms" }}>
        <div className="border border-[var(--line)] bg-white/70 px-5 py-4 backdrop-blur">
          <p className="text-xs uppercase tracking-wider text-[var(--muted)]">Personas</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-3xl">{personas.length}</p>
        </div>
        <div className="border border-[var(--line)] bg-white/70 px-5 py-4 backdrop-blur">
          <p className="text-xs uppercase tracking-wider text-[var(--muted)]">Hoy cumplen</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-3xl">{todays.length}</p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {todays.length ? todays.map((t) => t.nombre).join(", ") : "Nadie"}
          </p>
        </div>
        <div className="border border-[var(--line)] bg-white/70 px-5 py-4 backdrop-blur">
          <p className="text-xs uppercase tracking-wider text-[var(--muted)]">WhatsApp</p>
          <p className="mt-1 font-[family-name:var(--font-display)] text-2xl">
            {meta?.linked ? "Vinculado" : "Sin vincular"}
          </p>
          <p className="mt-1 text-sm text-[var(--muted)]">
            {meta?.last_run_summary || "Aún no hay ejecuciones"}
          </p>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <section className="rise border border-[var(--line)] bg-white/80 p-6 backdrop-blur" style={{ animationDelay: "100ms" }}>
          <h2 className="text-2xl">Personas</h2>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Nombre, teléfono con código de país y fecha de cumpleaños.
          </p>

          <form onSubmit={addPersona} className="mt-5 grid gap-3 sm:grid-cols-2">
            <label className="block text-sm sm:col-span-2">
              <span className="mb-1 block text-[var(--muted)]">Nombre</span>
              <input
                required
                value={form.nombre}
                onChange={(e) => setForm((f) => ({ ...f, nombre: e.target.value }))}
                className="w-full border border-[var(--line)] bg-[var(--paper)] px-3 py-2 outline-none ring-[var(--leaf)] focus:ring-2"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Teléfono</span>
              <input
                required
                placeholder="5215512345678"
                value={form.telefono}
                onChange={(e) => setForm((f) => ({ ...f, telefono: e.target.value }))}
                className="w-full border border-[var(--line)] bg-[var(--paper)] px-3 py-2 outline-none ring-[var(--leaf)] focus:ring-2"
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block text-[var(--muted)]">Cumpleaños</span>
              <input
                required
                type="date"
                value={form.fecha_cumple}
                onChange={(e) => setForm((f) => ({ ...f, fecha_cumple: e.target.value }))}
                className="w-full border border-[var(--line)] bg-[var(--paper)] px-3 py-2 outline-none ring-[var(--leaf)] focus:ring-2"
              />
            </label>
            <button
              type="submit"
              disabled={saving}
              className="sm:col-span-2 bg-[var(--leaf)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[var(--leaf-deep)] disabled:opacity-60"
            >
              Agregar persona
            </button>
          </form>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full min-w-[480px] text-left text-sm">
              <thead>
                <tr className="border-b border-[var(--line)] text-[var(--muted)]">
                  <th className="py-2 font-medium">Nombre</th>
                  <th className="py-2 font-medium">Teléfono</th>
                  <th className="py-2 font-medium">Fecha</th>
                  <th className="py-2 font-medium"></th>
                </tr>
              </thead>
              <tbody>
                {personas.map((p) => (
                  <tr key={p.id} className="border-b border-[var(--line)]/70">
                    <td className="py-3 pr-3 font-medium">{p.nombre}</td>
                    <td className="py-3 pr-3 text-[var(--muted)]">{p.telefono}</td>
                    <td className="py-3 pr-3">{monthDayLabel(p.fecha_cumple)}</td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => removePersona(p.id)}
                        className="text-[var(--danger)] hover:underline"
                      >
                        Eliminar
                      </button>
                    </td>
                  </tr>
                ))}
                {!personas.length && (
                  <tr>
                    <td colSpan={4} className="py-6 text-[var(--muted)]">
                      Todavía no hay personas.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        <div className="space-y-8">
          <section className="rise border border-[var(--line)] bg-white/80 p-6 backdrop-blur" style={{ animationDelay: "140ms" }}>
            <h2 className="text-2xl">Mensaje</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Usa {"{nombre}"} para personalizar.
            </p>
            {config && (
              <form onSubmit={saveConfig} className="mt-4 space-y-3">
                <textarea
                  rows={5}
                  value={config.mensaje_template}
                  onChange={(e) =>
                    setConfig({ ...config, mensaje_template: e.target.value })
                  }
                  className="w-full border border-[var(--line)] bg-[var(--paper)] px-3 py-2 outline-none ring-[var(--leaf)] focus:ring-2"
                />
                <label className="block text-sm">
                  <span className="mb-1 block text-[var(--muted)]">
                    Tu número (confirmaciones)
                  </span>
                  <input
                    required
                    value={config.telefono_dueno}
                    onChange={(e) =>
                      setConfig({ ...config, telefono_dueno: e.target.value })
                    }
                    placeholder="52155..."
                    className="w-full border border-[var(--line)] bg-[var(--paper)] px-3 py-2 outline-none ring-[var(--leaf)] focus:ring-2"
                  />
                </label>
                <button
                  type="submit"
                  disabled={saving}
                  className="w-full border border-[var(--leaf)] px-4 py-2.5 text-sm font-semibold text-[var(--leaf-deep)] transition hover:bg-[var(--mist)] disabled:opacity-60"
                >
                  Guardar mensaje
                </button>
              </form>
            )}
          </section>

          <section className="rise border border-[var(--line)] bg-white/80 p-6 backdrop-blur" style={{ animationDelay: "180ms" }}>
            <h2 className="text-2xl">WhatsApp</h2>
            <p className="mt-1 text-sm text-[var(--muted)]">
              Vincular una vez. El cron diario conecta solo si hay cumpleaños.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              <button
                type="button"
                onClick={startLink}
                disabled={linkBusy}
                className="bg-[var(--ink)] px-4 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:opacity-60"
              >
                {linkBusy ? "Esperando QR / vínculo…" : "Vincular WhatsApp"}
              </button>
              <button
                type="button"
                onClick={runNow}
                disabled={runBusy}
                className="border border-[var(--line)] px-4 py-2.5 text-sm font-semibold transition hover:bg-[var(--mist)] disabled:opacity-60"
              >
                {runBusy ? "Ejecutando…" : "Probar envío de hoy"}
              </button>
            </div>
            {qr && (
              <div className="mt-4 flex flex-col items-center gap-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={qr} alt="QR WhatsApp" className="h-56 w-56 border border-[var(--line)] bg-white p-2" />
                <p className="text-center text-xs text-[var(--muted)]">
                  WhatsApp → Dispositivos vinculados → Vincular dispositivo
                </p>
              </div>
            )}
          </section>
        </div>
      </div>

      <section className="rise mt-8 border border-[var(--line)] bg-white/80 p-6 backdrop-blur" style={{ animationDelay: "220ms" }}>
        <h2 className="text-2xl">Últimos envíos</h2>
        <div className="mt-4 space-y-3">
          {logs.map((log) => (
            <div key={log.id} className="border-b border-[var(--line)]/80 pb-3 text-sm last:border-0">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <p className="font-semibold">
                  {log.nombre}{" "}
                  <span
                    className={
                      log.status === "sent" ? "text-[var(--ok)]" : "text-[var(--danger)]"
                    }
                  >
                    · {log.status}
                  </span>
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {new Date(log.enviado_at).toLocaleString("es-MX", {
                    timeZone: "America/Mexico_City",
                  })}
                </p>
              </div>
              <p className="mt-1 text-[var(--muted)]">{log.mensaje}</p>
              {log.error && <p className="mt-1 text-[var(--danger)]">{log.error}</p>}
            </div>
          ))}
          {!logs.length && <p className="text-[var(--muted)]">Sin envíos todavía.</p>}
        </div>
      </section>
    </main>
  );
}
