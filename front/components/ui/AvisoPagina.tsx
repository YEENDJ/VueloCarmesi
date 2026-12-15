/**
 * El recuadro de «esto no salió»: página que falló, ficha que no existe o
 * catálogo que no cargó. Las acciones van como hijos.
 */
export default function AvisoPagina({ titulo, texto, nivel: Titulo = 'h1', children }: {
  titulo: string
  texto: string
  /** `h2` cuando la página ya tiene su propio `h1`. */
  nivel?: 'h1' | 'h2'
  children?: React.ReactNode
}) {
  return (
    <div
      style={{
        minWidth: 0,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '1rem',
        padding: 'clamp(3rem, 10vw, 6rem) var(--contenido-margen)',
        textAlign: 'center',
        color: 'var(--color-brown)',
      }}
    >
      <Titulo style={{ minWidth: 0, fontSize: 'var(--fs-h2)', lineHeight: 1.15, overflowWrap: 'anywhere' }}>
        {titulo}
      </Titulo>
      <p style={{ minWidth: 0, maxWidth: '46ch', fontSize: 'clamp(0.95rem, 2.5vw, 1.05rem)', lineHeight: 1.7 }}>
        {texto}
      </p>
      <div style={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', gap: '0.75rem' }}>
        {children}
      </div>
    </div>
  )
}

/** Alto mínimo cómodo para el pulgar, para los `Button` que van aquí dentro. */
export const ACCION_AVISO: React.CSSProperties = {
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44,
}
