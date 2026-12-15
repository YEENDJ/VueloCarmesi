/**
 * La fecha de una reserva es un día del calendario, no un instante: llega como
 * medianoche UTC del día elegido. Leída en hora de Colombia son las 7 p. m. del
 * día ANTERIOR, y el panel mostraba «sábado 19» para una reserva del 20. Todo
 * lo del panel que lea `reserva.fecha` pasa por aquí.
 */

/** El día de la reserva, YYYY-MM-DD. Se compara como texto, sin zonas horarias. */
export const diaReserva = (iso: string) => iso.slice(0, 10)

/** El día en letras, con el formato que pida cada pantalla. */
export const formatFechaReserva = (iso: string, formato: Omit<Intl.DateTimeFormatOptions, 'timeZone'>) =>
  new Date(iso).toLocaleDateString('es-CO', { ...formato, timeZone: 'UTC' })

/**
 * Filtro del listado: `mes` es YYYY-MM; `desde` y `hasta` son YYYY-MM-DD y los
 * dos días entran. Lo vacío no filtra.
 */
export function cumpleFiltroFecha(
  iso: string,
  { mes, desde, hasta }: { mes?: string; desde?: string; hasta?: string },
): boolean {
  const dia = diaReserva(iso)
  if (mes && dia.slice(0, 7) !== mes) return false
  if (desde && dia < desde) return false
  if (hasta && dia > hasta) return false
  return true
}
