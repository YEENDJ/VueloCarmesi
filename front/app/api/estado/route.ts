import { NextResponse } from 'next/server'

/**
 * Si el sitio entero funciona, en una sola URL para el monitoreo externo.
 *
 * Que esto responda ya prueba el front; `GET /salud/base` prueba el backend, la
 * base y que haya catálogo. Con cualquiera caído responde 503 y cron-job.org
 * avisa por correo. Cómo se configura: docs/monitoreo.md.
 */

const BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'

export const dynamic = 'force-dynamic'

export async function GET() {
  let backend = false
  try {
    const res = await fetch(`${BASE}/salud/base`, {
      cache: 'no-store',
      // cron-job.org corta a los 30 s: hay que responder antes.
      signal: AbortSignal.timeout(25_000),
    })
    backend = res.ok
    if (!res.ok) console.error(`[estado] el backend respondió ${res.status}`)
  } catch (err) {
    console.error(`[estado] backend sin respuesta: ${(err as Error).message}`)
  }
  return NextResponse.json(
    { ok: backend },
    { status: backend ? 200 : 503, headers: { 'Cache-Control': 'no-store' } },
  )
}
