// Controlador principal de SQLPractica

import { DEMO_DATABASES } from './demos.js';
import {
  initSqlEngine,
  loadDatabaseFromFiles,
  loadDatabaseFromSqlText,
  cloneDatabase,
} from './db-loader.js';
import { analyzeDatabase, quoteIdent } from './schema-analyzer.js';
import { generateCurriculum } from './exercise-generator.js';
import {
  evaluateSelectLesson,
  evaluateDmlTask,
  runPlaygroundQuery,
} from './validator.js';
import {
  initLang,
  isEn,
  toggleLang,
  t,
  fmtCount,
  fmtProgress,
  fmtCompleted,
  fmtShowingRows,
} from './i18n.js';

const state = {
  db: null,
  playgroundDb: null,
  snapshot: null,
  schema: null,
  activeDemoId: null,
  lessons: [],
  seed: 1,
  currentView: 'lesson', // 'lesson' | 'playground'
  currentLessonId: 'lesson-0',
  activeTaskId: null,
  activeTableTab: '_result',
  liveMode: true,
  showHint: false,
  showSolution: false,
  completedTasks: new Set(),
  lastResult: null,
  lastValidTable: null,
  warnings: [],
  playgroundSql: '',
  playgroundResult: null,
  debounceTimer: null,
};

const els = {
  brandBtn: document.getElementById('brandBtn'),
  lessonsMenuBtn: document.getElementById('lessonsMenuBtn'),
  lessonsPopover: document.getElementById('lessonsPopover'),
  navProgressChip: document.getElementById('navProgressChip'),
  sidebarNav: document.getElementById('sidebarNav'),
  mainContent: document.getElementById('mainContent'),
  sheetFooter: document.getElementById('sheetFooter'),
  activeDbName: document.getElementById('activeDbName'),
  progressText: document.getElementById('progressText'),
  progressFill: document.getElementById('progressFill'),
  openUploadBtn: document.getElementById('openUploadBtn'),
  regenExercisesBtn: document.getElementById('regenExercisesBtn'),
  openPlaygroundBtn: document.getElementById('openPlaygroundBtn'),
  langToggleBtn: document.getElementById('langToggleBtn'),
  langToggleLabel: document.getElementById('langToggleLabel'),
  themeToggleBtn: document.getElementById('themeToggleBtn'),
  themeToggleLabel: document.getElementById('themeToggleLabel'),
  resetProgressBtn: document.getElementById('resetProgressBtn'),
  uploadModal: document.getElementById('uploadModal'),
  closeUploadModalBtn: document.getElementById('closeUploadModalBtn'),
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('fileInput'),
  uploadFeedback: document.getElementById('uploadFeedback'),
  demoCards: document.getElementById('demoCards'),
};

function escHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getDemoTitle(demo) {
  return isEn() && demo.nameEn ? demo.nameEn : demo.name;
}

function getDemoDesc(demo) {
  return isEn() && demo.descriptionEn ? demo.descriptionEn : demo.description;
}

function getActiveDbDisplayName() {
  if (state.activeDemoId && DEMO_DATABASES[state.activeDemoId]) {
    return getDemoTitle(DEMO_DATABASES[state.activeDemoId]);
  }
  return state.schema?.dbName || t('loading');
}

function progressStorageKey() {
  return `sqlpractica_progress_${state.schema?.fingerprint || 'default'}`;
}

function loadProgress() {
  try {
    const raw = localStorage.getItem(progressStorageKey());
    state.completedTasks = new Set(raw ? JSON.parse(raw) : []);
  } catch {
    state.completedTasks = new Set();
  }
}

function saveProgress() {
  try {
    localStorage.setItem(progressStorageKey(), JSON.stringify([...state.completedTasks]));
  } catch {
    // ignore storage errors
  }
}

function updateThemeButtonLabel() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  if (els.themeToggleLabel) {
    els.themeToggleLabel.textContent = current === 'dark' ? t('themeLight') : t('themeDark');
  }
}

function initTheme() {
  const saved = localStorage.getItem('sqlpractica_theme') || 'light';
  document.documentElement.setAttribute('data-theme', saved);
  updateThemeButtonLabel();
}

function toggleTheme() {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  const next = current === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('sqlpractica_theme', next);
  updateThemeButtonLabel();
}

function applyStaticTranslations() {
  document.title = t('pageTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = t(el.dataset.i18n);
  });

  if (els.brandBtn) els.brandBtn.title = t('brandTitle');
  if (els.lessonsMenuBtn) els.lessonsMenuBtn.title = t('navLessonsTitle');
  if (els.openUploadBtn) els.openUploadBtn.title = t('navDbTitle');
  if (els.openPlaygroundBtn) els.openPlaygroundBtn.title = t('navConsoleTitle');
  if (els.themeToggleBtn) {
    els.themeToggleBtn.title = t('navThemeTitle');
    els.themeToggleBtn.setAttribute('aria-label', t('navThemeTitle'));
  }
  if (els.langToggleBtn) {
    els.langToggleBtn.title = t('navLangTitle');
  }
  if (els.langToggleLabel) {
    els.langToggleLabel.textContent = t('navLangLabel');
  }
  if (els.regenExercisesBtn) els.regenExercisesBtn.title = t('newVariantsTitle');
  if (els.closeUploadModalBtn) els.closeUploadModalBtn.setAttribute('aria-label', t('close'));

  updateThemeButtonLabel();
  if (els.activeDbName) {
    els.activeDbName.textContent = getActiveDbDisplayName();
  }
}

