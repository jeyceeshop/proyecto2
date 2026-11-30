# ¿Puede una inteligencia artificial crear software que ni siquiera sus creadores puedan proteger?

Proyecto académico del ITSE, grupo CRA 14. El sitio usa Flask, SQLite y JavaScript.

## Desarrollo local

Desde la raíz del repositorio, con Python 3.12:

```sh
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/flask --app app migrate
.venv/bin/flask --app app run --host 0.0.0.0 --port 8000
```

Abre http://localhost:8000. Ejecuta `flask --app app migrate` también al actualizar una instalación existente. La migración crea o actualiza el esquema en `instance/portfolio.sqlite3` y puede ejecutarse de nuevo. Si ya hay datos, conserva una copia antes de aplicar futuras migraciones.

## Configuración del portal

Ejecuta los siguientes comandos desde la raíz, sustituyendo los marcadores por los datos confirmados. El comando de creación solicita la contraseña de forma interactiva. Crea una cuenta individual para cada integrante. La cuenta de coordinación es opcional y permite consultar los envíos.

```sh
.venv/bin/flask --app app user-add "<usuario-estudiante>" --public-name "<nombre autorizado>"
.venv/bin/flask --app app user-add "<usuario-coordinacion>" --role coordinator
.venv/bin/flask --app app unit-add "<materia>" "<unidad>"
```

Cada integrante inicia sesión con su propia cuenta, selecciona materia y unidad, escribe una descripción y lo que aprendió, y adjunta sus archivos. Puede consultar sus envíos en «Mis evidencias». Al pulsar «Publicar», los adjuntos y los datos del trabajo aparecen de inmediato en el portafolio. Los autores pueden publicar desde «Mis evidencias» los envíos antiguos que quedaron pendientes. Para atribuir trabajos a una cuenta existente, usa `flask --app app user-public-name "<usuario>" "<nombre autorizado>"`. El nombre de inicio de sesión es privado. La base incluye tanto los metadatos como el contenido de los archivos.

Para publicar el portal se requiere un alojamiento con servidor WSGI, HTTPS y almacenamiento persistente. Configura `ITSE_DATA_DIR` para apuntar al volumen privado de SQLite, `ITSE_SECRET_KEY` como secreto persistente y `ITSE_HTTPS=1` tras activar HTTPS. El proxy debe admitir solicitudes de hasta 101 MB para acomodar los adjuntos y los metadatos del formulario. El servidor del comando de desarrollo está destinado a la revisión local.

## Contenido pendiente

Confirmar el nombre de pila de Tejeina y completar los perfiles de los cuatro integrantes. Registrar las materias y unidades, cargar las evidencias autorizadas y completar los resultados propios y las fichas de los anexos. La portada y el informe usan capturas de Visual Studio Code con atribución y licencia junto a cada imagen. El informe usa las fotografías entregadas como guía de contenido y estructura.

## Portal en Vercel con Supabase

El portal de producción usa Supabase para las cuentas, la base de datos y los archivos. Las cargas van desde el navegador al bucket privado. El trabajo aparece en la galería cuando sus archivos y metadatos quedan publicados. El límite inicial es de 10 archivos por trabajo, 50 MB por archivo y 100 MB en total.

1. En el proyecto [Supabase](https://supabase.com/dashboard/project/yyfnfmaprnywrgcikely), abre **SQL Editor → New query**, pega y ejecuta [`supabase/001_portfolio.sql`](supabase/001_portfolio.sql). Crea el catálogo, los perfiles, la galería y el bucket `itse-portfolio` con sus permisos.
2. En **Authentication → Users**, usa **Add user → Create new user** para registrar un correo y una contraseña inicial por integrante. Desactiva el registro abierto en **Authentication → Sign In / Providers** si solo admitirás las cuentas del equipo. En esta web se accede con correo y contraseña.
3. Asocia cada cuenta a su perfil autorizado y registra las unidades confirmadas en el SQL Editor. Sustituye los marcadores por los datos reales. Repite las consultas para cada cuenta y unidad.

   ```sql
   INSERT INTO public.portfolio_profiles (id, display_name)
   SELECT id, '<nombre público autorizado>'
   FROM auth.users WHERE email = '<correo de la cuenta>'
   ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name;

   INSERT INTO public.portfolio_units (subject, unit)
   VALUES ('Redacción de informes', '<nombre oficial de la unidad>')
   ON CONFLICT (subject, unit) DO NOTHING;
   ```

4. En Supabase, abre **Settings → API Keys** y copia la clave **Publishable** que empieza por `sb_publishable_`. En Vercel, abre el proyecto en **Settings → Environment Variables**. Añade `SUPABASE_PUBLISHABLE_KEY` a **Production** y ejecuta **Redeploy**. La URL del proyecto ya está configurada en la aplicación. El framework es Flask, el directorio es la raíz y la rama es `main`.
5. Abre **Portal de estudiantes**, inicia sesión con una cuenta configurada y publica un primer trabajo autorizado. Verifica **Mis evidencias** y comprueba que el trabajo y sus archivos abren desde el portafolio en una sesión sin iniciar sesión.

La clave publicable es visible en el navegador. Se recomienda la clave `sb_publishable_`. Si usas la clave pública heredada `anon` de este mismo proyecto, puedes guardarla en `SUPABASE_ANON_KEY`. Las claves privadas quedan fuera de la página. Las políticas de Supabase comprueban la identidad y limitan la publicación al propietario de cada archivo. Sin esta variable, Vercel sirve las páginas públicas. Las instalaciones existentes en SQLite conservan sus datos locales y requieren una migración independiente si se desea trasladarlos a Supabase.
