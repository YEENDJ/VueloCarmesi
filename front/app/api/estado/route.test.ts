// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { GET } from './route'

describe('GET /api/estado', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })

  it('200 si el backend y la base responden', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ ok: true })))
    expect((await GET()).status).toBe(200)
  })

  it('503 si la base falla o el backend no responde', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })))
    expect((await GET()).status).toBe(503)
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('caído') }))
    expect((await GET()).status).toBe(503)
  })
})