function handleLanguageToggle() {
  const prevSql = document.getElementById('sqlEditor')?.value;
  const prevPgSql = document.getElementById('pgEditor')?.value;
  const prevTaskId = state.activeTaskId;
  const prevShowHint = state.showHint;
  const prevShowSolution = state.showSolution;
  const prevTab = state.activeTableTab;

  toggleLang();
  applyStaticTranslations();
  renderDemoCards();

  if (!state.db || !state.schema) return;

  state.schema.displayName = getActiveDbDisplayName();
  state.lessons = generateCurriculum(state.db, state.schema, state.seed);
  renderSidebar();

  if (state.currentView === 'playground') {
    if (typeof prevPgSql === 'string') state.playgroundSql = prevPgSql;
    openPlayground();
    return;
  }

  const lesson = getCurrentLesson();
  if (!lesson) return;

  state.activeTaskId = prevTaskId || lesson.tasks[0]?.id || null;
  state.showHint = prevShowHint;
  state.showSolution = prevShowSolution;
  state.activeTableTab = prevTab;

  if (lesson.isOverview) {
    renderOverviewLesson(lesson);
  } else {
    renderExerciseLesson(lesson);
    const editor = document.getElementById('sqlEditor');
    if (editor && typeof prevSql === 'string') {
      editor.value = prevSql;
    }
    if (lesson.mode === 'select' && editor) {
      executeCurrentLessonQuery(editor.value, false);
    } else {
      renderTablePreview();
      renderStatusBanner();
    }
  }
  renderSheetFooter();
}

function setLessonsMenuOpen(open) {
  if (!els.lessonsPopover || !els.lessonsMenuBtn) return;
  els.lessonsPopover.classList.toggle('hidden', !open);
  els.lessonsMenuBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
}

function toggleLessonsMenu() {
  const isHidden = els.lessonsPopover?.classList.contains('hidden');
  setLessonsMenuOpen(Boolean(isHidden));
}

async function activateDatabase({ db, snapshot, name, warnings = [] }, seed = 1, demoId = null) {
  if (state.db) state.db.close();
  if (state.playgroundDb) state.playgroundDb.close();

  state.db = db;
  state.snapshot = snapshot;
  state.playgroundDb = await cloneDatabase(snapshot);
  state.warnings = warnings;
  state.seed = seed;
  state.activeDemoId = demoId;
  state.schema = analyzeDatabase(db, name);
  state.schema.displayName = getActiveDbDisplayName();
  state.lessons = generateCurriculum(db, state.schema, seed);
  loadProgress();

  els.activeDbName.textContent = getActiveDbDisplayName();
  state.currentView = 'lesson';
  state.currentLessonId = 'lesson-0';
  state.lastValidTable = null;
  state.playgroundSql = state.schema.rankedTables[0]
    ? `SELECT * FROM ${quoteIdent(state.schema.rankedTables[0].name)} LIMIT 20;`
    : "SELECT name FROM sqlite_master WHERE type = 'table';";
  state.playgroundResult = null;

  renderSidebar();
  selectLesson('lesson-0');
}

function getCurrentLesson() {
  return state.lessons.find((l) => l.id === state.currentLessonId) || state.lessons[0];
}

function getPrevLesson(currentId) {
  const idx = state.lessons.findIndex((l) => l.id === currentId);
  if (idx <= 0) return null;
  return state.lessons[idx - 1];
}

function getNextLesson(currentId) {
  const idx = state.lessons.findIndex((l) => l.id === currentId);
  if (idx === -1 || idx + 1 >= state.lessons.length) return null;
  return state.lessons[idx + 1];
}

function getLessonCompletion(lesson) {
  const total = lesson.tasks.length;
  const done = lesson.tasks.filter((tItem) => state.completedTasks.has(tItem.id)).length;
  return { done, total, isComplete: total > 0 && done === total };
}

function updateGlobalProgress() {
  let total = 0;
  let done = 0;
  for (const lesson of state.lessons) {
    total += lesson.tasks.length;
    done += lesson.tasks.filter((tItem) => state.completedTasks.has(tItem.id)).length;
  }
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  els.progressText.textContent = fmtProgress(done, total, pct);
  els.progressFill.style.width = `${pct}%`;
  if (els.navProgressChip) {
    els.navProgressChip.textContent = `${done}/${total}`;
  }
}

function renderSidebar() {
  updateGlobalProgress();

  if (els.openPlaygroundBtn) {
    els.openPlaygroundBtn.classList.toggle('active', state.currentView === 'playground');
  }

  const coreLessons = state.lessons.filter((l) => l.category === 'core');
  const advLessons = state.lessons.filter((l) => l.category === 'advanced');

  const renderGroup = (title, items) => {
    const htmlItems = items
      .map((lesson) => {
        const { done, total, isComplete } = getLessonCompletion(lesson);
        const isActive = state.currentView === 'lesson' && state.currentLessonId === lesson.id;
        return `
          <button class="lesson-nav-item ${isActive ? 'active' : ''} ${isComplete ? 'completed' : ''}" type="button" data-lesson-id="${lesson.id}">
            <span class="lesson-num">${isComplete ? '✓' : escHtml(lesson.number)}</span>
            <span class="lesson-nav-title">${escHtml(lesson.shortTitle)}</span>
            ${total > 0 ? `<span class="lesson-nav-count">${done}/${total}</span>` : ''}
          </button>
        `;
      })
      .join('');
    return `<div class="nav-section-label">${title}</div>${htmlItems}`;
  };

  els.sidebarNav.innerHTML =
    renderGroup(t('coreLessons'), coreLessons) +
    renderGroup(t('advancedTopics'), advLessons);

  els.sidebarNav.querySelectorAll('[data-lesson-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.currentView = 'lesson';
      setLessonsMenuOpen(false);
      selectLesson(btn.dataset.lessonId);
    });
  });
}

