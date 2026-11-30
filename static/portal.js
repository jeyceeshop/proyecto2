import { maxSupabaseFile, supabaseApi, supabaseEnabled } from './supabase-portfolio.js';

export const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const draft = { files: [], title: '', description: '', learning: '', subject: '', unit: '', owner: null };
const limits = { count: 10, bytes: 100_000_000 };

export async function api(path, options = {}) {
  if (supabaseEnabled) return supabaseApi(path, options);
  const response = await fetch('/api/' + path, options);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

export function groupBy(items, key) {
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item[key])) groups.set(item[key], []);
    groups.get(item[key]).push(item);
  }
  return groups;
}

export const fileUrl = file => file.path ? file.url : `/files/${file.id}`;

export function filesMarkup(files) {
  return `<ul>${files.map(file => {
    const url = fileUrl(file);
    return url
      ? `<li><a class="file-link" href="${escape(url)}" target="_blank" rel="noopener noreferrer">${escape(file.filename)}</a></li>`
      : `<li>${escape(file.filename)}</li>`;
  }).join('')}</ul>`;
}

export function renderPortal(panel, t) {
  let csrf;
  let disposed = false;
  panel.innerHTML = `<p role="status">${t('Cargando portal…', 'Loading portal…')}</p>`;
  const post = (path, body) => api(path, {
    method: 'POST',
    headers: {'X-CSRF-Token': csrf, ...(body instanceof FormData ? {} : {'Content-Type': 'application/json'})},
    body: body instanceof FormData ? body : JSON.stringify(body),
  });
  const failure = error => ({
    401: t('Usuario o contraseña incorrectos.', 'Incorrect username or password.'),
    403: t('Sesión vencida o cuenta sin acceso al portafolio.', 'Session expired or account lacks portfolio access.'),
    413: supabaseEnabled
      ? t('El límite es de 50 MB por archivo y 100 MB en total.', 'The limit is 50 MB per file and 100 MB total.')
      : t('Los archivos superan 100 MB en total.', 'Files exceed 100 MB in total.'),
    400: t('Revisa la unidad, el título, la descripción, el aprendizaje y los archivos.', 'Check the unit, title, description, learning and files.'),
  })[error.message] || t('No se pudo completar la operación.', 'The operation could not be completed.');

  function loginForm() {
    panel.innerHTML = `<form class="card form">
      <h2>${t('Iniciar sesión', 'Sign in')}</h2>
      <label>${supabaseEnabled ? t('Correo electrónico', 'Email address') : t('Usuario', 'Username')}
        <input name="username" type="${supabaseEnabled ? 'email' : 'text'}" required autocomplete="username" maxlength="200"></label>
      <label>${t('Contraseña', 'Password')}<input name="password" type="password" required autocomplete="current-password" maxlength="512"></label>
      <button class="btn primary">${t('Entrar', 'Sign in')}</button>
      <p class="status" role="status"></p>
    </form>`;
    const form = panel.querySelector('form');
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        const session = await post('login', Object.fromEntries(new FormData(form)));
        if (!disposed) loadSession(session);
      } catch (error) {
        form.querySelector('.status').textContent = failure(error);
      } finally {
        button.disabled = false;
      }
    };
  }

  async function loadSession(session) {
    if (disposed) return;
    csrf = session.csrf;
    const user = session.user;
    if (!user) return loginForm();
    if (draft.owner !== user.id) Object.assign(draft, {owner: user.id, files: [], title: '', description: '', learning: '', subject: '', unit: ''});
    const coordinator = user.role === 'coordinator';
    panel.innerHTML = `<div class="section-head"><h2>${coordinator ? t('Coordinación', 'Coordination') : t('Mis evidencias', 'My submissions')}</h2>
      <button class="btn" id="logout" type="button">${t('Cerrar sesión', 'Sign out')}</button></div>
      <p id="session-status" class="status" role="status"></p>
      <div id="submission-form"></div><div id="submissions" class="stack"></div>`;
    const status = panel.querySelector('#session-status');
    const records = panel.querySelector('#submissions');
    const logout = panel.querySelector('#logout');
    logout.onclick = async () => {
      try {
        const next = await post('logout');
        Object.assign(draft, {owner: null, files: [], title: '', description: '', learning: '', subject: '', unit: ''});
        if (!disposed) loadSession(next);
      } catch (error) { status.textContent = failure(error); }
    };
    const refresh = async () => {
      const items = await api('submissions');
      if (disposed || !records.isConnected) return;
      records.innerHTML = items.length ? items.map(item => `
        <article class="card"><h3>${escape(item.title)}</h3>
          <p>${escape(item.subject)} · ${escape(item.unit)}${coordinator ? ' · ' + escape(item.username) : ''}</p>
          <p>${item.status === 'pending' ? t('Sin publicar', 'Unpublished') : t('Publicada', 'Published')}</p>
          ${item.description ? `<p><strong>${t('Descripción', 'Description')}</strong> · ${escape(item.description)}</p>` : ''}
          ${item.learning ? `<p><strong>${t('Qué aprendí', 'What I learned')}</strong> · ${escape(item.learning)}</p>` : ''}
          ${filesMarkup(item.files)}
          ${!coordinator && item.status === 'pending' ? `<button type="button" class="btn primary" data-publish="${item.id}">${t('Publicar evidencia', 'Publish evidence')}</button>` : ''}
        </article>`).join('') : `<p class="muted">${t('Todavía no hay envíos.', 'There are no submissions yet.')}</p>`;
      records.querySelectorAll('[data-publish]').forEach(button => {
        button.onclick = async () => {
          if (!window.confirm(t('¿Publicar esta evidencia y sus archivos en el portafolio?', 'Publish this submission and its files in the portfolio?'))) return;
          button.disabled = true;
          try {
            await post(`submissions/${button.dataset.publish}/publish`);
            status.textContent = t('Evidencia publicada.', 'Submission published.');
            await refresh();
          } catch (error) {
            status.textContent = failure(error);
            button.disabled = false;
          }
        };
      });
    };
    const tasks = [refresh()];
    if (!coordinator) tasks.push(api('catalog').then(catalog => {
      if (!disposed && records.isConnected) uploadForm(panel.querySelector('#submission-form'), catalog, post, refresh);
    }));
    try { await Promise.all(tasks); } catch (error) { status.textContent = failure(error); }
  }

  function uploadForm(container, catalog, postSubmission, refresh) {
    if (!catalog.length) {
      container.innerHTML = `<div class="card"><p>${t('Las materias y unidades están pendientes de configuración.', 'Subjects and units still need to be configured.')}</p></div>`;
      return;
    }
    const subjects = groupBy(catalog, 'subject');
    const empty = t('Selecciona una opción', 'Select an option');
    container.innerHTML = `<form class="card form">
      <h3>${t('Nueva evidencia', 'New submission')}</h3>
      <label>${t('Título', 'Title')}<input name="title" maxlength="160" required></label>
      <label>${t('Descripción', 'Description')}<textarea name="description" maxlength="2000" required></textarea></label>
      <label>${t('Qué aprendí', 'What I learned')}<textarea name="learning" maxlength="2000" required></textarea></label>
      <label>${t('Materia', 'Subject')}<select name="subject" required><option value="">${empty}</option>
        ${[...subjects.keys()].map(subject => `<option>${escape(subject)}</option>`).join('')}</select></label>
      <label>${t('Unidad', 'Unit')}<select name="unit_id" required></select></label>
      <label>${supabaseEnabled
        ? t('Archivos (hasta 10, 50 MB por archivo y 100 MB en total)', 'Files (up to 10, 50 MB per file and 100 MB total)')
        : t('Archivos (hasta 10 y 100 MB en total)', 'Files (up to 10 and 100 MB total)')}
        <input type="file" multiple aria-describedby="file-status"></label>
      <ul id="file-list"></ul>
      <p class="muted">${t('Al publicar, los archivos y los datos del trabajo se harán públicos en el portafolio.',
        'Publishing makes the submission details and its files public in the portfolio.')}</p>
      <button class="btn primary">${t('Publicar', 'Publish')}</button>
      <p id="file-status" class="status" role="status"></p>
    </form>`;
    const form = container.querySelector('form');
    const {title, description, learning, subject, unit_id: unit} = form.elements;
    const picker = form.querySelector('[type=file]');
    const list = form.querySelector('ul');
    const status = form.querySelector('.status');
    const button = form.querySelector('button:not([type])');
    const populateUnits = () => {
      unit.innerHTML = `<option value="">${empty}</option>` +
        (subjects.get(subject.value) || []).map(row => `<option value="${row.id}">${escape(row.unit)}</option>`).join('');
      unit.disabled = !subject.value;
      unit.value = draft.unit;
    };
    [title, description, learning].forEach(field => {
      field.value = draft[field.name];
      field.oninput = () => { draft[field.name] = field.value; };
    });
    subject.value = draft.subject;
    populateUnits();
    subject.onchange = () => {
      draft.subject = subject.value;
      draft.unit = '';
      populateUnits();
    };
    unit.onchange = () => { draft.unit = unit.value; };
    const fileList = () => {
      list.innerHTML = draft.files.map((file, i) => `<li>${escape(file.name)}
        <button type="button" class="btn" data-remove="${i}">${t('Quitar', 'Remove')}<span class="sr-only"> ${escape(file.name)}</span></button></li>`).join('');
      list.querySelectorAll('button').forEach(remove => {
        remove.onclick = () => {
          draft.files.splice(Number(remove.dataset.remove), 1);
          fileList();
          picker.focus();
        };
      });
    };
    fileList();
    picker.onchange = () => {
      const next = draft.files.concat([...picker.files]);
      picker.value = '';
      if (supabaseEnabled && next.some(file => file.size > maxSupabaseFile)) {
        status.textContent = failure(new Error('413'));
        return;
      }
      if (next.length > limits.count || next.reduce((sum, file) => sum + file.size, 0) > limits.bytes) {
        status.textContent = t('Máximo 10 archivos y 100 MB en total.', 'Maximum 10 files and 100 MB total.');
        return;
      }
      draft.files = next;
      status.textContent = '';
      fileList();
    };
    form.onsubmit = async event => {
      event.preventDefault();
      if (!draft.files.length) {
        status.textContent = t('Adjunta al menos un archivo.', 'Attach at least one file.');
        return;
      }
      const body = new FormData();
      [title, description, learning].forEach(field => body.set(field.name, field.value));
      body.set('unit_id', unit.value);
      draft.files.forEach(file => body.append('files', file));
      button.disabled = true;
      status.textContent = t('Publicando archivos…', 'Publishing files…');
      try {
        await postSubmission('submissions', body);
        Object.assign(draft, {files: [], title: '', description: '', learning: '', subject: '', unit: ''});
        if (disposed) return;
        form.reset();
        populateUnits();
        fileList();
        status.textContent = t('Evidencia publicada en el portafolio.', 'Submission published in the portfolio.');
        await refresh();
      } catch (error) {
        status.textContent = failure(error);
      } finally {
        button.disabled = false;
      }
    };
  }

  api('session').then(loadSession).catch(error => {
    if (!disposed) panel.textContent = error.message === '503' && !supabaseEnabled
      ? t('El portal requiere un servidor con almacenamiento persistente. En esta publicación puedes consultar el informe y los perfiles.',
        'The portal requires a server with persistent storage. The report and team profiles are available on this deployment.')
      : t('No se pudo abrir el portal.', 'Could not open the portal.');
  });
  return () => { disposed = true; };
}
