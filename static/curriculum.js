const subjects = new Map([
  ['Matemática', 'Mathematics'],
  ['Redacción de Informe', 'Report Writing'],
  ['Inglés', 'English'],
  ['Habilidades Digitales', 'Digital Skills'],
]);

export const subjectNames = [...subjects.keys()];
export const subjectLabel = (subject, t) => t(subject, subjects.get(subject) ||
  (subject === 'Redacción de informes' ? 'Report Writing' : subject));
export const unitLabel = (unit, t) => /^Unidad [IV]+$/.test(unit) ? t(unit, unit.replace('Unidad ', 'Unit ')) : unit;
export const digitalGuide = [
  ['Habilidades digitales: historia de la computación y trabajo colaborativo.', 'Digital skills: computing history and collaborative work.'],
  ['Web y seguridad digital: búsqueda avanzada, seguridad y correo formal.', 'Web and digital safety: advanced search, security, and formal email.'],
  ['Ofimática: trabajos en Word, Excel y PowerPoint.', 'Office software: projects in Word, Excel, and PowerPoint.'],
  ['Algoritmos: PSeInt, condicionales, ciclos, vectores y matrices.', 'Algorithms: PSeInt, conditionals, loops, vectors, and matrices.'],
  ['Creación de contenido: portafolio web y repositorio de GitHub.', 'Content creation: web portfolio and GitHub repository.'],
];