function renderSheetFooter() {
  if (!els.sheetFooter) return;

  if (state.currentView === 'playground') {
    els.sheetFooter.innerHTML = `
      <div class="footer-nav-links">
        <button class="footer-nav-btn" type="button" id="footerBackLessons">${escHtml(t('backToLessons'))}</button>
      </div>
      <span>${escHtml(t('tempSandbox'))}</span>
    `;
    document.getElementById('footerBackLessons')?.addEventListener('click', () => {
      selectLesson(state.currentLessonId || 'lesson-0');
    });
    return;
  }

  const lesson = getCurrentLesson();
  if (!lesson) {
    els.sheetFooter.innerHTML = '';
    return;
  }

  const prev = getPrevLesson(lesson.id);
  const next = getNextLesson(lesson.id);

  const navParts = [];
  if (prev) {
    navParts.push(`<button class="footer-nav-btn" type="button" id="footerPrevBtn">← ${escHtml(prev.shortTitle)}</button>`);
  }
  if (prev && next) {
    navParts.push('<span class="footer-nav-sep">|</span>');
  }
  if (next) {
    navParts.push(`<button class="footer-nav-btn" type="button" id="footerNextBtn">${escHtml(next.shortTitle)} →</button>`);
  }

  els.sheetFooter.innerHTML = `
    <div class="footer-nav-links">${navParts.join('')}</div>
    ${
      !lesson.isOverview
        ? `<button class="link-btn link-btn-muted" type="button" id="footerRegenBtn" title="${escHtml(t('newVariantsTitle'))}">${escHtml(t('footerNewVariants'))}</button>`
        : `<span>${escHtml(t('databaseLabel'))} <strong>${escHtml(getActiveDbDisplayName())}</strong></span>`
    }
  `;

  document.getElementById('footerPrevBtn')?.addEventListener('click', () => prev && selectLesson(prev.id));
  document.getElementById('footerNextBtn')?.addEventListener('click', () => next && selectLesson(next.id));
  document.getElementById('footerRegenBtn')?.addEventListener('click', regenerateExercises);
}

function regenerateExercises() {
  if (!state.db || !state.schema) return;
  state.seed += 1;
  state.lessons = generateCurriculum(state.db, state.schema, state.seed);
  setLessonsMenuOpen(false);
  renderSidebar();
  if (state.currentView === 'lesson') {
    selectLesson(state.currentLessonId);
  }
}

function selectLesson(lessonId) {
  state.currentView = 'lesson';
  state.currentLessonId = lessonId;
  state.showHint = false;
  state.showSolution = false;
  state.lastResult = null;
  state.lastValidTable = null;
  state.activeTableTab = '_result';

  const lesson = getCurrentLesson();
  if (!lesson) return;

  const firstPending = lesson.tasks.find((tItem) => !state.completedTasks.has(tItem.id));
  state.activeTaskId = firstPending ? firstPending.id : lesson.tasks[0]?.id || null;
  state.liveMode = lesson.mode === 'select';

  renderSidebar();
  if (lesson.isOverview) {
    renderOverviewLesson(lesson);
  } else {
    renderExerciseLesson(lesson);
    if (lesson.mode === 'select' && lesson.defaultQuery) {
      executeCurrentLessonQuery(lesson.defaultQuery, false);
    } else if (lesson.mode === 'dml' && lesson.focusTables[0]) {
      state.activeTableTab = lesson.focusTables[0];
      renderTablePreview();
    }
  }
  renderSheetFooter();
  window.scrollTo({ top: 0, behavior: 'auto' });
}

function renderOverviewLesson(lesson) {
  const schema = state.schema;
  const warningsHtml = state.warnings.length
    ? `<div class="upload-warnings"><strong>${escHtml(t('importWarnings'))}</strong><ul>${state.warnings
        .map((w) => `<li>${escHtml(w)}</li>`)
        .join('')}</ul></div>`
    : '';

  const relsHtml = schema.relationships.length
    ? `<section class="lesson-section">
        <h2 class="section-heading">${escHtml(t('detectedRels'))}</h2>
        <div class="rel-list">
          ${schema.relationships
            .map(
              (r) =>
                `<span class="rel-pill">${escHtml(r.childTable)}.<strong>${escHtml(r.childCol)}</strong> → ${escHtml(
                  r.parentTable
                )}.<strong>${escHtml(r.parentCol)}</strong> ${r.explicit ? '' : `<em>${escHtml(t('inferred'))}</em>`}</span>`
            )
            .join('')}
        </div>
      </section>`
    : '';

  const tableCardsHtml = schema.tables
    .map(
      (tbl) => `
      <div class="schema-table-card">
        <div class="schema-table-head">
          <span class="schema-table-name">${escHtml(tbl.name)}</span>
          <span class="schema-table-rows">${fmtCount(tbl.rowCount, 'fila', 'filas', 'row', 'rows')}</span>
        </div>
        <ul class="schema-cols-list">
          ${tbl.columns
            .map(
              (c) => `
            <li>
              <span class="col-name-wrap">
                <span>${escHtml(c.name)}</span>
                ${c.isPk ? '<span class="key-tag">PK</span>' : ''}
                ${c.fk ? '<span class="key-tag">FK</span>' : ''}
              </span>
              <span class="col-type-tag">${escHtml(c.declaredType)}${c.nullCount > 0 ? ' · NULL' : ''}</span>
            </li>`
            )
            .join('')}
        </ul>
      </div>
    `
    )
    .join('');

  const demoSwitchHtml = `
    <section>
      <h2 class="section-heading">${escHtml(t('readyDemos'))}</h2>
      <div class="demo-cards">
        ${Object.values(DEMO_DATABASES)
          .map((demo) => {
            const isActive = state.activeDemoId === demo.id || state.schema.dbName === demo.name;
            return `
              <button class="demo-card ${isActive ? 'is-active' : ''}" type="button" data-overview-demo="${demo.id}">
                <div class="demo-card-title">${escHtml(getDemoTitle(demo))} ${
                  isActive ? `<span class="badge badge-green" style="margin-left:6px;">${escHtml(t('activeBadge'))}</span>` : ''
                }</div>
                <div class="demo-card-desc">${escHtml(getDemoDesc(demo))}</div>
              </button>
            `;
          })
          .join('')}
      </div>
    </section>
  `;

  els.mainContent.innerHTML = `
    <section class="lesson-section">
      <div class="lesson-header-row">
        <h1 class="lesson-title">${escHtml(lesson.title)}</h1>
        <span class="badge badge-blue">${fmtCount(schema.totalTables, 'tabla', 'tablas', 'table', 'tables')} · ${fmtCount(schema.totalRows, 'fila', 'filas', 'row', 'rows')}</span>
      </div>
      <div class="theory-body">${lesson.theoryHtml}</div>
      ${warningsHtml}
      <div class="overview-actions">
        <button class="btn btn-success" type="button" id="startLesson1Btn">${escHtml(t('startLesson1'))}</button>
        <button class="btn" type="button" id="overviewUploadBtn">${escHtml(t('uploadMyDb'))}</button>
      </div>
    </section>

    ${relsHtml}

    <section>
      <h2 class="section-heading">${escHtml(t('detectedTables'))}</h2>
      <div class="schema-grid">${tableCardsHtml}</div>
    </section>

    ${demoSwitchHtml}
  `;

  document.getElementById('startLesson1Btn')?.addEventListener('click', () => selectLesson('lesson-1'));
  document.getElementById('overviewUploadBtn')?.addEventListener('click', openUploadModal);
  els.mainContent.querySelectorAll('[data-overview-demo]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const demo = DEMO_DATABASES[btn.dataset.overviewDemo];
      if (!demo) return;
      const loaded = await loadDatabaseFromSqlText(demo.sql, demo.name);
      await activateDatabase(loaded, 1, demo.id);
    });
  });
}

