-- Slugs ingleses de productos renombrados antes de que existiera el historial.
--
-- La migración 20261005010000 los dio por irrecuperables porque no estaban en
-- ninguna tabla. Sí estaban en Search Console: estas cinco URLs salen en las
-- exportaciones de cobertura y rendimiento del 2026-10-10, y hoy dan 404 bajo
-- /en/shop/. Son las que Google llegó a conocer; si hubo otras, no constan.
--
-- Mismo criterio que las anteriores: JOIN por el slug español vigente, para que
-- una ficha borrada no deje una redirección a la nada, y ON CONFLICT por si la
-- pareja ya estuviera.
--
-- `coffee-cream-liqueur-and-whisky-375-ml` también aparece allí y se queda
-- fuera a propósito: ese producto ya no está en la tienda, y su 404 es correcto.
INSERT INTO "ProductoSlugAnterior" ("id", "productoId", "idioma", "slug")
SELECT gen_random_uuid()::text, p."id", 'en', v.viejo
FROM (VALUES
    ('aricao-100-cacao-125-grams', 'chocolate-aricao-x-125-gramos'),
    ('aricao-100-cacao-x-250-grams', 'chocolate-aricao-x-250-gramos'),
    ('aricao-100-cacao-x-500-grams', 'chocolate-aricao-x-500-gramos'),
    ('rincon-coffee-250-grams', 'coffee-rincon-x-250-gramos'),
    ('rincon-coffee-500-grams', 'coffee-rincon-x-500-gramos')
) AS v(viejo, vigente)
JOIN "Producto" p ON p."slug" = v.vigente
ON CONFLICT ("idioma", "slug") DO NOTHING;

-- La mermelada, en español. La ficha antigua se borró y se volvió a crear con
-- otro slug, y el borrado se llevó su historial en cascada: la URL que salía en
-- Google acababa en `...-x-200-gramos`, que también da 404. El negocio confirmó
-- que es el mismo producto. Van las dos generaciones hacia el slug de hoy.
INSERT INTO "ProductoSlugAnterior" ("id", "productoId", "idioma", "slug")
SELECT gen_random_uuid()::text, p."id", 'es', v.viejo
FROM (VALUES
    ('mermelada-de-mucilago-de-cacao-x-150-y-200-gramos', 'mermelada-de-musilago-de-cacao'),
    ('mermelada-de-mucilago-de-cacao-x-200-gramos', 'mermelada-de-musilago-de-cacao')
) AS v(viejo, vigente)
JOIN "Producto" p ON p."slug" = v.vigente
ON CONFLICT ("idioma", "slug") DO NOTHING;
