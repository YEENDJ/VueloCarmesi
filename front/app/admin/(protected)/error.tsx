'use client'
import { useEffect } from 'react'
import AvisoPagina, { ACCION_AVISO } from '@/components/ui/AvisoPagina'

/** El panel, siempre en español y sin el proveedor de traducciones del sitio. */
export default function ErrorPanel({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <AvisoPagina
      titulo="Esta pantalla falló"
      texto="Vuelve a intentarlo. Si estabas guardando algo, revisa primero si quedó guardado."
    >
      <button
        type="button"
        onClick={() => retry()}
        style={{
          ...ACCION_AVISO, padding: '0.5rem 1.5rem', border: 'none', borderRadius: 4, cursor: 'pointer',
          background: 'var(--color-crimson)', color: 'var(--color-cream)', fontWeight: 700,
        }}
      >
        Volver a intentar
      </button>
    </AvisoPagina>
  )
}
