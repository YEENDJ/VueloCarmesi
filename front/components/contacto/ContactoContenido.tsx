"use client";
import { useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useForm } from "react-hook-form";
import { Check, Copy } from "lucide-react";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  contactoSchema,
  MAX_MENSAJE_CONTACTO,
  type ContactoFormValues,
} from "@/lib/schemas/contacto";
import Input from "@/components/ui/Input";
import Button from "@/components/ui/Button";
import Captcha, { useCaptcha } from "@/components/ui/Captcha";
import AvisoDatos from "@/components/ui/AvisoDatos";
import IconoWhatsapp from "@/components/ui/IconoWhatsapp";
import {
  IconoInstagram,
  IconoFacebook,
  IconoTiktok,
  IconoGoogle,
} from "@/components/ui/IconosRedes";
import { CONTACTO, REDES, whatsappCon } from "@/lib/contacto";
import AvisoGrupos from "@/components/grupos/AvisoGrupos";
import { Link } from "@/lib/i18n/navigation";
import { radicado, ZONA_RADICADO } from "@/lib/radicado";
import { useDespertarBackend } from "@/lib/despertar-backend";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001";

// El logotipo de cada red junto al nombre: es lo que hace que se reconozcan de
// un vistazo, sin leer. Pintan con currentColor, así que siguen al crimson de la
// píldora y se vuelven crema solos cuando el hover la rellena.
const RED_LINKS = [
  {
    label: "Instagram",
    href: REDES.instagram,
    icono: <IconoInstagram size={26} />,
  },
  {
    label: "Facebook",
    href: REDES.facebook,
    icono: <IconoFacebook size={26} />,
  },
  { label: "TikTok", href: REDES.tiktok, icono: <IconoTiktok size={26} /> },
  { label: "Google", href: REDES.google, icono: <IconoGoogle size={26} /> },
];

/**
 * El cuerpo de /contacto. Vive aquí y no en la página porque necesita estado
 * —el formulario— y por tanto "use client", y un componente cliente no puede
 * exportar `generateMetadata`: mientras esto fue la página, /contacto y
 * /en/contact se quedaron sin canónica ni hreflang. La página es ahora un
 * servidor delgado que declara los metadatos y monta esto, igual que
 * /tienda hace con TiendaGrid.
 */
