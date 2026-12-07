import { NextResponse } from "next/server";

/**
 * Dispara el workflow de GitHub Actions (workflow_dispatch).
 * Requiere en Vercel:
 * - GITHUB_TOKEN (PAT con actions:write sobre el repo)
 * - GITHUB_REPO (ej. balammota/whatsapp_bot)
 */
export async function POST() {
  const token = process.env.GITHUB_TOKEN;
  const repo = process.env.GITHUB_REPO || "balammota/whatsapp_bot";
  const workflow =
    process.env.GITHUB_WORKFLOW_FILE || "birthday-cron.yml";
  const ref = process.env.GITHUB_REF || "main";

  if (!token) {
    return NextResponse.json(
      {
        error:
          "Falta GITHUB_TOKEN en Vercel. Crea un PAT con permiso actions:write.",
      },
      { status: 500 }
    );
  }

  const url = `https://api.github.com/repos/${repo}/actions/workflows/${workflow}/dispatches`;

  const res = await fetch(url, {
    method: "POST",
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ref }),
  });

  if (!res.ok) {
    const body = await res.text();
    return NextResponse.json(
      {
        error: `GitHub respondió ${res.status}`,
        detail: body,
      },
      { status: 502 }
    );
  }

  return NextResponse.json({
    ok: true,
    message:
      "Job disparado. Revisa Actions en GitHub; al terminar verás logs aquí y la confirmación en WhatsApp.",
    actionsUrl: `https://github.com/${repo}/actions`,
  });
}
