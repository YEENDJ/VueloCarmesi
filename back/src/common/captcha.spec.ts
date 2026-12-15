import 'reflect-metadata'
import { Test } from '@nestjs/testing'
import { Logger, type INestApplication } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'
import request from 'supertest'
import { PedidosController } from '../pedidos/pedidos.controller'
import { PedidosService } from '../pedidos/pedidos.service'
import { LIMITES_FORMULARIOS } from './limite-formularios'

describe('captcha de los pedidos', () => {
  let app: INestApplication
  const create = jest.fn().mockResolvedValue({ id: 'p1' })
  const http = jest.spyOn(global, 'fetch')
  const responde = (cuerpo: unknown) => http.mockResolvedValue(new Response(JSON.stringify(cuerpo)))

  beforeEach(async () => {
    jest.clearAllMocks()
    process.env.TURNSTILE_SECRET_KEY = 'secreto'
    jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined)
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(LIMITES_FORMULARIOS)],
      controllers: [PedidosController],
      providers: [{ provide: PedidosService, useValue: { create } }],
    }).compile()
    app = module.createNestApplication()
    await app.init()
  })

  afterEach(async () => {
    delete process.env.TURNSTILE_SECRET_KEY
    await app.close()
  })
  afterAll(() => http.mockRestore())

  const enviar = (token?: string) => {
    const r = request(app.getHttpServer()).post('/pedidos')
    return (token ? r.set('x-captcha', token) : r).send({})
  }

  it('sin la clave configurada está apagado', async () => {
    delete process.env.TURNSTILE_SECRET_KEY
    expect((await enviar()).status).toBe(201)
    expect(http).not.toHaveBeenCalled()
  })

  it('sin token no pasa, y no gasta una consulta', async () => {
    expect((await enviar()).status).toBe(403)
    expect((await enviar('x'.repeat(2049))).status).toBe(403)
    expect(http).not.toHaveBeenCalled()
    expect(create).not.toHaveBeenCalled()
  })

  it('con un token bueno crea el pedido', async () => {
    responde({ success: true })
    expect((await enviar('bueno')).status).toBe(201)
    expect(JSON.parse(http.mock.calls[0][1]!.body as string)).toEqual({
      secret: 'secreto',
      response: 'bueno',
    })
  })

  it('un token falso, vencido o repetido se rechaza', async () => {
    for (const codigo of ['invalid-input-response', 'timeout-or-duplicate', 'bad-request']) {
      responde({ success: false, 'error-codes': [codigo] })
      expect((await enviar('malo')).status).toBe(403)
    }
    expect(create).not.toHaveBeenCalled()
  })

  it('si Cloudflare falla o la clave está mal, no se pierde la venta', async () => {
    http.mockRejectedValue(new Error('timeout'))
    expect((await enviar('t')).status).toBe(201)
    responde({ success: false, 'error-codes': ['invalid-input-secret'] })
    expect((await enviar('t')).status).toBe(201)
    expect(Logger.prototype.error).toHaveBeenCalledTimes(2)
  })

  it('el límite va antes: lo que sobra no consulta a Cloudflare', async () => {
    responde({ success: false, 'error-codes': ['invalid-input-response'] })
    for (let i = 0; i < 5; i++) await enviar('malo')
    expect((await enviar('malo')).status).toBe(429)
    expect(http).toHaveBeenCalledTimes(5)
  })
})
