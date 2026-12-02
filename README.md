# ¿Puede una inteligencia artificial crear software que ni siquiera sus creadores puedan proteger?

Proyecto académico del ITSE, grupo CRA 14. Flask sirve las páginas y el portal se conecta con Supabase Auth, Postgres y Storage.

## Desarrollo local

Desde la raíz del repositorio, con Python 3.12:

```sh
python -m venv .venv
.venv/bin/python -m pip install -r requirements.txt
.venv/bin/flask --app app run --host 0.0.0.0 --port 3000
```

Abre http://localhost:3000. Para probar el portal, configura localmente la misma variable de entorno descrita para Vercel. Las cuentas y envíos de SQLite históricos se conservan en disco y requieren una importación independiente para usarse con Supabase.

## Portal en Vercel con Supabase

1. En el proyecto [Supabase](https://supabase.com/dashboard/project/yyfnfmaprnywrgcikely), abre **SQL Editor → New query**. Si el portal ya publica directamente, ejecuta solo [`004_delete_own_evidence.sql`](supabase/004_delete_own_evidence.sql). En un proyecto nuevo, aplica las migraciones [001](supabase/001_portfolio.sql), [002](supabase/002_moderation.sql), [003](supabase/003_direct_publication.sql) y [004](supabase/004_delete_own_evidence.sql) en orden.
2. En **Authentication → Users**, crea una cuenta por integrante y, si el equipo gestionará publicaciones desde un panel, otra para coordinación con **Add user → Create new user**. Asigna un correo y una contraseña inicial. Desactiva el registro abierto en **Authentication → Sign In / Providers** para admitir solo las cuentas administradas.
3. Vincula cada cuenta a su perfil. Para estudiantes ya vinculados, conserva el perfil existente. Para una cuenta nueva de coordinación, cambia los marcadores por sus datos y ejecuta la consulta:

   ```sql
   INSERT INTO public.portfolio_profiles (id, display_name, role)
   SELECT id, '<nombre autorizado>', 'coordinator'
   FROM auth.users WHERE email = '<correo de coordinación>'
   ON CONFLICT (id) DO UPDATE SET display_name = EXCLUDED.display_name, role = EXCLUDED.role
   RETURNING display_name, role;
   ```

   Para vincular cuentas nuevas de estudiantes usa la misma consulta con el rol `student`.
4. En **Vercel → Settings → Environment Variables**, conserva `SUPABASE_PUBLISHABLE_KEY` para **Production** con la clave que empieza por `sb_publishable_`. También se admite `SUPABASE_ANON_KEY` para la clave pública heredada del mismo proyecto. Vercel debe desplegar la rama `main`, con Flask y la raíz del repositorio como directorio. Si cambias una variable, vuelve a desplegar.
5. Entra con un estudiante, selecciona una materia y una unidad, adjunta un archivo y pulsa **Publicar**. Abre el portafolio en una sesión anónima y comprueba que el envío ya aparece.

### Revisión y almacenamiento

- Los envíos nuevos aparecen directamente en la galería al pulsar **Publicar**. Los estudiantes pueden publicar sus envíos que quedaron pendientes desde **Mis evidencias**. Cada envío admite de 1 a 10 archivos PDF, JPEG, PNG o WebP, hasta 100 MB en total y 50 MB por archivo con la configuración actual del bucket.
- Los originales están en el bucket privado `itse-portfolio`. El estudiante y coordinación los abren con su sesión. Al publicar, se crean copias independientes en `itse-portfolio-public`, un bucket privado con lectura autorizada solo para copias vigentes. La galería usa enlaces firmados de cinco minutos.
- Los estudiantes pueden eliminar sus evidencias desde **Mis evidencias**. Se quita el envío de la galería y se borran las copias y los originales. Si la limpieza de archivos falla, el portal muestra un aviso.
- Al retirar un trabajo, vuelve a pendiente, desaparece de la galería y el portal elimina las copias. Si Storage falla al eliminarlas, una URL firmada previamente puede seguir funcionando hasta que venza. Los originales se conservan para revisión.
- Los envíos ya existentes en Supabase vuelven a pendiente durante la primera aplicación de la migración, porque la versión anterior publicaba usando el original. Sus datos y adjuntos se conservan. El autor puede publicarlos desde **Mis evidencias** con las nuevas copias.
- Los nombres autorizados se publican con los trabajos. Los correos se usan para el inicio de sesión.

## Contenido pendiente

Completar los perfiles de los cuatro integrantes. La portada y el informe usan capturas de Visual Studio Code con sus créditos.
