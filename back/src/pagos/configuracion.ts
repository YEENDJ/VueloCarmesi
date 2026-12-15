import type { ProveedorPagos } from './proveedor'
import { ProveedorWompi } from './proveedor-wompi'

/**
 * Qué hay que arreglar de la configuración de cobros, en palabras para quien
 * recibe el aviso, o null si está bien.
 *
 * Los dos casos son silenciosos: con las llaves mal, el sitio vuelve al flujo
 * manual y parece que nadie compra; con las de prueba, cualquiera «paga» con una
 * tarjeta de mentira y el pedido queda pagado.
 */
export function problemaDeCobro(
  proveedor: ProveedorPagos | null,
  nombre = process.env.PAGOS_PROVEEDOR?.trim(),
): string | null {
  if (!nombre) return null // apagado a propósito
  if (!proveedor)
    return `El cobro en línea está APAGADO: ${motivo(nombre)}. Revisa las variables de Wompi en Render`
  if (proveedor.modo === 'prueba') {
    return 'El cobro en línea está en MODO DE PRUEBAS en el sitio real: se puede «pagar» con una tarjeta de prueba sin pagar nada. Pon las llaves de producción o vacía PAGOS_PROVEEDOR en Render'
  }
  return null
}

function motivo(nombre: string): string {
  if (nombre !== 'wompi') return `PAGOS_PROVEEDOR «${nombre}» no existe`
  try {
    new ProveedorWompi()
    return 'no arrancó'
  } catch (err) {
    return (err as Error).message
  }
}
