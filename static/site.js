import { appendices, chapters, figures, references } from './research.js';
import { renderPortfolio, renderPortal } from './portal.js';

const routes = [
  ['/', 'Inicio', 'Home'],
  ['/investigacion', 'Investigación', 'Research'],
  ['/portafolio', 'Portafolio', 'Portfolio'],
  ['/integrantes', 'Integrantes', 'Team'],
  ['/portal', 'Portal de estudiantes', 'Student portal'],
];
let language = localStorage.getItem('itse-language') === 'en' ? 'en' : 'es';
const path = location.pathname;
const main = document.querySelector('main');
const header = document.querySelector('#header');
const footer = document.querySelector('#footer');
let stopWatching = () => {};
let disposePage = () => {};
const t = (es, en) => language === 'en' ? en : es;
const titleParts = () => [
  t('¿Puede una inteligencia artificial crear software', 'Can artificial intelligence create software'),
  t('que ni siquiera sus creadores puedan proteger?', 'that even its creators cannot protect?')
];
const title = () => titleParts().join(' ');
const institution = () => t('Instituto Técnico Superior Especializado', 'Specialized Higher Technical Institute');
const course = () => t('Redacción de informes', 'Report Writing');
const date = () => new Intl.DateTimeFormat(language, {dateStyle: 'long', timeZone: 'UTC'}).format(new Date('2026-10-26'));
const cards = () => [
  [routes[1], '▤', t('El informe sobre los riesgos del código generado por inteligencia artificial.', 'The report on the risks of AI-generated code.')],
  [routes[2], '▱', t('Evidencias académicas organizadas por materia y unidad.', 'Academic work organized by subject and unit.')],
  [routes[3], '♧', t('Perfiles del equipo de investigación del grupo CRA 14.', 'Profiles of the CRA 14 research team.')]
];
const label = route => t(route[1], route[2]);
const license = 'https://creativecommons.org/licenses/by/3.0/us/';
const credit = figure => `<a href="${figure.source}">Microsoft · Visual Studio Code</a> · <a href="${license}">CC BY 3.0 US</a>`;

function home() {
  return `
    <section class="hero">
      <img src="/static/cover.webp" alt="${t(...figures[7].alt)}">
      <div class="wrap">
        <p class="eyebrow">${t('Proyecto de investigación', 'Research project')} · ITSE</p>
        <h1>${titleParts()[0]} <span>${titleParts()[1]}</span></h1>
        <p>${t('Riesgos de confiar demasiado en el código generado por inteligencia artificial.', 'The risks of relying too heavily on AI-generated code.')}</p>
        <div class="actions">${cards().map(([route], i) =>
          `<a class="btn ${i === 0 ? 'primary' : ''}" href="${route[0]}">${label(route)}${i === 0 ? ' <span aria-hidden="true">→</span>' : ''}</a>`
        ).join('')}</div>
      </div>
      <small class="credit">${credit(figures[7])}</small>
    </section>
    <div class="strip"><dl class="wrap meta">
      <div><dt>${t('Institución', 'Institution')}</dt><dd>${institution()}</dd></div>
      <div><dt>${t('Grupo', 'Group')}</dt><dd>CRA 14</dd></div>
      <div><dt>${t('Fecha', 'Date')}</dt><dd><time datetime="2026-10-26">${date()}</time></dd></div>
      <div><dt>${t('Asignatura', 'Subject')}</dt><dd>${course()}</dd></div>
    </dl></div>
    <section class="wrap section">
      <div class="section-head"><h2>${t('Explora el proyecto', 'Explore the project')}</h2></div>
      <div class="grid">${cards().map(([route, symbol, description]) =>
        `<a class="card card-link" href="${route[0]}"><span class="icon" aria-hidden="true">${symbol}</span><span class="arrow" aria-hidden="true">→</span><h3>${label(route)}</h3><p>${description}</p></a>`
      ).join('')}</div>
    </section>`;
}

function pageHeading(heading, subtitle) {
  return `<section class="subhero"><div class="wrap"><p class="eyebrow">ITSE · CRA 14</p><h1>${heading}</h1><p class="muted">${subtitle}</p></div></section>`;
}

