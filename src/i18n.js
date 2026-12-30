// Sistema ligero de internacionalización (Español / Inglés) para SQLPractica

const STORAGE_KEY = 'sqlpractica_lang';

let currentLang = 'es';

export function initLang() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'es') {
      currentLang = saved;
    }
  } catch {
    currentLang = 'es';
  }
  document.documentElement.lang = currentLang;
  return currentLang;
}

export function getLang() {
  return currentLang;
}

export function isEn(lang = currentLang) {
  return lang === 'en';
}

export function setLang(lang) {
  currentLang = lang === 'en' ? 'en' : 'es';
  try {
    localStorage.setItem(STORAGE_KEY, currentLang);
  } catch {
    // ignore storage errors
  }
  document.documentElement.lang = currentLang;
  return currentLang;
}

export function toggleLang() {
  return setLang(currentLang === 'es' ? 'en' : 'es');
}

export function localeCode(lang = currentLang) {
  return lang === 'en' ? 'en-US' : 'es-ES';
}

const DICT = {
  es: {
    pageTitle: 'SQLPractica — Practica SQL con tu propia base de datos',
    tagline: 'Aprende SQL practicando con tu propia base de datos.',
    brandTitle: 'Ir a la introducción',
    navLessons: 'Lecciones',
    navLessonsTitle: 'Lista de lecciones',
    navDbTitle: 'Cambiar o subir base de datos',
    navConsole: 'Consola',
    navConsoleTitle: 'Consola Libre SQL',
    navThemeTitle: 'Cambiar tema claro/oscuro',
    navLangTitle: 'Switch to English',
    navLangLabel: 'EN',
    themeDark: 'Oscuro',
    themeLight: 'Claro',
    loading: 'Cargando...',
    initSqlite: 'Inicializando motor SQLite en el navegador...',
    yourProgress: 'Tu progreso',
    newVariants: 'Nuevas variantes',
    newVariantsTitle: 'Generar nuevas variantes de ejercicios',
    resetProgress: 'Reiniciar progreso',
    coreLessons: 'Plan de Lecciones',
    advancedTopics: 'Temas Intermedios',
    outerFooter: 'SQLPractica · Procesamiento 100% local en tu navegador (SQLite WASM)',
    modalTitle: 'Cargar base de datos',
    close: 'Cerrar',
    dropzoneTitle: 'Arrastra tu archivo aquí o haz clic para seleccionarlo',
    dropzoneSub: 'Procesamiento 100% local en el navegador. Tus datos nunca salen de tu equipo.',
    demoDivider: 'Bases de datos predeterminadas',
    loadingDemo: 'Cargando base de datos de demostración...',
    analyzingUpload: 'Analizando tu base de datos y generando ejercicios personalizados...',
    initError: 'Error inicializando SQLite WASM:',

    // Footer
    backToLessons: '← Volver a las lecciones',
    tempSandbox: 'Modo sandbox temporal',
    footerNewVariants: '↻ Nuevas variantes',
    databaseLabel: 'Base de datos:',

    // Overview (Lesson 0)
    importWarnings: 'Avisos de importación:',
    detectedRels: 'Relaciones detectadas entre tablas',
    inferred: '(inferida)',
    readyDemos: 'Bases de datos listas para practicar',
    activeBadge: 'Activa',
    startLesson1: 'Comenzar Lección 1: Consultas SELECT ›',
    uploadMyDb: 'Subir mi propia base de datos',
    detectedTables: 'Tablas y columnas detectadas',

    // Exercise view
    resultTab: 'Resultado',
    tableTabPrefix: 'Tabla:',
    sandboxManualBadge: 'Modo Sandbox · ejecución manual',
    exerciseHeading: 'Ejercicio {n} — Practica en vivo',
    runToSeeResults: 'Ejecuta una consulta para ver los resultados aquí.',
    editorAria: 'Editor de consultas SQL',
    editorPlaceholder: 'Escribe tu consulta SQL aquí...',
    liveEval: 'Evaluar al escribir',
    ctrlEnterHint: 'Ctrl+Enter para ejecutar',
    reset: 'Reiniciar',
    run: 'Ejecutar',
    runShortcut: 'Ejecutar (Ctrl+Enter)',
    insertLabel: 'Insertar:',
    tasksAria: 'Tareas de la lección',
    tasksTitle: 'Tareas',
    continueBtn: 'Continuar: {title} ›',
    skipBtn: 'Saltar a {title} ›',
    finishAllBtn: 'Ir a Consola Libre SQL ›',
    noAutoTasks: 'No se pudieron generar tareas automáticas para esta lección con el esquema actual.',
    stuckPrompt: '¿Atascado?',
    showHint: 'Ver pista',
    hideHint: 'Ocultar pista',
    showSolution: 'Ver solución',
    hideSolution: 'Ocultar solución',
    hintLabel: 'Pista:',
    solutionLabel: 'Solución:',
    loadInEditor: 'Cargar en editor',

    // Table preview & banners
    emptyTable: 'La tabla está vacía.',
    writeAndRun: 'Escribe tu consulta SQL y ejecútala para ver los resultados.',
    sqlErrorPrev: 'Error SQL · vista previa anterior',
    sqlErrorShort: 'Error SQL',
    checkErrorBelow: 'Revisa el mensaje de error debajo de la tabla.',
    noOutputRows: 'Sentencia ejecutada sin filas de salida.',
    showingFirst: 'Mostrando las primeras {max} de {total} filas.',
    zeroRowsReturned: '0 filas devueltas.',
    sqlErrorPrefix: 'Error SQL:',

    // Playground
    pgTitle: 'Consola Libre SQL',
    pgIntro: 'Experimenta libremente con consultas <code>SELECT</code>, <code>JOIN</code>, <code>CTE (WITH)</code>, funciones de ventana o modificaciones <code>INSERT / UPDATE / DELETE</code> sobre una copia temporal de tu base de datos.',
    pgQueryLabel: 'Consulta SQL',
    pgRestoreDb: 'Restaurar BD',
    pgExportCsv: 'Exportar CSV',
    pgExploreTable: 'Explorar tabla:',
    pgResultLabel: 'Resultado',
    pgRunPrompt: 'Pulsa Ejecutar (o Ctrl+Enter) para correr tu consulta.',
    pgErrorShort: 'Error',
    pgNoRows: 'Consulta completada sin filas de salida.',
    pgRestored: '✓ Copia temporal restaurada al estado original.',
    pgCsvFilename: 'resultado_sql.csv',
  },
  en: {
    pageTitle: 'SQLPractica — Practice SQL with your own database',
    tagline: 'Learn SQL interactively with your own database.',
    brandTitle: 'Go to introduction',
    navLessons: 'Lessons',
    navLessonsTitle: 'Lessons menu',
    navDbTitle: 'Change or upload database',
    navConsole: 'Console',
    navConsoleTitle: 'Free SQL Console',
    navThemeTitle: 'Toggle light/dark theme',
    navLangTitle: 'Cambiar a Español',
    navLangLabel: 'ES',
    themeDark: 'Dark',
    themeLight: 'Light',
    loading: 'Loading...',
    initSqlite: 'Initializing SQLite engine in your browser...',
    yourProgress: 'Your progress',
    newVariants: 'New variants',
    newVariantsTitle: 'Generate new exercise variants',
    resetProgress: 'Reset progress',
    coreLessons: 'Lesson Plan',
    advancedTopics: 'Intermediate Topics',
    outerFooter: 'SQLPractica · 100% local processing in your browser (SQLite WASM)',
    modalTitle: 'Load database',
    close: 'Close',
    dropzoneTitle: 'Drag your file here or click to browse',
    dropzoneSub: '100% local browser processing. Your data never leaves your device.',
    demoDivider: 'Built-in sample databases',
    loadingDemo: 'Loading sample database...',
    analyzingUpload: 'Analyzing your database and generating custom exercises...',
    initError: 'Error initializing SQLite WASM:',

    // Footer
    backToLessons: '← Back to lessons',
    tempSandbox: 'Temporary sandbox mode',
    footerNewVariants: '↻ New variants',
    databaseLabel: 'Database:',

    // Overview (Lesson 0)
    importWarnings: 'Import warnings:',
    detectedRels: 'Detected table relationships',
    inferred: '(inferred)',
    readyDemos: 'Ready-to-use sample databases',
    activeBadge: 'Active',
    startLesson1: 'Start Lesson 1: SELECT Queries ›',
    uploadMyDb: 'Upload my own database',
    detectedTables: 'Detected tables and columns',

    // Exercise view
    resultTab: 'Result',
    tableTabPrefix: 'Table:',
    sandboxManualBadge: 'Sandbox Mode · manual run',
    exerciseHeading: 'Exercise {n} — Live practice',
    runToSeeResults: 'Run a query to view results here.',
    editorAria: 'SQL query editor',
    editorPlaceholder: 'Write your SQL query here...',
    liveEval: 'Evaluate as you type',
    ctrlEnterHint: 'Ctrl+Enter to run',
    reset: 'Reset',
    run: 'Run',
    runShortcut: 'Run (Ctrl+Enter)',
    insertLabel: 'Insert:',
    tasksAria: 'Lesson tasks',
    tasksTitle: 'Tasks',
    continueBtn: 'Continue: {title} ›',
    skipBtn: 'Skip to {title} ›',
    finishAllBtn: 'Go to Free SQL Console ›',
    noAutoTasks: 'Could not generate automatic tasks for this lesson with the current schema.',
    stuckPrompt: 'Stuck?',
    showHint: 'View hint',
    hideHint: 'Hide hint',
    showSolution: 'View solution',
    hideSolution: 'Hide solution',
    hintLabel: 'Hint:',
    solutionLabel: 'Solution:',
    loadInEditor: 'Load in editor',

    // Table preview & banners
    emptyTable: 'This table is empty.',
    writeAndRun: 'Write your SQL query and run it to view results.',
    sqlErrorPrev: 'SQL Error · previous preview',
    sqlErrorShort: 'SQL Error',
    checkErrorBelow: 'Check the error message below the table.',
    noOutputRows: 'Statement executed with no output rows.',
    showingFirst: 'Showing first {max} of {total} rows.',
    zeroRowsReturned: '0 rows returned.',
    sqlErrorPrefix: 'SQL Error:',

    // Playground
    pgTitle: 'Free SQL Console',
    pgIntro: 'Experiment freely with <code>SELECT</code>, <code>JOIN</code>, <code>CTE (WITH)</code>, window functions, or <code>INSERT / UPDATE / DELETE</code> statements on a temporary copy of your database.',
    pgQueryLabel: 'SQL Query',
    pgRestoreDb: 'Restore DB',
    pgExportCsv: 'Export CSV',
    pgExploreTable: 'Explore table:',
    pgResultLabel: 'Result',
    pgRunPrompt: 'Click Run (or press Ctrl+Enter) to execute your query.',
    pgErrorShort: 'Error',
    pgNoRows: 'Query completed with no output rows.',
    pgRestored: '✓ Temporary copy restored to original state.',
    pgCsvFilename: 'sql_result.csv',
  },
};

