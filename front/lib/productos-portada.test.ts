import { describe, it, expect } from 'vitest'
import { productosDePortada } from './productos-portada'

const p = (id: string, categoria: string, stock = 5, badge: string | null = null) =>
  ({ id, categoria, stock, badge })
const ids = (lista: { id: string }[]) => lista.map(x => x.id)

describe('productosDePortada', () => {
  it('pone primero los destacados y completa con categorías que faltan', () => {
    const catalogo = [
      p('gragea', 'chocolates'), p('cafe', 'cafe'), p('miel', 'despensa'),
      p('aricao', 'chocolates', 5, 'Destacado'), p('aretes', 'regalos'),
    ]
    expect(ids(productosDePortada(catalogo))).toEqual(['aricao', 'cafe', 'miel', 'aretes'])
  })

  it('sin destacados ni categorías suficientes, rellena sin repetir', () => {
    const catalogo = [p('a', 'chocolates'), p('b', 'chocolates'), p('c', 'cafe'), p('d', 'cafe'), p('e', 'cafe')]
    expect(ids(productosDePortada(catalogo))).toEqual(['a', 'c', 'b', 'd'])
  })

  it('no muestra lo agotado aunque esté destacado', () => {
    expect(ids(productosDePortada([p('a', 'cafe', 0, 'Destacado'), p('b', 'cafe')]))).toEqual(['b'])
    expect(productosDePortada([p('a', 'cafe', 0)])).toEqual([])
  })

  it('no pasa del límite con más destacados de los que caben', () => {
    const catalogo = ['a', 'b', 'c', 'd', 'e'].map(id => p(id, 'cafe', 5, 'Destacado'))
    expect(ids(productosDePortada(catalogo))).toEqual(['a', 'b', 'c', 'd'])
  })
})
