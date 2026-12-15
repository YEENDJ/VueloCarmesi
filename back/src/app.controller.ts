import { Controller, Get, Logger, ServiceUnavailableException } from '@nestjs/common'
import { PrismaService } from './prisma.service'

/** La ruta es abierta: sin esto, pedirla sin parar ocuparía las conexiones a la base. */
const VIGENCIA_MS = 30_000

@Controller()
export class AppController {
  private readonly logger = new Logger(AppController.name)
  private ultima: { resultado: Promise<boolean>; vence: number } | null = null

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Lo llaman las páginas con formulario al abrirse, para que Render despierte
   * mientras el cliente escribe (front/lib/despertar-backend.ts). No toca la
   * base ni el límite de envíos: tiene que responder rápido y sin costo.
   */
  @Get('salud')
  salud() {
    return { ok: true }
  }

  /**
   * Para el monitoreo: 503 si la base no responde o si no hay experiencias. Lo
   * segundo también es una caída: con `DATABASE_URL` apuntando a una base vacía
   * el sitio se veía sin catálogo y nada daba error. Ver docs/monitoreo.md.
   */
  @Get('salud/base')
  async saludBase() {
    if (!this.ultima || this.ultima.vence <= Date.now()) {
      this.ultima = { resultado: this.hayCatalogo(), vence: Date.now() + VIGENCIA_MS }
    }
    if (!(await this.ultima.resultado)) throw new ServiceUnavailableException()
    return { ok: true }
  }

  private async hayCatalogo(): Promise<boolean> {
    try {
      if (
        await this.prisma.experiencia.findFirst({
          where: { archivada: false },
          select: { id: true },
        })
      )
        return true
      this.logger.error('La base responde pero no tiene experiencias publicadas')
    } catch (err) {
      this.logger.error(`La base no responde: ${(err as Error).message}`)
    }
    return false
  }
}