function researchFigure(figure) {
  return `<figure class="research-figure">
    <a href="/static/${figure.file}"><img loading="lazy" src="/static/${figure.file}" alt="${t(...figure.alt)}"></a>
    <figcaption>${t(...figure.caption)} ${credit(figure)}. ${t('Captura redimensionada.', 'Resized screenshot.')}</figcaption>
  </figure>`;
}

function appendixMarkup() {
  return `<div class="appendices stack">${appendices.map(({title, items, fields, steps}) => `
    <div class="card appendix-card">
      <h3>${t(...title)}</h3>
      ${items ? `<ul class="checklist">${items.map(item => `<li>${t(...item)}</li>`).join('')}</ul>` : ''}
      ${fields ? `<dl class="worksheet">${fields.map(field => `<div><dt>${t(...field)}</dt><dd aria-hidden="true"></dd></div>`).join('')}</dl>` : ''}
      ${steps ? `<ol>${steps.map(step => `<li>${t(...step)}</li>`).join('')}</ol>` : ''}
    </div>`).join('')}</div>`;
}

function research() {
  const names = chapters.map(([name], i) => `${i < 12 ? `${i + 1}. ` : ''}${t(...name)}`);
  main.innerHTML = pageHeading(title(), `${institution()} · CRA 14 · ${course()} · ${date()}`) + `
    <div class="wrap section report">
      <details class="card index"><summary>${t('Índice del informe', 'Contents')}</summary>
        ${names.map((name, i) => `<a href="#apartado-${i + 1}">${name}</a>`).join('')}
      </details>
      <article class="article">
        ${chapters.map(([, paragraphs], i) => `
          <section id="apartado-${i + 1}">
            <h2>${names[i]}</h2>
            ${paragraphs.map(p => {
              const text = t(...p);
              if (i !== 5) return `<p>${text}</p>`;
              const end = text.indexOf('. ');
              return `<h3>${text.slice(0, end)}</h3><p>${text.slice(end + 2)}</p>`;
            }).join('')}
            ${i === 5 ? `<figure><div class="diagram"><span>${t('Propuesta de IA', 'AI suggestion')}</span><b aria-hidden="true">→</b><span>${t('Revisión humana', 'Human review')}</span><b aria-hidden="true">→</b><span>${t('Pruebas de seguridad', 'Security testing')}</span></div><figcaption>${t('Diagrama propio del sitio. Secuencia de revisión del código propuesto.', 'Original site diagram. Review sequence for suggested code.')}</figcaption></figure>` : ''}
            ${figures[i] ? researchFigure(figures[i]) : ''}
            ${i === 11 ? references.map(([author, year, name, url, proceedings, pages, publisher]) =>
              `<p>${author} ${t(...year)} ${proceedings ? `${name}. ${t('En', 'In')} <cite>${proceedings}</cite> (pp. ${pages}). ${publisher}` : `<cite>${name}</cite>.`} <a href="${url}">${url}</a></p>`).join('') : ''}
            ${i === 12 ? appendixMarkup() : ''}
          </section>`).join('')}
      </article>
    </div>`;
  const index = main.querySelector('.index');
  const media = matchMedia('(min-width: 781px)');
  const resize = () => { index.open = media.matches; };
  resize();
  media.addEventListener('change', resize);
  const sections = [...main.querySelectorAll('.article section')];
  const links = [...index.querySelectorAll('a')];
  const highlight = () => {
    let current = 0;
    sections.forEach((section, i) => { if (section.getBoundingClientRect().top <= 135) current = i; });
    if (window.scrollY > 0 && window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) current = sections.length - 1;
    links.forEach((link, i) => {
      link.classList.toggle('active', i === current);
      if (i === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
  };
  index.addEventListener('click', event => {
    if (event.target.closest('a') && !media.matches) index.open = false;
    if (event.target.closest('summary') && media.matches) event.preventDefault();
  });
  addEventListener('scroll', highlight, {passive: true});
  highlight();
  stopWatching = () => {
    removeEventListener('scroll', highlight);
    media.removeEventListener('change', resize);
  };
  const target = sections.find(section => '#' + section.id === location.hash);
  if (target && !window.scrollY) target.scrollIntoView({behavior: 'instant'});
}

function team() {
  const pending = t('Pendiente', 'Pending');
  const people = ['Tejeina', 'Yazzid Calderón', 'Eric Jaramillo', 'Michael Rodríguez'];
  return pageHeading(t('Integrantes', 'Team'), t('Equipo de investigación · CRA 14', 'Research team · CRA 14')) +
    `<div class="wrap section grid">${people.map((name, i) => `
      <article class="card profile">
        <span class="icon" aria-hidden="true">${name.split(' ').map(part => part[0]).join('')}</span>
        <h3>${name}</h3>
        ${i === 0 ? `<p class="muted">${t('Nombre de pila por confirmar', 'Given name to be confirmed')}</p>` : ''}
        <dl>
          <dt>${t('Carrera', 'Program')}</dt><dd>${pending}</dd>
          <dt>${t('Presentación', 'Introduction')}</dt><dd>${pending}</dd>
          <dt>${t('Habilidades aplicadas', 'Skills applied')}</dt><dd><ol><li>${pending}</li><li>${pending}</li><li>${pending}</li></ol></dd>
          <dt>${t('Aporte', 'Contribution')}</dt><dd>${pending}</dd>
          <dt>${t('Reflexión', 'Reflection')}</dt><dd>${pending}</dd>
        </dl>
      </article>`).join('')}</div>`;
}

function render() {
  stopWatching();
  disposePage();
  stopWatching = disposePage = () => {};
  document.documentElement.lang = language;
  const active = routes.find(route => route[0] === path) || routes[0];
  document.title = `${label(active)} | ${title()} · ITSE`;
  header.innerHTML = `<div class="wrap bar">
    <a class="brand" href="/"><span class="mark" aria-hidden="true">⌘</span><span>ITSE<small>${t('Proyecto académico', 'Academic project')}</small></span></a>
    <button type="button" class="btn menu" aria-controls="navigation" aria-expanded="false">${t('Menú', 'Menu')}</button>
    <nav id="navigation" aria-label="${t('Navegación principal', 'Main navigation')}">${routes.map(
      route => `<a href="${route[0]}" ${active === route ? 'aria-current="page"' : ''}>${label(route)}</a>`
    ).join('')}</nav>
    <div class="lang" role="group" aria-label="${t('Idioma', 'Language')}">
      <button type="button" data-lang="es" lang="es" aria-pressed="${language === 'es'}">Español</button>
      <button type="button" data-lang="en" lang="en" aria-pressed="${language === 'en'}">English</button>
    </div></div>`;
  header.querySelector('.menu').onclick = event => {
    const open = header.querySelector('nav').classList.toggle('open');
    event.currentTarget.setAttribute('aria-expanded', open);
  };
  header.querySelectorAll('[data-lang]').forEach(button => {
    button.onclick = () => {
      if (language === button.dataset.lang) return;
      language = button.dataset.lang;
      localStorage.setItem('itse-language', language);
      render();
      header.querySelector(`[data-lang="${language}"]`).focus();
    };
  });
  footer.innerHTML = `<div class="wrap"><span>${institution()} · CRA 14</span><span>${course()} · 2026</span></div>`;
  if (path === '/investigacion') research();
  else if (path === '/integrantes') main.innerHTML = team();
  else if (path === '/portafolio' || path === '/portal') {
    const portfolio = path === '/portafolio';
    main.innerHTML = pageHeading(label(active), portfolio
      ? t('Evidencias académicas aprobadas, por materia y unidad.', 'Approved academic work, organized by subject and unit.')
      : t('Accede con tu cuenta para gestionar evidencias.', 'Sign in to manage submissions.')) +
      '<div id="workspace-panel" class="wrap section stack"></div>';
    const panel = main.querySelector('#workspace-panel');
    disposePage = (portfolio ? renderPortfolio : renderPortal)(panel, t);
  } else main.innerHTML = home();
}

render();
