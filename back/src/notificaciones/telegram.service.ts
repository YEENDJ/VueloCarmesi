import { Injectable, Logger } from '@nestjs/common'

/** Esperas antes de cada reintento: unos 11 minutos, como las del correo (email.service.ts). */
export const REINTENTOS_TELEGRAM_MS = [5_000, 30_000, 2 * 60_000, 8 * 60_000]

class ErrorTelegram extends Error {
  constructor(
    mensaje: string,
    readonly pasajero: boolean,
    readonly esperaMs = 0,
  ) {
    super(mensaje)
  }
}

@Injectable()
export class TelegramService {
  private readonly logger = new Logger(TelegramService.name)
  private readonly token = process.env.TELEGRAM_BOT_TOKEN
  private readonly chatId = process.env.TELEGRAM_CHAT_ID

  /**
   * `text` va en el modo HTML de Telegram: el rótulo en `<b>` y todo dato que
   * venga de un cliente pasado por `escapeHtml`.
   *
   * HTML y no Markdown: en Markdown un `_` o un `*` sin pareja —el de
   * `juan_perez@colegio.edu.co`— hace que Telegram rechace el mensaje entero con
   * un 400, y el aviso se pierde. En HTML solo cuentan `<`, `>` y `&`, y
   * `escapeHtml` ya los neutraliza.
   *
   * Si la falla es pasajera sigue intentando por detrás, sin hacer esperar a
   * quien llama, que puede ser el webhook de un pago. Lanza solo si no tiene
   * arreglo. Los reintentos viven en memoria: un reinicio del proceso los pierde.
   *
   * Telegram no tiene clave de idempotencia: si recibió el mensaje y solo se
   * perdió la respuesta, llega repetido. Es preferible a que no llegue.
   */
  async send(text: string): Promise<void> {
    if (!this.token || !this.chatId) {
      this.logger.warn('Telegram no configurado — TELEGRAM_BOT_TOKEN o TELEGRAM_CHAT_ID faltante')
      return
    }
    try {
      await this.enviarUnaVez(text)
    } catch (err) {
      if (!(err instanceof ErrorTelegram) || !err.pasajero) throw err
      this.logger.warn(`${err.message}. Se reintenta`)
      void this.reintentar(text, err)
    }
  }

  /** Nunca lanza: nadie espera su resultado. */
  private async reintentar(text: string, primero: ErrorTelegram): Promise<void> {
    let ultimo = primero
    for (const espera of REINTENTOS_TELEGRAM_MS) {
      await new Promise((r) => setTimeout(r, Math.max(espera, ultimo.esperaMs)))
      try {
        await this.enviarUnaVez(text)
        this.logger.log('El aviso por Telegram salió al reintentar')
        return
      } catch (err) {
        ultimo = err as ErrorTelegram
        if (!ultimo.pasajero) break
      }
    }
    this.logger.error(`No salió un aviso por Telegram: ${ultimo.message}`)
  }

  private async enviarUnaVez(text: string): Promise<void> {
    const url = `https://api.telegram.org/bot${this.token}/sendMessage`
    let res: Response
    try {
      res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: this.chatId, text, parse_mode: 'HTML' }),
        // Sin tope, si Telegram se cuelga espera con él el webhook que avisa.
        signal: AbortSignal.timeout(10_000),
      })
    } catch (err) {
      throw new ErrorTelegram(`Telegram no respondió: ${(err as Error).message}`, true)
    }
    if (res.ok) return
    const body = await res.text().catch(() => '')
    throw new ErrorTelegram(
      `Telegram error ${res.status}: ${body}`,
      res.status === 429 || res.status >= 500,
      // Con 429, Telegram dice cuántos segundos hay que esperar.
      Number(/"retry_after":\s*(\d+)/.exec(body)?.[1] ?? 0) * 1000,
    )
  }
}
