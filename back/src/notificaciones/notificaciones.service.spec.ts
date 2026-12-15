import 'reflect-metadata'
import { Test } from '@nestjs/testing'
import { MENSAJES_CON_CORREO_AL_DIA, NotificacionesService } from './notificaciones.service'
import { EmailService } from './email.service'
import { TelegramService } from './telegram.service'
import { PrismaService } from '../prisma.service'

const mockEmail = {
  send: jest.fn().mockResolvedValue(undefined),
  templateConfirmacionPedido: jest.fn().mockReturnValue('<html-cliente>'),
  templateAlertaAdmin: jest.fn().mockReturnValue('<html-admin>'),
  templateConfirmacionReserva: jest.fn().mockReturnValue('<html-reserva>'),
  templateContactoRecibido: jest.fn().mockReturnValue('<html-contacto>'),
}

const mockTelegram = { send: jest.fn().mockResolvedValue(undefined) }

const mockPrisma = {
  contacto: { count: jest.fn().mockResolvedValue(1) },
  solicitudGrupo: { count: jest.fn().mockResolvedValue(0) },
  siteConfig: { findUnique: jest.fn().mockResolvedValue({ value: 'admin@vuelocarmesi.com' }) },
}

const pedido = {
  id: 'ped1',
  nombre: 'Ana',
  email: 'ana@example.com',
  direccion: 'Calle 10',
  ciudad: 'Medellín',
  codigoPostal: '050001',
  total: 55000,
  items: [
    {
      cantidad: 2,
      precio: 20000,
      nombre: 'Café Premium 500g',
      producto: { nombre: 'Café Premium 500g' },
    },
    {
      cantidad: 1,
      precio: 15000,
      nombre: 'Miel Orgánica 250g',
      producto: { nombre: 'Miel Orgánica 250g' },
    },
  ],
}

describe('NotificacionesService.enviarConfirmacionPedido', () => {
  let service: NotificacionesService

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        NotificacionesService,
        { provide: EmailService, useValue: mockEmail },
        { provide: TelegramService, useValue: mockTelegram },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile()
    service = module.get(NotificacionesService)
    jest.clearAllMocks()
    mockPrisma.siteConfig.findUnique.mockResolvedValue({ value: 'admin@vuelocarmesi.com' })
  })

  it('incluye la tabla de detalle de items en el email al cliente', async () => {
    await service.enviarConfirmacionPedido(pedido)

    const varsCliente = mockEmail.templateConfirmacionPedido.mock.calls[0][0]
    expect(varsCliente.itemsTable).toContain('Café Premium 500g')
    expect(varsCliente.itemsTable).toContain('Miel Orgánica 250g')
    expect(varsCliente.itemsTable).toContain('$40.000')
    expect(varsCliente.itemsTable).toContain('$55.000')
  })

  it('trae el botón «Valida el estado de tu pedido» con el enlace directo al detalle', async () => {
    await service.enviarConfirmacionPedido({ ...pedido, tokenConsulta: 'tok-123_abc' })

    const { botonPedido } = mockEmail.templateConfirmacionPedido.mock.calls[0][0]
    expect(botonPedido).toContain('Valida el estado de tu pedido')
    // Con el token en la ruta abre el pedido sin pedir código ni correo.
    expect(botonPedido).toContain('/mi-pedido/tok-123_abc')
  })

  it('sin token (pedido viejo) no hay botón', async () => {
    await service.enviarConfirmacionPedido(pedido)
    expect(mockEmail.templateConfirmacionPedido.mock.calls[0][0].botonPedido).toBe('')
  })

  it('incluye la tabla de detalle de items en las filas del email admin, sin fila de total duplicada', async () => {
    await service.enviarConfirmacionPedido(pedido)

    const varsAdmin = mockEmail.templateAlertaAdmin.mock.calls[0][0]
    expect(varsAdmin.filas).toContain('Café Premium 500g')
    expect(varsAdmin.filas).toContain('$55.000')
    expect((varsAdmin.filas.match(/Total/g) ?? []).length).toBe(1)
  })

  it('incluye una línea por producto y el total en el mensaje de Telegram', async () => {
    await service.enviarConfirmacionPedido(pedido)

    const mensaje = mockTelegram.send.mock.calls[0][0]
    expect(mensaje).toContain('Café Premium 500g × 2 — $20.000 c/u — $40.000')
    expect(mensaje).toContain('Miel Orgánica 250g × 1 — $15.000 c/u — $15.000')
    expect(mensaje).toContain('Total: $55.000')
  })

  it('manda Telegram y el aviso al admin aunque el correo al cliente falle', async () => {
    mockEmail.send.mockRejectedValueOnce(new Error('Gmail: dirección inexistente'))

    await expect(service.enviarConfirmacionPedido(pedido)).resolves.toBeUndefined()

    expect(mockTelegram.send).toHaveBeenCalledTimes(1)
    expect(mockEmail.send).toHaveBeenCalledWith(
      'admin@vuelocarmesi.com',
      expect.any(String),
      '<html-admin>',
    )
  })

  it('manda Telegram aunque no se pueda leer el correo del admin', async () => {
    mockPrisma.siteConfig.findUnique.mockRejectedValueOnce(new Error('base caída'))

    await service.enviarConfirmacionPedido(pedido)

    expect(mockTelegram.send).toHaveBeenCalledTimes(1)
  })
})

