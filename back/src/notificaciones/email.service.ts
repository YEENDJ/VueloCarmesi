import { Injectable, Logger, Optional } from '@nestjs/common'
import { randomUUID } from 'node:crypto'
import { Resend } from 'resend'
import * as fs from 'fs'
import * as path from 'path'
import { escapeHtml } from './escape-html.util'
import { TelegramService } from './telegram.service'

/**
 * Cuánto se espera antes de cada reintento. Suman unos 11 minutos: alcanza para
 * una caída corta y cabe en los 15 que Render gratis tarda en dormir el proceso.
 */
export const REINTENTOS_MS = [5_000, 30_000, 2 * 60_000, 8 * 60_000]

/** Sin tope, un envío colgado dejaría esperando al webhook que lo pidió. */
const ESPERA_MAXIMA_MS = 15_000

/** Lo que se arregla solo esperando. El resto (dirección mala, cupo agotado) no. */
const ERRORES_PASAJEROS = [
  'application_error',
  'internal_server_error',
  'rate_limit_exceeded',
  'concurrent_idempotent_requests',
]

class ErrorCorreo extends Error {
  constructor(
    mensaje: string,
    readonly pasajero: boolean,
  ) {
    super(mensaje)
  }
}

/**
 * Los correos salen por la API de Resend (HTTPS), no por SMTP: Render bloquea
 * los puertos SMTP salientes en el plan gratuito y con Gmail no salía nada.
 *
 * `EMAIL_FROM` tiene que ser de un dominio verificado en Resend. Sin eso,
 * Resend solo entrega al correo del dueño de la cuenta y al cliente no le
 * llega nada; fue lo que hizo abandonar Resend la primera vez.
 */
@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name)
  private readonly from = process.env.EMAIL_FROM ?? 'Vuelo Carmesí <hola@vuelocarmesi.com>'
  private readonly replyTo = process.env.EMAIL_REPLY_TO || undefined
  // Perezoso: `new Resend()` lanza si falta la clave, y eso tumbaría el arranque
  // del backend entero en vez de solo los correos.
  private resend: Resend | null = null

  constructor(@Optional() private readonly telegram?: TelegramService) {}

  private cliente(): Resend {
    if (!process.env.RESEND_API_KEY)
      throw new Error('Falta RESEND_API_KEY: no se puede enviar el correo')
    return (this.resend ??= new Resend(process.env.RESEND_API_KEY))
  }

  private tpl(name: string, vars: Record<string, string>): string {
    const candidates = [
      path.join(__dirname, 'templates', `${name}.html`),
      path.join(process.cwd(), 'src', 'notificaciones', 'templates', `${name}.html`),
    ]
    const file = candidates.find((f) => fs.existsSync(f)) ?? candidates[0]
    let html = fs.readFileSync(file, 'utf-8')
    for (const [k, v] of Object.entries(vars)) {
      html = html.replaceAll(`{{${k}}}`, v)
    }
    return html
  }

  /**
   * Envía y, si la falla es pasajera, sigue intentando por detrás: quien llama
   * no espera los reintentos, porque puede ser el webhook de un pago.
   *
   * Lo que no tiene arreglo, o no salió tras el último intento, se avisa por
   * Telegram para que alguien le escriba al cliente.
   *
   * Los reintentos viven en memoria: si Render reinicia el proceso en esos
   * minutos, se pierden. Guardarlos pediría una tabla y alguien que la recorra.
   */
  async send(to: string, subject: string, html: string): Promise<void> {
    // La misma clave en todos los intentos: si el primero llegó a Resend y solo
    // se perdió la respuesta, no manda el correo dos veces.
    const clave = randomUUID()
    try {
      await this.enviarUnaVez(to, subject, html, clave)
    } catch (err) {
      if (!(err instanceof ErrorCorreo) || !err.pasajero) {
        await this.avisarNoSalio(to, subject, err as Error)
        throw err
      }
      this.logger.warn(`${err.message}. Se reintenta`)
      void this.reintentar(to, subject, html, clave)
    }
  }

  private async reintentar(
    to: string,
    subject: string,
    html: string,
    clave: string,
  ): Promise<void> {
    let ultimo: Error = new Error('sin intentos')
    for (const espera of REINTENTOS_MS) {
      await new Promise((r) => setTimeout(r, espera))
      try {
        await this.enviarUnaVez(to, subject, html, clave)
        this.logger.log(`El correo «${subject}» salió al reintentar`)
        return
      } catch (err) {
        ultimo = err as Error
        if (!(err instanceof ErrorCorreo) || !err.pasajero) break
      }
    }
    this.logger.error(`No salió el correo «${subject}»: ${ultimo.message}`)
    await this.avisarNoSalio(to, subject, ultimo)
  }

  /** Nunca lanza: es el aviso de que otro aviso falló. */
  private async avisarNoSalio(to: string, subject: string, err: Error): Promise<void> {
    await this.telegram
      ?.send(
        `✉️ <b>Un correo no salió</b>\nPara: ${escapeHtml(to)}\nAsunto: ${escapeHtml(subject)}\nMotivo: ${escapeHtml(err.message)}\n\nSi era para un cliente, escríbele tú.`,
      )
      .catch((e) =>
        this.logger.error(`Tampoco salió el aviso por Telegram: ${(e as Error).message}`),
      )
  }

  /** Un solo intento. Lanza si no salió. */
  async enviarUnaVez(
    to: string,
    subject: string,
    html: string,
    clave: string = randomUUID(),
  ): Promise<void> {
    let reloj: NodeJS.Timeout | undefined
    const limite = new Promise<never>((_, rechazar) => {
      reloj = setTimeout(
        () => rechazar(new ErrorCorreo('Resend no respondió a tiempo', true)),
        ESPERA_MAXIMA_MS,
      )
    })
    try {
      // Resend v6 no lanza: devuelve `{ error }`. Hay que lanzarlo aquí para que
      // `enviarPorSeparado` lo registre; si no, el fallo pasaría como un envío bueno.
      const { error } = await Promise.race([
        this.cliente().emails.send(
          { from: this.from, to, subject, html, replyTo: this.replyTo },
          { idempotencyKey: clave },
        ),
        limite,
      ])
      if (error) {
        throw new ErrorCorreo(
          `Resend rechazó el correo a ${to}: ${error.name} — ${error.message}`,
          ERRORES_PASAJEROS.includes(error.name) || (error.statusCode ?? 0) >= 500,
        )
      }
    } finally {
      clearTimeout(reloj)
    }
  }

  templateConfirmacionReserva(vars: Record<string, string>): string {
    return this.tpl('confirmacion-reserva', vars)
  }

  templateConfirmacionPedido(vars: Record<string, string>): string {
    return this.tpl('confirmacion-pedido', vars)
  }

  templateContactoRecibido(vars: Record<string, string>): string {
    return this.tpl('contacto-recibido', vars)
  }

  templateSolicitudGrupoRecibida(vars: Record<string, string>): string {
    return this.tpl('solicitud-grupo-recibida', vars)
  }

  templateAlertaAdmin(vars: Record<string, string>): string {
    return this.tpl('alerta-admin', vars)
  }

  templateReservaConfirmada(vars: Record<string, string>): string {
    return this.tpl('reserva-confirmada', vars)
  }

  templateReservaCancelada(vars: Record<string, string>): string {
    return this.tpl('reserva-cancelada', vars)
  }

  templatePagoRechazado(vars: Record<string, string>): string {
    return this.tpl('pago-rechazado', vars)
  }

  templatePagoEnRevision(vars: Record<string, string>): string {
    return this.tpl('pago-en-revision', vars)
  }
}
