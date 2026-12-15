import {
  ForbiddenException,
  Injectable,
  Logger,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common'
import type { Request } from 'express'

const URL_VERIFICAR = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

/** Tope documentado por Cloudflare para un token. */
const MAX_TOKEN = 2048

/** Fallas nuestras o de Cloudflare, no de quien llena el formulario. */
const FALLAS_AJENAS = ['missing-input-secret', 'invalid-input-secret', 'internal-error']

/**
 * Comprueba el captcha (Cloudflare Turnstile) de los formularios
 * públicos. Sin `TURNSTILE_SECRET_KEY` está apagado.
 *
 * El token viene en la cabecera `x-captcha` y no en el cuerpo: el
 * `ValidationPipe` rechaza campos que no conoce, y con el front nuevo y el
 * backend viejo —la ventana de cada despliegue— nadie podría comprar.
 *
 * Si Cloudflare no responde o la clave está mal, **deja pasar** y lo grita en
 * el log. El límite por IP sigue puesto, y perder ventas por una falla ajena
 * cuesta más que dejar entrar a algún bot ese rato. Nadie de fuera puede
 * provocar ese caso con un token inventado: ese sí se rechaza.
 */
@Injectable()
export class CaptchaGuard implements CanActivate {
  private readonly logger = new Logger(CaptchaGuard.name)

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const secreto = process.env.TURNSTILE_SECRET_KEY?.trim()
    if (!secreto) return true

    const req = context.switchToHttp().getRequest<Request>()
    const token = req.headers['x-captcha']
    if (typeof token !== 'string' || !token || token.length > MAX_TOKEN) throw rechazo()

    let resultado: { success?: boolean; 'error-codes'?: string[] }
    try {
      const res = await fetch(URL_VERIFICAR, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ secret: secreto, response: token }),
        signal: AbortSignal.timeout(5_000),
      })
      resultado = (await res.json()) as typeof resultado
    } catch (err) {
      this.logger.error(`Captcha sin verificar, se deja pasar: ${(err as Error).message}`)
      return true
    }

    if (resultado.success === true) return true
    const codigos = resultado['error-codes'] ?? []
    if (codigos.some((c) => FALLAS_AJENAS.includes(c))) {
      this.logger.error(
        `Captcha sin verificar, se deja pasar: ${codigos.join(', ')}. Revisar TURNSTILE_SECRET_KEY`,
      )
      return true
    }
    throw rechazo()
  }
}

const rechazo = () =>
  new ForbiddenException('No se pudo comprobar que eres una persona. Intenta de nuevo')
