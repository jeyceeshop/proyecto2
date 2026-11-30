export const question = [
  '¿Qué riesgos surgen cuando los desarrolladores confían demasiado en el código generado por IA?',
  'What risks arise when developers rely too heavily on AI-generated code?'
];

export const chapters = [
  [['Introducción', 'Introduction'], [
    ['La inteligencia artificial generativa puede proponer fragmentos de software a partir de instrucciones en lenguaje natural. Este proyecto estudia el riesgo de incorporar esas propuestas sin suficiente revisión y examina cómo evaluar su seguridad antes de integrarlas.',
     'Generative AI can propose software snippets from natural-language instructions. This project studies the risks of adopting those suggestions with insufficient review and explores how to assess their security before integration.']
  ]],
  [['Planteamiento del problema', 'Problem statement'], [
    ['Tema de la guía. ¿Puede una inteligencia artificial crear software que ni siquiera sus creadores puedan proteger?',
     'Topic from the project guide. Can artificial intelligence create software that even its creators cannot protect?'],
    ['Un fragmento puede funcionar en una demostración y fallar en condiciones que el desarrollador no probó. Si la revisión se limita a comprobar el resultado esperado, pueden pasar inadvertidos problemas de autorización, manejo de datos personales o uso de dependencias.',
     'A snippet can work in a demonstration and fail under conditions the developer did not test. A review that only checks expected output can overlook authorization, personal data handling, or dependency issues.']
  ]],
  [['Pregunta de investigación', 'Research question'], [question]],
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
    ['Propuesta. Realizar una revisión documental de fuentes públicas, definir criterios de evaluación y registrar la evidencia que respalda cada observación. Comparar qué categorías cubre cada herramienta y documentar sus limitaciones.',
     'Proposal. Review public sources, define evaluation criteria, and record the evidence supporting each observation. Compare the categories covered by each tool and document its limitations.']
  ]],
  [['Análisis de los riesgos del código generado por IA', 'Risk analysis of AI-generated code'], [
    ['Una revisión defensiva puede examinar quién tiene acceso a cada recurso, cómo se validan los datos, dónde se almacenan los secretos y qué bibliotecas se incorporan. Estas categorías sirven para guiar el análisis del equipo.',
     'A defensive review can examine who can access each resource, how data is validated, where secrets are stored, and which libraries are introduced. These categories guide the team’s analysis.']
  ]],
  [['Resultados y discusión', 'Results and discussion'], [
    ['Pendiente de la evaluación del equipo y de las evidencias que respalden los resultados.',
     'Pending the team’s evaluation and the evidence supporting the results.']
  ]],
  [['Conclusiones', 'Conclusions'], [
    ['Pendientes del análisis y la discusión de los resultados.',
     'Pending analysis and discussion of the results.']
  ]],
  [['Recomendaciones', 'Recommendations'], [
    ['Recomendaciones preliminares. Revisar los cambios antes de integrarlos, verificar las dependencias propuestas y comprobar que los permisos y el manejo de datos sean adecuados para el proyecto.',
     'Preliminary recommendations. Review changes before integration, verify suggested dependencies, and check that permissions and data handling are appropriate for the project.']
  ]],
  [['Bibliografía', 'References'], []],
  [['Anexos', 'Appendices'], [
    ['Pendiente de incorporar los anexos confirmados por el equipo.',
     'Pending the appendices confirmed by the team.']
  ]]
];

export const references = [
  ['MITRE.', ['(s. f.).', '(n.d.).'], 'Common Weakness Enumeration', 'https://cwe.mitre.org/'],
  ['OWASP Foundation.', ['(2021).', '(2021).'], 'OWASP Top 10:2021', 'https://owasp.org/Top10/2021/'],
  ['Souppaya, M., Scarfone, K., & Dodson, D.', ['(2022).', '(2022).'], 'Secure Software Development Framework (SSDF) version 1.1: Recommendations for mitigating the risk of software vulnerabilities (NIST SP 800-218)', 'https://doi.org/10.6028/NIST.SP.800-218']
];
