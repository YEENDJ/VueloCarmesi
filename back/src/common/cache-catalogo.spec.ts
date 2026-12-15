import 'reflect-metadata'
import { Test } from '@nestjs/testing'
import { NotFoundException, type INestApplication } from '@nestjs/common'
import { ThrottlerModule } from '@nestjs/throttler'
import request from 'supertest'
import { ProductosController } from '../productos/productos.controller'
import { ProductosService } from '../productos/productos.service'
import { VIGENCIA_CATALOGO_MS, vaciarCatalogo } from './cache-catalogo'
import { LIMITES_FORMULARIOS } from './limite-formularios'

const CLAVE_ADMIN = 'a'.repeat(32)

describe('catálogo público', () => {
  let app: INestApplication
  const service = { findAll: jest.fn(), findBySlug: jest.fn(), update: jest.fn() }

  beforeEach(async () => {
    vaciarCatalogo()
    jest.resetAllMocks()
    service.findAll.mockResolvedValue([{ id: 'p1' }])
    service.update.mockResolvedValue({ id: 'p1' })
    process.env.ADMIN_API_KEY = CLAVE_ADMIN
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(LIMITES_FORMULARIOS)],
      controllers: [ProductosController],
      providers: [{ provide: ProductosService, useValue: service }],
    }).compile()
    app = module.createNestApplication()
    await app.init()
  })

  afterEach(async () => {
    delete process.env.FRONT_API_KEY
    delete process.env.ADMIN_API_KEY
    jest.restoreAllMocks()
    await app.close()
  })

  const leer = (ruta = '/productos') => request(app.getHttpServer()).get(ruta)
  const guardar = () =>
    request(app.getHttpServer()).patch('/productos/p1').set('x-admin-key', CLAVE_ADMIN).send({})

  it('repetir la lectura no vuelve a la base, ni con parámetros inventados', async () => {
    expect((await leer()).body).toEqual([{ id: 'p1' }])
    expect((await leer('/productos?x=1')).body).toEqual([{ id: 'p1' }])
    expect((await leer('/productos?idioma=zz')).body).toEqual([{ id: 'p1' }])
    expect(service.findAll).toHaveBeenCalledTimes(1)
  })

  it('cada idioma tiene su respuesta', async () => {
    await leer()
    await leer('/productos?idioma=en')
    expect(service.findAll).toHaveBeenCalledTimes(2)
  })

  it('muchas a la vez hacen una sola consulta', async () => {
    service.findAll.mockImplementation(() => new Promise((r) => setTimeout(() => r([]), 50)))
    await Promise.all(Array.from({ length: 10 }, () => leer().then((r) => r.status)))
    expect(service.findAll).toHaveBeenCalledTimes(1)
  })

  it('al guardar en el panel se ve lo nuevo de inmediato', async () => {
    await leer()
    expect((await guardar()).status).toBe(200)
    await leer()
    expect(service.findAll).toHaveBeenCalledTimes(2)
  })

  it('se renueva sola al vencer', async () => {
    await leer()
    const ahora = Date.now()
    jest.spyOn(Date, 'now').mockReturnValue(ahora + VIGENCIA_CATALOGO_MS + 1)
    await leer()
    expect(service.findAll).toHaveBeenCalledTimes(2)
  })

  it('un fallo no se guarda', async () => {
    service.findBySlug
      .mockRejectedValueOnce(new NotFoundException())
      .mockResolvedValue({ id: 'p1' })
    expect((await leer('/productos/slug/cafe')).status).toBe(404)
    expect((await leer('/productos/slug/cafe')).status).toBe(200)
  })

  it('sin FRONT_API_KEY no limita', async () => {
    for (let i = 0; i < 125; i++) await leer()
    expect((await leer()).status).toBe(200)
  })

  it('con FRONT_API_KEY frena a los demás y deja pasar al front', async () => {
    process.env.FRONT_API_KEY = 'clave-del-front'
    for (let i = 0; i < 120; i++) await leer()
    expect((await leer()).status).toBe(429)
    expect((await leer().set('x-front-key', 'otra')).status).toBe(429)
    expect((await leer().set('x-front-key', 'clave-del-front')).status).toBe(200)
  })
})