export function t(key, params = null, lang = currentLang) {
  const table = DICT[lang] || DICT.es;
  let str = table[key] ?? DICT.es[key] ?? key;
  if (params) {
    for (const [k, v] of Object.entries(params)) {
      str = str.replaceAll(`{${k}}`, String(v));
    }
  }
  return str;
}

export function fmtCount(count, singularEs, pluralEs, singularEn, pluralEn, lang = currentLang) {
  const formatted = Number(count).toLocaleString(localeCode(lang));
  if (lang === 'en') {
    return `${formatted} ${count === 1 ? singularEn : pluralEn}`;
  }
  return `${formatted} ${count === 1 ? singularEs : pluralEs}`;
}

export function fmtProgress(done, total, pct, lang = currentLang) {
  return lang === 'en'
    ? `${done} / ${total} tasks (${pct}%)`
    : `${done} / ${total} tareas (${pct}%)`;
}

export function fmtCompleted(done, total, lang = currentLang) {
  return lang === 'en' ? `${done}/${total} completed` : `${done}/${total} completadas`;
}

export function fmtShowingRows(shown, total, lang = currentLang) {
  if (lang === 'en') {
    return `${shown < total ? `Showing ${shown} of ` : ''}${total} ${total === 1 ? 'row' : 'rows'}`;
  }
  return `${shown < total ? `Mostrando ${shown} de ` : ''}${total} ${total === 1 ? 'fila' : 'filas'}`;
}
