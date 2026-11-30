import { subjectLabel as localSubject, subjectNames, unitLabel } from './curriculum.js';
import { api, escape, fileUrl, filesMarkup, groupBy } from './portal.js';

export const people = [
  {name: 'Tejeina', givenNamePending: true},
  {name: 'Yazzid Calderón'},
  {name: 'Eric Jaramillo'},
  {name: 'Michael Rodríguez'},
];

export function profileCards(t, includeReflection = false) {
  const pending = t('Pendiente', 'Pending');
  return `<div class="grid profiles">${people.map(person => `
    <article class="card profile">
      <span class="avatar" aria-hidden="true"></span>
      <h3>${escape(person.name)}</h3>
      ${person.givenNamePending ? `<p>${t('Nombre de pila por confirmar', 'Given name to be confirmed')}</p>` : ''}
      <p>${t('Carrera', 'Program')} · ${escape(person.program || pending)}</p>
      <details><summary>${t('Presentación, habilidades y aporte', 'Introduction, skills, and contribution')}</summary>
        <dl>
          <dt>${t('Presentación', 'Introduction')}</dt><dd>${escape(person.bio || pending)}</dd>
          <dt>${t('Habilidades aplicadas', 'Skills applied')}</dt>
          <dd><ol>${(person.skills || [pending, pending, pending]).map(skill => `<li>${escape(skill)}</li>`).join('')}</ol></dd>
          <dt>${t('Aporte', 'Contribution')}</dt><dd>${escape(person.contribution || pending)}</dd>
          ${includeReflection ? `<dt>${t('Reflexión', 'Reflection')}</dt><dd>${escape(person.reflection || pending)}</dd>` : ''}
        </dl>
      </details>
    </article>`).join('')}</div>`;
}

function galleryMarkup(record, t) {
  const images = record.files.filter(file => file.mime.startsWith('image/') && fileUrl(file));
  const docs = record.files.filter(file => !images.includes(file));
  const count = images.length;
  return `${count ? `<div class="gallery">
    ${images.map((file, i) => `<button type="button" class="evidence-image" ${i ? 'hidden' : ''}
      aria-label="${t('Ampliar imagen', 'Enlarge image')} · ${escape(file.filename)}">
      <img loading="lazy" src="${escape(fileUrl(file))}" alt="${t('Captura adjunta', 'Attached image')} · ${escape(file.filename)}">
    </button>`).join('')}
    ${count > 1 ? `<div class="gallery-controls">
      <button class="btn" type="button" data-step="-1" aria-label="${t('Captura anterior', 'Previous image')}">←</button>
      <span aria-live="polite">1 ${t('de', 'of')} ${count}</span>
      <button class="btn" type="button" data-step="1" aria-label="${t('Siguiente captura', 'Next image')}">→</button>
    </div>` : ''}
  </div>` : ''}${docs.length ? filesMarkup(docs) : ''}`;
}

function evidenceCard(record, t, subjectLabel) {
  const pending = t('Pendiente', 'Pending');
  return `<article class="card evidence-card">
    <h5>${escape(record.title)}</h5>
    <dl class="evidence-meta">
      <div><dt>${t('Autor', 'Author')}</dt><dd>${escape(record.author || pending)}</dd></div>
      <div><dt>${t('Materia', 'Subject')}</dt><dd>${escape(subjectLabel(record.subject))}</dd></div>
      <div><dt>${t('Unidad', 'Unit')}</dt><dd>${escape(unitLabel(record.unit, t))}</dd></div>
    </dl>
    <p><strong>${t('Descripción', 'Description')}</strong><br>${escape(record.description || pending)}</p>
    <p><strong>${t('Qué aprendí', 'What I learned')}</strong><br>${escape(record.learning || pending)}</p>
    ${galleryMarkup(record, t)}
  </article>`;
}

