/**
 * Lo último que el backend respondió bien, para no quedarse sin catálogo si cae.
 *
 * La caché de Next ya sirve la copia vencida mientras el backend no responde,
 * pero guardar en el panel la borra: si justo entonces falla, no queda nada que
 * mostrar. Va en memoria y no en esa caché porque `revalidatePath` se llevaría
 * también el respaldo, y porque así no gasta escrituras ISR.
 *
 * Vive lo que viva el proceso del servidor: uno recién arrancado no tiene copia,
 * y ahí la página dice que no pudo cargar en vez de que no hay productos.
 */
const ultimoBueno = new Map<string, unknown>()

/** Un backend colgado no puede dejar al visitante mirando una página en blanco. */
export const ESPERA_MAXIMA_MS = 20_000

/**
 * Devuelve lo que responda `pedir`; si falla o tarda de más, la última respuesta
 * buena; y `null` si tampoco la hay.
 *
 * Deja de esperar sin cancelar la petición: si Render estaba arrancando, la
 * respuesta puede llegar después y queda de respaldo para el próximo intento.
 */
export async function conRespaldo<T>(clave: string, pedir: () => Promise<T>): Promise<T | null> {
  const peticion = pedir().then(datos => {
    ultimoBueno.set(clave, datos)
    return datos
  })
  let reloj: ReturnType<typeof setTimeout> | undefined
  const limite = new Promise<never>((_, rechazar) => {
    reloj = setTimeout(() => rechazar(new Error('el backend no respondió a tiempo')), ESPERA_MAXIMA_MS)
  })
  try {
    return await Promise.race([peticion, limite])
  } catch (err) {
    const copia = ultimoBueno.get(clave) as T | undefined
    console.error(`[${clave}] no se pudo cargar${copia ? ', se muestra la última copia' : ''}:`, err)
    return copia ?? null
  } finally {
    clearTimeout(reloj)
  }
}
