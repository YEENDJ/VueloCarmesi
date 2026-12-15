'use client'
import { useEffect } from 'react'
import AvisoFalla from '@/components/ui/AvisoFalla'

/**
 * Una página pública que falló, con el menú y el pie en su sitio. El caso real
 * es una ficha o una reserva abierta con el backend caído: sin esto salía la
 * pantalla en inglés de Next.
 */
export default function ErrorPublico({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return <AvisoFalla onReintentar={retry} />
}