export function renderPortfolio(panel, t, { projectTitle, banner, credit }) {
  const labels = [
    ['materias', t('Materias', 'Subjects')],
    ['integrantes', t('Integrantes', 'Team')],
    ['evidencias', t('Evidencias', 'Evidence')],
    ['reflexiones', t('Reflexiones', 'Reflections')],
  ];
  const pending = t('Evidencias pendientes de publicación', 'Evidence pending publication');
  const loading = t('Cargando evidencias…', 'Loading submissions…');
  const subjectLabel = name => localSubject(name, t);
  panel.innerHTML = `
    <section class="hero portfolio-hero">
      <img src="/static/${banner.file}" alt="${t(...banner.alt)}">
      <div class="wrap">
        <p class="eyebrow">ITSE · CRA 14</p>
        <h1>${t('Portafolio académico', 'Academic portfolio')}</h1>
        <p>${projectTitle}</p>
        <nav class="actions" aria-label="${t('Secciones del portafolio', 'Portfolio sections')}">
          ${labels.map(([id, label]) => `<a class="btn" href="#${id}">${label}</a>`).join('')}
        </nav>
      </div>
      <small class="credit">${credit}</small>
    </section>
    <div class="wrap portfolio-body">
      <section id="materias">
        <h2>${labels[0][1]}</h2>
        <div class="actions" data-subject-links></div>
        <div class="stack subject-list" data-subjects></div>
      </section>
      <section id="integrantes">
        <h2>${labels[1][1]}</h2>
        ${profileCards(t)}
      </section>
      <section id="evidencias">
        <h2>${labels[2][1]}</h2>
        <div data-filters></div>
        <p class="muted" role="status" data-results-status>${loading}</p>
        <div class="stack" data-results></div>
      </section>
      <section id="reflexiones">
        <h2>${t('Reflexiones y contacto', 'Reflections and contact')}</h2>
        <div class="grid profiles">${people.map(person => `<details class="card">
          <summary>${escape(person.name)}</summary>
          <p>${escape(person.reflection || t('Reflexión pendiente', 'Reflection pending'))}</p>
        </details>`).join('')}</div>
        <p class="muted contact-status">${t('Canales de contacto pendientes de autorización.', 'Contact channels pending authorization.')}</p>
      </section>
    </div>
    <dialog class="image-dialog" aria-label="${t('Imagen ampliada', 'Enlarged image')}">
      <form method="dialog"><button class="btn" type="submit">${t('Cerrar imagen', 'Close image')}</button></form>
      <img alt="">
    </dialog>`;

  const dialog = panel.querySelector('dialog');
  const fullImage = dialog.querySelector('img');
  dialog.addEventListener('close', () => fullImage.removeAttribute('src'));
  const links = panel.querySelector('[data-subject-links]');
  const subjectsPanel = panel.querySelector('[data-subjects]');
  const filters = panel.querySelector('[data-filters]');
  const results = panel.querySelector('[data-results]');
  const status = panel.querySelector('[data-results-status]');
  const jumpToAnchor = () => {
    const target = [...panel.querySelectorAll('[id]')].find(node => '#' + node.id === location.hash);
    if (target) target.scrollIntoView({behavior: 'instant'});
  };
  const renderSubjects = (entries, catalog, failed = false) => {
    const subjects = [...new Set([...subjectNames, ...catalog.map(item => item.subject), ...entries.map(item => item.subject)])];
    const slugs = new Map(subjects.map(name => [name, 'materia-' + Array.from(name, char => char.codePointAt(0).toString(16)).join('-')]));
    const subjectItems = groupBy(entries, 'subject');
    links.innerHTML = subjects.map(name => `<a class="btn" href="#${slugs.get(name)}">${escape(subjectLabel(name))}</a>`).join('');
    subjectsPanel.innerHTML = subjects.map(name => `
      <div class="card" id="${slugs.get(name)}">
        <h3>${escape(subjectLabel(name))}</h3>
        ${subjectItems.has(name)
          ? `<a class="file-link" href="#evidencias" data-view-subject="${escape(name)}">${t('Ver evidencias', 'View evidence')}</a>`
          : `<p>${failed ? t('Estado de publicación no disponible.', 'Publication status unavailable.') : pending}</p>`}
      </div>`).join('');

    if (!entries.length) {
      status.textContent = failed ? t('No se pudieron cargar las evidencias.', 'Could not load submissions.') : pending;
      return;
    }
    const option = (value, label) => `<option value="${escape(value)}">${escape(label)}</option>`;
    filters.innerHTML = `<div class="evidence-filters">
      <label>${t('Filtrar por materia', 'Filter by subject')}
        <select name="portfolio-subject">${option('', t('Todas las materias', 'All subjects'))}${subjects.map(name => option(name, subjectLabel(name))).join('')}</select>
      </label>
      <label>${t('Filtrar por unidad', 'Filter by unit')}
        <select name="portfolio-unit"></select>
      </label>
    </div>`;
    const subjectFilter = filters.querySelector('[name=portfolio-subject]');
    const unitFilter = filters.querySelector('[name=portfolio-unit]');
    const updateResults = (resetUnits = false) => {
      const subjectEntries = subjectFilter.value ? subjectItems.get(subjectFilter.value) || [] : entries;
      if (resetUnits) {
        const units = [...new Set(subjectEntries.map(item => item.unit))];
        unitFilter.innerHTML = option('', t('Todas las unidades', 'All units')) + units.map(unit => option(unit, unitLabel(unit, t))).join('');
      }
      const matching = unitFilter.value ? subjectEntries.filter(item => item.unit === unitFilter.value) : subjectEntries;
      status.textContent = matching.length
        ? `${matching.length} ${t(matching.length === 1 ? 'evidencia' : 'evidencias', matching.length === 1 ? 'submission' : 'submissions')}`
        : pending;
      results.innerHTML = [...groupBy(matching, 'subject')].map(([name, records]) => `<div class="stack">
        <h3>${escape(subjectLabel(name))}</h3>
        ${[...groupBy(records, 'unit')].map(([unit, items]) => `<div class="stack evidence-unit">
          <h4>${escape(unitLabel(unit, t))}</h4>
          <div class="grid evidence-grid">${items.map(record => evidenceCard(record, t, subjectLabel)).join('')}</div>
        </div>`).join('')}
      </div>`).join('');
    };
    subjectFilter.onchange = () => updateResults(true);
    unitFilter.onchange = () => updateResults();
    subjectsPanel.querySelectorAll('[data-view-subject]').forEach(link => {
      link.onclick = () => {
        subjectFilter.value = link.dataset.viewSubject;
        updateResults(true);
      };
    });
    updateResults(true);
  };

  results.onclick = event => {
    const imageButton = event.target.closest('.evidence-image');
    if (imageButton) {
      const image = imageButton.querySelector('img');
      fullImage.src = image.src;
      fullImage.alt = image.alt;
      dialog.showModal();
      return;
    }
    const step = event.target.closest('[data-step]');
    if (!step) return;
    const gallery = step.closest('.gallery');
    const slides = [...gallery.querySelectorAll('.evidence-image')];
    const current = slides.findIndex(slide => !slide.hidden);
    const next = (current + Number(step.dataset.step) + slides.length) % slides.length;
    slides[current].hidden = true;
    slides[next].hidden = false;
    gallery.querySelector('[aria-live]').textContent = `${next + 1} ${t('de', 'of')} ${slides.length}`;
  };

  Promise.allSettled([api('portfolio'), api('catalog')]).then(([evidence, catalog]) => {
    if (!links.isConnected) return;
    renderSubjects(evidence.value || [], catalog.value || [], evidence.status === 'rejected');
    if (location.hash.startsWith('#materia-')) jumpToAnchor();
  });
  jumpToAnchor();
  return () => { if (dialog.open) dialog.close(); };
}
