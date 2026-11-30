export const question = [
  '¿Qué riesgos surgen cuando los desarrolladores confían demasiado en el código generado por IA?',
  'What risks arise when developers rely too heavily on AI-generated code?'
];

export const chapters = [
  [['Introducción', 'Introduction'], [
    ['Un asistente de programación puede generar una función en segundos. Proteger esa función exige entender qué datos maneja, quién puede usarla y cómo se podrá corregir cuando cambien sus dependencias. La investigación distingue entre producir código funcional y mantener software que un equipo pueda proteger durante su vida útil.',
     'A coding assistant can generate a function in seconds. Protecting it requires understanding what data it handles, who can use it, and how it can be fixed when dependencies change. This research distinguishes between producing working code and maintaining software a team can protect throughout its lifetime.'],
  ]],
  [['Planteamiento del problema', 'Problem statement'], [
    ['Tema de la guía. ¿Puede una inteligencia artificial crear software que ni siquiera sus creadores puedan proteger?',
     'Topic from the project guide. Can artificial intelligence create software that even its creators cannot protect?'],
    ['Un fragmento puede funcionar en una demostración y fallar en condiciones que el desarrollador no probó. Si la revisión se limita a comprobar el resultado esperado, pueden pasar inadvertidos problemas de autorización, manejo de datos personales o uso de dependencias.',
     'A snippet can work in a demonstration and fail under conditions the developer did not test. A review that only checks expected output can overlook authorization, personal data handling, or dependency issues.']
  ]],
  [['Pregunta de investigación', 'Research question'], [question, [
    'Pregunta central. ¿En qué condiciones el equipo que integra código generado por IA podría perder la capacidad de entenderlo, verificarlo o corregirlo?',
    'Central question. Under what conditions could the team integrating AI-generated code lose the ability to understand, verify, or fix it?'
  ]]],
  [['Objetivos generales y específicos', 'General and specific objectives'], [
    ['Objetivo general. Identificar las principales vulnerabilidades de seguridad presentes en el código generado por inteligencia artificial.',
     'General objective. Identify the main security vulnerabilities in AI-generated code.'],
    ['1. Identificar fallas de seguridad en el código generado por IA.',
     '1. Identify security flaws in AI-generated code.'],
    ['2. Evaluar herramientas para detectar errores y mejorar la seguridad del software.',
     '2. Evaluate tools for detecting errors and improving software security.']
  ]],
  [['Justificación de la investigación', 'Research rationale'], [
    ['El código generado puede contener fallas que expongan información personal. Estudiar estas fallas permite proponer criterios de revisión para estudiantes y equipos que incorporan IA en el desarrollo de software.',
     'Generated code may contain flaws that expose personal information. Studying these flaws helps establish review criteria for students and teams using AI in software development.']
  ]],
  [['Marco teórico', 'Theoretical framework'], [
    ['Inteligencia artificial generativa. Los modelos pueden sugerir código que parece adecuado para una instrucción, pero cuya pertinencia depende del contexto del proyecto.',
     'Generative artificial intelligence. Models can suggest code that appears to fit an instruction, while its suitability depends on the project context.'],
    ['Desarrollo de software mediante IA. Las propuestas generadas se pueden revisar y probar como cualquier cambio de código. El SSDF de NIST recomienda integrar prácticas de seguridad en el ciclo de desarrollo (Souppaya et al., 2022).',
     'AI-assisted software development. Generated suggestions can be reviewed and tested like any code change. The NIST SSDF recommends integrating security practices into the development lifecycle (Souppaya et al., 2022).'],
    ['Vulnerabilidades y riesgos de ciberseguridad. CWE ofrece un vocabulario para clasificar debilidades y el OWASP Top 10 describe categorías de riesgo en aplicaciones web (MITRE, s. f.; OWASP Foundation, 2021).',
     'Vulnerabilities and cybersecurity risks. CWE provides terminology for classifying weaknesses, and the OWASP Top 10 describes categories of risk in web applications (MITRE, n.d.; OWASP Foundation, 2021).'],
    ['Herramientas para detectar y corregir vulnerabilidades. El análisis estático ayuda a priorizar fragmentos para revisión. La revisión humana y las pruebas defensivas permiten comprobar si un hallazgo es relevante y si la corrección preserva el comportamiento esperado.',
     'Tools for detecting and correcting vulnerabilities. Static analysis helps prioritize snippets for review. Human review and defensive testing help establish whether a finding is relevant and whether its correction preserves expected behavior.']
  ]],
  [['Metodología de la investigación', 'Research methodology'], [
    ['La revisión documental compara un estudio sobre la seguridad de las sugerencias de código (Pearce et al., 2022) con un estudio sobre el comportamiento de personas que programan con asistencia de IA (Perry et al., 2023). El SSDF aporta criterios para interpretar los hallazgos desde el mantenimiento del software (Souppaya et al., 2022).',
     'The literature review compares a study on the security of code suggestions (Pearce et al., 2022) with a study on the behavior of people programming with AI assistance (Perry et al., 2023). The SSDF provides criteria for interpreting findings from a software maintenance perspective (Souppaya et al., 2022).'],
    ['Para la práctica del equipo se propone documentar qué componente se revisa, qué decisión de seguridad debe cumplir y cómo se verificará. Los anexos incluyen los instrumentos para registrar esa revisión.',
     'For the team exercise, the proposal is to document the component under review, the security requirement it must meet, and how it will be verified. The appendices provide the templates for recording that review.']
  ]],
  [['Análisis de los riesgos del código generado por IA', 'Risk analysis of AI-generated code'], [
    ['Permisos. En un portal estudiantil, cada envío debe pertenecer al usuario autenticado. La aprobación debe reservarse a coordinación. La revisión debe comprobar ambas reglas en el servidor.',
     'Permissions. In a student portal, each submission must belong to the signed-in user. Approval must be restricted to coordinators. The review should verify both rules on the server.'],
    ['Datos y dependencias. Un equipo debe poder explicar dónde se guardan los archivos, qué datos se hacen públicos y cómo se actualizará cada dependencia. Si el código llega sin esa información, resulta más difícil evaluar el impacto de un fallo o preparar una corrección.',
     'Data and dependencies. A team should be able to explain where files are stored, what data becomes public, and how each dependency will be updated. When code arrives without that information, assessing a flaw’s impact or preparing a fix becomes harder.'],
    ['Capacidad de respuesta. Para mantener el control, el equipo necesita una persona responsable, un historial de cambios, pruebas y un procedimiento para revertir una modificación. La revisión de seguridad también debe comprobar que esos recursos existen.',
     'Response capability. To retain control, the team needs an owner, a change history, tests, and a rollback procedure. The security review should also verify that these resources exist.']
  ]],
  [['Resultados y discusión', 'Results and discussion'], [
    ['Hallazgos publicados. Pearce et al. (2022) observaron sugerencias vulnerables de GitHub Copilot en escenarios de seguridad seleccionados. Perry et al. (2023) encontraron que los participantes con un asistente escribieron código menos seguro y tendieron a confiar más en su seguridad en las tareas estudiadas.',
     'Published findings. Pearce et al. (2022) observed vulnerable GitHub Copilot suggestions in selected security scenarios. Perry et al. (2023) found that participants using an assistant wrote less secure code and tended to have greater confidence in its security on the tasks studied.'],
    ['Discusión. Los estudios examinan asistentes y tareas concretas. Sus resultados justifican revisar las propuestas y medir la confianza por separado de la seguridad observada. Los resultados propios del equipo quedan pendientes de la práctica documentada.',
     'Discussion. The studies examine specific assistants and tasks. Their findings support reviewing suggestions and measuring confidence separately from observed security. The team’s own results are pending a documented exercise.']
  ]],
  [['Conclusiones', 'Conclusions'], [
    ['La literatura muestra que una IA puede producir código cuyo riesgo el equipo subestima. Un sistema puede resultar muy difícil de proteger si el equipo lo integra sin comprender sus permisos, sus datos y sus dependencias. Los estudios citados evalúan la seguridad de tareas concretas, por lo que la posibilidad de proteger un sistema completo debe evaluarse caso por caso.',
     'The literature shows that AI can produce code whose risk a team underestimates. A system can become very difficult to protect if the team integrates it without understanding its permissions, data, and dependencies. The cited studies assess specific tasks, so the ability to protect an entire system must be assessed on a case-by-case basis.']
  ]],
  [['Recomendaciones', 'Recommendations'], [
    ['Antes de integrar una propuesta, asignar a alguien la revisión de los permisos y del manejo de datos. Verificar de dónde vienen las dependencias, registrar las decisiones y conservar pruebas de regresión para poder revisar el comportamiento después de cada cambio.',
     'Before integrating a suggestion, assign someone to review permissions and data handling. Verify dependency sources, record decisions, and retain regression tests so behavior can be checked after each change.']
  ]],
  [['Bibliografía', 'References'], []],
  [['Anexos', 'Appendices'], [
    ['Instrumentos preparados para la revisión del equipo. Las fichas se pueden imprimir y completar durante la práctica.',
     'Materials prepared for the team review. The worksheets can be printed and completed during the exercise.']
  ]]
];