describe('NotificacionesService: HTML del visitante en los correos', () => {
  let service: NotificacionesService
  const enlace = '<a href="https://falso.example">Paga aquí</a>'

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        NotificacionesService,
        { provide: EmailService, useValue: mockEmail },
        { provide: TelegramService, useValue: mockTelegram },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile()
    service = module.get(NotificacionesService)
    jest.clearAllMocks()
    mockPrisma.siteConfig.findUnique.mockResolvedValue({ value: 'admin@vuelocarmesi.com' })
  })

  it('escapa nombre y dirección del pedido en el acuse y en el aviso al admin', async () => {
    await service.enviarConfirmacionPedido({ ...pedido, nombre: enlace, direccion: enlace })

    const cliente = mockEmail.templateConfirmacionPedido.mock.calls[0][0]
    expect(cliente.nombre).not.toContain('<a')
    expect(cliente.nombre).toContain('&lt;a href=')
    expect(cliente.direccion).not.toContain('<a')
    expect(mockEmail.templateAlertaAdmin.mock.calls[0][0].filas).not.toContain('<a href')
  })

  it('escapa el nombre de la reserva en el acuse y en el aviso al admin', async () => {
    await service.enviarConfirmacionReserva({
      id: 'r1',
      nombre: enlace,
      email: 'ana@example.com',
      telefono: '3001234567',
      experiencia: { nombre: 'Ruta del cacao' },
      fecha: new Date('2026-10-20'),
      cantidadPersonas: 2,
    })

    const cliente = mockEmail.templateConfirmacionReserva.mock.calls[0][0]
    expect(cliente.nombre).toContain('&lt;a href=')
    expect(mockEmail.templateAlertaAdmin.mock.calls[0][0].filas).not.toContain('<a href')
  })
})

describe('NotificacionesService.enviarNuevoContacto', () => {
  let service: NotificacionesService

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        NotificacionesService,
        { provide: EmailService, useValue: mockEmail },
        { provide: TelegramService, useValue: mockTelegram },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile()
    service = module.get(NotificacionesService)
    jest.clearAllMocks()
    mockPrisma.siteConfig.findUnique.mockResolvedValue({ value: 'admin@vuelocarmesi.com' })
  })

  it('pone el radicado en el acuse, en el asunto, en Telegram y en el aviso al admin', async () => {
    await service.enviarNuevoContacto({
      id: 'cmabcdef4f7k2q',
      nombre: 'Ana',
      email: 'ana@example.com',
      mensaje: 'Reclamo por un pedido',
      createdAt: new Date('2026-09-24T15:32:00Z'),
    })

    const vars = mockEmail.templateContactoRecibido.mock.calls[0][0]
    expect(vars.radicado).toBe('VC-20260924-4F7K2Q')
    expect(vars.recibido).toContain('24 de septiembre de 2026')
    expect(mockEmail.send.mock.calls[0][1]).toContain('VC-20260924-4F7K2Q')
    expect(mockTelegram.send.mock.calls[0][0]).toContain('VC-20260924-4F7K2Q')
    expect(mockEmail.templateAlertaAdmin.mock.calls[0][0].filas).toContain('VC-20260924-4F7K2Q')
  })

  const contacto = {
    id: 'cmabcdef4f7k2q',
    nombre: 'Ana',
    email: 'ana@example.com',
    mensaje: 'Hola',
    createdAt: new Date('2026-09-24T15:32:00Z'),
  }

  it('pasado el tope del día avisa solo por Telegram, sin gastar correos', async () => {
    mockPrisma.contacto.count.mockResolvedValueOnce(MENSAJES_CON_CORREO_AL_DIA)
    mockPrisma.solicitudGrupo.count.mockResolvedValueOnce(1)
    await service.enviarNuevoContacto(contacto)
    expect(mockEmail.send).not.toHaveBeenCalled()
    expect(mockTelegram.send.mock.calls[0][0]).toContain('No se envió acuse por correo')
  })

  it('si no se puede contar, los correos salen igual', async () => {
    mockPrisma.contacto.count.mockRejectedValueOnce(new Error('base caída'))
    await service.enviarNuevoContacto(contacto)
    expect(mockEmail.send).toHaveBeenCalledTimes(2)
  })
})

