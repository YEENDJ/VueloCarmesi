import { timingSafeEqual } from 'node:crypto'
import { applyDecorators, Injectable, UseGuards, type ExecutionContext } from '@nestjs/common'
import { Throttle, ThrottlerGuard, type ThrottlerOptions } from '@nestjs/throttler'
import type { Request } from 'express'
import { CaptchaGuard } from './captcha'
import { ipCliente } from './ip-cliente'

/**
 * Cuántos envíos acepta cada formulario público desde una misma IP.
 *
 * Los cuatro formularios —pedido, reserva, contacto y grupos— son `POST`
 * abiertos, y cada envío escribe en la base, manda correo por Gmail y avisa
 * por Telegram. El honeypot para a los bots torpes; esto frena al resto:
 * sin límite, un script llenaba la bandeja, agotaba el cupo diario de Gmail y
 * apartaba stock con pedidos falsos.
 *
 * Los topes sobran para una persona: nadie reserva cinco veces en un minuto.
 * Una familia o una oficina que comparten IP tienen margen igual.
 */
export const LIMITES_FORMULARIOS: ThrottlerOptions[] = [
  { name: 'minuto', ttl: 60_000, limit: 5 },
  { name: 'hora', ttl: 60 * 60_000, limit: 20 },
]

/** El de la librería cuenta por `req.ip`; detrás de Render hace falta `ipCliente`. */
@Injectable()
export class LimitePorIpGuard extends ThrottlerGuard {
  protected getTracker(req: Request): Promise<string> {
    return Promise.resolve(ipCliente(req))
  }
}

/**
 * Se aplica por ruta y no como guard global a propósito: los `GET` del
 * catálogo los hace el servidor de Vercel, siempre desde las mismas pocas IPs,
 * y un límite global dejaría la tienda en blanco en cuanto el sitio tuviera
 * tráfico o se reconstruyera. Tampoco va en el panel, que llega por el puente.
 */
export const LimiteFormularios = () => UseGuards(LimitePorIpGuard)

/**
 * Para los cuatro formularios: el pedido y la reserva apartan stock o cupo, y
 * contacto y grupos gastan el cupo diario de correos. Primero el límite y después el captcha: lo que ya sobra no gasta una
 * consulta a Cloudflare.
 */
export const LimiteYCaptcha = () => UseGuards(LimitePorIpGuard, CaptchaGuard)

/**
 * Para la consulta que la página repite sola mientras espera al banco. Mucho
 * más holgado que un formulario: varias personas detrás de una misma IP pueden
 * estar esperando su pago a la vez.
 */
export const LimiteConsultas = () =>
  applyDecorators(
    UseGuards(LimitePorIpGuard),
    Throttle({ minuto: { limit: 90 }, hora: { limit: 1500 } }),
  )

/**
 * Los topes del catálogo por IP. Una visita normal hace un puñado de estas
 * lecturas; casi todas las pide el servidor del front, que va aparte.
 */
export const TOPES_CATALOGO = Throttle({ minuto: { limit: 120 }, hora: { limit: 2000 } })

/**
 * El límite del catálogo. Deja pasar al servidor del front, que pide por todos
 * los visitantes desde unas pocas IP y se identifica con `x-front-key`: contarlo
 * como una persona dejaría la tienda en blanco justo cuando hay tráfico.
 *
 * Por eso **sin `FRONT_API_KEY` está apagado**. Se activa poniéndola primero en
 * Vercel y después aquí (docs/proteccion-backend.md).
 */
@Injectable()
export class LimiteCatalogoGuard extends LimitePorIpGuard {
  protected shouldSkip(context: ExecutionContext): Promise<boolean> {
    const clave = process.env.FRONT_API_KEY?.trim()
    if (!clave) return Promise.resolve(true)
    const recibida = context.switchToHttp().getRequest<Request>().headers['x-front-key']
    return Promise.resolve(typeof recibida === 'string' && iguales(recibida, clave))
  }
}

function iguales(a: string, b: string): boolean {
  const x = Buffer.from(a)
  const y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}
