import { digitalGuide, subjectLabel, subjectNames, unitLabel } from './curriculum.js';
import { allowedFiles, maxSupabaseFile, supabaseApi, supabaseEnabled } from './supabase-portfolio.js';

export const escape = value => String(value).replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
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

const draft = { owner: null, fields: {}, files: [], open: false, edit: null };
const resetDraft = owner => Object.assign(draft, { owner, fields: {}, files: [], open: false, edit: null });

export function renderPortal(panel, t) {
  let disposed = false;
  const present = () => !disposed && panel.isConnected;
  const post = (path, body) => api(path, { method: 'POST', body });
  const statusLabel = state => ({
    pending: t('Pendiente', 'Pending'),
    approved: t('Publicada', 'Published'),
    rejected: t('Rechazada', 'Rejected'),
  })[state] || state;
  const failure = error => ({
    400: t('Revisa los datos y adjunta archivos PDF, JPEG, PNG o WebP.', 'Check the form and attach PDF, JPEG, PNG, or WebP files.'),
    401: t('Correo o contraseña incorrectos.', 'Incorrect email or password.'),
    403: t('La cuenta no tiene acceso o la sesión venció.', 'The account lacks access or the session expired.'),
    409: t('El envío cambió. Actualiza la lista e inténtalo nuevamente.', 'The submission changed. Refresh the list and try again.'),
    413: t('El límite es de 50 MB por archivo y 100 MB en total.', 'The limit is 50 MB per file and 100 MB total.'),
  })[error.message] || t('No se pudo completar la operación.', 'The operation could not be completed.');
  const setLoading = () => { panel.innerHTML = `<p role="status">${t('Cargando portal…', 'Loading portal…')}</p>`; };
  setLoading();

  function loginForm() {
    panel.innerHTML = `<form class="card form">
      <h2>${t('Iniciar sesión', 'Sign in')}</h2>
      <label>${t('Correo electrónico', 'Email address')}
        <input name="username" type="email" required autocomplete="username" maxlength="254"></label>
      <label>${t('Contraseña', 'Password')}<input name="password" type="password" required autocomplete="current-password"></label>
      <button class="btn primary">${t('Entrar', 'Sign in')}</button>
      <p class="status" role="status"></p>
    </form>`;
    const form = panel.querySelector('form');
    form.onsubmit = async event => {
      event.preventDefault();
      const button = form.querySelector('button');
      button.disabled = true;
      try {
        const session = await post('login', JSON.stringify(Object.fromEntries(new FormData(form))));
        if (present()) loadSession(session);
      } catch (error) {
        form.querySelector('.status').textContent = failure(error);
      } finally { button.disabled = false; }
    };
  }

  function privateFiles(item) {
    return `<ul>${item.files.map((file, i) => `
      <li><button type="button" class="file-link text-button" data-file="${i}">${escape(file.filename)}</button></li>
    `).join('')}</ul>`;
  }

  async function openOriginal(file, status) {
    const preview = allowedFiles.includes(file.mime) ? window.open('about:blank', '_blank') : null;
    if (preview) preview.opener = null;
    try {
      const data = await post('attachment', { path: file.path });
      const url = URL.createObjectURL(new Blob([data], {
        type: allowedFiles.includes(file.mime) ? file.mime : 'application/octet-stream',
      }));
      if (preview) preview.location.href = url;
      else {
        const download = document.createElement('a');
        download.href = url;
        download.download = file.filename;
        download.click();
      }
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      if (preview) preview.close();
      status.textContent = failure(error);
    }
  }

  function card(item, coordinator) {
    const date = item.created_at ? new Date(item.created_at) : null;
    const formattedDate = date ? new Intl.DateTimeFormat(t('es', 'en'), {dateStyle: 'medium', timeZone: 'America/Panama'}).format(date) : '';
    return `<article class="card portal-entry" data-entry="${escape(item.id)}">
      <div class="section-head"><h3>${escape(item.title)}</h3><span class="entry-status ${escape(item.status)}">${escape(statusLabel(item.status))}</span></div>
      <p>${escape(subjectLabel(item.subject, t))} · ${escape(unitLabel(item.unit, t))}${date ? ` · <time datetime="${escape(item.created_at)}">${formattedDate}</time>` : ''}</p>
      ${coordinator ? `<p>${t('Estudiante', 'Student')} · ${escape(item.author)}</p>` : ''}
      <p><strong>${t('Descripción', 'Description')}</strong><br>${escape(item.description)}</p>
      <p><strong>${t('Qué aprendí', 'What I learned')}</strong><br>${escape(item.learning)}</p>
      ${item.reason ? `<p class="status"><strong>${t('Motivo del rechazo', 'Reason for rejection')}</strong><br>${escape(item.reason)}</p>` : ''}
      <h4>${t('Archivos adjuntos', 'Attachments')}</h4>
      ${privateFiles(item)}
      <div class="entry-actions">
        ${!coordinator && item.status !== 'approved' ? `<button class="btn" type="button" data-action="edit">${t('Editar datos', 'Edit details')}</button>` : ''}
        ${!coordinator && item.status === 'pending' ? `
          <button class="btn primary" type="button" data-action="publish">${t('Publicar evidencia', 'Publish submission')}</button>` : ''}
        ${!coordinator ? `<button class="btn" type="button" data-action="delete">${t('Eliminar evidencia', 'Delete submission')}</button>` : ''}
        ${coordinator && item.status === 'pending' ? `
          <button class="btn primary" type="button" data-action="approve">${t('Aprobar y publicar', 'Approve and publish')}</button>
          <button class="btn" type="button" data-action="reject">${t('Rechazar', 'Reject')}</button>` : ''}
        ${coordinator && item.status === 'approved' ? `<button class="btn" type="button" data-action="withdraw">${t('Retirar publicación', 'Withdraw publication')}</button>` : ''}
      </div>
    </article>`;
  }

  function rejectionReason() {
    return new Promise(resolve => {
      const dialog = document.createElement('dialog');
      dialog.className = 'image-dialog';
      dialog.innerHTML = `<form>
        <label>${t('Motivo del rechazo', 'Reason for rejection')}
          <textarea name="reason" required maxlength="1000"></textarea></label>
        <div class="entry-actions">
          <button type="button" class="btn">${t('Cancelar', 'Cancel')}</button>
          <button class="btn primary">${t('Confirmar rechazo', 'Confirm rejection')}</button>
        </div>
      </form>`;
      let reason = '';
      dialog.querySelector('button').onclick = () => dialog.close();
      const form = dialog.querySelector('form');
      form.onsubmit = event => {
        event.preventDefault();
        reason = form.elements.reason.value.trim();
        if (reason) dialog.close();
        else form.elements.reason.focus();
      };
      dialog.addEventListener('close', () => { dialog.remove(); resolve(reason); }, {once:true});
      panel.append(dialog);
      dialog.showModal();
    });
  }

  async function loadSession(session) {
    if (!present()) return;
    const user = session.user;
    if (!user) return loginForm();
    if (draft.owner !== user.id) resetDraft(user.id);
    const coordinator = user.role === 'coordinator';
    panel.innerHTML = `<div class="section-head"><div>
      <h2>${coordinator ? t('Panel de coordinación', 'Coordination dashboard') : t('Mis evidencias', 'My submissions')}</h2>
      <p class="muted">${escape(user.username)}</p></div>
      <button class="btn" id="logout" type="button">${t('Cerrar sesión', 'Sign out')}</button></div>
      ${coordinator ? '<div data-review-filters></div>' : `<div><button id="new-entry" class="btn primary" type="button">${t('Subir nueva evidencia', 'Upload new submission')}</button></div>`}
      <p class="status" role="status" data-status></p>
      <div id="submission-form" hidden></div><div id="submissions" class="stack"></div>`;
    const records = panel.querySelector('#submissions');
    const formContainer = panel.querySelector('#submission-form');
    const status = panel.querySelector('[data-status]');
    const newButton = panel.querySelector('#new-entry');
    if (newButton) newButton.disabled = true;
    let entries = [];
    let catalog = [];
    const criteria = new Map();
    const active = () => present() && records.isConnected;
    panel.querySelector('#logout').onclick = async () => {
      try {
        const next = await post('logout');
        resetDraft(null);
        if (active()) loadSession(next);
      } catch (error) { status.textContent = failure(error); }
    };
    const drawList = () => {
      const selected = entries.filter(entry => [...criteria].every(([field, value]) => !value || entry[field] === value));
      records.innerHTML = selected.length ? selected.map(entry => card(entry, coordinator)).join('')
        : `<p class="muted">${entries.length ? t('Ningún envío coincide con los filtros.', 'No submissions match the filters.') : t('Todavía no hay envíos.', 'There are no submissions yet.')}</p>`;
    };
    const refresh = async () => {
      const list = await api(coordinator ? 'review-list' : 'submissions');
      if (!active()) return;
      entries = list;
      if (coordinator) {
        const filters = panel.querySelector('[data-review-filters]');
        const fields = [
          ['author_id', t('Integrante', 'Team member'), new Map(entries.map(item => [item.author_id, item.author]))],
          ['subject', t('Materia', 'Subject'), new Map(entries.map(item => [item.subject, subjectLabel(item.subject, t)]))],
          ['unit', t('Unidad', 'Unit'), new Map(entries.map(item => [item.unit, unitLabel(item.unit, t)]))],
          ['status', t('Estado', 'Status'), new Map(['pending','approved','rejected'].map(state => [state, statusLabel(state)]))],
        ];
        filters.innerHTML = `<div class="evidence-filters review-filters">${fields.map(([field, label, values]) => `
          <label>${label}<select name="${field}"><option value="">${t('Todos', 'All')}</option>
          ${[...values].map(([value, name]) => `<option value="${escape(value)}">${escape(name)}</option>`).join('')}</select></label>
        `).join('')}</div>`;
        filters.querySelectorAll('select').forEach(select => {
          select.value = criteria.get(select.name) || '';
          if (select.selectedIndex < 0) select.value = '';
          criteria.set(select.name, select.value);
          select.onchange = () => { criteria.set(select.name, select.value); drawList(); };
        });
      }
      drawList();
    };
    const closeForm = () => {
      resetDraft(user.id);
      formContainer.hidden = true;
      formContainer.innerHTML = '';
      newButton.focus();
    };
    const showForm = (focus = true) => {
      formContainer.hidden = false;
      evidenceForm(formContainer, user, catalog, closeForm, async message => {
        closeForm();
        status.textContent = message;
        await refresh();
      });
      if (focus) formContainer.querySelector('input')?.focus();
    };
    records.onclick = async event => {
      const button = event.target.closest('button');
      const entry = button && entries.find(item => item.id === button.closest('[data-entry]')?.dataset.entry);
      if (!entry) return;
      if (button.dataset.file !== undefined) return openOriginal(entry.files[Number(button.dataset.file)], status);
      const decision = button.dataset.action;
      if (decision === 'edit') {
        resetDraft(user.id);
        draft.open = true;
        draft.edit = entry;
        draft.fields = {title: entry.title, description: entry.description, learning: entry.learning,
          subject: entry.subject, unit_id: String(entry.unit_id)};
        return showForm();
      }
      if (decision === 'delete' && !window.confirm(t(
        '¿Eliminar esta evidencia y sus archivos? Si está publicada, también desaparecerá del portafolio.',
        'Delete this submission and its files? If published, it will also disappear from the portfolio.'
      ))) return;
      if (decision === 'publish' && !window.confirm(t('¿Publicar este trabajo y sus archivos en la galería?', 'Publish this work and its files in the gallery?'))) return;
      if (decision === 'withdraw' && !window.confirm(t('¿Retirar este trabajo de la galería?', 'Withdraw this work from the gallery?'))) return;
      const reason = decision === 'reject' ? await rejectionReason() : '';
      if (decision === 'reject' && !reason) return;
      button.disabled = true;
      status.textContent = t('Guardando cambios…', 'Saving changes…');
      try {
        const result = await (decision === 'delete'
          ? post('delete', {entry: entry.id, expected_revision: entry.revision})
          : decision === 'publish' ? post('publish-owned', entry)
            : post('review', {item: entry, decision, reason}));
        if (decision === 'delete') {
          if (draft.edit?.id === entry.id) closeForm();
          status.textContent = result?.cleanupPending
            ? t('Evidencia eliminada del portal. Algunos archivos no se pudieron borrar del almacenamiento.',
              'Submission deleted from the portal. Some files could not be removed from storage.')
            : t('Evidencia eliminada.', 'Submission deleted.');
        } else {
          status.textContent = result?.cleanupPending
            ? t('Cambios guardados. Queda pendiente borrar las copias del almacenamiento.',
              'Changes saved. The copies are still pending removal from storage.')
            : decision === 'publish' ? t('Evidencia publicada en el portafolio.', 'Submission published in the portfolio.')
              : t('Cambios guardados.', 'Changes saved.');
        }
        await refresh();
      } catch (error) {
        status.textContent = failure(error);
        if (error.message === '409') await refresh().catch(() => {});
      } finally { button.disabled = false; }
    };
    try {
      const initialTasks = [refresh()];
      if (!coordinator) initialTasks.push(api('catalog').then(rows => {
        if (!active()) return;
        catalog = rows;
        newButton.disabled = false;
        newButton.onclick = () => {
          if (!draft.open || draft.edit) resetDraft(user.id);
          draft.open = true;
          showForm();
        };
        if (draft.open) showForm(false);
      }));
      await Promise.all(initialTasks);
    } catch (error) { status.textContent = failure(error); }
  }

  function evidenceForm(container, user, catalog, cancel, saved) {
    const groups = groupBy(catalog, 'subject');
    const edit = draft.edit;
    const options = (value, label) => `<option value="${escape(value)}">${escape(label)}</option>`;
    const choose = options('', t('Selecciona una opción', 'Select an option'));
    if (!catalog.length) {
      container.innerHTML = `<div class="card"><p>${t('Las materias y unidades están pendientes de configuración.', 'Subjects and units still need to be configured.')}</p></div>`;
      return;
    }
    container.innerHTML = `<form class="card form">
      <h3>${edit ? t('Editar evidencia', 'Edit submission') : t('Nueva evidencia', 'New submission')}</h3>
      <p><strong>${t('Autor', 'Author')}</strong> · ${escape(user.username)}</p>
      <label>${t('Título del trabajo', 'Work title')}<input name="title" maxlength="160" required></label>
      <label>${t('Materia', 'Subject')}<select name="subject" required>${choose}
        ${subjectNames.filter(subject => groups.has(subject)).map(subject => options(subject, subjectLabel(subject, t))).join('')}</select></label>
      <label>${t('Unidad', 'Unit')}<select name="unit_id" required></select></label>
      <details class="unit-guide" open hidden><summary>${t('Guía de unidades de Habilidades Digitales', 'Digital Skills unit guide')}</summary>
        <ul>${digitalGuide.map((item, i) => `<li><strong>${unitLabel('Unidad ' + ['I','II','III','IV','V'][i], t)}</strong> · ${t(...item)}</li>`).join('')}</ul></details>
      <label>${t('Descripción del trabajo', 'Work description')}<textarea name="description" maxlength="2000" required></textarea></label>
      <label>${t('Qué aprendí', 'What I learned')}<textarea name="learning" maxlength="2000" required></textarea></label>
      ${edit ? `<p>${t('Archivos adjuntos', 'Attachments')}</p><ul>${edit.files.map(file => `<li>${escape(file.filename)}</li>`).join('')}</ul>` : `
        <fieldset class="upload-files">
          <legend>${t('Archivos adjuntos', 'Attachments')}</legend>
          <label>${t('Seleccionar archivos', 'Select files')}
            <input type="file" multiple accept="${allowedFiles.join(',')}" aria-describedby="upload-limits"></label>
          <p id="upload-limits" class="muted">${t('De 1 a 10 archivos PDF, JPEG, PNG o WebP. Hasta 50 MB por archivo y 100 MB por envío.',
            'Select 1 to 10 PDF, JPEG, PNG, or WebP files. Up to 50 MB per file and 100 MB per submission.')}</p>
          <p class="muted" data-file-count role="status"></p>
          <ul class="upload-file-list" data-files></ul>
        </fieldset>`}
      ${edit ? '' : `<p class="muted">${t('Tu trabajo y sus archivos aparecerán en la galería pública al publicar.',
        'Your work and its files will appear in the public gallery when you publish.')}</p>`}
      <div class="entry-actions">
        <button class="btn primary" type="submit">${edit ? t('Guardar cambios', 'Save changes') : t('Publicar', 'Publish')}</button>
        <button class="btn" type="button" data-cancel>${t('Cancelar', 'Cancel')}</button>
      </div>
      <p class="status" role="status"></p>
    </form>`;
    const form = container.querySelector('form');
    const {subject, unit_id: unit, title, description, learning} = form.elements;
    const guide = form.querySelector('.unit-guide');
    const status = form.querySelector('.status');
    const submit = form.querySelector('[type=submit]');
    const picker = form.querySelector('[type=file]');
    const updateUnits = () => {
      unit.innerHTML = choose + (groups.get(subject.value) || []).map(row => options(row.id, unitLabel(row.unit, t))).join('');
      unit.value = draft.fields.unit_id || '';
      unit.disabled = !subject.value;
      guide.hidden = subject.value !== 'Habilidades Digitales';
    };
    [subject, title, description, learning].forEach(field => {
      field.value = draft.fields[field.name] || '';
      field.oninput = () => { draft.fields[field.name] = field.value; };
    });
    subject.onchange = () => { draft.fields.subject = subject.value; draft.fields.unit_id = ''; updateUnits(); };
    unit.onchange = () => { draft.fields.unit_id = unit.value; };
    updateUnits();
    const cancelButton = form.querySelector('[data-cancel]');
    cancelButton.onclick = cancel;
    const uploadFiles = form.querySelector('.upload-files');
    if (picker) {
      const list = form.querySelector('[data-files]');
      const fileCount = form.querySelector('[data-file-count]');
      const drawFiles = () => {
        list.innerHTML = draft.files.map((file, index) => `<li><span>${escape(file.name)}</span>
          <button type="button" class="btn" data-remove="${index}">
            ${t('Quitar', 'Remove')}<span class="sr-only"> ${escape(file.name)}</span>
          </button></li>`).join('');
        fileCount.textContent = t(`Archivos seleccionados: ${draft.files.length}`, `Selected files: ${draft.files.length}`);
      };
      list.onclick = event => {
        const remove = event.target.closest('[data-remove]');
        if (!remove) return;
        const index = Number(remove.dataset.remove);
        draft.files.splice(index, 1);
        status.textContent = '';
        drawFiles();
        const nextButton = list.querySelector(`[data-remove="${Math.min(index, draft.files.length - 1)}"]`);
        (nextButton || picker).focus();
      };
      picker.onchange = () => {
        const next = [...draft.files, ...picker.files];
        picker.value = '';
        if (next.some(file => !file.size || !allowedFiles.includes(file.type))) {
          status.textContent = failure(new Error('400'));
        } else if (next.some(file => file.size > maxSupabaseFile) || next.reduce((sum, file) => sum + file.size, 0) > limits.bytes) {
          status.textContent = failure(new Error('413'));
        } else if (next.length > limits.count) {
          status.textContent = t('Adjunta como máximo 10 archivos.', 'Attach no more than 10 files.');
        } else {
          draft.files = next;
          drawFiles();
          status.textContent = '';
        }
      };
      drawFiles();
    }
    form.onsubmit = async event => {
      event.preventDefault();
      if (!edit && !draft.files.length) {
        status.textContent = t('Adjunta al menos un archivo.', 'Attach at least one file.');
        return;
      }
      const data = new FormData(form);
      submit.disabled = true;
      cancelButton.disabled = true;
      if (uploadFiles) uploadFiles.disabled = true;
      status.textContent = edit ? t('Guardando cambios…', 'Saving changes…') : t('Publicando…', 'Publishing…');
      try {
        if (edit) await post('edit', {entry: edit.id, expected_revision: edit.revision, new_unit: Number(unit.value),
          new_title: title.value, new_description: description.value, new_learning: learning.value});
        else {
          draft.files.forEach(file => data.append('files', file));
          await post('submissions', data);
        }
        if (present()) await saved(edit
          ? t('Cambios guardados. Usa «Publicar evidencia» para mostrar el trabajo en el portafolio.',
            'Changes saved. Use “Publish submission” to show the work in the portfolio.')
          : t('Evidencia publicada en el portafolio.', 'Submission published in the portfolio.'));
      } catch (error) { status.textContent = failure(error); }
      finally {
        submit.disabled = false;
        cancelButton.disabled = false;
        if (uploadFiles) uploadFiles.disabled = false;
      }
    };
  }

  if (!supabaseEnabled) {
    panel.textContent = t('El portal está pendiente de activación. Configura la clave pública de Supabase y vuelve a desplegar.',
      'The portal is awaiting activation. Configure the Supabase public key and redeploy.');
  } else {
    api('session').then(loadSession).catch(error => {
      if (present()) panel.textContent = failure(error);
    });
  }
  return () => { disposed = true; };
}
