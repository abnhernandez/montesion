# Cielos Abiertos

En `app/velada/page.tsx`, `veladaFinalizada` selecciona la galería al inicio de la página. Si se cambia a `false`, vuelve a mostrarse la invitación original con sus metadatos. El registro y el reporte de asistencias conservan sus rutas.

## Cómo agregar material

- En `/velada`, **Agregar recuerdo** y la tarjeta **Subir recuerdo** abren el mismo formulario. Elige **Enlace**, **Foto** o **Video**, confirma que tienes permiso y pulsa **Publicar recuerdo**. El título es opcional. Las nuevas publicaciones aparecen sin iniciar sesión ni esperar aprobación.
- El formulario reconoce enlaces de YouTube, Google Fotos, Google Drive y archivos multimedia por HTTPS. Los enlaces de terceros conservan sus permisos originales. Para un archivo de video de Drive, marca **Es un video**.
- Las cargas directas admiten JPG, PNG, WebP, MP4, WebM y MOV de hasta 50 MB por archivo. La reproducción depende de los códecs del navegador. Para archivos más grandes se puede compartir un enlace. El servidor limita los intentos a uno cada 15 segundos por dirección IP e instancia.
- Para publicar archivos propios, abre Storage en Supabase, entra al bucket público `media` y súbelos directamente a la carpeta `velada/`. Los nombres de archivo se usan como títulos. Las fotos JPG, PNG, WebP, GIF y AVIF se abren en el visor. Para video, se recomienda MP4 compatible con el navegador. La galería también reconoce WebM, M4V y MOV. El navegador intenta mostrar el primer fotograma y reproduce el archivo completo bajo demanda. La caché de la galería se actualiza al recibir visitas.
- Para añadir otro enlace oficial al código, agrega una entrada a `oficiales` en `medios.ts` siguiendo los ejemplos incluidos. Se pueden definir un título y una portada de respaldo. Los videos de YouTube, los Shorts y los archivos de Drive se incrustan en la página. Los álbumes de Google Fotos y las carpetas de Drive abren el enlace original. Si no hay una miniatura pública, se muestra una ilustración de la velada.

## Almacenamiento en Supabase

- El navegador sube el archivo directamente al bucket privado `velada-cargas` mediante una URL firmada para una sola ruta aleatoria. El servidor comprueba el tamaño, el tipo MIME y los bytes iniciales antes de mover el archivo a `media/velada/`. Si se interrumpe el proceso después de la subida, el archivo puede quedar en el bucket privado sin aparecer en la galería.
- En otro proyecto, crea `velada-cargas` como privado con un límite de 52 428 800 bytes y los tipos de `cargas.formatos` en `medios.ts`. El bucket público `media` debe aceptar esos tipos y tamaños. La clave de servicio se usa únicamente en el servidor.
- El bucket privado `velada-recuerdos` admite `application/json` de hasta 8192 bytes. Los enlaces nuevos se guardan directamente en `publicados/`. Los envíos antiguos que siguen en `pendientes/` se pueden publicar o archivar desde **En revisión** al final de `/velada` con la sesión administrativa verificada.

## Material gráfico

La herramienta integrada ImageGen generó la ilustración de portada, guardada en WebP. Las tipografías locales Anton y DM Sans se incluyen con sus licencias SIL OFL.

### `public/velada/cielos-abiertos.webp`

Use case: stylized-concept. A single full-bleed ultrawide 2.4:1 CINEMATIC LANDSCAPE background artwork for a contemporary youth worship night called Cielos Abiertos. NO lettering. Premium atmospheric music festival poster art, like an evocative double-exposure on rich, grainy analog film. A small crowd in dark silhouette from behind, arms raised in worship towards an enormous opening in the heavens. One striking young adult in a dark loose t-shirt, short tousled dark hair, seen from behind, both arms raised wide in a V with open natural palms, dominates the RIGHT third at x=73%, head halfway up the frame, hands at y=20%, rim lit in vivid copper. A few smaller silhouettes and raised hands at varied depths along bottom edge. Dark foreground. Epic clouds filling the sky, atmospheric layers, luminous shafts of gorgeous intense golden peach light and tangerine bursting from the opening behind the main figure, glowing cloud edges in soft apricot, fading into very dark desaturated midnight blue at the top and left. A few glints of floating gold dust. Rich dramatic chiaroscuro, emotion and beauty. Keep the LEFT 43% dark quiet low-contrast navy shadowed clouds with no focal subjects there, for future title area. Keep the bright dramatic scene visible on right. Stylish cinematic realism with painterly dreamlike atmosphere and tactile film texture. No text, no logos, no typography, no stage equipment, no UI or borders, no visible faces, no buildings, no wings.
