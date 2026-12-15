import { isIPv6 } from 'node:net'

interface Peticion {
  ip?: string
  headers: Record<string, string | string[] | undefined>
}

/**
 * La IP de quien llama, para contar sus envíos.
 *
 * En Render toda petición entra por Cloudflare, que escribe `CF-Connecting-IP`
 * con la IP real y rechaza (error 1000) a quien intente mandarla por su cuenta.
 * `X-Forwarded-For` no sirve: Render conserva lo que traiga el cliente, y con
 * una IP inventada en cada petición el límite no frenaba nada (medido el
 * 2026-12-14 contra producción).
 *
 * Solo se le cree a la cabecera dentro de Render, que define `RENDER=true`. En
 * cualquier otro sitio no hay Cloudflare delante y la podría escribir
 * cualquiera. **Si el backend cambia de plataforma, esto hay que revisarlo.**
 */
export function ipCliente(req: Peticion, enRender = process.env.RENDER === 'true'): string {
  const cabecera = req.headers['cf-connecting-ip']
  const ip = enRender && typeof cabecera === 'string' && cabecera ? cabecera.trim() : req.ip
  return agrupar(ip ?? 'desconocida')
}

/**
 * Una conexión IPv6 doméstica trae un bloque /64 entero: 18 trillones de
 * direcciones para una sola persona. Se cuenta el bloque y no la dirección.
 */
function agrupar(ip: string): string {
  if (!isIPv6(ip) || ip.includes('.')) return ip
  const [izquierda, derecha] = ip.split('%')[0].split('::')
  const inicio = izquierda ? izquierda.split(':') : []
  const fin = derecha ? derecha.split(':') : []
  const ceros = derecha === undefined ? 0 : 8 - inicio.length - fin.length
  const grupos = [...inicio, ...Array<string>(ceros).fill('0'), ...fin]
  return `${grupos
    .slice(0, 4)
    .map((g) => parseInt(g, 16).toString(16))
    .join(':')}::/64`
}
