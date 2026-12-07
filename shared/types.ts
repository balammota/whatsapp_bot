export type Persona = {
  id: string;
  nombre: string;
  telefono: string;
  fecha_cumple: string; // YYYY-MM-DD
  activo: boolean;
  created_at: string;
  updated_at: string;
};

export type Config = {
  id: number;
  mensaje_template: string;
  telefono_dueno: string;
  hora_envio: string;
  timezone: string;
  updated_at: string;
};

export type MessageLog = {
  id: string;
  persona_id: string | null;
  nombre: string;
  telefono: string;
  mensaje: string;
  status: "sent" | "error" | "skipped";
  error: string | null;
  enviado_at: string;
};

export type BaileysMeta = {
  id: number;
  linked: boolean;
  last_connected_at: string | null;
  last_run_at: string | null;
  last_run_summary: string | null;
  updated_at: string;
};

export type RunResult = {
  date: string;
  birthdayCount: number;
  sent: string[];
  errors: { nombre: string; error: string }[];
  confirmationSent: boolean;
  skippedNoBirthdays: boolean;
};
