/**
 * Cuándo cobra el sitio en línea y con qué tiempos.
 *
 * Diseño y casos de fallo en docs/superpowers/specs/2026-09-25-pasarela-pagos-design.md.
 */

/** Cuánto se aparta el stock (o el cupo) esperando un pago aprobado. */
export const MINUTOS_APARTADO = 30

/**
 * Tope para un pago que la pasarela reporta en curso. PSE y Nequi pueden
 * tardar minutos en confirmar, y mientras tanto el pedido no vence; pasado este
 * tope se da por perdido y el pedido vence igual.
 */
export const HORAS_TOPE_PENDIENTE = 24

/** Antigüedad a partir de la cual la conciliación le pregunta a la pasarela. */
export const MINUTOS_ANTES_DE_CONCILIAR = 10

/**
 * Hasta dónde mira atrás la conciliación. Incluye los `expirado` recientes:
 * alguien que se quedó en la página de la pasarela puede pagar después de que
 * el pedido venció, y si ese webhook se pierde, esta es la única forma de
 * enterarse (caso 5 del spec).
 */
export const HORAS_VENTANA_CONCILIACION = 48

/** Cada cuánto, como mucho, la página de resultado hace preguntar por un mismo pago. Algo menos que los 3 s de su sondeo. */
export const SEGUNDOS_ENTRE_CONSULTAS = 2

/**
 * Intentos de cobro por pedido o reserva. La conciliación revisa los 50 más
 * antiguos por pasada: sin tope, uno solo con cientos de intentos la llenaba y
 * los pagos reales de después no se revisaban.
 */
export const MAX_INTENTOS = 10

export function venceEnDesde(ahora: Date): Date {
  return new Date(ahora.getTime() + MINUTOS_APARTADO * 60_000)
}
