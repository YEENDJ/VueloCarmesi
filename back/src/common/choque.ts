/**
 * Si la base deshizo una transacción porque chocó con otra: dos que se esperan
 * entre sí (deadlock, 40P01) o un conflicto de escritura (40001). No es un error
 * de los datos: repetirla basta.
 */
export function esChoque(err: unknown): boolean {
  const { code, message, cause } = (err ?? {}) as {
    code?: string
    message?: string
    cause?: unknown
  }
  if (code === 'P2034' || code === '40P01' || code === '40001') return true
  if (/deadlock detected|write conflict|40P01|40001/i.test(message ?? '')) return true
  return cause ? esChoque(cause) : false
}

/** Corre algo transaccional y lo repite si chocó. Cualquier otro error sube tal cual. */
export async function repetirSiChoca<T>(correr: () => Promise<T>, veces = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await correr()
    } catch (err) {
      if (i >= veces || !esChoque(err)) throw err
      await new Promise((r) => setTimeout(r, 50 * i + Math.random() * 50))
    }
  }
}
