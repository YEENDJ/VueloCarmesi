import { Logger } from '@nestjs/common'
import { REINTENTOS_TELEGRAM_MS, TelegramService } from './telegram.service'

describe('TelegramService · reintentos', () => {
  const original = { ...process.env }
  const bien = () => new Response('{"ok":true}', { status: 200 })
  let pedir: jest.SpyInstance
  let telegram: TelegramService
  let errores: jest.SpyInstance

  beforeEach(() => {
    jest.useFakeTimers()
    process.env.TELEGRAM_BOT_TOKEN = 'token'
    process.env.TELEGRAM_CHAT_ID = '1'
    jest.spyOn(Logger.prototype, 'log').mockImplementation(() => {})
    jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => {})
    errores = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    pedir = jest.spyOn(global, 'fetch')
    telegram = new TelegramService()
  })

  afterEach(() => {
    jest.useRealTimers()
    jest.restoreAllMocks()
    process.env = { ...original }
  })

  it('una falla pasajera no lanza y el aviso sale al reintentar', async () => {
    pedir.mockRejectedValueOnce(new Error('sin red')).mockResolvedValueOnce(bien())
    await telegram.send('hola')
    expect(pedir).toHaveBeenCalledTimes(1)
    await jest.advanceTimersByTimeAsync(REINTENTOS_TELEGRAM_MS[0])
    expect(pedir).toHaveBeenCalledTimes(2)
    await jest.runAllTimersAsync()
    expect(pedir).toHaveBeenCalledTimes(2)
  })

  it('un 400 lanza y no se reintenta', async () => {
    pedir.mockResolvedValue(new Response('mal', { status: 400 }))
    await expect(telegram.send('hola')).rejects.toThrow('400')
    await jest.runAllTimersAsync()
    expect(pedir).toHaveBeenCalledTimes(1)
  })

  it('con 429 espera lo que pide Telegram', async () => {
    pedir
      .mockResolvedValueOnce(new Response('{"parameters":{"retry_after":20}}', { status: 429 }))
      .mockResolvedValueOnce(bien())
    await telegram.send('hola')
    await jest.advanceTimersByTimeAsync(19_000)
    expect(pedir).toHaveBeenCalledTimes(1)
    await jest.advanceTimersByTimeAsync(1_000)
    expect(pedir).toHaveBeenCalledTimes(2)
  })

  it('si nunca sale, se rinde y lo deja en el log', async () => {
    pedir.mockImplementation(() => Promise.resolve(new Response('', { status: 502 })))
    await telegram.send('hola')
    await jest.runAllTimersAsync()
    expect(pedir).toHaveBeenCalledTimes(1 + REINTENTOS_TELEGRAM_MS.length)
    expect(errores).toHaveBeenCalledWith(expect.stringContaining('No salió un aviso'))
  })
})