describe('NotificacionesService.enviarNuevaSolicitudGrupo', () => {
  let service: NotificacionesService

  const solicitud = {
    id: 'sol1',
    tipo: 'colegio',
    institucion: 'Colegio <San José> & Cía',
    nit: null,
    contacto: 'Juan_Pérez',
    cargo: null,
    email: 'juan_perez@colegio.edu.co',
    telefono: '+57 311 000 0000',
    personas: 40,
    edades: null,
    fechaTentativa: new Date('2026-10-20T00:00:00.000Z'),
    experiencias: ['experiencia-cacaotera', 'a-medida'],
    requiereTransporte: false,
    requiereFactura: false,
    mensaje: 'Somos *40* niños',
  }

  const email = {
    ...mockEmail,
    templateSolicitudGrupoRecibida: jest.fn().mockReturnValue('<html-cliente>'),
  }
  const prisma = {
    ...mockPrisma,
    experiencia: {
      findMany: jest
        .fn()
        .mockResolvedValue([{ slug: 'experiencia-cacaotera', nombre: 'Experiencia cacaotera' }]),
    },
  }

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        NotificacionesService,
        { provide: EmailService, useValue: email },
        { provide: TelegramService, useValue: mockTelegram },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile()
    service = module.get(NotificacionesService)
    jest.clearAllMocks()
    mockPrisma.siteConfig.findUnique.mockResolvedValue({ value: 'admin@vuelocarmesi.com' })
  })

  it('escapa los datos del cliente en el Telegram, que va en modo HTML', async () => {
    await service.enviarNuevaSolicitudGrupo(solicitud)

    const mensaje: string = mockTelegram.send.mock.calls[0][0]
    expect(mensaje).toContain('<b>Nueva solicitud de grupo</b>')
    expect(mensaje).toContain('Colegio &lt;San José&gt; &amp; Cía')
    expect(mensaje).not.toContain('<San José>')
    // Con Markdown, estos `_` y `*` sin pareja hacían que Telegram rechazara el mensaje.
    expect(mensaje).toContain('juan_perez@colegio.edu.co')
    expect(mensaje).toContain('Somos *40* niños')
  })

  it('pone la fecha del día elegido, sin correrla por la zona horaria', async () => {
    await service.enviarNuevaSolicitudGrupo(solicitud)

    expect(mockTelegram.send.mock.calls[0][0]).toContain('martes, 20 de octubre de 2026')
  })

  it('nombra las experiencias en vez de mandar los slugs', async () => {
    await service.enviarNuevaSolicitudGrupo(solicitud)

    const vars = email.templateSolicitudGrupoRecibida.mock.calls[0][0]
    expect(vars.experiencias).toBe('Experiencia cacaotera, A medida')
  })

  it('manda Telegram aunque falle la consulta de nombres y el acuse', async () => {
    prisma.experiencia.findMany.mockRejectedValueOnce(new Error('base caída'))
    email.send.mockRejectedValueOnce(new Error('Gmail: rebote'))

    await service.enviarNuevaSolicitudGrupo(solicitud)

    expect(mockTelegram.send).toHaveBeenCalledTimes(1)
  })
})

