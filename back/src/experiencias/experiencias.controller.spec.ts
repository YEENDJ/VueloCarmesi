import { ThrottlerModule } from '@nestjs/throttler'
import { LIMITES_FORMULARIOS } from '../common/limite-formularios'
import { Test } from '@nestjs/testing'
import { ExperienciasController } from './experiencias.controller'
import { ExperienciasService } from './experiencias.service'

const mockService = {
  findAll: jest.fn().mockResolvedValue([]),
  findBySlug: jest.fn().mockResolvedValue({ id: '1', slug: 'test' }),
  create: jest.fn().mockResolvedValue({ id: '1' }),
}

describe('ExperienciasController', () => {
  let controller: ExperienciasController

  beforeEach(async () => {
    jest.clearAllMocks()
    const module = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot(LIMITES_FORMULARIOS)],
      controllers: [ExperienciasController],
      providers: [{ provide: ExperienciasService, useValue: mockService }],
    }).compile()
    controller = module.get(ExperienciasController)
  })

  it('findAll returns array', async () => {
    expect(await controller.findAll()).toEqual([])
  })

  it('la lista pública nunca pide las archivadas', async () => {
    await controller.findAll()
    expect(mockService.findAll).toHaveBeenCalledWith(false, 'es')
  })

  it('la lista del panel sí incluye las archivadas', async () => {
    await controller.findAllAdmin()
    expect(mockService.findAll).toHaveBeenCalledWith(false, undefined, true)
  })

  it('findBySlug delegates to service', async () => {
    const result = await controller.findBySlug('test')
    // Sin `?idioma=` se pide el español, que es el original.
    expect(mockService.findBySlug).toHaveBeenCalledWith('test', 'es')
    expect(result).toEqual({ id: '1', slug: 'test' })
  })

  it('pasa el idioma pedido al service', async () => {
    await controller.findBySlug('test', 'en')
    expect(mockService.findBySlug).toHaveBeenCalledWith('test', 'en')
  })

  it('un idioma inventado cae al español en vez de propagarse', async () => {
    await controller.findBySlug('test', 'klingon')
    expect(mockService.findBySlug).toHaveBeenCalledWith('test', 'es')
  })
})
