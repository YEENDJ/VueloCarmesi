import { BadRequestException, Injectable, Logger } from '@nestjs/common'
import { PrismaService } from '../prisma.service'
import { TraduccionService } from '../traduccion/traduccion.service'
import { IDIOMA_ORIGEN } from '../traduccion/campos'
import { CLAVE_ABONO, porcentajeAbonoValido } from '../pagos/abono'

/**
 * Las claves de SiteConfig que son texto y hay que traducir.
 *
 * El resto —cifras de impacto, URLs de imagen, el WhatsApp, el correo del
 * admin— no es idioma y se sirve igual en los dos.
 */
const CLAVES_TRADUCIBLES = [
  'punto_encuentro',
  'resumen_cancelacion',
  // Las cuatro de la página de grupos que son prosa. Las otras cinco
  // —cupo por jornada, grupo mínimo, tarifa de menores, descuento por volumen y
  // tarifa neta— son cifras o porcentajes y se sirven igual en los dos idiomas.
  'grupos_anticipacion',
  'grupos_aseguradora',
  'grupos_facturacion',
  'grupos_transporte',
  // Qué se ve en cada foto de la portada. Las fotos en sí son URLs y no se
  // traducen. Los nombres salen de front/lib/fotos-portada.ts.
  'portada_foto_cacao_alt',
  'portada_foto_aves_alt',
  'portada_foto_proceso_alt',
  'portada_foto_chocolate_alt',
] as const

/**
 * Cómo se nombra la versión traducida de una clave.
 *
 * SiteConfig es una tabla clave-valor, así que aquí no hace falta una tabla de
 * traducción como en Experiencia: basta un sufijo. `resumen_cancelacion` es el
 * español y `resumen_cancelacion__en` su versión inglesa. El doble guion bajo
 * evita chocar con una clave que alguien llame `algo_en` por su cuenta.
 */
const claveEn = (clave: string, idioma: string) => `${clave}__${idioma}`

/**
 * Claves que son del panel y no de la web. `GET /site-config` es público y lo
 * devolvía todo, incluido el correo que recibe las alertas, que ninguna página
 * usa. Solo las ve `GET /site-config/admin`, detrás del AdminGuard.
 */
export const CLAVES_PRIVADAS = ['admin_email'] as const

@Injectable()
export class SiteConfigService {
  private readonly logger = new Logger(SiteConfigService.name)

  constructor(
    private prisma: PrismaService,
    private traduccion: TraduccionService,
  ) {}

  /**
   * La configuración en un idioma, con respaldo al español clave por clave.
   *
   * Las claves sufijadas no salen en el resultado: quien consume esto recibe
   * `resumen_cancelacion` con el valor del idioma que pidió, y no tiene que
   * saber que existe el sufijo.
   *
   * Sin `conPrivadas` quedan fuera las de `CLAVES_PRIVADAS`: es lo que se
   * sirve al público.
   */
  async getAll(idioma = IDIOMA_ORIGEN, conPrivadas = false): Promise<Record<string, string>> {
    const rows = await this.prisma.siteConfig.findMany()
    const todo = Object.fromEntries(rows.map((r) => [r.key, r.value]))
    const privadas: readonly string[] = CLAVES_PRIVADAS

    const salida: Record<string, string> = {}
    for (const [clave, valor] of Object.entries(todo)) {
      // Las sufijadas se resuelven abajo; acá solo pasan las originales.
      if (clave.includes('__')) continue
      if (!conPrivadas && privadas.includes(clave)) continue
      salida[clave] = valor
    }

    if (idioma !== IDIOMA_ORIGEN) {
      for (const clave of CLAVES_TRADUCIBLES) {
        const traducido = todo[claveEn(clave, idioma)]?.trim()
        if (traducido) salida[clave] = traducido
      }
    }

    return salida
  }

  /**
   * Guarda y, si cambió un texto, lo traduce antes de responder.
   *
   * Mismo trato que las fichas de experiencia: el admin escribe en español y
   * la versión inglesa aparece sola. Se espera la traducción para que la purga
   * de caché del panel encuentre los dos idiomas ya guardados.
   */
  async patch(data: Record<string, string>): Promise<Record<string, string>> {
    // El resto de claves son texto libre; esta decide cuánto se cobra. Un
    // «30%» guardado a ciegas haría que la reserva cobrara cero, así que se
    // rechaza aquí y no al cobrar. Vacía vale: rige el 30 por defecto.
    const abono = data[CLAVE_ABONO]
    if (abono != null && abono.trim() !== '' && !porcentajeAbonoValido(abono)) {
      throw new BadRequestException('El porcentaje de abono va sin símbolo, entero de 1 a 100')
    }

    await Promise.all(
      Object.entries(data).map(([key, value]) =>
        this.prisma.siteConfig.upsert({
          where: { key },
          update: { value },
          create: { key, value },
        }),
      ),
    )

    // Vaciar un texto vacía también su inglés. Si no, /en seguiría mostrando la
    // versión vieja: con las fotos, la descripción de una que ya no está.
    const vaciadas = CLAVES_TRADUCIBLES.filter((c) => data[c] != null && !data[c].trim())
    if (vaciadas.length > 0) {
      await this.prisma.siteConfig.deleteMany({
        where: { key: { in: vaciadas.map((c) => claveEn(c, 'en')) } },
      })
    }

    await this.traducirCambios(data)
    return this.getAll(IDIOMA_ORIGEN, true)
  }

  /**
   * Traduce las claves de texto que vengan en el PATCH.
   *
   * No propaga nunca: si DeepL falla, la configuración queda guardada en
   * español y el respaldo de `getAll` hace que el sitio inglés siga mostrando
   * el texto español en vez de un hueco.
   */
  private async traducirCambios(data: Record<string, string>): Promise<void> {
    if (!this.traduccion.disponible) return

    const pendientes = CLAVES_TRADUCIBLES.filter((c) => data[c]?.trim())
    if (pendientes.length === 0) return

    try {
      const origen = Object.fromEntries(pendientes.map((c) => [c, data[c]]))
      const res = await this.traduccion.traducir(origen, pendientes, [])
      if (!res) return

      await Promise.all(
        Object.entries(res.campos).map(([clave, valor]) => {
          const key = claveEn(clave, 'en')
          const value = String(valor)
          return this.prisma.siteConfig.upsert({
            where: { key },
            update: { value },
            create: { key, value },
          })
        }),
      )
    } catch (err) {
      this.logger.error(`No se pudo traducir la configuración: ${(err as Error).message}`)
    }
  }
}