export const references = [
  ['MITRE.', ['(s. f.).', '(n.d.).'], 'Common Weakness Enumeration', 'https://cwe.mitre.org/'],
  ['OWASP Foundation.', ['(2021).', '(2021).'], 'OWASP Top 10:2021', 'https://owasp.org/Top10/2021/'],
  ['Pearce, H., Ahmad, B., Tan, B., Dolan-Gavitt, B., & Karri, R.', ['(2022).', '(2022).'], 'Asleep at the keyboard? Assessing the security of GitHub Copilot’s code contributions', 'https://doi.org/10.1109/SP46214.2022.9833571', '2022 IEEE Symposium on Security and Privacy (SP)', '754–768', 'IEEE.'],
  ['Perry, N., Srivastava, M., Kumar, D., & Boneh, D.', ['(2023).', '(2023).'], 'Do users write more insecure code with AI assistants?', 'https://doi.org/10.1145/3576915.3623157', 'Proceedings of the 2023 ACM SIGSAC Conference on Computer and Communications Security', '2785–2799', 'Association for Computing Machinery.'],
  ['Souppaya, M., Scarfone, K., & Dodson, D.', ['(2022).', '(2022).'], 'Secure Software Development Framework (SSDF) version 1.1: Recommendations for mitigating the risk of software vulnerabilities (NIST SP 800-218)', 'https://doi.org/10.6028/NIST.SP.800-218']
];