describe('NotificacionesService: correos del cobro en línea', () => {
  let service: NotificacionesService
  const email = {
    ...mockEmail,
    templatePagoRechazado: jest.fn().mockReturnValue('<html-rechazo>'),
    templatePagoEnRevision: jest.fn().mockReturnValue('<html-revision>'),
  }
  const reserva = {
    id: 'res_abc123',
    nombre: 'Luis',
    email: 'luis@example.com',
    telefono: '3007654321',
    experiencia: { nombre: 'Ruta del cacao' },
    fecha: new Date('2026-10-20'),
    cantidadPersonas: 2,
    total: 200000,
    porcentajeAbono: 30,
  }

  beforeEach(async () => {
    const module = await Test.createTestingModule({
      providers: [
        NotificacionesService,
        { provide: EmailService, useValue: email },
        { provide: TelegramService, useValue: mockTelegram },
        { provide: PrismaService, useValue: mockPrisma },
      ],
    }).compile()
    service = module.get(NotificacionesService)
    jest.clearAllMocks()
    mockPrisma.siteConfig.findUnique.mockResolvedValue({ value: 'admin@vuelocarmesi.com' })
  })

  it('pedido sin pago en línea: el acuse sigue diciendo que se coordina el pago', async () => {
    await service.enviarConfirmacionPedido(pedido)

    expect(email.templateConfirmacionPedido.mock.calls[0][0].notaPago).toContain(
      'una vez confirmemos el pago',
    )
    expect(email.send.mock.calls[0][1]).toBe('Recibimos tu pedido — Vuelo Carmesí')
  })

  it('pedido pagado: el acuse dice que el pago llegó, y Telegram y el admin también', async () => {
    await service.enviarConfirmacionPedido(pedido, { monto: 55000 })

    const vars = email.templateConfirmacionPedido.mock.calls[0][0]
    expect(vars.notaPago).toContain('Recibimos tu pago de $55.000')
    expect(vars.notaPago).not.toContain('confirmemos el pago')
    expect(email.send.mock.calls[0][1]).toContain('Pago recibido')
    expect(mockTelegram.send.mock.calls[0][0]).toContain('Pagado en línea: $55.000')
    expect(email.templateAlertaAdmin.mock.calls[0][0].filas).toContain('Pagado en línea')
  })

  it('reserva sin pago en línea: sin filas de abono', async () => {
    await service.enviarConfirmacionReserva(reserva)

    expect(email.templateConfirmacionReserva.mock.calls[0][0].filasPago).toBe('')
  })

  it('reserva con abono: total, abono con su porcentaje y saldo, desde la reserva', async () => {
    await service.enviarConfirmacionReserva(reserva, { monto: 60000 })

    const vars = email.templateConfirmacionReserva.mock.calls[0][0]
    expect(vars.filasPago).toContain('$200.000')
    expect(vars.filasPago).toContain('$60.000 (30 %)')
    expect(vars.filasPago).toContain('$140.000')
    expect(vars.notaPago).toContain('Recibimos tu abono')
    expect(mockTelegram.send.mock.calls[0][0]).toContain('Saldo el día: $140.000')
  })

  it('reserva de antes de la pasarela, sin total: no inventa un saldo', async () => {
    await service.enviarConfirmacionReserva({ ...reserva, total: null }, { monto: 60000 })

    const vars = email.templateConfirmacionReserva.mock.calls[0][0]
    expect(vars.filasPago).toContain('$60.000')
    expect(vars.filasPago).not.toContain('Saldo')
  })

  it('pago rechazado: enlace a la página de resultado con la referencia y el plazo en hora de Colombia', async () => {
    await service.enviarPagoRechazado({
      tipo: 'reserva',
      nombre: 'Luis',
      email: 'luis@example.com',
      referencia: 'VC-R-ABC123-1F2E3D',
      monto: 60000,
      venceEn: new Date('2026-10-01T20:30:00Z'),
    })

    const vars = email.templatePagoRechazado.mock.calls[0][0]
    expect(vars.urlReintento).toMatch(/\/reservar\/resultado\?ref=VC-R-ABC123-1F2E3D$/)
    expect(vars.monto).toBe('$60.000')
    expect(vars.vence).toContain('3:30') // 20:30 UTC son las 3:30 p. m. en Bogotá
    expect(email.send).toHaveBeenCalledWith(
      'luis@example.com',
      expect.stringContaining('no se completó'),
      '<html-rechazo>',
    )
  })

  it('pago en revisión: le da al cliente el código corto que cita por WhatsApp', async () => {
    await service.enviarPagoEnRevisionCliente({
      tipo: 'pedido',
      id: 'ped_xyz789',
      nombre: '<b>Ana</b>',
      email: 'ana@example.com',
      monto: 55000,
    })

    const vars = email.templatePagoEnRevision.mock.calls[0][0]
    expect(vars.codigo).toBe('VC-XYZ789')
    expect(vars.nombre).not.toContain('<b>')
    expect(email.send.mock.calls[0][1]).toContain('#VC-XYZ789')
  })
})

describe('NotificacionesService.alertarConfiguracion', () => {
  const telegram = { send: jest.fn().mockResolvedValue(undefined) }
  const montar = (value?: string) => {
    const siteConfig = {
      findUnique: jest.fn(({ where }: { where: { key: string } }) =>
        Promise.resolve(where.key.startsWith('__') && value ? { value } : null),
      ),
      upsert: jest.fn().mockResolvedValue(undefined),
    }
    telegram.send.mockClear()
    return new NotificacionesService(mockEmail as any, telegram as any, { siteConfig } as any)
  }
  const hace = (horas: number, problema: string) =>
    `${new Date(Date.now() - horas * 3_600_000).toISOString()}|${problema}`

  it('avisa la primera vez, si cambió el problema o si pasó un día', async () => {
    for (const anterior of [undefined, hace(1, 'otro'), hace(25, 'llaves')]) {
      await montar(anterior).alertarConfiguracion('llaves')
      expect(telegram.send).toHaveBeenCalledTimes(1)
    }
  })

  it('no repite el mismo aviso en cada arranque', async () => {
    await montar(hace(2, 'llaves')).alertarConfiguracion('llaves')
    expect(telegram.send).not.toHaveBeenCalled()
  })
})
