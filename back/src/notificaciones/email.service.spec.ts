import { Logger } from '@nestjs/common'
import { EmailService, REINTENTOS_MS } from './email.service'
import type { TelegramService } from './telegram.service'

const enviar = jest.fn()
jest.mock('resend', () => ({ Resend: jest.fn(() => ({ emails: { send: enviar } })) }))

const BIEN = { data: { id: '1' }, error: null }
const falla = (name: string, statusCode: number | null = null) => ({
  data: null,
  error: { name, statusCode, message: 'x' },
})

describe('EmailService.send', () => {
  const telegram = { send: jest.fn().mockResolvedValue(undefined) }
  let correo: EmailService

  beforeEach(() => {
    jest.useFakeTimers()
    enviar.mockReset()
    telegram.send.mockClear()
    for (const nivel of ['log', 'warn', 'error'] as const) {
      jest.spyOn(Logger.prototype, nivel).mockImplementation(() => undefined)
    }
    process.env.RESEND_API_KEY = 're_prueba'
    correo = new EmailService(telegram as unknown as TelegramService)
  })
  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
    delete process.env.RESEND_API_KEY
  })

  it('si sale a la primera, no hace nada más', async () => {
    enviar.mockResolvedValue(BIEN)
    await correo.send('ana@x.co', 'Hola', '<p>')
    await jest.runAllTimersAsync()
    expect(enviar).toHaveBeenCalledTimes(1)
    expect(telegram.send).not.toHaveBeenCalled()
  })

  it('una falla pasajera se reintenta sin hacer esperar a quien llama', async () => {
    enviar
      .mockResolvedValueOnce(falla('application_error'))
      .mockResolvedValueOnce(falla('rate_limit_exceeded', 429))
      .mockResolvedValue(BIEN)
    await correo.send('ana@x.co', 'Hola', '<p>')
    expect(enviar).toHaveBeenCalledTimes(1)

    await jest.runAllTimersAsync()
    expect(enviar).toHaveBeenCalledTimes(3)
    expect(telegram.send).not.toHaveBeenCalled()
    // La misma clave siempre: Resend no manda dos veces el mismo correo.
    expect(new Set(enviar.mock.calls.map((c) => c[1].idempotencyKey)).size).toBe(1)
  })

  it('si no sale en ningún intento, avisa una vez por Telegram con el texto escapado', async () => {
    enviar.mockResolvedValue(falla('internal_server_error', 500))
    await correo.send('ana@x.co', 'Pedido <b>', '<p>')
    await jest.runAllTimersAsync()
    expect(enviar).toHaveBeenCalledTimes(1 + REINTENTOS_MS.length)
    expect(telegram.send).toHaveBeenCalledTimes(1)
    expect(telegram.send.mock.calls[0][0]).toContain('ana@x.co')
    expect(telegram.send.mock.calls[0][0]).toContain('Pedido &lt;b&gt;')
  })

  it('lo que no se arregla esperando no se reintenta: avisa y lanza', async () => {
    enviar.mockResolvedValue(falla('validation_error', 422))
    await expect(correo.send('mala', 'Hola', '<p>')).rejects.toThrow('validation_error')
    await jest.runAllTimersAsync()
    expect(enviar).toHaveBeenCalledTimes(1)
    expect(telegram.send).toHaveBeenCalledTimes(1)
  })

  it('un envío colgado se corta y se reintenta', async () => {
    enviar.mockReturnValueOnce(new Promise(() => undefined)).mockResolvedValue(BIEN)
    const envio = correo.send('ana@x.co', 'Hola', '<p>')
    await jest.runAllTimersAsync()
    await envio
    await jest.runAllTimersAsync()
    expect(enviar).toHaveBeenCalledTimes(2)
  })

  it('si Telegram también falla, no tumba nada', async () => {
    enviar.mockResolvedValue(falla('daily_quota_exceeded', 429))
    telegram.send.mockRejectedValueOnce(new Error('caído'))
    await expect(correo.send('ana@x.co', 'Hola', '<p>')).rejects.toThrow('daily_quota_exceeded')
  })
})
