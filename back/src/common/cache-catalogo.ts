import {
  applyDecorators,
  Injectable,
  UseGuards,
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common'
import type { Request } from 'express'
import { from, lastValueFrom, tap, type Observable } from 'rxjs'
import { idiomaValido } from '../traduccion/campos'
import { LimiteCatalogoGuard, TOPES_CATALOGO } from './limite-formularios'

/** Poco, porque las unidades también cambian por caminos que no vacían la caché (un pedido que vence). */
export const VIGENCIA_CATALOGO_MS = 30_000

type Entrada = { valor: Promise<unknown>; vence: number }

/**
 * Las respuestas del catálogo público, guardadas un momento en memoria.
 *
 * Son `GET` abiertos que consultaban la base en cada llamada: bastaba pedirlos
 * sin parar para ocupar todas las conexiones y dejar sin base a los pedidos.
 * Se guarda la promesa y no el resultado, así cien peticiones a la vez con la
 * caché vencida hacen una sola consulta.
 *
 * Una sola caché para todo el proceso. Solo entran respuestas buenas —un 404 no
 * se guarda—, así que no crece más allá del catálogo.
 */
const entradas = new Map<string, Entrada>()

export function vaciarCatalogo(): void {
  entradas.clear()
}

/**
 * Solo lo que cambia la respuesta. Con la URL entera, agregar `?x=1`, `?x=2`…
 * se saltaría la caché y la llenaría de copias.
 */
function claveDe(context: ExecutionContext): string {
  const { params, query } = context.switchToHttp().getRequest<Request>()
  const idioma = idiomaValido(typeof query.idioma === 'string' ? query.idioma : undefined)
  return JSON.stringify([
    context.getClass().name,
    context.getHandler().name,
    params,
    idioma,
    query.destacadas === 'true',
  ])
}

@Injectable()
export class LeerDeCache implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const clave = claveDe(context)
    const guardada = entradas.get(clave)
    if (guardada && guardada.vence > Date.now()) return from(guardada.valor)

    const entrada: Entrada = {
      valor: lastValueFrom(next.handle()),
      vence: Date.now() + VIGENCIA_CATALOGO_MS,
    }
    entradas.set(clave, entrada)
    entrada.valor.catch(() => {
      if (entradas.get(clave) === entrada) entradas.delete(clave)
    })
    return from(entrada.valor)
  }
}

/**
 * Vacía al terminar bien, antes de responder: el panel purga la caché del front
 * en cuanto recibe la respuesta, y si aquí quedara lo viejo el front lo
 * volvería a guardar. Una lectura que empezó antes del cambio queda fuera del
 * mapa, así que tampoco puede reponerlo.
 */
@Injectable()
export class VaciarAlGuardar implements NestInterceptor {
  intercept(_context: ExecutionContext, next: CallHandler): Observable<unknown> {
    return next.handle().pipe(tap({ complete: vaciarCatalogo }))
  }
}

/** Para los `GET` públicos del catálogo: límite por IP y respuesta en memoria. */
export const CatalogoPublico = () =>
  applyDecorators(UseGuards(LimiteCatalogoGuard), TOPES_CATALOGO, UseInterceptors(LeerDeCache))

/** Para lo que cambia el catálogo o sus unidades. */
export const CambiaCatalogo = () => UseInterceptors(VaciarAlGuardar)