export const figures = {
  0: {
    file: 'copilot-review.webp',
    alt: ['Visual Studio Code muestra los cambios propuestos por Copilot, con controles para aceptar o descartar la edición.',
          'Visual Studio Code shows changes proposed by Copilot, with controls to accept or discard the edit.'],
    caption: ['Figura 1. Copilot propone una modificación y añade una dependencia. La vista de cambios permite revisar ambas decisiones antes de aceptar.',
              'Figure 1. Copilot proposes a change and adds a dependency. The diff view lets the developer review both decisions before accepting.'],
    source: 'https://github.com/microsoft/vscode-docs/blob/dcd21f536582bd684557674d4d68407ec8030dea/blogs/2024/11/12/copilot-edits.webp',
  },
  7: {
    file: 'cover.webp',
    alt: ['Depurador de Visual Studio Code pausado en una línea de Python, con variables y pila de llamadas visibles.',
          'Visual Studio Code debugger paused on a line of Python, with variables and the call stack visible.'],
    caption: ['Figura 2. El depurador permite observar variables y el estado del programa durante la ejecución. Se puede combinar con pruebas para verificar el comportamiento.',
              'Figure 2. The debugger shows variables and program state at runtime. It can be combined with tests to verify behavior.'],
    source: 'https://github.com/microsoft/vscode-docs/blob/dcd21f536582bd684557674d4d68407ec8030dea/blogs/2020/07/27/13-debug-cropped.webp',
  },
};

export const appendices = [
  {
    title: ['Anexo A. Lista de verificación', 'Appendix A. Review checklist'],
    items: [
      ['Los permisos se verifican en el servidor.', 'Permissions are verified on the server.'],
      ['Se identificó qué datos se reciben, almacenan y publican.', 'The team identified which data is received, stored, and published.'],
      ['Se revisaron origen, versión y mantenimiento de las dependencias.', 'Dependency sources, versions, and maintenance were reviewed.'],
      ['El equipo puede explicar el cambio, probarlo y revertirlo.', 'The team can explain, test, and roll back the change.'],
    ],
  },
  {
    title: ['Anexo B. Ficha de hallazgo', 'Appendix B. Finding worksheet'],
    fields: [
      ['Componente y versión revisados', 'Component and version reviewed'],
      ['Origen de la propuesta y cambio evaluado', 'Source of the suggestion and change under review'],
      ['Comportamiento esperado y observado', 'Expected and observed behavior'],
      ['Impacto, corrección y evidencia de verificación', 'Impact, remediation, and verification evidence'],
    ],
  },
  {
    title: ['Anexo C. Protocolo de revisión', 'Appendix C. Review protocol'],
    steps: [
      ['Seleccionar un componente y escribir el requisito que debe cumplir.', 'Select a component and write down the requirement it must meet.'],
      ['Revisar permisos, datos y dependencias con la lista del anexo A.', 'Review permissions, data, and dependencies using Appendix A.'],
      ['Registrar la observación, comprobar la corrección y guardar evidencia sin datos personales.', 'Record the observation, verify the fix, and retain evidence without personal data.'],
    ],
  },
];