function renderExerciseLesson(lesson) {
  const nextLesson = getNextLesson(lesson.id);
  const { done, total, isComplete } = getLessonCompletion(lesson);

  const tabsHtml = [
    `<button class="table-tab ${state.activeTableTab === '_result' ? 'active' : ''}" type="button" data-tab="_result">${escHtml(t('resultTab'))}</button>`,
    ...lesson.focusTables.map(
      (tName) =>
        `<button class="table-tab ${state.activeTableTab === tName ? 'active' : ''}" type="button" data-tab="${escHtml(tName)}">${escHtml(t('tableTabPrefix'))} ${escHtml(tName)}</button>`
    ),
  ].join('');

  const chipsParts = [];
  for (const tName of lesson.focusTables) {
    const tbl = state.schema.tableMap.get(tName);
    if (!tbl) continue;
    chipsParts.push(`<button class="schema-chip table-chip" type="button" data-insert="${escHtml(quoteIdent(tName))}">${escHtml(tName)}</button>`);
    for (const col of tbl.columns) {
      chipsParts.push(`<button class="schema-chip" type="button" data-insert="${escHtml(quoteIdent(col.name))}">${escHtml(col.name)}</button>`);
    }
  }

  const modeBadge =
    lesson.mode === 'dml'
      ? `<span class="badge badge-warn">${escHtml(t('sandboxManualBadge'))}</span>`
      : lesson.adaptedBadge
      ? `<span class="badge badge-warn">${escHtml(lesson.adaptedBadge)}</span>`
      : `<span class="badge ${isComplete ? 'badge-green' : 'badge-blue'}" id="lessonHeaderBadge">${escHtml(fmtCompleted(done, total))}</span>`;

  els.mainContent.innerHTML = `
    <section class="lesson-section">
      <div class="lesson-header-row">
        <h1 class="lesson-title">${escHtml(lesson.title)}</h1>
        ${modeBadge}
      </div>
      <div class="theory-body">${lesson.theoryHtml}</div>
    </section>

    <section class="exercise-box" aria-label="${escHtml(t('exerciseHeading', { n: lesson.number }))}">
      <div class="exercise-top-bar">
        <h2 class="exercise-heading">${escHtml(t('exerciseHeading', { n: lesson.number }))}</h2>
        <span class="table-meta" id="tableMeta"></span>
      </div>

      <div class="exercise-studio">
        <div class="studio-left">
          <div class="table-tabs-bar">
            <div class="table-tabs" id="tableTabs">${tabsHtml}</div>
          </div>
          <div class="datatable-wrap" id="datatableWrap">
            <div class="table-empty-state">${escHtml(t('runToSeeResults'))}</div>
          </div>
          <div id="statusBannerWrap"></div>

          <div class="editor-block">
            <div class="editor-container">
              <textarea class="sql-textarea" id="sqlEditor" spellcheck="false" aria-label="${escHtml(t('editorAria'))}" placeholder="${escHtml(t('editorPlaceholder'))}">${escHtml(
                lesson.defaultQuery || ''
              )}</textarea>
            </div>
            <div class="editor-controls-bar">
              <div class="editor-controls-left">
                ${
                  lesson.mode === 'select'
                    ? `<label class="toggle-live"><input type="checkbox" id="liveToggle" ${state.liveMode ? 'checked' : ''} /> ${escHtml(t('liveEval'))}</label>`
                    : `<span class="table-meta">${escHtml(t('ctrlEnterHint'))}</span>`
                }
              </div>
              <div class="editor-controls-right">
                <button class="link-btn link-btn-muted" type="button" id="resetQueryBtn">${escHtml(t('reset'))}</button>
                <button class="btn btn-primary btn-sm" type="button" id="runQueryBtn">${escHtml(t('run'))}</button>
              </div>
            </div>
            <div class="schema-chips">
              <span class="chip-label">${escHtml(t('insertLabel'))}</span>
              ${chipsParts.join('')}
            </div>
          </div>
        </div>

        <aside class="tasks-panel" aria-label="${escHtml(t('tasksAria'))}">
          <div class="tasks-header">
            <h3>${escHtml(t('tasksTitle'))}</h3>
            <span class="badge ${isComplete ? 'badge-green' : 'badge-blue'}" id="tasksCountBadge">${done}/${total}</span>
          </div>
          <ol class="tasks-list" id="tasksList"></ol>
          <div class="task-helpers" id="taskHelpers"></div>
          ${
            nextLesson
              ? `<button class="continue-bar ${isComplete ? 'ready' : ''}" type="button" id="nextLessonBtn">
                  ${escHtml(isComplete ? t('continueBtn', { title: nextLesson.shortTitle }) : t('skipBtn', { title: nextLesson.shortTitle }))}
                </button>`
              : `<button class="continue-bar ready" type="button" id="finishAllBtn">${escHtml(t('finishAllBtn'))}</button>`
          }
        </aside>
      </div>
    </section>
  `;

  bindExerciseEvents(lesson, nextLesson);
  renderTasksPanel(lesson);
}

