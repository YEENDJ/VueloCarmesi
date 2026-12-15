// @vitest-environment node
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, describe, it, expect } from 'vitest'
import { cumpleFiltroFecha, formatFechaReserva } from './fecha-reserva'

// El error solo aparece al oeste de Greenwich: en un servidor en UTC pasaría
// inadvertido, así que se fija la zona de quien usa el panel.
const zonaOriginal = process.env.TZ
beforeAll(() => { process.env.TZ = 'America/Bogota' })
afterAll(() => {
  if (zonaOriginal === undefined) delete process.env.TZ
  else process.env.TZ = zonaOriginal
})

const RESERVA = '2026-12-20T00:00:00.000Z'

describe('fecha de la reserva en el panel, en hora de Colombia', () => {
  it('la prueba corre de verdad en hora de Colombia', () => {
    expect(new Date(RESERVA).getTimezoneOffset()).toBe(300)
  })

  it('muestra el día reservado y no el anterior', () => {
    const texto = formatFechaReserva(RESERVA, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })
    expect(texto).toContain('domingo')
    expect(texto).toContain('20 de diciembre')
  })

  it('el día 1 se muestra y se filtra en su mes', () => {
    const primero = '2027-01-01T00:00:00.000Z'
    expect(formatFechaReserva(primero, { month: 'long', year: 'numeric' })).toContain('enero')
    expect(cumpleFiltroFecha(primero, { mes: '2027-01' })).toBe(true)
    expect(cumpleFiltroFecha(primero, { mes: '2026-12' })).toBe(false)
  })

  it('el rango incluye los dos extremos y nada por fuera', () => {
    expect(cumpleFiltroFecha(RESERVA, { desde: '2026-12-20', hasta: '2026-12-20' })).toBe(true)
    expect(cumpleFiltroFecha(RESERVA, { desde: '2026-12-21' })).toBe(false)
    expect(cumpleFiltroFecha(RESERVA, { hasta: '2026-12-19' })).toBe(false)
  })

  it('sin filtro entran todas', () => {
    expect(cumpleFiltroFecha(RESERVA, { mes: '', desde: '', hasta: '' })).toBe(true)
  })
})

it('ninguna pantalla del panel lee la fecha de la reserva por su cuenta', () => {
  const raiz = path.resolve(__dirname, '../..')
  const infractores = ['app/admin', 'components/admin'].flatMap(carpeta =>
    readdirSync(path.join(raiz, carpeta), { recursive: true, encoding: 'utf8' })
      .filter(f => f.endsWith('.tsx'))
      .map(f => path.join(carpeta, f)),
  ).filter(f => /new Date\(\s*\w+\.fecha\s*\)/.test(readFileSync(path.join(raiz, f), 'utf8')))
  expect(infractores, 'usa formatFechaReserva (lib/admin/fecha-reserva.ts)').toEqual([])
})
