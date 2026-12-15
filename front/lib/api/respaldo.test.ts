import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { conRespaldo, ESPERA_MAXIMA_MS } from './respaldo'

const falla = () => Promise.reject(new Error('caído'))

describe('conRespaldo', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => {}) })
  afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks() })

  it('si falla, devuelve la última respuesta buena', async () => {
    await conRespaldo('a', async () => [1])
    await conRespaldo('a', async () => [2])
    expect(await conRespaldo('a', falla)).toEqual([2])
  })

  it('sin copia previa devuelve null, que no es lo mismo que vacío', async () => {
    expect(await conRespaldo('b', falla)).toBeNull()
    expect(await conRespaldo('b', async () => [])).toEqual([])
  })

  it('no mezcla las copias de dos claves', async () => {
    await conRespaldo('productos:es', async () => ['cacao'])
    expect(await conRespaldo('productos:en', falla)).toBeNull()
  })

  it('no espera para siempre, y aprovecha la respuesta que llega tarde', async () => {
    vi.useFakeTimers()
    let responder!: (v: number[]) => void
    const resultado = conRespaldo('c', () => new Promise<number[]>(r => { responder = r }))
    await vi.advanceTimersByTimeAsync(ESPERA_MAXIMA_MS)
    expect(await resultado).toBeNull()
    responder([3])
    await vi.advanceTimersByTimeAsync(0)
    expect(await conRespaldo('c', falla)).toEqual([3])
  })
})
