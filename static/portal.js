const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
const draft = { files: [], title: '', subject: '', unit: '', owner: null };
const limits = { count: 10, bytes: 100_000_000 };

async function api(path, options = {}) {
  const response = await fetch('/api/' + path, options);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}

function groupBy(items, key) {
  const groups = new Map();
  for (const item of items) {
    if (!groups.has(item[key])) groups.set(item[key], []);
    groups.get(item[key]).push(item);
  }
  return groups;
}

function filesMarkup(files, t, gallery) {
  const images = gallery ? files.filter(file => file.mime.startsWith('image/')) : [];
  const other = files.filter(file => !images.includes(file));
  return (images.length ? `<div class="gallery" data-images="${images.map(file => file.id).join(',')}">
    ${images.map((file, i) => `<img ${i ? 'hidden loading="lazy"' : ''} src="/files/${file.id}" alt="${t('Captura adjunta', 'Attached image')} · ${escape(file.filename)}">`).join('')}
    ${images.length > 1 ? `<div class="gallery-controls">
      <button class="btn" type="button" data-step="-1" aria-label="${t('Captura anterior', 'Previous image')}">←</button>
      <span aria-live="polite">1 / ${images.length}</span>
      <button class="btn" type="button" data-step="1" aria-label="${t('Siguiente captura', 'Next image')}">→</button>
    </div>` : ''}
  </div>` : '') + (other.length ? `<ul>${other.map(file =>
    `<li><a class="file-link" href="/files/${file.id}" target="_blank" rel="noopener">${escape(file.filename)}</a></li>`
  ).join('')}</ul>` : '');
}

export function renderPortfolio(panel, t) {
  panel.innerHTML = `<p class="muted" role="status">${t('Cargando evidencias…', 'Loading submissions…')}</p>`;
  api('portfolio').then(items => {
    if (!items.length) {
      panel.innerHTML = `<div class="card"><h3>${t('Evidencias pendientes', 'Evidence pending')}</h3>
        <p>${t('Las evidencias aparecerán aquí cuando coordinación las apruebe.', 'Submissions will appear here after approval by the coordinator.')}</p></div>`;
      return;
    }
    panel.innerHTML = [...groupBy(items, 'subject')].map(([subject, entries]) => `
      <section class="stack"><h2>${escape(subject)}</h2>
        ${[...groupBy(entries, 'unit')].map(([unit, records]) => `
          <div class="stack"><h3>${escape(unit)}</h3>
            ${records.map(record => `<article class="card"><h3>${escape(record.title)}</h3>
              ${filesMarkup(record.files, t, true)}</article>`).join('')}
          </div>`).join('')}
      </section>`).join('');
    panel.querySelectorAll('.gallery').forEach(gallery => {
      const slides = [...gallery.querySelectorAll('img')];
      let index = 0;
      gallery.querySelectorAll('[data-step]').forEach(button => {
        button.onclick = () => {
          slides[index].hidden = true;
          index = (index + Number(button.dataset.step) + slides.length) % slides.length;
          slides[index].hidden = false;
          gallery.querySelector('[aria-live]').textContent = `${index + 1} / ${slides.length}`;
        };
      });
    });
  }).catch(() => {
    panel.textContent = t('No se pudieron cargar las evidencias.', 'Could not load submissions.');
  });
  return () => {};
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
    403: t('Sesión vencida o acceso restringido. Recarga la página.', 'Session expired or access restricted. Reload the page.'),
    413: t('Los archivos superan 100 MB en total.', 'Files exceed 100 MB in total.'),
    400: t('Revisa la unidad, el título y los archivos.', 'Check the unit, title and files.'),
  })[error.message] || t('No se pudo completar la operación.', 'The operation could not be completed.');

  function loginForm() {
    panel.innerHTML = `<form class="card form">
      <h2>${t('Iniciar sesión', 'Sign in')}</h2>
      <label>${t('Usuario', 'Username')}<input name="username" required autocomplete="username" maxlength="200"></label>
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
    if (draft.owner !== user.id) Object.assign(draft, {owner: user.id, files: [], title: '', subject: '', unit: ''});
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
        Object.assign(draft, {owner: null, files: [], title: '', subject: '', unit: ''});
        if (!disposed) loadSession(next);
      } catch (error) { status.textContent = failure(error); }
    };
    const refresh = async () => {
      const items = await api('submissions');
      if (disposed || !records.isConnected) return;
      records.innerHTML = items.length ? items.map(item => `
        <article class="card"><h3>${escape(item.title)}</h3>
          <p>${escape(item.subject)} · ${escape(item.unit)}${coordinator ? ' · ' + escape(item.username) : ''}</p>
          <p>${item.status === 'pending' ? t('Pendiente de aprobación', 'Pending approval') : t('Aprobada', 'Approved')}</p>
          ${filesMarkup(item.files, t, false)}
          ${coordinator && item.status === 'pending' ? `<button type="button" class="btn primary" data-approve="${item.id}">${t('Aprobar y publicar', 'Approve and publish')}</button>` : ''}
        </article>`).join('') : `<p class="muted">${t('Todavía no hay envíos.', 'There are no submissions yet.')}</p>`;
      records.querySelectorAll('[data-approve]').forEach(button => {
        button.onclick = async () => {
          button.disabled = true;
          try {
            await post(`submissions/${button.dataset.approve}/approve`);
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
      <label>${t('Materia', 'Subject')}<select name="subject" required><option value="">${empty}</option>
        ${[...subjects.keys()].map(subject => `<option>${escape(subject)}</option>`).join('')}</select></label>
      <label>${t('Unidad', 'Unit')}<select name="unit_id" required></select></label>
      <label>${t('Archivos (hasta 10 y 100 MB en total)', 'Files (up to 10 and 100 MB total)')}
        <input type="file" multiple aria-describedby="file-status"></label>
      <ul id="file-list"></ul>
      <button class="btn primary">${t('Enviar a coordinación', 'Submit for approval')}</button>
      <p id="file-status" class="status" role="status"></p>
    </form>`;
    const form = container.querySelector('form');
    const {title, subject, unit_id: unit} = form.elements;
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
    title.value = draft.title;
    subject.value = draft.subject;
    populateUnits();
    title.oninput = () => { draft.title = title.value; };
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
      body.set('title', title.value);
      body.set('unit_id', unit.value);
      draft.files.forEach(file => body.append('files', file));
      button.disabled = true;
      try {
        await postSubmission('submissions', body);
        Object.assign(draft, {files: [], title: '', subject: '', unit: ''});
        if (disposed) return;
        form.reset();
        populateUnits();
        fileList();
        status.textContent = t('Envío guardado. Pendiente de aprobación.', 'Submission saved. Pending approval.');
        await refresh();
      } catch (error) {
        status.textContent = failure(error);
      } finally {
        button.disabled = false;
      }
    };
  }

  api('session').then(loadSession).catch(error => {
    if (!disposed) panel.textContent = error.message === '503'
      ? t('El portal requiere un servidor con almacenamiento persistente. En esta publicación puedes consultar el informe y los perfiles.',
        'The portal requires a server with persistent storage. The report and team profiles are available on this deployment.')
      : t('No se pudo abrir el portal.', 'Could not open the portal.');
  });
  return () => { disposed = true; };
}
