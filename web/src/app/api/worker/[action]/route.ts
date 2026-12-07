import { NextRequest, NextResponse } from "next/server";

type Action = "status" | "qr" | "link" | "run";

function workerConfig() {
  const base = process.env.WORKER_URL?.replace(/\/$/, "");
  const secret = process.env.CRON_SECRET;
  if (!base || !secret) {
    throw new Error("Configura WORKER_URL y CRON_SECRET en Vercel");
  }
  return { base, secret };
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  if (action !== "status" && action !== "qr") {
    return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  }
  try {
    const { base, secret } = workerConfig();
    const res = await fetch(`${base}/${action}`, {
      headers: { Authorization: `Bearer ${secret}` },
      cache: "no-store",
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}

export async function POST(
  _req: NextRequest,
  context: { params: Promise<{ action: string }> }
) {
  const { action } = await context.params;
  if (action !== "link" && action !== "run") {
    return NextResponse.json({ error: "Acción no válida" }, { status: 400 });
  }
  try {
    const { base, secret } = workerConfig();
    const res = await fetch(`${base}/${action as Action}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${secret}` },
    });
    const data = await res.json();
    return NextResponse.json(data, { status: res.status });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : String(err) },
      { status: 500 }
    );
  }
}
