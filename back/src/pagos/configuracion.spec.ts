import { problemaDeCobro } from './configuracion'
import type { ProveedorPagos } from './proveedor'

const proveedor = (modo: 'prueba' | 'produccion') => ({ nombre: 'wompi', modo }) as ProveedorPagos

describe('problemaDeCobro', () => {
  it('apagado a propósito o en producción: nada que avisar', () => {
    expect(problemaDeCobro(null, '')).toBeNull()
    expect(problemaDeCobro(proveedor('produccion'), 'wompi')).toBeNull()
  })

  it('con llaves de prueba avisa que se puede «pagar» sin pagar', () => {
    expect(problemaDeCobro(proveedor('prueba'), 'wompi')).toContain('MODO DE PRUEBAS')
  })

  it('mal configurado dice que está apagado y por qué, sin mostrar llaves', () => {
    const env = { ...process.env }
    process.env.WOMPI_LLAVE_PUBLICA = 'pub_prod_publica'
    process.env.WOMPI_LLAVE_PRIVADA = 'prv_prod_secretisima'
    process.env.WOMPI_SECRETO_EVENTOS = 'test_events_secretisimo'
    process.env.WOMPI_SECRETO_INTEGRIDAD = 'prod_integrity_secretisimo'
    try {
      const aviso = problemaDeCobro(null, 'wompi')
      expect(aviso).toContain('APAGADO')
      expect(aviso).toContain('secreto de eventos')
      expect(aviso).not.toContain('secretisim')
    } finally {
      process.env = env
    }
    expect(problemaDeCobro(null, 'wonpi')).toContain('«wonpi» no existe')
  })
})
