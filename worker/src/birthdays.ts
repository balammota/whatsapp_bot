import { supabase } from "./supabase.js";

export type BirthdayPersona = {
  id: string;
  nombre: string;
  telefono: string;
  fecha_cumple: string;
};

/** Fecha YYYY-MM-DD en zona America/Mexico_City */
export function todayInTimeZone(timeZone = "America/Mexico_City"): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function monthDay(dateStr: string): { month: number; day: number } {
  const [, m, d] = dateStr.split("-").map(Number);
  return { month: m, day: d };
}

export async function getTodaysBirthdays(
  timeZone = "America/Mexico_City"
): Promise<{ date: string; people: BirthdayPersona[] }> {
  const date = todayInTimeZone(timeZone);
  const { month, day } = monthDay(date);

  const { data, error } = await supabase
    .from("personas")
    .select("id, nombre, telefono, fecha_cumple")
    .eq("activo", true);

  if (error) throw error;

  const people = ((data || []) as BirthdayPersona[]).filter((p) => {
    const md = monthDay(p.fecha_cumple);
    return md.month === month && md.day === day;
  });

  return { date, people };
}

export async function getConfig() {
  const { data, error } = await supabase.from("config").select("*").eq("id", 1).single();
  if (error) throw error;
  return data as {
    mensaje_template: string;
    telefono_dueno: string;
    hora_envio: string;
    timezone: string;
  };
}
