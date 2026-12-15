type Candidato = {
  id: string
  stock: number
  categoria: string
  badge?: string | null
}

/**
 * Qué productos salen en la portada.
 *
 * Mandan los que el negocio marcó «Destacado» en el panel. Si no llegan al
 * límite se completa con uno por cada categoría que aún no esté, para que la
 * vitrina cuente que hay café y miel además de chocolate, y solo después con
 * lo demás. Dentro de cada paso se respeta el orden del backend.
 *
 * Fuera lo agotado, aunque esté marcado: es una invitación a comprar algo que
 * no se puede comprar.
 */
export function productosDePortada<T extends Candidato>(catalogo: T[], limite = 4): T[] {
  const disponibles = catalogo.filter(p => p.stock > 0)
  const elegidos = disponibles.filter(p => p.badge === 'Destacado').slice(0, limite)

  for (const p of disponibles) {
    if (elegidos.length >= limite) break
    if (!elegidos.some(e => e.categoria === p.categoria)) elegidos.push(p)
  }
  for (const p of disponibles) {
    if (elegidos.length >= limite) break
    if (!elegidos.some(e => e.id === p.id)) elegidos.push(p)
  }
  return elegidos
}
