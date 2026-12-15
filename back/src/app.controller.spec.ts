import { Logger, ServiceUnavailableException } from '@nestjs/common'
import { AppController } from './app.controller'
import type { PrismaService } from './prisma.service'

describe('AppController', () => {
  const findFirst = jest.fn()
  let controller: AppController

  beforeEach(() => {
    findFirst.mockReset()
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => {})
    controller = new AppController({ experiencia: { findFirst } } as unknown as PrismaService)
  })

  afterEach(() => jest.restoreAllMocks())

  it('GET /salud responde ok sin tocar la base', () => {
    expect(controller.salud()).toEqual({ ok: true })
    expect(findFirst).not.toHaveBeenCalled()
  })

  it('GET /salud/base responde ok con una sola consulta por muchas peticiones', async () => {
    findFirst.mockResolvedValue({ id: '1' })
    await Promise.all([controller.saludBase(), controller.saludBase()])
    expect(await controller.saludBase()).toEqual({ ok: true })
    expect(findFirst).toHaveBeenCalledTimes(1)
  })

  it('GET /salud/base da 503 si la base no responde', async () => {
    findFirst.mockRejectedValue(new Error('caída'))
    await expect(controller.saludBase()).rejects.toThrow(ServiceUnavailableException)
  })

  it('GET /salud/base da 503 si la base está vacía', async () => {
    findFirst.mockResolvedValue(null)
    await expect(controller.saludBase()).rejects.toThrow(ServiceUnavailableException)
  })
})