export default function ContactoContenido() {
  useDespertarBackend();
  const t = useTranslations("contacto");
  const tw = useTranslations("whatsapp");

  const [estado, setEstado] = useState<
    "idle" | "loading" | "ok" | "error" | "captcha"
  >("idle");
  const captcha = useCaptcha("contacto");
  // Lo que responde el backend al guardar: con eso se arma el radicado, que la
  // Ley 2439 de 2024 pide para darle seguimiento a un reclamo.
  const [recibido, setRecibido] = useState<{ id: string; createdAt: string } | null>(null);

  // En escritorio las redes bajan hasta quedar a la altura del botón de
  // enviar, que está en la otra columna. Se mide porque ese botón se mueve:
  // los errores de campo y el aviso de fallo lo empujan hacia abajo. En móvil
  // las columnas se apilan y no hay nada que alinear.
  const gridRef = useRef<HTMLDivElement>(null);
  const redesRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const grid = gridRef.current;
    const redes = redesRef.current;
    if (!grid || !redes) return;
    const escritorio = window.matchMedia("(min-width: 900px)");
    const alinear = () => {
      redes.style.marginTop = "";
      const boton = grid.querySelector<HTMLElement>(
        '.contacto-formulario button[type="submit"]',
      );
      if (!boton || !escritorio.matches) return;
      const b = boton.getBoundingClientRect();
      const r = redes.getBoundingClientRect();
      const bajar = b.top + b.height / 2 - (r.top + r.height / 2);
      if (bajar > 0) {
        const base = parseFloat(getComputedStyle(redes).marginTop) || 0;
        redes.style.marginTop = `${base + bajar}px`;
      }
    };
    alinear();
    const observador = new ResizeObserver(alinear);
    observador.observe(grid);
    escritorio.addEventListener("change", alinear);
    return () => {
      observador.disconnect();
      escritorio.removeEventListener("change", alinear);
    };
  }, []);
  const format = useFormatter();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ContactoFormValues>({ resolver: zodResolver(contactoSchema) });

  // El acuse saluda por el primer nombre: «¡Gracias, Laura!» confirma de un
  // vistazo que el mensaje que llegó es el suyo.
  const [nombre, setNombre] = useState("");
  const [copiado, setCopiado] = useState(false);
  const numero = recibido ? radicado(recibido.id, recibido.createdAt) : "";

  // Al enviar, el formulario desaparece y con él el botón que tenía el foco.
  // El foco pasa al acuse, que además lo trae a la vista: en móvil el
  // formulario es largo y el acuse, más corto, quedaba por encima de la pantalla.
  const enviadoRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (estado === "ok") enviadoRef.current?.focus();
  }, [estado]);

  useEffect(() => {
    if (!copiado) return;
    const id = setTimeout(() => setCopiado(false), 2000);
    return () => clearTimeout(id);
  }, [copiado]);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(numero);
      setCopiado(true);
    } catch {
      // Sin permiso de portapapeles el número sigue a la vista para copiarlo a mano.
    }
  };

  const otroMensaje = () => {
    reset();
    setRecibido(null);
    setNombre("");
    setEstado("idle");
  };

  // Los errores del esquema son claves de `contacto`; se traducen aquí.
  const msg = (campo: keyof ContactoFormValues) => {
    const clave = errors[campo]?.message;
    return clave ? t(clave, { max: MAX_MENSAJE_CONTACTO }) : undefined;
  };

  const onSubmit = async (data: ContactoFormValues) => {
    setEstado("loading");
    try {
      const res = await fetch(`${API}/contacto`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(await captcha.cabecera()),
        },
        // El teléfono vacío no se manda: el DTO lo valida solo si viene.
        body: JSON.stringify({ ...data, telefono: data.telefono || undefined }),
      });
      // 403: el captcha no se pudo comprobar.
      if (res.status === 403) {
        setEstado("captcha");
        return;
      }
      if (!res.ok) throw new Error();
      // Si el cuerpo no llega completo el mensaje igual quedó guardado: se
      // agradece sin radicado en vez de mostrar un error que no es cierto.
      const cuerpo = await res.json().catch(() => null);
      if (cuerpo?.id && cuerpo?.createdAt) setRecibido(cuerpo);
      setNombre(data.nombre.trim().split(/\s+/)[0]);
      setEstado("ok");
    } catch {
      setEstado("error");
    }
  };

  return (
    <section className="page-shell contacto-shell">
      {/* La página no tenía <h1>: arrancaba en <h2> y dejaba el documento sin
          encabezado de primer nivel. Va oculto porque el diseño no lleva
          titular —el rótulo de la página ya lo da la barra de navegación— pero
          un lector de pantalla necesita saber dónde ha caído, y un buscador
          usa el <h1> para entender de qué va la página. Mismo recurso que
          /tienda y /experiencias.

          No dice solo «Contacto», que es lo que ya dice el menú: nombra
          también el municipio y el «cómo llegar», que son las dos consultas
          con las que se busca esta página. Un encabezado oculto se lee igual
          que uno visible, así que no hay motivo para desaprovecharlo. */}
      <h1 className="solo-lectores">{t("h1")}</h1>

      <div className="contacto-grid" ref={gridRef}>
        <div className="contacto-formulario">
          <h2 className="contacto-subtitulo">{t("escribenos")}</h2>
          {estado === "ok" ? (
            <div
              className="contacto-enviado"
              role="status"
              tabIndex={-1}
              ref={enviadoRef}
            >
              <span className="contacto-enviado-icono" aria-hidden="true">
                <Check size={28} strokeWidth={2.4} color="var(--color-cream)" />
              </span>
              <h3 className="contacto-enviado-titulo">
                {t("graciasTitulo", { nombre })}
              </h3>
              <p className="contacto-enviado-texto">{t("gracias")}</p>

              {recibido && (
                <div className="contacto-radicado">
                  <span className="contacto-radicado-etiqueta">
                    {t("radicadoEtiqueta")}
                  </span>
                  <div className="contacto-radicado-fila">
                    <strong className="contacto-radicado-numero">{numero}</strong>
                    <button
                      type="button"
                      className="contacto-radicado-copiar"
                      onClick={copiar}
                    >
                      {copiado ? (
                        <Check size={18} strokeWidth={2.4} aria-hidden="true" />
                      ) : (
                        <Copy size={18} aria-hidden="true" />
                      )}
                      <span aria-live="polite">
                        {copiado ? t("copiado") : t("copiar")}
                      </span>
                    </button>
                  </div>
                  <p className="contacto-radicado-texto">
                    {t("radicadoTexto", {
                      fecha: format.dateTime(new Date(recibido.createdAt), {
                        dateStyle: "long",
                        timeStyle: "short",
                        timeZone: ZONA_RADICADO,
                      }),
                    })}
                  </p>
                </div>
              )}

              <div className="contacto-enviado-acciones">
                <a
                  href={whatsappCon(tw("contacto"))}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="contacto-enviado-whatsapp"
                >
                  <IconoWhatsapp />
                  {t("graciasWhatsapp")}
                </a>
                <button
                  type="button"
                  className="contacto-enviado-otro"
                  onClick={otroMensaje}
                >
                  {t("otroMensaje")}
                </button>
              </div>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit(onSubmit)}
              noValidate
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "1.5rem",
              }}
            >
              <Input
                label={t("nombre")}
                required
                autoComplete="name"
                maxLength={100}
                error={msg("nombre")}
                {...register("nombre")}
              />
              <Input
                label={t("email")}
                type="email"
                required
                autoComplete="email"
                maxLength={255}
                error={msg("email")}
                {...register("email")}
              />
              <Input
                label={t("telefono")}
                nota={t("opcional")}
                ayuda={t("telefonoAyuda")}
                type="tel"
                autoComplete="tel"
                placeholder="+57 300 000 0000"
                error={msg("telefono")}
                {...register("telefono")}
              />
              <Input
                label={t("mensaje")}
                required
                multiline
                maxLength={MAX_MENSAJE_CONTACTO}
                error={msg("mensaje")}
                {...register("mensaje")}
              />
              {/* Honeypot: fuera de pantalla, sin tabulación y sin
                  autocompletado. Los bots lo llenan y el backend los descarta. */}
              <div className="campo-trampa" aria-hidden="true">
                <label htmlFor="website">Website</label>
                <input
                  id="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  {...register("website")}
                />
              </div>
              <Captcha {...captcha.props} />
              {(estado === "error" || estado === "captcha") && (
                <p
                  role="alert"
                  style={{
                    color: "var(--color-crimson)",
                    fontSize: 14,
                    margin: 0,
                  }}
                >
                  {estado === "captcha"
                    ? t("errorCaptcha")
                    : t("error", { email: CONTACTO.email })}
                </p>
              )}
              <Button type="submit" disabled={estado === "loading"}>
                {estado === "loading" ? t("enviando") : t("enviar")}
              </Button>
              <AvisoDatos />
            </form>
          )}
        </div>

        <aside
          className="contacto-canales"
          aria-label={t("otrasFormasAria")}
        >
          <h2 className="contacto-subtitulo">{t("otrasFormas")}</h2>

          <a
            href={whatsappCon(tw("contacto"))}
            target="_blank"
            rel="noopener noreferrer"
            className="contacto-canal contacto-canal-destacado"
          >
            <span className="contacto-canal-icono" aria-hidden="true">
              <IconoWhatsapp />
            </span>
            <span className="contacto-canal-texto">
              <span className="contacto-canal-titulo">WhatsApp</span>
              <span className="contacto-canal-dato">{CONTACTO.telefono}</span>
              <span className="contacto-canal-nota">{t("whatsappNota")}</span>
            </span>
          </a>

          <a href={`tel:${CONTACTO.telefonoE164}`} className="contacto-canal">
            <span className="contacto-canal-icono" aria-hidden="true">
              📞
            </span>
            <span className="contacto-canal-texto">
              <span className="contacto-canal-titulo">{t("llamanos")}</span>
              <span className="contacto-canal-dato">{CONTACTO.telefono}</span>
            </span>
          </a>

          <a href={`mailto:${CONTACTO.email}`} className="contacto-canal">
            <span className="contacto-canal-icono" aria-hidden="true">
              ✉️
            </span>
            <span className="contacto-canal-texto">
              <span className="contacto-canal-titulo">{t("correo")}</span>
              <span className="contacto-canal-dato">{CONTACTO.email}</span>
            </span>
          </a>

          {/* Al ancla del mapa y no a la raíz de /sobre-nosotros: la tarjeta
              promete la ubicación, y la página abre con la historia de la finca. */}
          <Link
            href={{ pathname: "/sobre-nosotros", hash: "dondeestamos" }}
            className="contacto-canal"
          >
            <span className="contacto-canal-icono" aria-hidden="true">
              📍
            </span>
            <span className="contacto-canal-texto">
              <span className="contacto-canal-titulo">{t("dondeEstamos")}</span>
              <span className="contacto-canal-dato">{CONTACTO.direccion}</span>
              <span className="contacto-canal-nota">{CONTACTO.municipio}</span>
              <span className="contacto-canal-nota contacto-canal-enlace">{t("verMapa")}</span>
            </span>
          </Link>

          <div className="contacto-redes-lista" ref={redesRef}>
            {RED_LINKS.map(({ label, href, icono }) => (
              <a
                key={label}
                href={href}
                target="_blank"
                rel="noopener noreferrer"
                className="contacto-red"
                aria-label={label}
                title={label}
              >
                {icono}
              </a>
            ))}
          </div>
        </aside>
      </div>

      {/* Al pie: la página abre con el formulario, que es a lo que viene casi
          todo el que entra. El coordinador de un grupo —cuyo formulario es el
          de /grupos, porque este no pide los datos para cotizar— encuentra el
          desvío al terminar de recorrer los canales. */}
      <AvisoGrupos variante="contacto" />
    </section>
  );
}