function bindExerciseEvents(lesson, nextLesson) {
  const editor = document.getElementById('sqlEditor');
  const runBtn = document.getElementById('runQueryBtn');
  const resetBtn = document.getElementById('resetQueryBtn');
  const liveToggle = document.getElementById('liveToggle');

  if (liveToggle) {
    liveToggle.addEventListener('change', () => {
      state.liveMode = liveToggle.checked;
    });
  }

  editor.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      executeCurrentLessonQuery(editor.value, true);
    }
    if (e.key === 'Tab') {
      e.preventDefault();
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      editor.value = editor.value.slice(0, start) + '  ' + editor.value.slice(end);
      editor.selectionStart = editor.selectionEnd = start + 2;
    }
  });

  editor.addEventListener('input', () => {
    if (lesson.mode === 'select' && state.liveMode) {
      clearTimeout(state.debounceTimer);
      state.debounceTimer = setTimeout(() => {
        executeCurrentLessonQuery(editor.value, false);
      }, 220);
    }
  });

  runBtn.addEventListener('click', () => executeCurrentLessonQuery(editor.value, true));

  resetBtn.addEventListener('click', () => {
    editor.value = lesson.defaultQuery || '';
    if (lesson.mode === 'select') {
      executeCurrentLessonQuery(editor.value, false);
    } else {
      state.lastResult = null;
      state.lastValidTable = null;
      state.activeTableTab = lesson.focusTables[0] || '_result';
      renderTablePreview();
      renderStatusBanner();
    }
    editor.focus();
  });

  document.getElementById('tableTabs').querySelectorAll('.table-tab').forEach((tabBtn) => {
    tabBtn.addEventListener('click', () => {
      state.activeTableTab = tabBtn.dataset.tab;
      document.querySelectorAll('#tableTabs .table-tab').forEach((b) => b.classList.remove('active'));
      tabBtn.classList.add('active');
      renderTablePreview();
    });
  });

  document.querySelectorAll('.schema-chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      const text = chip.dataset.insert;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      editor.value = editor.value.slice(0, start) + text + editor.value.slice(end);
      editor.focus();
      editor.selectionStart = editor.selectionEnd = start + text.length;
      if (lesson.mode === 'select' && state.liveMode) {
        executeCurrentLessonQuery(editor.value, false);
      }
    });
  });

  document.getElementById('nextLessonBtn')?.addEventListener('click', () => {
    if (nextLesson) selectLesson(nextLesson.id);
  });

  document.getElementById('finishAllBtn')?.addEventListener('click', openPlayground);
}

async function executeCurrentLessonQuery(sql, isManualSubmit) {
  const lesson = getCurrentLesson();
  if (!lesson) return;

  state.activeTableTab = '_result';
  document.querySelectorAll('#tableTabs .table-tab').forEach((b) => {
    b.classList.toggle('active', b.dataset.tab === '_result');
  });

  if (lesson.mode === 'select') {
    const evalRes = evaluateSelectLesson(state.db, sql, lesson.tasks, state.activeTaskId);
    state.lastResult = evalRes;
    if (evalRes.ok && evalRes.columns.length > 0) {
      state.lastValidTable = {
        columns: evalRes.columns,
        values: evalRes.values,
        elapsedMs: evalRes.elapsedMs,
      };
    }

    let newlyCompleted = false;
    for (const taskId of evalRes.matchedTaskIds) {
      if (!state.completedTasks.has(taskId)) {
        state.completedTasks.add(taskId);
        newlyCompleted = true;
      }
    }

    if (newlyCompleted) {
      saveProgress();
      const nextPending = lesson.tasks.find((tItem) => !state.completedTasks.has(tItem.id));
      if (nextPending) {
        state.activeTaskId = nextPending.id;
        state.showHint = false;
        state.showSolution = false;
      }
      renderSidebar();
    }

    renderTablePreview();
    renderStatusBanner();
    renderTasksPanel(lesson);
  } else if (lesson.mode === 'dml') {
    if (!isManualSubmit) return;
    const activeTask = lesson.tasks.find((tItem) => tItem.id === state.activeTaskId) || lesson.tasks[0];
    if (!activeTask) return;

    const evalRes = await evaluateDmlTask(state.snapshot, sql, activeTask);
    state.lastResult = {
      ...evalRes,
      activeFeedback: { passed: evalRes.passed, feedback: evalRes.feedback },
    };
    if (evalRes.ok && evalRes.columns.length > 0) {
      state.lastValidTable = {
        columns: evalRes.columns,
        values: evalRes.values,
        elapsedMs: evalRes.elapsedMs,
      };
    }

    if (evalRes.passed && !state.completedTasks.has(activeTask.id)) {
      state.completedTasks.add(activeTask.id);
      saveProgress();
      const nextPending = lesson.tasks.find((tItem) => !state.completedTasks.has(tItem.id));
      if (nextPending) {
        state.activeTaskId = nextPending.id;
        state.showHint = false;
        state.showSolution = false;
      }
      renderSidebar();
    }

    renderTablePreview();
    renderStatusBanner();
    renderTasksPanel(lesson);
  }
}

