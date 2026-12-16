'use client'
import { useCallback, useRef, useState } from 'react'
import Cropper from 'react-easy-crop'
import type { Area, Point } from 'react-easy-crop'
import { uploadImage } from '@/lib/admin/api'

const ASPECTOS: { label: string; value: number | undefined }[] = [
  { label: '16:9', value: 16 / 9 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: 'Libre', value: undefined },
]

async function cropImageToBlob(src: string, px: Area, anchoMax = Infinity): Promise<Blob> {
  const img = new window.Image()
  img.src = src
  await new Promise<void>(r => { img.onload = () => r() })
  const canvas = document.createElement('canvas')
  const escala = Math.min(1, anchoMax / px.width)
  canvas.width = Math.round(px.width * escala)
  canvas.height = Math.round(px.height * escala)
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(img, px.x, px.y, px.width, px.height, 0, 0, canvas.width, canvas.height)
  return new Promise((res, rej) =>
    canvas.toBlob(b => (b ? res(b) : rej(new Error('canvas empty'))), 'image/jpeg', 0.92)
  )
}

interface Props {
  value: string
  onChange: (url: string) => void
  onSave?: (url: string) => Promise<void>
  defaultAspect?: number
  previewAspect?: string
  /** Las proporciones que se ofrecen. Con una sola no se muestra el selector. */
  aspectos?: { label: string; value: number | undefined }[]
  /** Reduce el recorte si sale más ancho que esto. Sin él, va al tamaño de la foto. */
  anchoMax?: number
  /** La foto que el sitio usa cuando no hay una propia: se ve en la vista previa. */
  respaldo?: string
  /** Con respaldo, quitar la foto es volver a la original, y eso se guarda solo. */
  onRestaurar?: () => Promise<void>
}

export default function HeroImageEditor({
  value,
  onChange,
  onSave,
  defaultAspect = 16 / 9,
  previewAspect = '16 / 9',
  aspectos = ASPECTOS,
  anchoMax,
  respaldo,
  onRestaurar,
}: Props) {
  const visible = value || respaldo
  const inputRef = useRef<HTMLInputElement>(null)

  const [srcLocal, setSrcLocal] = useState<string | null>(null)
  const [crop, setCrop] = useState<Point>({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [aspect, setAspect] = useState<number | undefined>(defaultAspect)
  const [croppedAreaPx, setCroppedAreaPx] = useState<Area | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = () => {
      setSrcLocal(reader.result as string)
      setCrop({ x: 0, y: 0 })
      setZoom(1)
      setError('')
    }
    reader.readAsDataURL(file)
    if (inputRef.current) inputRef.current.value = ''
  }

  const onCropComplete = useCallback((_: Area, px: Area) => {
    setCroppedAreaPx(px)
  }, [])

  async function handleGuardar() {
    if (!srcLocal || !croppedAreaPx) return
    setSaving(true)
    setError('')
    try {
      const blob = await cropImageToBlob(srcLocal, croppedAreaPx, anchoMax)
      const file = new File([blob], 'hero.jpg', { type: 'image/jpeg' })
      const { url } = await uploadImage(file)
      onChange(url)
      await onSave?.(url)
      setSrcLocal(null)
    } catch (err) {
      // Mismo criterio que los otros dos uploaders: el motivo real —el peso,
      // el formato, la sesión caída— es lo único accionable.
      setError(err instanceof Error && err.message
        ? err.message
        : 'No se pudo guardar la imagen. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  async function handleQuitar() {
    if (!onRestaurar) return onChange('')
    setSaving(true)
    setError('')
    try {
      await onRestaurar()
    } catch {
      setError('No se pudo volver a la foto original. Inténtalo de nuevo.')
    } finally {
      setSaving(false)
    }
  }

  function handleCancelar() {
    setSrcLocal(null)
    setError('')
  }

  /* ── Modo recorte ── */
  if (srcLocal) {
    return (
      <div>
        <div className="admin-field-label" style={{ marginBottom: 12 }}>
          Ajusta el recorte{' '}
          <span style={{ fontWeight: 400, color: 'var(--admin-text-muted)' }}>
            — arrastra para mover · scroll para hacer zoom
          </span>
        </div>

        <div className="admin-cropper">
          <Cropper
            image={srcLocal}
            crop={crop}
            zoom={zoom}
            {...(aspect !== undefined ? { aspect } : {})}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
          />
        </div>

        {/* Controles */}
        <div style={{ marginTop: 14, display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center' }}>
          {aspectos.length > 1 && <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <span style={{ fontSize: 13, color: 'var(--admin-text-muted)' }}>Proporción:</span>
            {aspectos.map(a => (
              <button
                key={a.label}
                type="button"
                className={aspect === a.value ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
                onClick={() => setAspect(a.value)}
              >
                {a.label}
              </button>
            ))}
          </div>}

          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flex: '1 1 200px', minWidth: 180 }}>
            <span style={{ fontSize: 13, color: 'var(--admin-text-muted)', whiteSpace: 'nowrap' }}>Zoom:</span>
            <input
              type="range" min={1} max={3} step={0.05}
              value={zoom}
              onChange={e => setZoom(Number(e.target.value))}
              style={{ flex: 1 }}
            />
            <span style={{ fontSize: 13, color: 'var(--admin-text-muted)', minWidth: 32 }}>
              {zoom.toFixed(1)}×
            </span>
          </div>
        </div>

        {error && (
          <div style={{ color: 'var(--color-crimson)', fontSize: 13, marginTop: 10 }}>{error}</div>
        )}

        <div style={{ marginTop: 16, display: 'flex', gap: 8 }}>
          <button type="button" className="btn-primary" onClick={handleGuardar} disabled={saving}>
            {saving ? 'Guardando…' : onSave ? 'Guardar imagen' : 'Guardar recorte'}
          </button>
          <button type="button" className="btn-secondary" onClick={handleCancelar} disabled={saving}>
            Cancelar
          </button>
        </div>
      </div>
    )
  }

  /* ── Vista previa ── */
  return (
    <div>
      {/* Preview proporcional a la sección real */}
      <div style={{
        width: '100%',
        aspectRatio: previewAspect,
        maxHeight: 340,
        borderRadius: 10,
        overflow: 'hidden',
        border: '1px solid #e0d0c0',
        background: visible
          ? undefined
          : 'repeating-linear-gradient(135deg, #F0D6A8 0 14px, #E9CB97 14px 28px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: 14,
      }}>
        {visible ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={visible}
            alt="Vista previa"
            decoding="async"
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <span style={{
            color: 'rgba(135,43,19,.4)', fontSize: 13,
            letterSpacing: 1, fontFamily: 'monospace', textTransform: 'uppercase',
          }}>
            Sin imagen
          </span>
        )}
      </div>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileChange}
        style={{ display: 'none' }}
      />

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
        <button
          type="button"
          className="btn-secondary btn-sm"
          onClick={() => inputRef.current?.click()}
        >
          {visible ? 'Cambiar imagen' : 'Subir imagen'}
        </button>
        {value && (
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={handleQuitar}
            disabled={saving}
            style={{ color: 'var(--color-crimson)' }}
          >
            {onRestaurar ? 'Volver a la original' : 'Quitar'}
          </button>
        )}
      </div>

      <div style={{ fontSize: 12, color: 'var(--admin-text-muted)', marginTop: 6 }}>
        JPG, PNG o WebP · máx. 4 MB
      </div>
      {error && (
        <div role="alert" style={{ color: 'var(--color-crimson)', fontSize: 13, marginTop: 8 }}>{error}</div>
      )}
    </div>
  )
}
