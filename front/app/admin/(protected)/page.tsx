'use client'
import { useEffect, useState } from 'react'
import type { AdminReserva, AdminPedido, AdminProducto, AdminSolicitudGrupo, AdminContacto } from '@/lib/admin/types'
import { getReservas, getPedidos, getProductosAdmin, getSolicitudesGrupo, getContactos } from '@/lib/admin/api'
import StatCard from '@/components/admin/StatCard'
import StatusBadge from '@/components/admin/StatusBadge'
import ReservasChart from '@/components/admin/ReservasChart'
import Link from 'next/link'
import { formatPrecio } from '@/lib/format'
import { formatFechaReserva } from '@/lib/admin/fecha-reserva'
import { cuentaEnCifras, cuentaEnIngresos, esDePrueba, requiereRevision } from '@/lib/admin/pagos'

export default function AdminOverviewPage() {
  const [reservas, setReservas] = useState<AdminReserva[]>([])
  const [pedidos, setPedidos] = useState<AdminPedido[]>([])
  const [productos, setProductos] = useState<AdminProducto[]>([])
  const [solicitudes, setSolicitudes] = useState<AdminSolicitudGrupo[]>([])
  const [contactos, setContactos] = useState<AdminContacto[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    // Las solicitudes y los mensajes van por el puente con sesión y pueden
    // fallar por su cuenta (un 401 al vencerse la cookie): sin el catch, ese fallo dejaba
    // el Overview entero en «Cargando…» aunque lo demás hubiera llegado.
    Promise.all([
      getReservas(), getPedidos(), getProductosAdmin(),
      getSolicitudesGrupo().catch(() => [] as AdminSolicitudGrupo[]),
      getContactos().catch(() => [] as AdminContacto[]),
    ]).then(([r, p, pr, sg, c]) => {
      setReservas(r); setPedidos(p); setProductos(pr); setSolicitudes(sg); setContactos(c); setLoading(false)
    })
  }, [])

  const now = new Date()
  const mesActual = now.getMonth()
  const anioActual = now.getFullYear()

  // Fuera de las cifras: lo que esperó pago y no lo tuvo (un carrito
  // abandonado en la pasarela no es un pedido) y lo pagado en el sandbox, que
  // cae en la misma base que lo real. Ver lib/admin/pagos.ts.
  const reservasMes = reservas.filter(r => {
    const d = new Date(r.createdAt)
    return d.getMonth() === mesActual && d.getFullYear() === anioActual && cuentaEnCifras(r)
  })
  const pedidosMes = pedidos.filter(p => {
    const d = new Date(p.createdAt)
    return d.getMonth() === mesActual && d.getFullYear() === anioActual && cuentaEnCifras(p)
  })
  const ingresosMes = pedidosMes.filter(cuentaEnIngresos).reduce((s, p) => s + p.total, 0)
  const pedidosRevisar = pedidos.filter(requiereRevision).length
  const reservasRevisar = reservas.filter(requiereRevision).length
  const porRevisar = pedidosRevisar + reservasRevisar
  const stockBajo = productos.filter(p => p.stock > 0 && p.stock < 5).length
  const cotizacionesNuevas = solicitudes.filter(s => s.estado === 'nueva').length
  const mensajesNuevos = contactos.filter(c => c.estado === 'nuevo').length

  const reservasPorSemana = [1, 2, 3, 4].map(sem => ({
    semana: `Sem ${sem}`,
    cantidad: reservasMes.filter(r => {
      const semana = Math.min(Math.ceil(new Date(r.createdAt).getDate() / 7), 4)
      return semana === sem
    }).length,
  }))

  const ultimasReservas = [...reservas].slice(0, 5)
  const ultimosPedidos = [...pedidos].slice(0, 5)

  if (loading) return <p style={{ color: 'var(--admin-text-muted)', fontSize: 14 }}>Cargando…</p>

  return (
    <>
      <div className="admin-page-header">
        <div>
          <div className="admin-page-title">Overview</div>
          <div className="admin-page-subtitle">{now.toLocaleDateString('es-CO', { month: 'long', year: 'numeric' })}</div>
        </div>
      </div>

      {/* StatCards */}
      <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', marginBottom: 24 }}>
        <StatCard label="Reservas del mes" value={reservasMes.length} icon="📅" />
        <StatCard label="Pedidos del mes" value={pedidosMes.length} icon="📦" />
        <StatCard label="Ingresos estimados" value={formatPrecio(ingresosMes)} icon="💰" />
        <StatCard label="Stock bajo" value={stockBajo} icon="⚠️" alerta={stockBajo > 0} />
        {/* Solo aparece cuando hay algo: es dinero de un cliente esperando una decisión. */}
        {porRevisar > 0 && (
          <Link
            href={pedidosRevisar > 0 ? '/admin/pedidos' : '/admin/reservas'}
            style={{ flex: 1, minWidth: 180, display: 'flex', textDecoration: 'none', color: 'inherit' }}
          >
            <StatCard label="Pagos por revisar" value={porRevisar} icon="🚨" alerta />
          </Link>
        )}
        <Link href="/admin/grupos" style={{ flex: 1, minWidth: 180, display: 'flex', textDecoration: 'none', color: 'inherit' }}>
          <StatCard label="Cotizaciones nuevas" value={cotizacionesNuevas} icon="🏫" alerta={cotizacionesNuevas > 0} />
        </Link>
        <Link href="/admin/mensajes" style={{ flex: 1, minWidth: 180, display: 'flex', textDecoration: 'none', color: 'inherit' }}>
          <StatCard label="Mensajes sin responder" value={mensajesNuevos} icon="✉️" alerta={mensajesNuevos > 0} />
        </Link>
      </div>

      {/* Gráfica */}
      <div style={{ marginBottom: 24 }}>
        <ReservasChart data={reservasPorSemana} />
      </div>

      {/* Listas recientes */}
      <div className="admin-cards-2">
        {/* Últimas reservas */}
        <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 2px 8px rgba(135,43,19,.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Últimas reservas</div>
            <Link href="/admin/reservas" style={{ fontSize: 12, color: 'var(--color-orange)', fontWeight: 700, textDecoration: 'none' }}>Ver todas →</Link>
          </div>
          {ultimasReservas.map(r => (
            <div key={r.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--admin-border-row)' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{r.nombre}</div>
                <div style={{ fontSize: 12, color: 'var(--admin-text-muted)' }}>{formatFechaReserva(r.fecha, { day: '2-digit', month: 'short' })}</div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'flex-end' }}>
                <StatusBadge estado={r.estado} />
                {esDePrueba(r) && <StatusBadge estado="prueba" />}
              </div>
            </div>
          ))}
        </div>

        {/* Últimos pedidos */}
        <div style={{ background: '#fff', borderRadius: 14, padding: 24, boxShadow: '0 2px 8px rgba(135,43,19,.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <div style={{ fontWeight: 700, fontSize: 15 }}>Últimos pedidos</div>
            <Link href="/admin/pedidos" style={{ fontSize: 12, color: 'var(--color-orange)', fontWeight: 700, textDecoration: 'none' }}>Ver todos →</Link>
          </div>
          {ultimosPedidos.map(p => (
            <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 0', borderBottom: '1px solid var(--admin-border-row)' }}>
              <div>
                <div style={{ fontSize: 13, fontWeight: 700 }}>{p.nombre}</div>
                <div style={{ fontSize: 12, color: 'var(--admin-text-muted)' }}>{formatPrecio(p.total)}</div>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'flex-end' }}>
                <StatusBadge estado={p.estado} />
                {esDePrueba(p) && <StatusBadge estado="prueba" />}
              </div>
            </div>
          ))}
        </div>
      </div>
    </>
  )
}