function renderTablePreview() {
  const wrap = document.getElementById('datatableWrap');
  const meta = document.getElementById('tableMeta');
  if (!wrap || !meta) return;

  if (state.activeTableTab !== '_result') {
    const tName = state.activeTableTab;
    try {
      const res = state.db.exec(`SELECT * FROM ${quoteIdent(tName)} LIMIT 200;`);
      const total = state.schema.tableMap.get(tName)?.rowCount ?? 0;
      if (!res.length) {
        meta.textContent = fmtCount(total, 'fila', 'filas', 'row', 'rows');
        wrap.innerHTML = `<div class="table-empty-state">${escHtml(t('emptyTable'))}</div>`;
        return;
      }
      const { columns, values } = res[0];
      meta.textContent = fmtShowingRows(values.length, total);
      wrap.innerHTML = buildHtmlTable(columns, values);
    } catch (err) {
      wrap.innerHTML = `<div class="table-empty-state">${escHtml(err.message)}</div>`;
    }
    return;
  }

  const res = state.lastResult;
  if (!res) {
    meta.textContent = '';
    wrap.innerHTML = `<div class="table-empty-state">${escHtml(t('writeAndRun'))}</div>`;
    return;
  }

  if (!res.ok) {
    if (state.lastValidTable) {
      meta.textContent = t('sqlErrorPrev');
      wrap.innerHTML = buildHtmlTable(state.lastValidTable.columns, state.lastValidTable.values.slice(0, 200));
    } else {
      meta.textContent = t('sqlErrorShort');
      wrap.innerHTML = `<div class="table-empty-state">${escHtml(t('checkErrorBelow'))}</div>`;
    }
    return;
  }

  meta.textContent = `${fmtCount(res.values.length, 'fila', 'filas', 'row', 'rows')} · ${res.elapsedMs.toFixed(1)} ms`;
  if (res.columns.length === 0) {
    wrap.innerHTML = `<div class="table-empty-state">${escHtml(t('noOutputRows'))}</div>`;
    return;
  }

  const maxDisplay = 200;
  wrap.innerHTML =
    buildHtmlTable(res.columns, res.values.slice(0, maxDisplay)) +
    (res.values.length > maxDisplay
      ? `<div class="table-empty-state" style="padding:10px;">${escHtml(t('showingFirst', { max: maxDisplay, total: res.values.length }))}</div>`
      : '');
}

function buildHtmlTable(columns, rows) {
  const thead = `<thead><tr>${columns.map((c) => `<th>${escHtml(c)}</th>`).join('')}</tr></thead>`;
  const tbody = rows.length
    ? `<tbody>${rows
        .map(
          (row) =>
            `<tr>${row
              .map((cell) =>
                cell === null || cell === undefined
                  ? `<td><span class="null-badge">NULL</span></td>`
                  : `<td title="${escHtml(cell)}">${escHtml(cell)}</td>`
              )
              .join('')}</tr>`
        )
        .join('')}</tbody>`
    : `<tbody><tr><td colspan="${columns.length}" class="table-empty-state">${escHtml(t('zeroRowsReturned'))}</td></tr></tbody>`;
  return `<table class="datatable">${thead}${tbody}</table>`;
}

function renderStatusBanner() {
  const wrap = document.getElementById('statusBannerWrap');
  if (!wrap) return;
  const res = state.lastResult;
  if (!res) {
    wrap.innerHTML = '';
    return;
  }
  if (res.error) {
    wrap.innerHTML = `<div class="status-banner error">${escHtml(t('sqlErrorPrefix'))} ${escHtml(res.error)}</div>`;
    return;
  }
  if (res.activeFeedback) {
    if (res.activeFeedback.passed) {
      wrap.innerHTML = `<div class="status-banner success">✓ ${escHtml(res.activeFeedback.feedback)}</div>`;
    } else if (res.activeFeedback.feedback) {
      wrap.innerHTML = `<div class="status-banner hint">${escHtml(res.activeFeedback.feedback)}</div>`;
    } else {
      wrap.innerHTML = '';
    }
  } else {
    wrap.innerHTML = '';
  }
}

function renderTasksPanel(lesson) {
  const listEl = document.getElementById('tasksList');
  const helpersEl = document.getElementById('taskHelpers');
  const badgeEl = document.getElementById('tasksCountBadge');
  const headerBadgeEl = document.getElementById('lessonHeaderBadge');
  if (!listEl || !helpersEl) return;

  const { done, total, isComplete } = getLessonCompletion(lesson);
  if (badgeEl) {
    badgeEl.textContent = `${done}/${total}`;
    badgeEl.className = `badge ${isComplete ? 'badge-green' : 'badge-blue'}`;
  }
  if (headerBadgeEl) {
    headerBadgeEl.textContent = fmtCompleted(done, total);
    headerBadgeEl.className = `badge ${isComplete ? 'badge-green' : 'badge-blue'}`;
  }

  const nextBtn = document.getElementById('nextLessonBtn');
  if (nextBtn) {
    const nextLesson = getNextLesson(lesson.id);
    if (nextLesson) {
      nextBtn.className = `continue-bar ${isComplete ? 'ready' : ''}`;
      nextBtn.textContent = isComplete
        ? t('continueBtn', { title: nextLesson.shortTitle })
        : t('skipBtn', { title: nextLesson.shortTitle });
    }
  }

  if (lesson.tasks.length === 0) {
    listEl.innerHTML = `<li class="table-empty-state">${escHtml(t('noAutoTasks'))}</li>`;
    helpersEl.innerHTML = '';
    return;
  }

  listEl.innerHTML = lesson.tasks
    .map((task, idx) => {
      const isDone = state.completedTasks.has(task.id);
      const isActive = state.activeTaskId === task.id;
      return `
        <li class="task-item ${isDone ? 'done' : ''} ${isActive ? 'active' : ''}" data-task-id="${task.id}">
          <span class="task-check">${isDone ? '✓' : idx + 1}</span>
          <div class="task-body">${task.text}</div>
        </li>
      `;
    })
    .join('');

  listEl.querySelectorAll('.task-item').forEach((item) => {
    item.addEventListener('click', () => {
      state.activeTaskId = item.dataset.taskId;
      state.showHint = false;
      state.showSolution = false;
      renderTasksPanel(lesson);
      const editor = document.getElementById('sqlEditor');
      if (lesson.mode === 'select' && editor) {
        executeCurrentLessonQuery(editor.value, false);
      }
    });
  });

  const activeTask = lesson.tasks.find((tItem) => tItem.id === state.activeTaskId) || lesson.tasks[0];
  helpersEl.innerHTML = `
    <div class="helper-inline">
      ${escHtml(t('stuckPrompt'))}
      <button class="link-btn" type="button" id="toggleHintBtn">${escHtml(state.showHint ? t('hideHint') : t('showHint'))}</button>
      ·
      <button class="link-btn" type="button" id="toggleSolBtn">${escHtml(state.showSolution ? t('hideSolution') : t('showSolution'))}</button>
    </div>
    ${state.showHint ? `<div class="helper-box"><strong>${escHtml(t('hintLabel'))}</strong> ${activeTask.hint}</div>` : ''}
    ${
      state.showSolution
        ? `<div class="helper-box">
             <strong>${escHtml(t('solutionLabel'))}</strong>
             <pre><code>${escHtml(activeTask.solution)}</code></pre>
             <button class="btn btn-sm btn-primary" type="button" id="applySolBtn">${escHtml(t('loadInEditor'))}</button>
           </div>`
        : ''
    }
  `;

  document.getElementById('toggleHintBtn')?.addEventListener('click', () => {
    state.showHint = !state.showHint;
    renderTasksPanel(lesson);
  });

  document.getElementById('toggleSolBtn')?.addEventListener('click', () => {
    state.showSolution = !state.showSolution;
    renderTasksPanel(lesson);
  });

  document.getElementById('applySolBtn')?.addEventListener('click', () => {
    const editor = document.getElementById('sqlEditor');
    if (editor && activeTask) {
      editor.value = activeTask.solution;
      executeCurrentLessonQuery(editor.value, true);
    }
  });
}

