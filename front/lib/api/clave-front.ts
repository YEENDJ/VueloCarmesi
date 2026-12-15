/**
 * Con qué se identifica este servidor ante el backend al pedir el catálogo.
 *
 * El backend limita esas lecturas por IP, y Vercel pide por todos los
 * visitantes desde unas pocas: sin esto contaría como una sola persona y la
 * tienda saldría vacía con tráfico. Sin `FRONT_API_KEY` no se manda nada, que
 * es lo correcto mientras el backend tampoco la tenga.
 *
 * No lleva `NEXT_PUBLIC_`: en el navegador queda vacía y no se filtra.
 */
export const CABECERA_FRONT: Record<string, string> = process.env.FRONT_API_KEY
  ? { 'x-front-key': process.env.FRONT_API_KEY }
  : {}
