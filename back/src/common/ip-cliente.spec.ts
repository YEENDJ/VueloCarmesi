import { ipCliente } from './ip-cliente'

const req = (headers: Record<string, string>, ip = '10.0.0.1') => ({ ip, headers })

describe('ipCliente', () => {
  it('en Render usa la IP que pone Cloudflare', () => {
    expect(ipCliente(req({ 'cf-connecting-ip': '181.1.2.3' }), true)).toBe('181.1.2.3')
  })

  it('nunca le cree a X-Forwarded-For', () => {
    const r = req({ 'cf-connecting-ip': '181.1.2.3', 'x-forwarded-for': '198.51.100.1' })
    expect(ipCliente(r, true)).toBe('181.1.2.3')
    expect(ipCliente(req({ 'x-forwarded-for': '198.51.100.1' }), false)).toBe('10.0.0.1')
  })

  it('fuera de Render ignora la cabecera de Cloudflare, que cualquiera podría escribir', () => {
    expect(ipCliente(req({ 'cf-connecting-ip': '181.1.2.3' }), false)).toBe('10.0.0.1')
  })

  it('cuenta juntas las direcciones de un mismo bloque IPv6', () => {
    const de = (ip: string) => ipCliente(req({ 'cf-connecting-ip': ip }), true)
    expect(de('2800:484:a:b:1::1')).toBe(de('2800:0484:000a:000b:ffff:1:2:3'))
    expect(de('2800:484:a:b::1')).not.toBe(de('2800:484:a:c::1'))
    expect(de('::1')).toBe('0:0:0:0::/64')
  })

  it('deja entera una IPv4 escrita como IPv6', () => {
    expect(ipCliente(req({}, '::ffff:10.0.0.1'), false)).toBe('::ffff:10.0.0.1')
  })
})