// ---------------------------------------------------------------------------
// CONSOLA LIBRE SQL (Playground)
// ---------------------------------------------------------------------------
function openPlayground() {
  state.currentView = 'playground';
  setLessonsMenuOpen(false);
  renderSidebar();

  const tableButtons = state.schema.tables
    .map(
      (tbl) =>
        `<button class="schema-chip table-chip" type="button" data-quick-table="${escHtml(tbl.name)}">${escHtml(tbl.name)} (${tbl.rowCount})</button>`
    )
    .join('');

  els.mainContent.innerHTML = `
    <section class="lesson-section">
      <div class="lesson-header-row">
        <h1 class="lesson-title">${escHtml(t('pgTitle'))}</h1>
        <span class="badge badge-blue">Sandbox · ${escHtml(getActiveDbDisplayName())}</span>
      </div>
      <div class="theory-body">
        <p>${t('pgIntro')}</p>
      </div>
    </section>

    <section class="playground-box">
      <div class="playground-panel">
        <div class="editor-controls-bar" style="border-top: none; border-bottom: 1px solid var(--border);">
          <strong style="font-size: 0.85rem; color: var(--text-nav);">${escHtml(t('pgQueryLabel'))}</strong>
          <div class="editor-controls-right">
            <button class="link-btn link-btn-muted" type="button" id="pgResetDbBtn">${escHtml(t('pgRestoreDb'))}</button>
            <button class="btn btn-sm" type="button" id="pgExportCsvBtn" disabled>${escHtml(t('pgExportCsv'))}</button>
            <button class="btn btn-primary btn-sm" type="button" id="pgRunBtn">${escHtml(t('runShortcut'))}</button>
          </div>
        </div>
        <div class="editor-container">
          <textarea class="sql-textarea" id="pgEditor" style="min-height: 165px;" spellcheck="false">${escHtml(
            state.playgroundSql
          )}</textarea>
        </div>
        <div class="schema-chips">
          <span class="chip-label">${escHtml(t('pgExploreTable'))}</span>
          ${tableButtons}
        </div>
        <div id="pgStatusWrap"></div>
      </div>

      <div class="playground-panel">
        <div class="table-tabs-bar">
          <strong style="font-size: 0.85rem; color: var(--text-nav);">${escHtml(t('pgResultLabel'))}</strong>
          <span class="table-meta" id="pgMeta"></span>
        </div>
        <div class="datatable-wrap" id="pgResultWrap" style="height: 360px;">
          <div class="table-empty-state">${escHtml(t('pgRunPrompt'))}</div>
        </div>
      </div>
    </section>
  `;

  renderSheetFooter();

  const pgEditor = document.getElementById('pgEditor');
  const pgRunBtn = document.getElementById('pgRunBtn');
  const pgResetDbBtn = document.getElementById('pgResetDbBtn');
  const pgExportCsvBtn = document.getElementById('pgExportCsvBtn');

  const runPg = () => {
    state.playgroundSql = pgEditor.value;
    const res = runPlaygroundQuery(state.playgroundDb, state.playgroundSql);
    state.playgroundResult = res;

    const statusWrap = document.getElementById('pgStatusWrap');
    const resultWrap = document.getElementById('pgResultWrap');
    const meta = document.getElementById('pgMeta');

    if (res.error) {
      statusWrap.innerHTML = `<div class="status-banner error">${escHtml(t('sqlErrorPrefix'))} ${escHtml(res.error)}</div>`;
      meta.textContent = t('pgErrorShort');
      pgExportCsvBtn.disabled = true;
      return;
    }

    statusWrap.innerHTML = res.message
      ? `<div class="status-banner success">✓ ${escHtml(res.message)}</div>`
      : '';
    meta.textContent = `${fmtCount(res.values.length, 'fila', 'filas', 'row', 'rows')} · ${res.elapsedMs.toFixed(1)} ms`;
    resultWrap.innerHTML = res.columns.length
      ? buildHtmlTable(res.columns, res.values.slice(0, 500))
      : `<div class="table-empty-state">${escHtml(t('pgNoRows'))}</div>`;
    pgExportCsvBtn.disabled = !(res.columns.length && res.values.length);
  };

  pgRunBtn.addEventListener('click', runPg);
  pgEditor.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
      e.preventDefault();
      runPg();
    }
  });

  pgResetDbBtn.addEventListener('click', async () => {
    if (state.playgroundDb) state.playgroundDb.close();
    state.playgroundDb = await cloneDatabase(state.snapshot);
    document.getElementById('pgStatusWrap').innerHTML =
      `<div class="status-banner success">${escHtml(t('pgRestored'))}</div>`;
  });

  pgExportCsvBtn.addEventListener('click', () => {
    const res = state.playgroundResult;
    if (!res || !res.columns.length) return;
    const escCsv = (v) => {
      if (v === null || v === undefined) return '';
      const s = String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = [
      res.columns.map(escCsv).join(','),
      ...res.values.map((r) => r.map(escCsv).join(',')),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = t('pgCsvFilename');
    a.click();
    URL.revokeObjectURL(url);
  });

  document.querySelectorAll('[data-quick-table]').forEach((btn) => {
    btn.addEventListener('click', () => {
      pgEditor.value = `SELECT * FROM ${quoteIdent(btn.dataset.quickTable)} LIMIT 50;`;
      runPg();
    });
  });

  runPg();
}

// ---------------------------------------------------------------------------
// MODAL DE SUBIDA DE BASE DE DATOS Y DEMOS
// ---------------------------------------------------------------------------
function openUploadModal() {
  setLessonsMenuOpen(false);
  els.uploadFeedback.innerHTML = '';
  els.uploadModal.classList.remove('hidden');
}

function closeUploadModal() {
  els.uploadModal.classList.add('hidden');
}

function renderDemoCards() {
  els.demoCards.innerHTML = Object.values(DEMO_DATABASES)
    .map(
      (demo) => `
      <button class="demo-card" type="button" data-demo-id="${demo.id}">
        <div class="demo-card-title">${escHtml(getDemoTitle(demo))}</div>
        <div class="demo-card-desc">${escHtml(getDemoDesc(demo))}</div>
      </button>
    `
    )
    .join('');

  els.demoCards.querySelectorAll('.demo-card').forEach((card) => {
    card.addEventListener('click', async () => {
      const demo = DEMO_DATABASES[card.dataset.demoId];
      if (!demo) return;
      els.uploadFeedback.innerHTML = `<div class="callout-info">${escHtml(t('loadingDemo'))}</div>`;
      try {
        const loaded = await loadDatabaseFromSqlText(demo.sql, demo.name);
        await activateDatabase(loaded, 1, demo.id);
        closeUploadModal();
      } catch (err) {
        els.uploadFeedback.innerHTML = `<div class="upload-error">${escHtml(err.message)}</div>`;
      }
    });
  });
}

async function handleFilesUpload(files) {
  if (!files || !files.length) return;
  els.uploadFeedback.innerHTML = `<div class="callout-info">${escHtml(t('analyzingUpload'))}</div>`;
  try {
    const loaded = await loadDatabaseFromFiles(files);
    await activateDatabase(loaded, 1, null);
    closeUploadModal();
  } catch (err) {
    els.uploadFeedback.innerHTML = `<div class="upload-error">${escHtml(err.message)}</div>`;
  }
}

// ---------------------------------------------------------------------------
// INICIALIZACIÓN
// ---------------------------------------------------------------------------
async function bootstrap() {
  initLang();
  initTheme();
  applyStaticTranslations();
  renderDemoCards();

  els.themeToggleBtn.addEventListener('click', toggleTheme);
  els.langToggleBtn?.addEventListener('click', handleLanguageToggle);
  els.openUploadBtn.addEventListener('click', openUploadModal);
  els.closeUploadModalBtn.addEventListener('click', closeUploadModal);
  els.uploadModal.addEventListener('click', (e) => {
    if (e.target === els.uploadModal) closeUploadModal();
  });

  els.brandBtn.addEventListener('click', (e) => {
    e.preventDefault();
    setLessonsMenuOpen(false);
    selectLesson('lesson-0');
  });

  els.lessonsMenuBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleLessonsMenu();
  });

  document.addEventListener('click', (e) => {
    if (
      els.lessonsPopover &&
      !els.lessonsPopover.classList.contains('hidden') &&
      !els.lessonsPopover.contains(e.target) &&
      !els.lessonsMenuBtn.contains(e.target)
    ) {
      setLessonsMenuOpen(false);
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      setLessonsMenuOpen(false);
      closeUploadModal();
    }
  });

  els.openPlaygroundBtn.addEventListener('click', openPlayground);
  els.regenExercisesBtn.addEventListener('click', regenerateExercises);

  els.resetProgressBtn.addEventListener('click', () => {
    state.completedTasks.clear();
    saveProgress();
    setLessonsMenuOpen(false);
    renderSidebar();
    if (state.currentView === 'lesson') {
      selectLesson(state.currentLessonId);
    }
  });

  els.dropzone.addEventListener('click', (e) => {
    if (e.target === els.fileInput) return;
    els.fileInput.click();
  });
  els.fileInput.addEventListener('click', (e) => e.stopPropagation());
  els.fileInput.addEventListener('change', (e) => {
    const selectedFiles = Array.from(e.target.files || []);
    els.fileInput.value = '';
    if (selectedFiles.length) {
      handleFilesUpload(selectedFiles);
    }
  });

  els.dropzone.addEventListener('dragenter', (e) => {
    e.preventDefault();
    els.dropzone.classList.add('dragover');
  });
  els.dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.dropzone.classList.add('dragover');
  });
  els.dropzone.addEventListener('dragleave', () => {
    els.dropzone.classList.remove('dragover');
  });
  els.dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.dropzone.classList.remove('dragover');
    const droppedFiles = Array.from(e.dataTransfer?.files || []);
    if (droppedFiles.length) {
      handleFilesUpload(droppedFiles);
    }
  });

  try {
    await initSqlEngine();
    const defaultDemo = DEMO_DATABASES.tienda;
    const loaded = await loadDatabaseFromSqlText(defaultDemo.sql, defaultDemo.name);
    await activateDatabase(loaded, 1, defaultDemo.id);
  } catch (err) {
    els.mainContent.innerHTML = `<div class="lesson-section"><div class="upload-error">${escHtml(t('initError'))} ${escHtml(err.message)}</div></div>`;
  }
}

bootstrap();
