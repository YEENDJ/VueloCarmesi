'use client'
import { useEffect } from 'react'

/**
 * La última red: falló un layout, así que no hay menú, estilos ni traducciones.
 * Por eso todo va en línea, sin importar nada que también pueda fallar, y en
 * los dos idiomas.
 */
export default function ErrorGlobal({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => { console.error(error) }, [error])
  return (
    <html lang="es">
      <body style={{ margin: 0, background: '#ffeaca', color: '#872b13', fontFamily: 'Arial, sans-serif' }}>
        <title>Vuelo Carmesí</title>
        <main
          style={{
            minHeight: '100dvh', boxSizing: 'border-box', padding: 24, display: 'flex', flexDirection: 'column',
            alignItems: 'center', justifyContent: 'center', gap: 16, textAlign: 'center', lineHeight: 1.6,
          }}
        >
          <h1 style={{ margin: 0, fontSize: 28, lineHeight: 1.2 }}>No pudimos cargar la página</h1>
          <p style={{ margin: 0 }}>Vuelve a intentarlo o escríbenos por WhatsApp al +57 311 817 1907.</p>
          <p lang="en" style={{ margin: 0 }}>We couldn’t load this page. Try again or message us on WhatsApp.</p>
          <button
            type="button"
            onClick={() => retry()}
            style={{
              minHeight: 44, padding: '0 24px', border: 'none', borderRadius: 4, cursor: 'pointer',
              background: '#d51312', color: '#ffeaca', fontSize: 16, fontWeight: 700,
            }}
          >
            Volver a intentar · Try again
          </button>
        </main>
      </body>
    </html>
  )
}
