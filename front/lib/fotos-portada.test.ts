import { describe, it, expect } from 'vitest'
import { FOTOS_PORTADA, fotosDePortada } from './fotos-portada'
import es from '@/messages/es.json'
import en from '@/messages/en.json'

describe('fotosDePortada', () => {
  it('sin nada en el panel, o si el backend no respondió, usa las cuatro de siempre', () => {
    const esperadas = FOTOS_PORTADA.map(f => f.imagen)
    expect(fotosDePortada({}).map(f => f.imagen)).toEqual(esperadas)
    expect(fotosDePortada({ portada_foto_aves: ' ' }).map(f => f.imagen)).toEqual(esperadas)
  })

  it('la del panel reemplaza solo a la suya y trae su descripción', () => {
    const fotos = fotosDePortada({
      portada_foto_aves: 'https://res.cloudinary.com/x/tucan.jpg',
      portada_foto_aves_alt: 'Tucán en un cacao',
    })
    expect(fotos[1]).toMatchObject({
      clave: 'aves', imagen: 'https://res.cloudinary.com/x/tucan.jpg', descripcion: 'Tucán en un cacao',
    })
    expect(fotos[0].imagen).toBe(FOTOS_PORTADA[0].imagen)
  })

  it('una foto nueva sin describir no hereda la descripción de la anterior', () => {
    const [cacao] = fotosDePortada({ portada_foto_cacao: 'https://res.cloudinary.com/x/a.jpg' })
    expect(cacao.descripcion).toBe('')
  })

  it('el rótulo del panel es el mismo que se ve en la portada', () => {
    for (const { clave, rotulo } of FOTOS_PORTADA) {
      expect(es.portada.collage[clave].titulo).toBe(rotulo)
      expect(en.portada.collage[clave].titulo).toBeTruthy()
    }
  })
})
