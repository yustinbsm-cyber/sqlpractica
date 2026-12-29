// Generador dinámico de plan de estudios y ejercicios SQL adaptados al esquema y datos reales
// Cada ejercicio verifica su propia solución contra la base de datos activa para garantizar 100% de resolubilidad.

import { quoteIdent, sqlLiteral } from './schema-analyzer.js';

function createRng(seed = 1) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pickFrom(arr, rng, offset = 0) {
  if (!arr || arr.length === 0) return null;
  const idx = (Math.floor(rng() * arr.length) + offset) % arr.length;
  return arr[idx];
}

function safeExec(db, sql) {
  try {
    const res = db.exec(sql);
    if (!res.length) return { ok: true, columns: [], values: [] };
    return { ok: true, columns: res[0].columns, values: res[0].values };
  } catch (err) {
    return { ok: false, error: err.message, columns: [], values: [] };
  }
}

function formatNum(n) {
  if (Number.isInteger(n)) return String(n);
  return Number(n.toFixed(2)).toString();
}

function escHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function codeTag(str) {
  return `<code>${escHtml(str)}</code>`;
}

/**
 * Valida que una consulta SELECT de referencia sea ejecutable y devuelva filas útiles.
 */
function verifySelectTask(db, task, minRows = 1, maxRows = Infinity) {
  const res = safeExec(db, task.solution);
  if (!res.ok) return null;
  if (res.values.length < minRows || res.values.length > maxRows) return null;
  return task;
}

/**
 * Genera el plan completo de lecciones (Lección 0 a 18 + 2 Temas Avanzados)
 * adaptado a la base de datos analizada.
 */
export function generateCurriculum(db, schema, seed = 1) {
  const rng = createRng(seed);
  const tables = schema.rankedTables;

  if (!tables.length) {
    return [];
  }

  // Seleccionar tablas protagonistas (variando ligeramente según seed para el botón "Regenerar")
  const primaryTable = tables[seed > 1 ? (seed - 1) % Math.min(tables.length, 3) : 0];
  const numericTable =
    tables.find((t) => t.numericCols.length >= 1 && t.rowCount >= 4) || primaryTable;
  const twoNumericTable =
    tables.find((t) => t.numericCols.length >= 2 && t.rowCount >= 3) || numericTable;
  const textTable =
    tables.find((t) => t.textCols.length >= 1 && t.rowCount >= 4) || primaryTable;
  const groupTable =
    tables.find((t) => t.categoricalCols.length >= 1 && t.numericCols.length >= 1 && t.rowCount >= 4) ||
    tables.find((t) => t.categoricalCols.length >= 1 && t.rowCount >= 4) ||
    primaryTable;
  const nullTable =
    tables.find((t) => t.nullableCols.length >= 1) || null;

  const primaryRel = schema.relationships[0] || null;
  const leftJoinRel =
    schema.relationships.find((r) => r.unmatchedParents > 0) || primaryRel;

  const lessons = [
    buildLesson0(schema),
    buildLesson1(db, primaryTable, rng),
    buildLesson2(db, numericTable, rng),
    buildLesson3(db, textTable, rng),
    buildLesson4(db, numericTable, textTable, rng),
    buildLesson5(db, tables, rng),
    buildLesson6(db, schema, primaryRel, primaryTable, rng),
    buildLesson7(db, schema, leftJoinRel, primaryTable, rng),
    buildLesson8(db, schema, nullTable, leftJoinRel, primaryTable, rng),
    buildLesson9(db, twoNumericTable, textTable, rng),
    buildLesson10(db, groupTable, numericTable, rng),
    buildLesson11(db, groupTable, numericTable, rng),
    buildLesson12(db, schema, primaryRel, groupTable, rng),
    buildLesson13(db, primaryTable, rng),
    buildLesson14(db, numericTable, primaryTable, rng),
    buildLesson15(db, numericTable, primaryTable, rng),
    buildLesson16(primaryTable),
    buildLesson17(primaryTable),
    buildLesson18(tables),
    buildTopicSubqueries(db, numericTable, schema, primaryRel, rng),
    buildTopicSetOps(db, tables, primaryTable, rng),
  ];

  return lessons;
}

// ---------------------------------------------------------------------------
// LECCIÓN 0: Introducción y exploración de esquema
// ---------------------------------------------------------------------------
function buildLesson0(schema) {
  return {
    id: 'lesson-0',
    number: '0',
    shortTitle: 'Introducción y tu Esquema',
    title: 'Introducción: Explora tu Base de Datos',
    category: 'core',
    isOverview: true,
    mode: 'overview',
    focusTables: schema.tables.map((t) => t.name),
    theoryHtml: `
      <p>Bienvenido a <strong>SQLPractica</strong>. Hemos analizado automáticamente tu base de datos <strong>${escHtml(schema.dbName)}</strong> y adaptado todas las lecciones y ejercicios a tus tablas, columnas y datos reales.</p>
      <p>Una base de datos relacional organiza la información en <strong>tablas</strong> (entidades), donde cada <strong>fila</strong> representa un registro individual y cada <strong>columna</strong> un atributo.</p>
      <div class="callout-info">
        <strong>Tu base de datos actual:</strong> contiene <strong>${schema.totalTables}</strong> tabla${schema.totalTables === 1 ? '' : 's'}, <strong>${schema.totalRows.toLocaleString('es-ES')}</strong> filas en total y <strong>${schema.relationships.length}</strong> relación${schema.relationships.length === 1 ? '' : 'es'} detectada${schema.relationships.length === 1 ? '' : 's'} entre tablas.
      </div>
      <p>Revisa el mapa de tablas a continuación para familiarizarte con las columnas antes de empezar la <strong>Lección 1</strong>. Todas tus consultas se ejecutan en memoria en tu navegador: nunca se modifica tu archivo original.</p>
    `,
    tasks: [],
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 1: SELECT 101
// ---------------------------------------------------------------------------
function buildLesson1(db, table, rng) {
  const qt = quoteIdent(table.name);
  const cols = table.columns;
  const nonPk = cols.filter((c) => !c.isPk);
  const c1 = table.labelCol || nonPk[0] || cols[0];
  const c2 = nonPk.find((c) => c.name !== c1.name) || cols.find((c) => c.name !== c1.name) || c1;
  const c3 = nonPk.find((c) => c.name !== c1.name && c.name !== c2.name) || cols[0];

  const tasks = [];

  tasks.push({
    id: 'l1-t1',
    text: `Muestra únicamente la columna ${codeTag(c1.name)} de cada fila en ${codeTag(table.name)}.`,
    hint: `Reemplaza <code>*</code> por <code>${escHtml(c1.name)}</code> en tu consulta <code>SELECT</code>.`,
    solution: `SELECT ${quoteIdent(c1.name)}\nFROM ${qt};`,
    checkType: 'exact_cols_and_rows',
    expectedCols: [c1.name],
  });

  if (c2 && c2.name !== c1.name) {
    tasks.push({
      id: 'l1-t2',
      text: `Obtén únicamente la columna ${codeTag(c2.name)} de la tabla ${codeTag(table.name)}.`,
      hint: `Usa <code>SELECT ${escHtml(c2.name)} FROM ${escHtml(table.name)};</code>.`,
      solution: `SELECT ${quoteIdent(c2.name)}\nFROM ${qt};`,
      checkType: 'exact_cols_and_rows',
      expectedCols: [c2.name],
    });

    tasks.push({
      id: 'l1-t3',
      text: `Obtén las columnas ${codeTag(c1.name)} y ${codeTag(c2.name)} juntas.`,
      hint: `Separa los nombres de columnas con una coma: <code>SELECT col1, col2 FROM ...</code>.`,
      solution: `SELECT ${quoteIdent(c1.name)}, ${quoteIdent(c2.name)}\nFROM ${qt};`,
      checkType: 'exact_cols_and_rows',
      expectedCols: [c1.name, c2.name],
    });
  }

  if (c3 && c3.name !== c1.name && c3.name !== c2.name) {
    tasks.push({
      id: 'l1-t4',
      text: `Selecciona las columnas ${codeTag(c1.name)} y ${codeTag(c3.name)} de ${codeTag(table.name)}.`,
      hint: `Especifica ambas columnas separadas por coma después de <code>SELECT</code>.`,
      solution: `SELECT ${quoteIdent(c1.name)}, ${quoteIdent(c3.name)}\nFROM ${qt};`,
      checkType: 'exact_cols_and_rows',
      expectedCols: [c1.name, c3.name],
    });
  }

  tasks.push({
    id: 'l1-t5',
    text: `Obtén <strong>todas</strong> las columnas de la tabla ${codeTag(table.name)}.`,
    hint: `El asterisco <code>*</code> selecciona todas las columnas disponibles.`,
    solution: `SELECT *\nFROM ${qt};`,
    checkType: 'result_unordered',
  });

  const validTasks = tasks.map((t) => verifySelectTask(db, t, 1)).filter(Boolean);

  return {
    id: 'lesson-1',
    number: '1',
    shortTitle: 'Consultas SELECT 101',
    title: 'Lección 1: Consultas SELECT básicas',
    category: 'core',
    mode: 'select',
    focusTables: [table.name],
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>Para recuperar datos de una tabla utilizamos la sentencia <code>SELECT</code>. Una consulta indica qué columnas queremos ver y de qué tabla (<code>FROM</code>) provienen.</p>
      <div class="syntax-box">
        <div class="syntax-label">Seleccionar columnas específicas</div>
        <pre><code>SELECT ${escHtml(c1.name)}, ${escHtml(c2.name)}
FROM ${escHtml(table.name)};</code></pre>
      </div>
      <p>Si deseas inspeccionar absolutamente todas las columnas de una tabla sin escribirlas una por una, utiliza el comodín asterisco (<code>*</code>):</p>
      <div class="syntax-box">
        <div class="syntax-label">Seleccionar todas las columnas</div>
        <pre><code>SELECT *
FROM ${escHtml(table.name)};</code></pre>
      </div>
    `,
    tasks: validTasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 2: WHERE Pt. 1 (Restricciones numéricas)
// ---------------------------------------------------------------------------
function buildLesson2(db, table, rng) {
  const qt = quoteIdent(table.name);
  const numCol = table.numericCols[0] || table.pkCol || table.columns[0];
  const idCol = table.pkCol || numCol;
  const labelCol = table.labelCol || table.columns[0];
  const tasks = [];

  if (idCol && idCol.samples.length > 0) {
    const sampleId = idCol.samples[Math.min(1, idCol.samples.length - 1)];
    const t = verifySelectTask(db, {
      id: 'l2-t1',
      text: `Encuentra el registro de ${codeTag(table.name)} donde ${codeTag(idCol.name)} sea igual a ${codeTag(sampleId)}.`,
      hint: `Usa <code>WHERE ${escHtml(idCol.name)} = ${sqlLiteral(sampleId)}</code>.`,
      solution: `SELECT *\nFROM ${qt}\nWHERE ${quoteIdent(idCol.name)} = ${sqlLiteral(sampleId)};`,
      checkType: 'result_unordered',
    });
    if (t) tasks.push(t);
  }

  if (numCol && numCol.numericStats) {
    const { min, max, p25, median, p75 } = numCol.numericStats;
    const low = p25 !== null ? p25 : min;
    const high = p75 !== null ? p75 : max;
    const qc = quoteIdent(numCol.name);

    if (low < high) {
      const tBetween = verifySelectTask(db, {
        id: 'l2-t2',
        text: `Encuentra las filas de ${codeTag(table.name)} donde ${codeTag(numCol.name)} esté entre ${codeTag(formatNum(low))} y ${codeTag(formatNum(high))} (inclusive).`,
        hint: `Usa el operador <code>BETWEEN ${formatNum(low)} AND ${formatNum(high)}</code>.`,
        solution: `SELECT *\nFROM ${qt}\nWHERE ${qc} BETWEEN ${formatNum(low)} AND ${formatNum(high)};`,
        checkType: 'result_unordered',
      }, 1, Math.max(1, table.rowCount - 1));
      if (tBetween) tasks.push(tBetween);

      const tNotBetween = verifySelectTask(db, {
        id: 'l2-t3',
        text: `Encuentra las filas donde ${codeTag(numCol.name)} <strong>no</strong> esté entre ${codeTag(formatNum(low))} y ${codeTag(formatNum(high))}.`,
        hint: `Agrega <code>NOT</code> antes de <code>BETWEEN</code>.`,
        solution: `SELECT *\nFROM ${qt}\nWHERE ${qc} NOT BETWEEN ${formatNum(low)} AND ${formatNum(high)};`,
        checkType: 'result_unordered',
      }, 1);
      if (tNotBetween) tasks.push(tNotBetween);
    }

    if (median !== null && median < max) {
      const tGt = verifySelectTask(db, {
        id: 'l2-t4',
        text: `Muestra ${codeTag(labelCol.name)} y ${codeTag(numCol.name)} de los registros donde ${codeTag(numCol.name)} sea mayor que ${codeTag(formatNum(median))}.`,
        hint: `Usa <code>WHERE ${escHtml(numCol.name)} > ${formatNum(median)}</code>.`,
        solution: `SELECT ${quoteIdent(labelCol.name)}, ${qc}\nFROM ${qt}\nWHERE ${qc} > ${formatNum(median)};`,
        checkType: 'result_unordered',
      }, 1);
      if (tGt) tasks.push(tGt);
    }

    if (median !== null && median > min) {
      const tLe = verifySelectTask(db, {
        id: 'l2-t5',
        text: `Lista todos los registros de ${codeTag(table.name)} cuyo ${codeTag(numCol.name)} sea menor o igual a ${codeTag(formatNum(median))}.`,
        hint: `Usa el operador <code>&lt;=</code> en la cláusula <code>WHERE</code>.`,
        solution: `SELECT *\nFROM ${qt}\nWHERE ${qc} <= ${formatNum(median)};`,
        checkType: 'result_unordered',
      }, 1);
      if (tLe) tasks.push(tLe);
    }
  }

  // Fallback si la tabla no tiene columnas numéricas con rango
  if (tasks.length < 2 && idCol && idCol.samples.length >= 2) {
    const vals = idCol.samples.slice(0, 2);
    const tIn = verifySelectTask(db, {
      id: 'l2-fb',
      text: `Filtra los registros de ${codeTag(table.name)} donde ${codeTag(idCol.name)} esté en la lista (${vals.map(codeTag).join(', ')}).`,
      hint: `Usa el operador <code>IN (...)</code>.`,
      solution: `SELECT *\nFROM ${qt}\nWHERE ${quoteIdent(idCol.name)} IN (${vals.map(sqlLiteral).join(', ')});`,
      checkType: 'result_unordered',
    });
    if (tIn) tasks.push(tIn);
  }

  const exCol = numCol ? numCol.name : 'valor';
  const exVal = numCol?.numericStats ? formatNum(numCol.numericStats.median ?? numCol.numericStats.min) : '100';

  return {
    id: 'lesson-2',
    number: '2',
    shortTitle: 'Filtros WHERE (Números)',
    title: 'Lección 2: Consultas con restricciones WHERE (Pt. 1)',
    category: 'core',
    mode: 'select',
    focusTables: [table.name],
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>La cláusula <code>WHERE</code> permite filtrar filas que cumplan una o varias condiciones antes de devolverlas. Puedes combinar múltiples condiciones con <code>AND</code> y <code>OR</code>.</p>
      <div class="syntax-box">
        <div class="syntax-label">Filtrado numérico con WHERE</div>
        <pre><code>SELECT *
FROM ${escHtml(table.name)}
WHERE ${escHtml(exCol)} &gt;= ${exVal};</code></pre>
      </div>
      <p>Operadores numéricos esenciales: <code>=</code>, <code>!=</code> (o <code>&lt;&gt;</code>), <code>&lt;</code>, <code>&lt;=</code>, <code>&gt;</code>, <code>&gt;=</code>, <code>BETWEEN a AND b</code>, <code>NOT BETWEEN</code> e <code>IN (v1, v2, ...)</code>.</p>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 3: WHERE Pt. 2 (Texto, LIKE, IN)
// ---------------------------------------------------------------------------
function buildLesson3(db, table, rng) {
  const qt = quoteIdent(table.name);
  const textCol = table.categoricalCols.find((c) => c.kind === 'text') || table.textCols[0] || table.labelCol;
  const searchCol = table.labelCol?.kind === 'text' ? table.labelCol : textCol;
  const tasks = [];

  if (textCol && textCol.topValues.length >= 1) {
    const targetVal = textCol.topValues[0].value;
    const qc = quoteIdent(textCol.name);

    const tEq = verifySelectTask(db, {
      id: 'l3-t1',
      text: `Encuentra todos los registros de ${codeTag(table.name)} donde ${codeTag(textCol.name)} sea exactamente ${codeTag(targetVal)}.`,
      hint: `Los textos en SQL van entre comillas simples: <code>WHERE ${escHtml(textCol.name)} = ${sqlLiteral(targetVal)}</code>.`,
      solution: `SELECT *\nFROM ${qt}\nWHERE ${qc} = ${sqlLiteral(targetVal)};`,
      checkType: 'result_unordered',
    });
    if (tEq) tasks.push(tEq);

    if (textCol.distinctCount >= 2) {
      const tNeq = verifySelectTask(db, {
        id: 'l3-t2',
        text: `Encuentra los registros donde ${codeTag(textCol.name)} sea <strong>distinto</strong> de ${codeTag(targetVal)}.`,
        hint: `Usa el operador <code>!=</code> o <code>&lt;&gt;</code>.`,
        solution: `SELECT *\nFROM ${qt}\nWHERE ${qc} != ${sqlLiteral(targetVal)};`,
        checkType: 'result_unordered',
      });
      if (tNeq) tasks.push(tNeq);
    }

    if (textCol.topValues.length >= 3) {
      const v1 = textCol.topValues[0].value;
      const v2 = textCol.topValues[1].value;
      const tIn = verifySelectTask(db, {
        id: 'l3-t3',
        text: `Encuentra los registros donde ${codeTag(textCol.name)} sea ${codeTag(v1)} o ${codeTag(v2)} usando ${codeTag('IN')}.`,
        hint: `Usa <code>WHERE ${escHtml(textCol.name)} IN (${sqlLiteral(v1)}, ${sqlLiteral(v2)})</code>.`,
        solution: `SELECT *\nFROM ${qt}\nWHERE ${qc} IN (${sqlLiteral(v1)}, ${sqlLiteral(v2)});`,
        checkType: 'result_unordered',
      });
      if (tIn) tasks.push(tIn);
    }
  }

  if (searchCol && searchCol.textStats) {
    const qc = quoteIdent(searchCol.name);
    const pref = searchCol.textStats.prefixes[0];
    if (pref) {
      const tLikeStart = verifySelectTask(db, {
        id: 'l3-t4',
        text: `Busca todas las filas de ${codeTag(table.name)} cuyo ${codeTag(searchCol.name)} comience con ${codeTag(pref.prefix)}.`,
        hint: `Usa <code>LIKE '${escHtml(pref.prefix)}%'</code>. El símbolo <code>%</code> representa cualquier secuencia de caracteres.`,
        solution: `SELECT *\nFROM ${qt}\nWHERE ${qc} LIKE ${sqlLiteral(pref.prefix + '%')};`,
        checkType: 'result_unordered',
      });
      if (tLikeStart) tasks.push(tLikeStart);
    }

    const sub = searchCol.textStats.substrings[0];
    if (sub) {
      const tLikeSub = verifySelectTask(db, {
        id: 'l3-t5',
        text: `Encuentra las filas donde ${codeTag(searchCol.name)} contenga la palabra o texto ${codeTag(sub.token)}.`,
        hint: `Envuelve el texto con comodines: <code>LIKE '%${escHtml(sub.token)}%'</code>.`,
        solution: `SELECT *\nFROM ${qt}\nWHERE ${qc} LIKE ${sqlLiteral('%' + sub.token + '%')};`,
        checkType: 'result_unordered',
      });
      if (tLikeSub) tasks.push(tLikeSub);
    }
  }

  const exCol = searchCol ? searchCol.name : 'nombre';

  return {
    id: 'lesson-3',
    number: '3',
    shortTitle: 'Filtros WHERE (Texto)',
    title: 'Lección 3: Consultas con restricciones de texto (Pt. 2)',
    category: 'core',
    mode: 'select',
    focusTables: [table.name],
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>Cuando filtramos columnas de tipo texto (<code>TEXT</code>), encerramos los valores entre comillas simples <code>'...'</code>. Además de igualdad (<code>=</code>) y listas (<code>IN</code>), SQL ofrece <code>LIKE</code> para buscar patrones.</p>
      <div class="syntax-box">
        <div class="syntax-label">Búsqueda de patrones con LIKE</div>
        <pre><code>SELECT *
FROM ${escHtml(table.name)}
WHERE ${escHtml(exCol)} LIKE 'A%';</code></pre>
      </div>
      <ul>
        <li><code>%</code> coincide con cero o más caracteres cualesquiera.</li>
        <li><code>_</code> coincide con exactamente un carácter individual.</li>
        <li><code>NOT LIKE</code> excluye filas que coincidan con el patrón.</li>
      </ul>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 4: DISTINCT, ORDER BY, LIMIT, OFFSET
// ---------------------------------------------------------------------------
function buildLesson4(db, numTable, textTable, rng) {
  const table = numTable.rowCount >= 4 ? numTable : textTable;
  const qt = quoteIdent(table.name);
  const catCol = table.categoricalCols[0] || table.textCols[0] || table.columns[0];
  const numCol = table.numericCols[0] || table.pkCol || table.columns[0];
  const labelCol = table.labelCol || table.columns[0];
  const topN = Math.min(4, Math.max(2, Math.floor(table.rowCount / 2)));
  const offsetN = Math.min(3, Math.max(1, Math.floor(table.rowCount / 3)));

  const tasks = [];

  if (catCol) {
    const qc = quoteIdent(catCol.name);
    const tDist = verifySelectTask(db, {
      id: 'l4-t1',
      text: `Lista todos los valores únicos (sin duplicados) de ${codeTag(catCol.name)} en ${codeTag(table.name)}, ordenados alfabéticamente (ascendente).`,
      hint: `Combina <code>SELECT DISTINCT ${escHtml(catCol.name)}</code> con <code>ORDER BY ${escHtml(catCol.name)} ASC</code>.`,
      solution: `SELECT DISTINCT ${qc}\nFROM ${qt}\nWHERE ${qc} IS NOT NULL\nORDER BY ${qc} ASC;`,
      checkType: 'result_ordered',
      requireKeywords: ['DISTINCT', 'ORDER BY'],
    });
    // Si no tiene nulls, solución más simple sin WHERE IS NOT NULL
    if (tDist) {
      if (catCol.nullCount === 0) {
        tDist.solution = `SELECT DISTINCT ${qc}\nFROM ${qt}\nORDER BY ${qc} ASC;`;
      } else {
        tDist.text += ' (excluyendo nulos).';
      }
      tasks.push(tDist);
    }
  }

  if (numCol) {
    const qn = quoteIdent(numCol.name);
    const ql = quoteIdent(labelCol.name);
    const selectPart = labelCol.name !== numCol.name ? `${ql}, ${qn}` : qn;

    const tTop = verifySelectTask(db, {
      id: 'l4-t2',
      text: `Muestra los <strong>${topN}</strong> registros de ${codeTag(table.name)} con mayor ${codeTag(numCol.name)} (orden descendente). Incluye ${codeTag(labelCol.name)}${labelCol.name !== numCol.name ? ` y ${codeTag(numCol.name)}` : ''}.`,
      hint: `Usa <code>ORDER BY ${escHtml(numCol.name)} DESC LIMIT ${topN}</code>.`,
      solution: `SELECT ${selectPart}\nFROM ${qt}\nORDER BY ${qn} DESC\nLIMIT ${topN};`,
      checkType: 'result_ordered',
      requireKeywords: ['ORDER BY', 'LIMIT'],
    });
    if (tTop) tasks.push(tTop);

    const tAsc = verifySelectTask(db, {
      id: 'l4-t3',
      text: `Lista los primeros <strong>${topN}</strong> registros de ${codeTag(table.name)} ordenados por ${codeTag(labelCol.name)} en orden ascendente.`,
      hint: `Usa <code>ORDER BY ${escHtml(labelCol.name)} ASC LIMIT ${topN}</code>.`,
      solution: `SELECT *\nFROM ${qt}\nORDER BY ${ql} ASC\nLIMIT ${topN};`,
      checkType: 'result_ordered',
      requireKeywords: ['ORDER BY', 'LIMIT'],
    });
    if (tAsc) tasks.push(tAsc);

    if (table.rowCount > topN + offsetN) {
      const tOffset = verifySelectTask(db, {
        id: 'l4-t4',
        text: `Obtén los siguientes <strong>${topN}</strong> registros ordenados por ${codeTag(labelCol.name)} ascendente, saltando los primeros <strong>${offsetN}</strong> (paginación).`,
        hint: `Agrega <code>LIMIT ${topN} OFFSET ${offsetN}</code> al final de tu consulta.`,
        solution: `SELECT *\nFROM ${qt}\nORDER BY ${ql} ASC\nLIMIT ${topN} OFFSET ${offsetN};`,
        checkType: 'result_ordered',
        requireKeywords: ['LIMIT', 'OFFSET'],
      });
      if (tOffset) tasks.push(tOffset);
    }
  }

  return {
    id: 'lesson-4',
    number: '4',
    shortTitle: 'DISTINCT, ORDER BY y LIMIT',
    title: 'Lección 4: Filtrado, ordenamiento y paginación',
    category: 'core',
    mode: 'select',
    focusTables: [table.name],
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>Con frecuencia necesitarás eliminar duplicados, ordenar resultados y mostrar solo una página o un Top N de filas.</p>
      <div class="syntax-box">
        <div class="syntax-label">Eliminar duplicados, ordenar y limitar</div>
        <pre><code>SELECT DISTINCT ${escHtml(catCol ? catCol.name : 'columna')}
FROM ${escHtml(table.name)}
ORDER BY ${escHtml(numCol ? numCol.name : 'columna')} DESC
LIMIT 5 OFFSET 0;</code></pre>
      </div>
      <ul>
        <li><code>DISTINCT</code> descarta filas repetidas en el resultado.</li>
        <li><code>ORDER BY col ASC | DESC</code> ordena de menor a mayor o de mayor a menor.</li>
        <li><code>LIMIT n OFFSET m</code> devuelve <code>n</code> filas saltando las primeras <code>m</code>.</li>
      </ul>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 5: Repaso de SELECT simple
// ---------------------------------------------------------------------------
function buildLesson5(db, tables, rng) {
  const table = tables.length > 1 ? tables[1] : tables[0];
  const qt = quoteIdent(table.name);
  const catCol = table.categoricalCols[0] || table.textCols[0];
  const numCol = table.numericCols[0] || table.pkCol;
  const labelCol = table.labelCol || table.columns[0];
  const tasks = [];

  if (catCol && catCol.topValues.length > 0 && labelCol) {
    const val = catCol.topValues[0].value;
    const t1 = verifySelectTask(db, {
      id: 'l5-t1',
      text: `Muestra ${codeTag(labelCol.name)} de los registros de ${codeTag(table.name)} donde ${codeTag(catCol.name)} sea ${codeTag(val)}, ordenados alfabéticamente.`,
      hint: `Combina <code>WHERE ${escHtml(catCol.name)} = ${sqlLiteral(val)}</code> con <code>ORDER BY ${escHtml(labelCol.name)} ASC</code>.`,
      solution: `SELECT ${quoteIdent(labelCol.name)}\nFROM ${qt}\nWHERE ${quoteIdent(catCol.name)} = ${sqlLiteral(val)}\nORDER BY ${quoteIdent(labelCol.name)} ASC;`,
      checkType: 'result_ordered',
    });
    if (t1) tasks.push(t1);
  }

  if (numCol && numCol.numericStats && labelCol) {
    const med = numCol.numericStats.median;
    const t2 = verifySelectTask(db, {
      id: 'l5-t2',
      text: `Encuentra los 3 registros de ${codeTag(table.name)} con mayor ${codeTag(numCol.name)} cuyo valor sea al menos ${codeTag(formatNum(med))}. Muestra ${codeTag(labelCol.name)} y ${codeTag(numCol.name)}.`,
      hint: `Filtra primero con <code>WHERE</code>, luego ordena con <code>ORDER BY ... DESC</code> y limita con <code>LIMIT 3</code>.`,
      solution: `SELECT ${quoteIdent(labelCol.name)}, ${quoteIdent(numCol.name)}\nFROM ${qt}\nWHERE ${quoteIdent(numCol.name)} >= ${formatNum(med)}\nORDER BY ${quoteIdent(numCol.name)} DESC\nLIMIT 3;`,
      checkType: 'result_ordered',
    });
    if (t2) tasks.push(t2);
  }

  if (table.rowCount >= 4 && numCol && labelCol) {
    const t3 = verifySelectTask(db, {
      id: 'l5-t3',
      text: `Obtén el <strong>segundo</strong> registro con mayor ${codeTag(numCol.name)} en ${codeTag(table.name)} (muestra todas sus columnas).`,
      hint: `Ordena de mayor a menor y usa <code>LIMIT 1 OFFSET 1</code>.`,
      solution: `SELECT *\nFROM ${qt}\nORDER BY ${quoteIdent(numCol.name)} DESC\nLIMIT 1 OFFSET 1;`,
      checkType: 'result_ordered',
      requireKeywords: ['LIMIT', 'OFFSET'],
    });
    if (t3) tasks.push(t3);
  }

  if (tasks.length === 0) {
    tasks.push({
      id: 'l5-fb',
      text: `Muestra los primeros 5 registros de ${codeTag(table.name)} ordenados por ${codeTag(labelCol.name)} descendente.`,
      hint: `Usa <code>ORDER BY ${escHtml(labelCol.name)} DESC LIMIT 5</code>.`,
      solution: `SELECT *\nFROM ${qt}\nORDER BY ${quoteIdent(labelCol.name)} DESC\nLIMIT 5;`,
      checkType: 'result_ordered',
    });
  }

  return {
    id: 'lesson-5',
    number: '5',
    shortTitle: 'Repaso: SELECT simples',
    title: 'Lección 5: Repaso de consultas SELECT simples',
    category: 'core',
    mode: 'select',
    focusTables: [table.name],
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>En este repaso practicarás la combinación de <code>SELECT</code>, <code>WHERE</code>, <code>ORDER BY</code>, <code>LIMIT</code> y <code>OFFSET</code> sobre la tabla <strong>${escHtml(table.name)}</strong>.</p>
      <div class="syntax-box">
        <div class="syntax-label">Estructura combinada</div>
        <pre><code>SELECT columna1, columna2
FROM ${escHtml(table.name)}
WHERE condicion
ORDER BY columna1 DESC
LIMIT 5 OFFSET 0;</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 6: INNER JOIN
// ---------------------------------------------------------------------------
function buildLesson6(db, schema, rel, fallbackTable, rng) {
  if (!rel) {
    // Base de datos de 1 sola tabla: ofrecer Self-JOIN si hay columna categórica
    const qt = quoteIdent(fallbackTable.name);
    const cat = fallbackTable.categoricalCols[0];
    const pk = fallbackTable.pkCol || fallbackTable.columns[0];
    const lbl = fallbackTable.labelCol || fallbackTable.columns[0];
    const tasks = [];
    if (cat && pk) {
      const tSelf = verifySelectTask(db, {
        id: 'l6-self',
        text: `Tu base de datos no tiene dos tablas relacionadas por clave foránea, así que practicaremos un <strong>Self-JOIN</strong>: encuentra pares distintos de registros en ${codeTag(fallbackTable.name)} que compartan el mismo ${codeTag(cat.name)} (muestra <code>a.${escHtml(lbl.name)}</code> y <code>b.${escHtml(lbl.name)}</code> con <code>a.${escHtml(pk.name)} &lt; b.${escHtml(pk.name)}</code>).`,
        hint: `Une la tabla consigo misma usando alias: <code>FROM ${escHtml(fallbackTable.name)} a INNER JOIN ${escHtml(fallbackTable.name)} b ON a.${escHtml(cat.name)} = b.${escHtml(cat.name)} AND a.${escHtml(pk.name)} &lt; b.${escHtml(pk.name)}</code>.`,
        solution: `SELECT a.${quoteIdent(lbl.name)}, b.${quoteIdent(lbl.name)}\nFROM ${qt} a\nINNER JOIN ${qt} b\n  ON a.${quoteIdent(cat.name)} = b.${quoteIdent(cat.name)}\n  AND a.${quoteIdent(pk.name)} < b.${quoteIdent(pk.name)};`,
        checkType: 'result_unordered',
        requireKeywords: ['JOIN'],
      });
      if (tSelf) tasks.push(tSelf);
    }

    return {
      id: 'lesson-6',
      number: '6',
      shortTitle: 'Consultas con INNER JOIN',
      title: 'Lección 6: Consultas multitabla con INNER JOIN',
      category: 'core',
      mode: 'select',
      adaptedBadge: 'Self-JOIN (1 tabla)',
      focusTables: [fallbackTable.name],
      defaultQuery: `SELECT * FROM ${qt};`,
      theoryHtml: `
        <p><code>INNER JOIN</code> combina filas de dos tablas que coincidan según una condición en <code>ON</code>. Cuando tu base de datos tiene una sola tabla, también puedes unir una tabla consigo misma (<em>Self-JOIN</em>) usando alias.</p>
      `,
      tasks,
    };
  }

  const child = schema.tableMap.get(rel.childTable);
  const parent = schema.tableMap.get(rel.parentTable);
  const qc = quoteIdent(child.name);
  const qp = quoteIdent(parent.name);
  const cLabel = child.labelCol || child.columns.find((c) => c.name !== rel.childCol) || child.columns[0];
  const pLabel = parent.labelCol || parent.columns.find((c) => c.name !== rel.parentCol) || parent.columns[0];
  const cNum = child.numericCols[0] || parent.numericCols[0];
  const cNumTable = child.numericCols[0] ? child : parent;

  const tasks = [];

  // Task 1: Basic INNER JOIN
  const t1 = verifySelectTask(db, {
    id: 'l6-t1',
    text: `Une ${codeTag(child.name)} con ${codeTag(parent.name)} usando ${codeTag('INNER JOIN')} para mostrar ${codeTag(`${child.name}.${cLabel.name}`)} junto a ${codeTag(`${parent.name}.${pLabel.name}`)}.`,
    hint: `Conecta ${codeTag(`${child.name}.${rel.childCol} = ${parent.name}.${rel.parentCol}`)} en la cláusula <code>ON</code>.`,
    solution: `SELECT ${qc}.${quoteIdent(cLabel.name)}, ${qp}.${quoteIdent(pLabel.name)}\nFROM ${qc}\nINNER JOIN ${qp}\n  ON ${qc}.${quoteIdent(rel.childCol)} = ${qp}.${quoteIdent(rel.parentCol)};`,
    checkType: 'result_unordered',
    requireKeywords: ['JOIN'],
  });
  if (t1) tasks.push(t1);

  // Task 2: INNER JOIN + WHERE
  if (cNum && cNum.numericStats) {
    const med = cNum.numericStats.median;
    const numTblQ = quoteIdent(cNumTable.name);
    const t2 = verifySelectTask(db, {
      id: 'l6-t2',
      text: `Muestra ${codeTag(`${child.name}.${cLabel.name}`)}, ${codeTag(`${parent.name}.${pLabel.name}`)} y ${codeTag(`${cNumTable.name}.${cNum.name}`)} únicamente cuando ${codeTag(cNum.name)} sea mayor que ${codeTag(formatNum(med))}.`,
      hint: `Agrega <code>WHERE ${escHtml(cNumTable.name)}.${escHtml(cNum.name)} > ${formatNum(med)}</code> después del <code>JOIN</code>.`,
      solution: `SELECT ${qc}.${quoteIdent(cLabel.name)}, ${qp}.${quoteIdent(pLabel.name)}, ${numTblQ}.${quoteIdent(cNum.name)}\nFROM ${qc}\nINNER JOIN ${qp}\n  ON ${qc}.${quoteIdent(rel.childCol)} = ${qp}.${quoteIdent(rel.parentCol)}\nWHERE ${numTblQ}.${quoteIdent(cNum.name)} > ${formatNum(med)};`,
      checkType: 'result_unordered',
      requireKeywords: ['JOIN', 'WHERE'],
    });
    if (t2) tasks.push(t2);

    // Task 3: INNER JOIN + ORDER BY DESC
    const t3 = verifySelectTask(db, {
      id: 'l6-t3',
      text: `Lista ${codeTag(`${child.name}.${cLabel.name}`)}, ${codeTag(`${parent.name}.${pLabel.name}`)} y ${codeTag(cNum.name)} ordenados por ${codeTag(cNum.name)} de mayor a menor.`,
      hint: `Añade <code>ORDER BY ${escHtml(cNumTable.name)}.${escHtml(cNum.name)} DESC</code> al final.`,
      solution: `SELECT ${qc}.${quoteIdent(cLabel.name)}, ${qp}.${quoteIdent(pLabel.name)}, ${numTblQ}.${quoteIdent(cNum.name)}\nFROM ${qc}\nINNER JOIN ${qp}\n  ON ${qc}.${quoteIdent(rel.childCol)} = ${qp}.${quoteIdent(rel.parentCol)}\nORDER BY ${numTblQ}.${quoteIdent(cNum.name)} DESC;`,
      checkType: 'result_ordered',
      requireKeywords: ['JOIN', 'ORDER BY'],
    });
    if (t3) tasks.push(t3);
  }

  return {
    id: 'lesson-6',
    number: '6',
    shortTitle: 'Consultas con INNER JOIN',
    title: 'Lección 6: Consultas multitabla con INNER JOIN',
    category: 'core',
    mode: 'select',
    focusTables: [child.name, parent.name],
    defaultQuery: `SELECT *\nFROM ${qc}\nINNER JOIN ${qp}\n  ON ${qc}.${quoteIdent(rel.childCol)} = ${qp}.${quoteIdent(rel.parentCol)};`,
    theoryHtml: `
      <p>En una base de datos normalizada, los datos relacionados se dividen en varias tablas conectadas por una clave primaria y una clave foránea. Con <code>INNER JOIN</code> unimos filas que tienen coincidencia en ambas tablas.</p>
      <div class="syntax-box">
        <div class="syntax-label">Unión interna entre ${escHtml(child.name)} y ${escHtml(parent.name)}</div>
        <pre><code>SELECT ${escHtml(child.name)}.${escHtml(cLabel.name)}, ${escHtml(parent.name)}.${escHtml(pLabel.name)}
FROM ${escHtml(child.name)}
INNER JOIN ${escHtml(parent.name)}
  ON ${escHtml(child.name)}.${escHtml(rel.childCol)} = ${escHtml(parent.name)}.${escHtml(rel.parentCol)};</code></pre>
      </div>
      <p>Usa la notación <code>tabla.columna</code> cuando ambas tablas compartan columnas con el mismo nombre (por ejemplo, <code>id</code> o <code>nombre</code>).</p>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 7: OUTER JOIN (LEFT JOIN)
// ---------------------------------------------------------------------------
function buildLesson7(db, schema, rel, fallbackTable, rng) {
  if (!rel) {
    return {
      id: 'lesson-7',
      number: '7',
      shortTitle: 'Uniones LEFT JOIN',
      title: 'Lección 7: Uniones externas (LEFT JOIN)',
      category: 'core',
      mode: 'select',
      adaptedBadge: 'Requiere 2+ tablas relacionadas',
      focusTables: [fallbackTable.name],
      defaultQuery: `SELECT * FROM ${quoteIdent(fallbackTable.name)};`,
      theoryHtml: `
        <p><code>LEFT JOIN</code> devuelve todas las filas de la tabla izquierda junto con las coincidencias de la tabla derecha; si no existe coincidencia, las columnas de la derecha aparecen como <code>NULL</code>.</p>
        <div class="callout-warn">Tu base de datos actual no tiene múltiples tablas relacionadas. Sube una base de datos con 2 o más tablas relacionadas (o prueba una base de demostración) para practicar ejercicios de <code>LEFT JOIN</code>.</div>
      `,
      tasks: [],
    };
  }

  const parent = schema.tableMap.get(rel.parentTable);
  const child = schema.tableMap.get(rel.childTable);
  const qp = quoteIdent(parent.name);
  const qc = quoteIdent(child.name);
  const pLabel = parent.labelCol || parent.columns[0];
  const cLabel = child.labelCol || child.columns.find((c) => c.name !== rel.childCol) || child.columns[0];
  const tasks = [];

  // Task 1: All parent rows with matching child rows (LEFT JOIN)
  const t1 = verifySelectTask(db, {
    id: 'l7-t1',
    text: `Lista <strong>todos</strong> los registros de ${codeTag(parent.name)} (${codeTag(pLabel.name)}) junto con su ${codeTag(`${child.name}.${cLabel.name}`)} asociado usando ${codeTag('LEFT JOIN')}, incluso si no tienen correspondencia en ${codeTag(child.name)}.`,
    hint: `Coloca ${codeTag(parent.name)} en <code>FROM</code> y haz <code>LEFT JOIN ${escHtml(child.name)}</code>.`,
    solution: `SELECT ${qp}.${quoteIdent(pLabel.name)}, ${qc}.${quoteIdent(cLabel.name)}\nFROM ${qp}\nLEFT JOIN ${qc}\n  ON ${qp}.${quoteIdent(rel.parentCol)} = ${qc}.${quoteIdent(rel.childCol)};`,
    checkType: 'result_unordered',
    requireKeywords: ['LEFT'],
  });
  if (t1) tasks.push(t1);

  // Task 2: Distinct parents that DO have at least one child
  const t2 = verifySelectTask(db, {
    id: 'l7-t2',
    text: `Muestra sin duplicados (${codeTag('DISTINCT')}) el ${codeTag(pLabel.name)} de cada registro de ${codeTag(parent.name)} que sí tenga al menos un registro relacionado en ${codeTag(child.name)}.`,
    hint: `Puedes usar <code>INNER JOIN</code> o <code>LEFT JOIN ... WHERE ${escHtml(child.name)}.${escHtml(rel.childCol)} IS NOT NULL</code> con <code>SELECT DISTINCT</code>.`,
    solution: `SELECT DISTINCT ${qp}.${quoteIdent(pLabel.name)}\nFROM ${qp}\nINNER JOIN ${qc}\n  ON ${qp}.${quoteIdent(rel.parentCol)} = ${qc}.${quoteIdent(rel.childCol)};`,
    checkType: 'result_unordered',
    requireKeywords: ['DISTINCT', 'JOIN'],
  });
  if (t2) tasks.push(t2);

  // Task 3: Unmatched parents (if any exist!)
  if (rel.unmatchedParents > 0) {
    const t3 = verifySelectTask(db, {
      id: 'l7-t3',
      text: `Encuentra los registros de ${codeTag(parent.name)} (${codeTag(pLabel.name)}) que <strong>no</strong> tienen ningún registro asociado en ${codeTag(child.name)}.`,
      hint: `Haz un <code>LEFT JOIN</code> y filtra con <code>WHERE ${escHtml(child.name)}.${escHtml(rel.childCol)} IS NULL</code>.`,
      solution: `SELECT ${qp}.${quoteIdent(pLabel.name)}\nFROM ${qp}\nLEFT JOIN ${qc}\n  ON ${qp}.${quoteIdent(rel.parentCol)} = ${qc}.${quoteIdent(rel.childCol)}\nWHERE ${qc}.${quoteIdent(rel.childCol)} IS NULL;`,
      checkType: 'result_unordered',
      requireKeywords: ['LEFT', 'IS NULL'],
    });
    if (t3) tasks.push(t3);
  }

  return {
    id: 'lesson-7',
    number: '7',
    shortTitle: 'Uniones LEFT JOIN',
    title: 'Lección 7: Uniones externas (OUTER / LEFT JOIN)',
    category: 'core',
    mode: 'select',
    focusTables: [parent.name, child.name],
    defaultQuery: `SELECT ${qp}.${quoteIdent(pLabel.name)}, ${qc}.${quoteIdent(cLabel.name)}\nFROM ${qp}\nLEFT JOIN ${qc}\n  ON ${qp}.${quoteIdent(rel.parentCol)} = ${qc}.${quoteIdent(rel.childCol)};`,
    theoryHtml: `
      <p>A diferencia de <code>INNER JOIN</code> (que descarta filas sin coincidencia), un <code>LEFT JOIN</code> conserva <strong>todas</strong> las filas de la tabla izquierda y rellena con <code>NULL</code> las columnas de la tabla derecha cuando no hay correspondencia.</p>
      <div class="syntax-box">
        <div class="syntax-label">Conservar todas las filas de ${escHtml(parent.name)}</div>
        <pre><code>SELECT ${escHtml(parent.name)}.${escHtml(pLabel.name)}, ${escHtml(child.name)}.${escHtml(cLabel.name)}
FROM ${escHtml(parent.name)}
LEFT JOIN ${escHtml(child.name)}
  ON ${escHtml(parent.name)}.${escHtml(rel.parentCol)} = ${escHtml(child.name)}.${escHtml(rel.childCol)};</code></pre>
      </div>
      <p>Esta técnica es indispensable para detectar registros "huérfanos" o entidades sin actividad asociada (combinándola con <code>WHERE derecha.id IS NULL</code>).</p>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 8: Valores NULL
// ---------------------------------------------------------------------------
function buildLesson8(db, schema, nullTable, leftJoinRel, fallbackTable, rng) {
  const tasks = [];
  const focusTables = [];

  if (nullTable) {
    focusTables.push(nullTable.name);
    const qt = quoteIdent(nullTable.name);
    const nCol = nullTable.nullableCols[0];
    const lbl = nullTable.labelCol || nullTable.columns[0];

    const t1 = verifySelectTask(db, {
      id: 'l8-t1',
      text: `Encuentra todos los registros de ${codeTag(nullTable.name)} donde la columna ${codeTag(nCol.name)} sea ${codeTag('NULL')} (sin dato).`,
      hint: `Nunca uses <code>= NULL</code>; usa siempre <code>WHERE ${escHtml(nCol.name)} IS NULL</code>.`,
      solution: `SELECT *\nFROM ${qt}\nWHERE ${quoteIdent(nCol.name)} IS NULL;`,
      checkType: 'result_unordered',
      requireKeywords: ['IS NULL'],
    });
    if (t1) tasks.push(t1);

    const t2 = verifySelectTask(db, {
      id: 'l8-t2',
      text: `Muestra ${codeTag(lbl.name)} y ${codeTag(nCol.name)} de las filas de ${codeTag(nullTable.name)} donde ${codeTag(nCol.name)} <strong>no</strong> sea nulo.`,
      hint: `Usa <code>WHERE ${escHtml(nCol.name)} IS NOT NULL</code>.`,
      solution: `SELECT ${quoteIdent(lbl.name)}, ${quoteIdent(nCol.name)}\nFROM ${qt}\nWHERE ${quoteIdent(nCol.name)} IS NOT NULL;`,
      checkType: 'result_unordered',
      requireKeywords: ['IS NOT NULL'],
    });
    if (t2) tasks.push(t2);
  }

  if (leftJoinRel && leftJoinRel.unmatchedParents > 0) {
    const parent = schema.tableMap.get(leftJoinRel.parentTable);
    const child = schema.tableMap.get(leftJoinRel.childTable);
    if (!focusTables.includes(parent.name)) focusTables.push(parent.name);
    if (!focusTables.includes(child.name)) focusTables.push(child.name);
    const qp = quoteIdent(parent.name);
    const qc = quoteIdent(child.name);
    const pLabel = parent.labelCol || parent.columns[0];

    const t3 = verifySelectTask(db, {
      id: 'l8-t3',
      text: `Usando ${codeTag('LEFT JOIN')} e ${codeTag('IS NULL')}, encuentra los ${codeTag(pLabel.name)} de ${codeTag(parent.name)} que no aparecen en ${codeTag(child.name)}.`,
      hint: `Une ${codeTag(parent.name)} con ${codeTag(child.name)} y filtra <code>WHERE ${escHtml(child.name)}.${escHtml(leftJoinRel.childCol)} IS NULL</code>.`,
      solution: `SELECT ${qp}.${quoteIdent(pLabel.name)}\nFROM ${qp}\nLEFT JOIN ${qc}\n  ON ${qp}.${quoteIdent(leftJoinRel.parentCol)} = ${qc}.${quoteIdent(leftJoinRel.childCol)}\nWHERE ${qc}.${quoteIdent(leftJoinRel.childCol)} IS NULL;`,
      checkType: 'result_unordered',
      requireKeywords: ['IS NULL'],
    });
    if (t3) tasks.push(t3);
  }

  // Fallback si la BD no tiene ningún NULL
  if (tasks.length === 0) {
    focusTables.push(fallbackTable.name);
    const qt = quoteIdent(fallbackTable.name);
    const col = fallbackTable.labelCol || fallbackTable.columns[0];
    const tFb = verifySelectTask(db, {
      id: 'l8-fb',
      text: `Tu base de datos no contiene celdas vacías (<code>NULL</code>). Verifica qué filas de ${codeTag(fallbackTable.name)} tienen un valor válido (no nulo) en ${codeTag(col.name)}.`,
      hint: `Usa <code>WHERE ${escHtml(col.name)} IS NOT NULL</code>.`,
      solution: `SELECT *\nFROM ${qt}\nWHERE ${quoteIdent(col.name)} IS NOT NULL;`,
      checkType: 'result_unordered',
      requireKeywords: ['IS NOT NULL'],
    });
    if (tFb) tasks.push(tFb);
  }

  const mainTbl = focusTables[0] || fallbackTable.name;
  const exCol = nullTable ? nullTable.nullableCols[0].name : (fallbackTable.labelCol?.name || 'columna');

  return {
    id: 'lesson-8',
    number: '8',
    shortTitle: 'Trabajando con NULL',
    title: 'Lección 8: Breve guía sobre valores NULL',
    category: 'core',
    mode: 'select',
    focusTables,
    defaultQuery: `SELECT * FROM ${quoteIdent(mainTbl)};`,
    theoryHtml: `
      <p>En SQL, <code>NULL</code> representa la ausencia de un valor (desconocido o vacío). Como <code>NULL</code> no es igual a nada —ni siquiera a otro <code>NULL</code>—, no puedes compararlo con <code>=</code> ni <code>!=</code>.</p>
      <div class="syntax-box">
        <div class="syntax-label">Comprobar valores nulos</div>
        <pre><code>SELECT *
FROM ${escHtml(mainTbl)}
WHERE ${escHtml(exCol)} IS NULL;</code></pre>
      </div>
      <p>Usa siempre <code>IS NULL</code> o <code>IS NOT NULL</code>. También puedes sustituir nulos al mostrarlos usando <code>COALESCE(${escHtml(exCol)}, 'Sin dato')</code>.</p>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 9: Expresiones y Alias (AS)
// ---------------------------------------------------------------------------
function buildLesson9(db, numTable, textTable, rng) {
  const table = numTable.numericCols.length > 0 ? numTable : textTable;
  const qt = quoteIdent(table.name);
  const labelCol = table.labelCol || table.columns[0];
  const n1 = table.numericCols[0];
  const n2 = table.numericCols[1];
  const tasks = [];

  if (n1) {
    const qn1 = quoteIdent(n1.name);
    const ql = quoteIdent(labelCol.name);

    const t1 = verifySelectTask(db, {
      id: 'l9-t1',
      text: `Muestra ${codeTag(labelCol.name)} y el valor de ${codeTag(n1.name)} incrementado en un 10% (<code>${escHtml(n1.name)} * 1.1</code>) usando ${codeTag('ROUND(..., 2)')} con un alias descriptivo.`,
      hint: `Escribe <code>SELECT ${escHtml(labelCol.name)}, ROUND(${escHtml(n1.name)} * 1.1, 2) AS valor_ajustado FROM ${escHtml(table.name)};</code>.`,
      solution: `SELECT ${ql}, ROUND(${qn1} * 1.1, 2) AS valor_ajustado\nFROM ${qt};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
    });
    if (t1) tasks.push(t1);

    if (n2) {
      const qn2 = quoteIdent(n2.name);
      const t2 = verifySelectTask(db, {
        id: 'l9-t2',
        text: `Calcula la diferencia <code>${escHtml(n1.name)} - ${escHtml(n2.name)}</code> para cada fila de ${codeTag(table.name)} junto con ${codeTag(labelCol.name)}.`,
        hint: `Usa una expresión aritmética en el <code>SELECT</code>: <code>${escHtml(n1.name)} - ${escHtml(n2.name)} AS diferencia</code>.`,
        solution: `SELECT ${ql}, (${qn1} - ${qn2}) AS diferencia\nFROM ${qt};`,
        checkType: 'result_unordered',
        ignoreAliases: true,
      });
      if (t2) tasks.push(t2);

      const t3 = verifySelectTask(db, {
        id: 'l9-t3',
        text: `Muestra ${codeTag(labelCol.name)} y el producto <code>${escHtml(n1.name)} * ${escHtml(n2.name)}</code> ordenado de mayor a menor por ese cálculo.`,
        hint: `Define un alias con <code>AS total_calculado</code> y úsalo en <code>ORDER BY total_calculado DESC</code>.`,
        solution: `SELECT ${ql}, (${qn1} * ${qn2}) AS total_calculado\nFROM ${qt}\nORDER BY total_calculado DESC;`,
        checkType: 'result_ordered',
        ignoreAliases: true,
      });
      if (t3) tasks.push(t3);
    } else if (n1.numericStats && n1.numericStats.isInteger) {
      const tEven = verifySelectTask(db, {
        id: 'l9-t2b',
        text: `Encuentra las filas de ${codeTag(table.name)} donde ${codeTag(n1.name)} sea un número <strong>par</strong> (resto de dividir entre 2 igual a 0).`,
        hint: `Usa el operador módulo: <code>WHERE ${escHtml(n1.name)} % 2 = 0</code>.`,
        solution: `SELECT *\nFROM ${qt}\nWHERE ${qn1} % 2 = 0;`,
        checkType: 'result_unordered',
      });
      if (tEven) tasks.push(tEven);
    }
  }

  // Concatenación de texto si hay 2 columnas de texto
  if (table.textCols.length >= 2) {
    const tc1 = table.textCols[0];
    const tc2 = table.textCols[1];
    const tConcat = verifySelectTask(db, {
      id: 'l9-t4',
      text: `Combina ${codeTag(tc1.name)} y ${codeTag(tc2.name)} en una sola columna separada por <code>' - '</code> usando el operador <code>||</code>.`,
      hint: `En SQLite la concatenación usa <code>||</code>: <code>${escHtml(tc1.name)} || ' - ' || ${escHtml(tc2.name)} AS etiqueta</code>.`,
      solution: `SELECT ${quoteIdent(tc1.name)} || ' - ' || ${quoteIdent(tc2.name)} AS etiqueta\nFROM ${qt};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
    });
    if (tConcat) tasks.push(tConcat);
  }

  const exNum = n1 ? n1.name : 'valor';

  return {
    id: 'lesson-9',
    number: '9',
    shortTitle: 'Expresiones y Alias (AS)',
    title: 'Lección 9: Consultas con expresiones matemáticas y alias',
    category: 'core',
    mode: 'select',
    focusTables: [table.name],
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>Además de seleccionar columnas tal como están guardadas, SQL permite calcular expresiones aritméticas (<code>+</code>, <code>-</code>, <code>*</code>, <code>/</code>, <code>%</code>), funciones como <code>ROUND()</code> o concatenación de textos (<code>||</code>) y darles un nombre legible con <code>AS</code>.</p>
      <div class="syntax-box">
        <div class="syntax-label">Expresión con alias</div>
        <pre><code>SELECT ${escHtml(labelCol.name)}, ROUND(${escHtml(exNum)} * 1.1, 2) AS con_incremento
FROM ${escHtml(table.name)};</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 10: Agregaciones Pt. 1 (COUNT, MIN, MAX, AVG, SUM, GROUP BY)
// ---------------------------------------------------------------------------
function buildLesson10(db, groupTable, numTable, rng) {
  const table = groupTable;
  const qt = quoteIdent(table.name);
  const numCol = table.numericCols[0] || numTable.numericCols[0];
  const sameTableNum = table.numericCols[0];
  const catCol = table.categoricalCols[0];
  const tasks = [];

  if (sameTableNum) {
    const qn = quoteIdent(sameTableNum.name);
    const tMax = verifySelectTask(db, {
      id: 'l10-t1',
      text: `Encuentra el valor <strong>máximo</strong> de ${codeTag(sameTableNum.name)} en la tabla ${codeTag(table.name)}.`,
      hint: `Usa la función de agregación <code>MAX(${escHtml(sameTableNum.name)})</code>.`,
      solution: `SELECT MAX(${qn}) AS maximo\nFROM ${qt};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
    });
    if (tMax) tasks.push(tMax);
  } else {
    const tCnt = verifySelectTask(db, {
      id: 'l10-t1b',
      text: `Cuenta el número total de filas en la tabla ${codeTag(table.name)}.`,
      hint: `Usa <code>SELECT COUNT(*) FROM ${escHtml(table.name)};</code>.`,
      solution: `SELECT COUNT(*) AS total\nFROM ${qt};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
    });
    if (tCnt) tasks.push(tCnt);
  }

  if (catCol && sameTableNum) {
    const qc = quoteIdent(catCol.name);
    const qn = quoteIdent(sameTableNum.name);

    const tAvg = verifySelectTask(db, {
      id: 'l10-t2',
      text: `Para cada ${codeTag(catCol.name)}, calcula el <strong>promedio</strong> (${codeTag('AVG')}) de ${codeTag(sameTableNum.name)} en ${codeTag(table.name)}.`,
      hint: `Agrupa con <code>GROUP BY ${escHtml(catCol.name)}</code> y selecciona <code>${escHtml(catCol.name)}, AVG(${escHtml(sameTableNum.name)})</code>.`,
      solution: `SELECT ${qc}, AVG(${qn}) AS promedio\nFROM ${qt}\nGROUP BY ${qc};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
      requireKeywords: ['GROUP BY', 'AVG'],
    });
    if (tAvg) tasks.push(tAvg);

    const tSum = verifySelectTask(db, {
      id: 'l10-t3',
      text: `Calcula la <strong>suma total</strong> (${codeTag('SUM')}) de ${codeTag(sameTableNum.name)} para cada ${codeTag(catCol.name)}.`,
      hint: `Usa <code>SUM(${escHtml(sameTableNum.name)})</code> junto con <code>GROUP BY ${escHtml(catCol.name)}</code>.`,
      solution: `SELECT ${qc}, SUM(${qn}) AS suma_total\nFROM ${qt}\nGROUP BY ${qc};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
      requireKeywords: ['GROUP BY', 'SUM'],
    });
    if (tSum) tasks.push(tSum);
  } else if (catCol) {
    const qc = quoteIdent(catCol.name);
    const tGroupCnt = verifySelectTask(db, {
      id: 'l10-t2b',
      text: `Cuenta cuántos registros existen para cada valor de ${codeTag(catCol.name)} en ${codeTag(table.name)}.`,
      hint: `Usa <code>SELECT ${escHtml(catCol.name)}, COUNT(*) FROM ${escHtml(table.name)} GROUP BY ${escHtml(catCol.name)};</code>.`,
      solution: `SELECT ${qc}, COUNT(*) AS cantidad\nFROM ${qt}\nGROUP BY ${qc};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
      requireKeywords: ['GROUP BY', 'COUNT'],
    });
    if (tGroupCnt) tasks.push(tGroupCnt);
  }

  return {
    id: 'lesson-10',
    number: '10',
    shortTitle: 'Agregaciones y GROUP BY',
    title: 'Lección 10: Funciones de agregación (Pt. 1)',
    category: 'core',
    mode: 'select',
    focusTables: [table.name],
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>Las funciones de agregación resumen múltiples filas en un solo valor: <code>COUNT()</code>, <code>MIN()</code>, <code>MAX()</code>, <code>AVG()</code> y <code>SUM()</code>. Al combinarlas con <code>GROUP BY</code>, obtenemos un resumen por cada grupo o categoría.</p>
      <div class="syntax-box">
        <div class="syntax-label">Agregación agrupada</div>
        <pre><code>SELECT ${escHtml(catCol ? catCol.name : 'categoria')}, AVG(${escHtml(sameTableNum ? sameTableNum.name : 'valor')}) AS promedio
FROM ${escHtml(table.name)}
GROUP BY ${escHtml(catCol ? catCol.name : 'categoria')};</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 11: Agregaciones Pt. 2 (HAVING)
// ---------------------------------------------------------------------------
function buildLesson11(db, groupTable, numTable, rng) {
  const table = groupTable;
  const qt = quoteIdent(table.name);
  const catCol = table.categoricalCols[0];
  const numCol = table.numericCols[0];
  const tasks = [];

  if (catCol && catCol.topValues.length > 0) {
    const qc = quoteIdent(catCol.name);
    const topVal = catCol.topValues[0].value;

    const t1 = verifySelectTask(db, {
      id: 'l11-t1',
      text: `Cuenta cuántos registros de ${codeTag(table.name)} tienen ${codeTag(catCol.name)} igual a ${codeTag(topVal)}.`,
      hint: `Usa <code>COUNT(*)</code> junto con <code>WHERE ${escHtml(catCol.name)} = ${sqlLiteral(topVal)}</code>.`,
      solution: `SELECT COUNT(*) AS total\nFROM ${qt}\nWHERE ${qc} = ${sqlLiteral(topVal)};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
      requireKeywords: ['COUNT'],
    });
    if (t1) tasks.push(t1);

    const t2 = verifySelectTask(db, {
      id: 'l11-t2',
      text: `Cuenta cuántos registros tiene cada ${codeTag(catCol.name)} en ${codeTag(table.name)}.`,
      hint: `Agrupa por ${codeTag(catCol.name)} y selecciona <code>${escHtml(catCol.name)}, COUNT(*)</code>.`,
      solution: `SELECT ${qc}, COUNT(*) AS cantidad\nFROM ${qt}\nGROUP BY ${qc};`,
      checkType: 'result_unordered',
      ignoreAliases: true,
      requireKeywords: ['GROUP BY', 'COUNT'],
    });
    if (t2) tasks.push(t2);

    // Encontrar un umbral útil para HAVING COUNT(*) >= k
    const counts = catCol.topValues.map((v) => v.count);
    const maxCnt = Math.max(...counts);
    const minCnt = Math.min(...counts);
    if (maxCnt > minCnt) {
      const threshold = minCnt;
      const tHaving = verifySelectTask(db, {
        id: 'l11-t3',
        text: `Muestra únicamente los grupos de ${codeTag(catCol.name)} y su conteo que tengan <strong>más de ${threshold}</strong> registro${threshold === 1 ? '' : 's'}.`,
        hint: `Usa <code>HAVING COUNT(*) > ${threshold}</code> después de <code>GROUP BY</code>.`,
        solution: `SELECT ${qc}, COUNT(*) AS cantidad\nFROM ${qt}\nGROUP BY ${qc}\nHAVING COUNT(*) > ${threshold};`,
        checkType: 'result_unordered',
        ignoreAliases: true,
        requireKeywords: ['GROUP BY', 'HAVING'],
      });
      if (tHaving) tasks.push(tHaving);
    }

    if (numCol) {
      const qn = quoteIdent(numCol.name);
      const groupSums = safeExec(db, `SELECT ${qc}, SUM(${qn}) FROM ${qt} GROUP BY ${qc} ORDER BY SUM(${qn}) ASC;`);
      if (groupSums.ok && groupSums.values.length >= 2) {
        const midIdx = Math.floor(groupSums.values.length / 2) - 1;
        const cutVal = Number(groupSums.values[Math.max(0, midIdx)][1]);
        if (!Number.isNaN(cutVal)) {
          const tHavingSum = verifySelectTask(db, {
            id: 'l11-t4',
            text: `Obtén cada ${codeTag(catCol.name)} y la suma de ${codeTag(numCol.name)} únicamente para los grupos cuya suma sea <strong>mayor que ${formatNum(cutVal)}</strong>.`,
            hint: `Usa <code>GROUP BY ${escHtml(catCol.name)} HAVING SUM(${escHtml(numCol.name)}) > ${formatNum(cutVal)}</code>.`,
            solution: `SELECT ${qc}, SUM(${qn}) AS suma\nFROM ${qt}\nGROUP BY ${qc}\nHAVING SUM(${qn}) > ${formatNum(cutVal)};`,
            checkType: 'result_unordered',
            ignoreAliases: true,
            requireKeywords: ['GROUP BY', 'HAVING', 'SUM'],
          });
          if (tHavingSum) tasks.push(tHavingSum);
        }
      }
    }
  }

  return {
    id: 'lesson-11',
    number: '11',
    shortTitle: 'Filtrado de grupos (HAVING)',
    title: 'Lección 11: Funciones de agregación con HAVING (Pt. 2)',
    category: 'core',
    mode: 'select',
    focusTables: [table.name],
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>La cláusula <code>WHERE</code> filtra filas individuales <em>antes</em> de agrupar. Cuando necesitas filtrar grupos ya agregados (por ejemplo, según un <code>COUNT()</code>, <code>SUM()</code> o <code>AVG()</code>), debes usar <code>HAVING</code> después de <code>GROUP BY</code>.</p>
      <div class="syntax-box">
        <div class="syntax-label">Filtrar grupos con HAVING</div>
        <pre><code>SELECT ${escHtml(catCol ? catCol.name : 'grupo')}, COUNT(*) AS total
FROM ${escHtml(table.name)}
GROUP BY ${escHtml(catCol ? catCol.name : 'grupo')}
HAVING COUNT(*) &gt; 1;</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 12: Orden de ejecución de una consulta
// ---------------------------------------------------------------------------
function buildLesson12(db, schema, rel, groupTable, rng) {
  const tasks = [];
  const focusTables = [];

  if (rel) {
    const child = schema.tableMap.get(rel.childTable);
    const parent = schema.tableMap.get(rel.parentTable);
    focusTables.push(parent.name, child.name);
    const qp = quoteIdent(parent.name);
    const qc = quoteIdent(child.name);
    const pLabel = parent.labelCol || parent.columns[0];
    const cNum = child.numericCols[0];

    const t1 = verifySelectTask(db, {
      id: 'l12-t1',
      text: `Calcula cuántos registros de ${codeTag(child.name)} tiene cada ${codeTag(`${parent.name}.${pLabel.name}`)}, ordenado de mayor a menor cantidad.`,
      hint: `Une ${codeTag(parent.name)} con ${codeTag(child.name)}, agrupa por <code>${escHtml(parent.name)}.${escHtml(pLabel.name)}</code> y ordena por <code>COUNT(*) DESC</code>.`,
      solution: `SELECT ${qp}.${quoteIdent(pLabel.name)}, COUNT(${qc}.${quoteIdent(rel.childCol)}) AS total\nFROM ${qp}\nINNER JOIN ${qc}\n  ON ${qp}.${quoteIdent(rel.parentCol)} = ${qc}.${quoteIdent(rel.childCol)}\nGROUP BY ${qp}.${quoteIdent(pLabel.name)}\nORDER BY total DESC;`,
      checkType: 'result_ordered',
      ignoreAliases: true,
      requireKeywords: ['JOIN', 'GROUP BY', 'ORDER BY'],
    });
    if (t1) tasks.push(t1);

    if (cNum) {
      const t2 = verifySelectTask(db, {
        id: 'l12-t2',
        text: `Encuentra los <strong>3</strong> registros de ${codeTag(parent.name)} (${codeTag(pLabel.name)}) con mayor suma total de ${codeTag(`${child.name}.${cNum.name}`)}.`,
        hint: `Combina <code>INNER JOIN</code>, <code>GROUP BY</code>, <code>SUM(${escHtml(child.name)}.${escHtml(cNum.name)})</code>, <code>ORDER BY ... DESC</code> y <code>LIMIT 3</code>.`,
        solution: `SELECT ${qp}.${quoteIdent(pLabel.name)}, SUM(${qc}.${quoteIdent(cNum.name)}) AS suma_total\nFROM ${qp}\nINNER JOIN ${qc}\n  ON ${qp}.${quoteIdent(rel.parentCol)} = ${qc}.${quoteIdent(rel.childCol)}\nGROUP BY ${qp}.${quoteIdent(pLabel.name)}\nORDER BY suma_total DESC\nLIMIT 3;`,
        checkType: 'result_ordered',
        ignoreAliases: true,
        requireKeywords: ['JOIN', 'GROUP BY', 'ORDER BY', 'LIMIT'],
      });
      if (t2) tasks.push(t2);
    }
  } else {
    focusTables.push(groupTable.name);
    const qt = quoteIdent(groupTable.name);
    const cat = groupTable.categoricalCols[0] || groupTable.columns[0];
    const num = groupTable.numericCols[0];

    const t1 = verifySelectTask(db, {
      id: 'l12-fb1',
      text: `Muestra los 3 valores de ${codeTag(cat.name)} con mayor cantidad de filas en ${codeTag(groupTable.name)}, ordenados de mayor a menor.`,
      hint: `Usa <code>GROUP BY</code>, <code>ORDER BY COUNT(*) DESC</code> y <code>LIMIT 3</code>.`,
      solution: `SELECT ${quoteIdent(cat.name)}, COUNT(*) AS cantidad\nFROM ${qt}\nGROUP BY ${quoteIdent(cat.name)}\nORDER BY cantidad DESC\nLIMIT 3;`,
      checkType: 'result_ordered',
      ignoreAliases: true,
    });
    if (t1) tasks.push(t1);

    if (num) {
      const t2 = verifySelectTask(db, {
        id: 'l12-fb2',
        text: `Obtén el promedio de ${codeTag(num.name)} por ${codeTag(cat.name)} en ${codeTag(groupTable.name)}, ordenado de mayor a menor promedio.`,
        hint: `Usa <code>GROUP BY ${escHtml(cat.name)} ORDER BY AVG(${escHtml(num.name)}) DESC</code>.`,
        solution: `SELECT ${quoteIdent(cat.name)}, AVG(${quoteIdent(num.name)}) AS promedio\nFROM ${qt}\nGROUP BY ${quoteIdent(cat.name)}\nORDER BY promedio DESC;`,
        checkType: 'result_ordered',
        ignoreAliases: true,
      });
      if (t2) tasks.push(t2);
    }
  }

  return {
    id: 'lesson-12',
    number: '12',
    shortTitle: 'Orden de ejecución SQL',
    title: 'Lección 12: Orden real de ejecución de una consulta',
    category: 'core',
    mode: 'select',
    focusTables,
    defaultQuery: `SELECT * FROM ${quoteIdent(focusTables[0])};`,
    theoryHtml: `
      <p>Aunque escribimos <code>SELECT</code> al principio, el motor SQL evalúa las cláusulas en un orden lógico específico:</p>
      <ol class="exec-order-list">
        <li><strong>FROM y JOIN</strong>: identifica las tablas y combina las filas relacionadas.</li>
        <li><strong>WHERE</strong>: filtra filas individuales antes de agrupar.</li>
        <li><strong>GROUP BY</strong>: agrupa las filas restantes según columnas clave.</li>
        <li><strong>HAVING</strong>: filtra los grupos creados usando agregaciones.</li>
        <li><strong>SELECT</strong>: evalúa las columnas y expresiones finales.</li>
        <li><strong>DISTINCT</strong>: elimina filas duplicadas del resultado.</li>
        <li><strong>ORDER BY</strong>: ordena las filas resultantes.</li>
        <li><strong>LIMIT / OFFSET</strong>: recorta el número final de filas devueltas.</li>
      </ol>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 13: INSERT INTO (Sandbox seguro)
// ---------------------------------------------------------------------------
function buildLesson13(db, table, rng) {
  const qt = quoteIdent(table.name);
  const cols = table.columns;
  const pkCol = table.pkCol;
  const labelCol = table.labelCol || cols.find((c) => !c.isPk) || cols[0];

  // Construir valores realistas para una nueva fila respetando tipos y FKs existentes
  const nextId = pkCol && pkCol.kind === 'id'
    ? (Number(safeExec(db, `SELECT MAX(${quoteIdent(pkCol.name)}) FROM ${qt};`).values[0]?.[0] || 0) + 100)
    : 9999;

  const insertValues = cols.map((c) => {
    if (c === pkCol && (c.declaredType.includes('INT') || c.kind === 'id')) return nextId;
    if (c === labelCol) return 'Registro de Prueba SQL';
    if (c.fk && c.samples.length > 0) return c.samples[0];
    if (c.kind === 'numeric') {
      return c.numericStats ? (c.numericStats.isInteger ? Math.round(c.numericStats.median || 10) : Number((c.numericStats.median || 10.5).toFixed(2))) : 10;
    }
    if (c.kind === 'date') return '2025-07-01';
    if (c.samples.length > 0) return c.samples[0];
    return 'Ejemplo';
  });

  const colList = cols.map((c) => quoteIdent(c.name)).join(', ');
  const valList = insertValues.map(sqlLiteral).join(', ');
  const initialCount = table.rowCount;

  const tasks = [
    {
      id: 'l13-t1',
      text: `Inserta una nueva fila en la tabla ${codeTag(table.name)} donde ${codeTag(labelCol.name)} sea ${codeTag('Registro de Prueba SQL')} (rellena el resto de columnas obligatorias con valores válidos).`,
      hint: `Usa <code>INSERT INTO ${escHtml(table.name)} (${cols.map((c) => escHtml(c.name)).join(', ')}) VALUES (${escHtml(valList)});</code>`,
      solution: `INSERT INTO ${qt} (${colList})\nVALUES (${valList});`,
      checkType: 'dml_check',
      previewQuery: `SELECT * FROM ${qt};`,
      verifyFn: (mutatedDb) => {
        const res = safeExec(
          mutatedDb,
          `SELECT COUNT(*) FROM ${qt} WHERE LOWER(CAST(${quoteIdent(labelCol.name)} AS TEXT)) = 'registro de prueba sql';`
        );
        const total = safeExec(mutatedDb, `SELECT COUNT(*) FROM ${qt};`);
        const found = Number(res.values[0]?.[0] || 0);
        const newTotal = Number(total.values[0]?.[0] || 0);
        if (found >= 1 && newTotal > initialCount) {
          return { passed: true, message: `¡Fila insertada correctamente! Ahora ${table.name} tiene ${newTotal} filas.` };
        }
        return { passed: false, message: `No se encontró ninguna fila nueva con ${labelCol.name} = 'Registro de Prueba SQL'.` };
      },
    },
  ];

  return {
    id: 'lesson-13',
    number: '13',
    shortTitle: 'Insertar filas (INSERT)',
    title: 'Lección 13: Insertar datos con INSERT INTO',
    category: 'core',
    mode: 'dml',
    focusTables: [table.name],
    defaultQuery: `INSERT INTO ${qt} (${colList})\nVALUES ();`,
    theoryHtml: `
      <p>La sentencia <code>INSERT INTO</code> añade nuevas filas a una tabla. Es buena práctica especificar explícitamente la lista de columnas para evitar errores si el esquema cambia.</p>
      <div class="syntax-box">
        <div class="syntax-label">Sintaxis de INSERT INTO</div>
        <pre><code>INSERT INTO ${escHtml(table.name)} (${cols.slice(0, 3).map((c) => escHtml(c.name)).join(', ')})
VALUES (valor1, valor2, valor3);</code></pre>
      </div>
      <div class="callout-info"><strong>Modo seguro (Sandbox):</strong> Las modificaciones se ejecutan sobre una copia temporal en memoria y puedes reiniciarlas en cualquier momento. Pulsa <strong>Ejecutar consulta</strong> para probar tu sentencia.</div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 14: UPDATE (Sandbox seguro)
// ---------------------------------------------------------------------------
function buildLesson14(db, numTable, fallbackTable, rng) {
  const table = numTable.pkCol ? numTable : fallbackTable;
  const qt = quoteIdent(table.name);
  const pkCol = table.pkCol || table.columns[0];
  const targetCol = table.numericCols[0] || table.textCols.find((c) => c !== pkCol) || table.columns[table.columns.length - 1];
  const firstRow = safeExec(db, `SELECT ${quoteIdent(pkCol.name)}, ${quoteIdent(targetCol.name)} FROM ${qt} LIMIT 1;`).values[0];
  const targetId = firstRow ? firstRow[0] : 1;
  const oldVal = firstRow ? firstRow[1] : null;
  const newVal = targetCol.kind === 'numeric'
    ? (typeof oldVal === 'number' ? Math.round((oldVal + 25) * 100) / 100 : 999)
    : 'Actualizado SQL';

  const tasks = [
    {
      id: 'l14-t1',
      text: `Actualiza la fila de ${codeTag(table.name)} donde ${codeTag(pkCol.name)} = ${codeTag(targetId)} para cambiar ${codeTag(targetCol.name)} a ${codeTag(newVal)}.`,
      hint: `Incluye siempre <code>WHERE ${escHtml(pkCol.name)} = ${sqlLiteral(targetId)}</code> para no modificar toda la tabla.`,
      solution: `UPDATE ${qt}\nSET ${quoteIdent(targetCol.name)} = ${sqlLiteral(newVal)}\nWHERE ${quoteIdent(pkCol.name)} = ${sqlLiteral(targetId)};`,
      checkType: 'dml_check',
      previewQuery: `SELECT * FROM ${qt};`,
      verifyFn: (mutatedDb) => {
        const targetRes = safeExec(
          mutatedDb,
          `SELECT ${quoteIdent(targetCol.name)} FROM ${qt} WHERE ${quoteIdent(pkCol.name)} = ${sqlLiteral(targetId)};`
        );
        const val = targetRes.values[0]?.[0];
        const allSame = safeExec(
          mutatedDb,
          `SELECT COUNT(*) FROM ${qt} WHERE ${quoteIdent(targetCol.name)} = ${sqlLiteral(newVal)};`
        );
        const changedCount = Number(allSame.values[0]?.[0] || 0);
        const matchVal = targetCol.kind === 'numeric'
          ? Math.abs(Number(val) - Number(newVal)) < 0.01
          : String(val) === String(newVal);

        if (!matchVal) {
          return { passed: false, message: `El valor de ${targetCol.name} para ${pkCol.name} = ${targetId} sigue siendo ${val === null ? 'NULL' : val}.` };
        }
        if (table.rowCount > 2 && changedCount === table.rowCount) {
          return { passed: false, message: `¡Cuidado! Actualizaste TODAS las filas de ${table.name}. Agrega una cláusula WHERE.` };
        }
        return { passed: true, message: `¡Registro actualizado correctamente sin afectar al resto de la tabla!` };
      },
    },
  ];

  return {
    id: 'lesson-14',
    number: '14',
    shortTitle: 'Actualizar filas (UPDATE)',
    title: 'Lección 14: Modificar datos con UPDATE',
    category: 'core',
    mode: 'dml',
    focusTables: [table.name],
    defaultQuery: `UPDATE ${qt}\nSET ${quoteIdent(targetCol.name)} = \nWHERE ${quoteIdent(pkCol.name)} = ${sqlLiteral(targetId)};`,
    theoryHtml: `
      <p>La sentencia <code>UPDATE</code> modifica valores existentes en una tabla. <strong>Nunca olvides la cláusula <code>WHERE</code></strong>, o actualizarás todas las filas de la tabla.</p>
      <div class="syntax-box">
        <div class="syntax-label">Sintaxis de UPDATE</div>
        <pre><code>UPDATE ${escHtml(table.name)}
SET ${escHtml(targetCol.name)} = nuevo_valor
WHERE ${escHtml(pkCol.name)} = ${sqlLiteral(targetId)};</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 15: DELETE (Sandbox seguro)
// ---------------------------------------------------------------------------
function buildLesson15(db, numTable, fallbackTable, rng) {
  const table = numTable.rowCount >= 3 ? numTable : fallbackTable;
  const qt = quoteIdent(table.name);
  const pkCol = table.pkCol || table.columns[0];
  const lastRow = safeExec(db, `SELECT ${quoteIdent(pkCol.name)} FROM ${qt} ORDER BY ${quoteIdent(pkCol.name)} DESC LIMIT 1;`).values[0];
  const targetId = lastRow ? lastRow[0] : 1;
  const initialCount = table.rowCount;

  const tasks = [
    {
      id: 'l15-t1',
      text: `Elimina de ${codeTag(table.name)} únicamente el registro cuyo ${codeTag(pkCol.name)} sea igual a ${codeTag(targetId)}.`,
      hint: `Usa <code>DELETE FROM ${escHtml(table.name)} WHERE ${escHtml(pkCol.name)} = ${sqlLiteral(targetId)};</code>.`,
      solution: `DELETE FROM ${qt}\nWHERE ${quoteIdent(pkCol.name)} = ${sqlLiteral(targetId)};`,
      checkType: 'dml_check',
      previewQuery: `SELECT * FROM ${qt};`,
      verifyFn: (mutatedDb) => {
        const exists = Number(
          safeExec(mutatedDb, `SELECT COUNT(*) FROM ${qt} WHERE ${quoteIdent(pkCol.name)} = ${sqlLiteral(targetId)};`).values[0]?.[0] || 0
        );
        const remaining = Number(safeExec(mutatedDb, `SELECT COUNT(*) FROM ${qt};`).values[0]?.[0] || 0);
        if (remaining === 0 && initialCount > 1) {
          return { passed: false, message: `¡Eliminaste todas las filas! Recuerda incluir la condición WHERE.` };
        }
        if (exists === 0 && remaining === initialCount - 1) {
          return { passed: true, message: `¡Fila eliminada! Quedan ${remaining} registros en ${table.name}.` };
        }
        return { passed: false, message: `Aún existe el registro con ${pkCol.name} = ${targetId} o se eliminó un número distinto de filas.` };
      },
    },
  ];

  return {
    id: 'lesson-15',
    number: '15',
    shortTitle: 'Eliminar filas (DELETE)',
    title: 'Lección 15: Eliminar registros con DELETE',
    category: 'core',
    mode: 'dml',
    focusTables: [table.name],
    defaultQuery: `DELETE FROM ${qt}\nWHERE ;`,
    theoryHtml: `
      <p>La sentencia <code>DELETE FROM</code> elimina filas de una tabla. Al igual que con <code>UPDATE</code>, omitir <code>WHERE</code> borraría toda la tabla. Un buen hábito profesional es probar primero tu condición con un <code>SELECT *</code>.</p>
      <div class="syntax-box">
        <div class="syntax-label">Sintaxis de DELETE</div>
        <pre><code>DELETE FROM ${escHtml(table.name)}
WHERE ${escHtml(pkCol.name)} = ${sqlLiteral(targetId)};</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 16: CREATE TABLE
// ---------------------------------------------------------------------------
function buildLesson16(primaryTable) {
  const newTable = `auditoria_${primaryTable.name}`;
  const tasks = [
    {
      id: 'l16-t1',
      text: `Crea una nueva tabla llamada ${codeTag(newTable)} con las columnas: ${codeTag('id')} (INTEGER PRIMARY KEY), ${codeTag('descripcion')} (TEXT) y ${codeTag('puntuacion')} (REAL).`,
      hint: `Usa <code>CREATE TABLE ${escHtml(newTable)} (id INTEGER PRIMARY KEY, descripcion TEXT, puntuacion REAL);</code>`,
      solution: `CREATE TABLE ${quoteIdent(newTable)} (\n  id INTEGER PRIMARY KEY,\n  descripcion TEXT,\n  puntuacion REAL\n);`,
      checkType: 'dml_check',
      previewQuery: `PRAGMA table_info(${quoteIdent(newTable)});`,
      verifyFn: (mutatedDb) => {
        const res = safeExec(mutatedDb, `PRAGMA table_info(${quoteIdent(newTable)});`);
        if (!res.ok || res.values.length === 0) {
          return { passed: false, message: `La tabla "${newTable}" aún no existe.` };
        }
        const colNames = res.values.map((r) => String(r[1]).toLowerCase());
        const missing = ['id', 'descripcion', 'puntuacion'].filter((c) => !colNames.includes(c));
        if (missing.length > 0) {
          return { passed: false, message: `Faltan las columnas: ${missing.join(', ')}.` };
        }
        return { passed: true, message: `¡Tabla "${newTable}" creada con todas las columnas solicitadas!` };
      },
    },
  ];

  return {
    id: 'lesson-16',
    number: '16',
    shortTitle: 'Crear tablas (CREATE)',
    title: 'Lección 16: Crear nuevas tablas con CREATE TABLE',
    category: 'core',
    mode: 'dml',
    focusTables: [primaryTable.name],
    defaultQuery: `CREATE TABLE ${quoteIdent(newTable)} (\n  \n);`,
    theoryHtml: `
      <p>Con <code>CREATE TABLE</code> defines la estructura de una nueva tabla especificando el nombre de cada columna, su tipo de dato (<code>INTEGER</code>, <code>TEXT</code>, <code>REAL</code>, <code>BLOB</code>) y restricciones como <code>PRIMARY KEY</code>, <code>NOT NULL</code> o <code>DEFAULT</code>.</p>
      <div class="syntax-box">
        <div class="syntax-label">Sintaxis de CREATE TABLE</div>
        <pre><code>CREATE TABLE IF NOT EXISTS ejemplo (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  valor REAL DEFAULT 0
);</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 17: ALTER TABLE
// ---------------------------------------------------------------------------
function buildLesson17(primaryTable) {
  const qt = quoteIdent(primaryTable.name);
  const tasks = [
    {
      id: 'l17-t1',
      text: `Agrega una nueva columna llamada ${codeTag('notas_internas')} de tipo ${codeTag('TEXT')} a la tabla ${codeTag(primaryTable.name)}.`,
      hint: `Usa <code>ALTER TABLE ${escHtml(primaryTable.name)} ADD COLUMN notas_internas TEXT;</code>`,
      solution: `ALTER TABLE ${qt}\nADD COLUMN notas_internas TEXT;`,
      checkType: 'dml_check',
      previewQuery: `SELECT * FROM ${qt};`,
      verifyFn: (mutatedDb) => {
        const res = safeExec(mutatedDb, `PRAGMA table_info(${qt});`);
        const cols = res.values.map((r) => String(r[1]).toLowerCase());
        if (cols.includes('notas_internas')) {
          return { passed: true, message: `¡Columna "notas_internas" añadida correctamente a ${primaryTable.name}!` };
        }
        return { passed: false, message: `La tabla ${primaryTable.name} aún no tiene la columna "notas_internas".` };
      },
    },
    {
      id: 'l17-t2',
      text: `Agrega otra columna llamada ${codeTag('prioridad')} de tipo ${codeTag('INTEGER')} con valor por defecto ${codeTag('1')} a ${codeTag(primaryTable.name)}.`,
      hint: `Usa <code>ALTER TABLE ${escHtml(primaryTable.name)} ADD COLUMN prioridad INTEGER DEFAULT 1;</code>`,
      solution: `ALTER TABLE ${qt}\nADD COLUMN prioridad INTEGER DEFAULT 1;`,
      checkType: 'dml_check',
      previewQuery: `SELECT * FROM ${qt};`,
      verifyFn: (mutatedDb) => {
        const res = safeExec(mutatedDb, `PRAGMA table_info(${qt});`);
        const col = res.values.find((r) => String(r[1]).toLowerCase() === 'prioridad');
        if (col && String(col[4]) === '1') {
          return { passed: true, message: `¡Columna "prioridad" añadida con DEFAULT 1!` };
        }
        if (col) {
          return { passed: false, message: `La columna "prioridad" existe, pero falta establecer DEFAULT 1.` };
        }
        return { passed: false, message: `Aún no se ha añadido la columna "prioridad".` };
      },
    },
  ];

  return {
    id: 'lesson-17',
    number: '17',
    shortTitle: 'Modificar tablas (ALTER)',
    title: 'Lección 17: Modificar esquemas con ALTER TABLE',
    category: 'core',
    mode: 'dml',
    focusTables: [primaryTable.name],
    defaultQuery: `ALTER TABLE ${qt}\nADD COLUMN ;`,
    theoryHtml: `
      <p>Con <code>ALTER TABLE</code> puedes evolucionar una tabla existente sin recrearla desde cero: añadir nuevas columnas (<code>ADD COLUMN</code>), renombrar tablas o columnas (<code>RENAME TO</code> / <code>RENAME COLUMN</code>).</p>
      <div class="syntax-box">
        <div class="syntax-label">Añadir una columna con valor por defecto</div>
        <pre><code>ALTER TABLE ${escHtml(primaryTable.name)}
ADD COLUMN etiqueta TEXT DEFAULT 'general';</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// LECCIÓN 18: DROP TABLE
// ---------------------------------------------------------------------------
function buildLesson18(tables) {
  const target = tables[tables.length - 1];
  const qt = quoteIdent(target.name);
  const tasks = [
    {
      id: 'l18-t1',
      text: `Elimina por completo la tabla ${codeTag(target.name)} de la copia temporal usando ${codeTag('DROP TABLE')}.`,
      hint: `Ejecuta <code>DROP TABLE IF EXISTS ${escHtml(target.name)};</code>`,
      solution: `DROP TABLE IF EXISTS ${qt};`,
      checkType: 'dml_check',
      previewQuery: `SELECT name AS tablas_restantes FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';`,
      verifyFn: (mutatedDb) => {
        const res = safeExec(
          mutatedDb,
          `SELECT name FROM sqlite_master WHERE type='table' AND LOWER(name) = LOWER(${sqlLiteral(target.name)});`
        );
        if (res.values.length === 0) {
          return { passed: true, message: `¡Tabla "${target.name}" eliminada en el sandbox! (Tu archivo original sigue intacto).` };
        }
        return { passed: false, message: `La tabla "${target.name}" todavía existe.` };
      },
    },
  ];

  return {
    id: 'lesson-18',
    number: '18',
    shortTitle: 'Eliminar tablas (DROP)',
    title: 'Lección 18: Eliminar tablas con DROP TABLE',
    category: 'core',
    mode: 'dml',
    focusTables: [target.name],
    defaultQuery: `DROP TABLE IF EXISTS ;`,
    theoryHtml: `
      <p>Mientras <code>DELETE</code> borra filas conservando la tabla, <code>DROP TABLE</code> destruye completamente la estructura de la tabla junto con todos sus datos. Añadir <code>IF EXISTS</code> evita errores si la tabla ya no existía.</p>
      <div class="syntax-box">
        <div class="syntax-label">Eliminar una tabla</div>
        <pre><code>DROP TABLE IF EXISTS ${escHtml(target.name)};</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// TEMA EXTRA 1: Subconsultas (Subqueries)
// ---------------------------------------------------------------------------
function buildTopicSubqueries(db, numTable, schema, rel, rng) {
  const qt = quoteIdent(numTable.name);
  const numCol = numTable.numericCols[0];
  const labelCol = numTable.labelCol || numTable.columns[0];
  const tasks = [];
  const focusTables = [numTable.name];

  if (numCol) {
    const qn = quoteIdent(numCol.name);
    const ql = quoteIdent(labelCol.name);
    const tAboveAvg = verifySelectTask(db, {
      id: 'sub-t1',
      text: `Usando una <strong>subconsulta</strong>, encuentra todos los registros de ${codeTag(numTable.name)} cuyo ${codeTag(numCol.name)} esté por <strong>encima del promedio</strong> general de esa columna.`,
      hint: `Escribe <code>WHERE ${escHtml(numCol.name)} > (SELECT AVG(${escHtml(numCol.name)}) FROM ${escHtml(numTable.name)})</code>.`,
      solution: `SELECT ${ql}, ${qn}\nFROM ${qt}\nWHERE ${qn} > (SELECT AVG(${qn}) FROM ${qt});`,
      checkType: 'result_unordered',
      requireKeywords: ['AVG'],
      requireSubquery: true,
    });
    if (tAboveAvg) tasks.push(tAboveAvg);

    const tMaxSub = verifySelectTask(db, {
      id: 'sub-t2',
      text: `Encuentra la(s) fila(s) completa(s) de ${codeTag(numTable.name)} que tengan el valor <strong>mínimo</strong> de ${codeTag(numCol.name)} usando una subconsulta.`,
      hint: `Usa <code>WHERE ${escHtml(numCol.name)} = (SELECT MIN(${escHtml(numCol.name)}) FROM ${escHtml(numTable.name)})</code>.`,
      solution: `SELECT *\nFROM ${qt}\nWHERE ${qn} = (SELECT MIN(${qn}) FROM ${qt});`,
      checkType: 'result_unordered',
      requireKeywords: ['MIN'],
      requireSubquery: true,
    });
    if (tMaxSub) tasks.push(tMaxSub);
  }

  if (rel) {
    const parent = schema.tableMap.get(rel.parentTable);
    const child = schema.tableMap.get(rel.childTable);
    if (!focusTables.includes(parent.name)) focusTables.push(parent.name);
    if (!focusTables.includes(child.name)) focusTables.push(child.name);
    const qp = quoteIdent(parent.name);
    const qc = quoteIdent(child.name);
    const pLabel = parent.labelCol || parent.columns[0];

    const tInSub = verifySelectTask(db, {
      id: 'sub-t3',
      text: `Usando ${codeTag('IN (SELECT ...)')}, lista el ${codeTag(pLabel.name)} de los registros de ${codeTag(parent.name)} que aparecen al menos una vez en ${codeTag(child.name)}.`,
      hint: `Filtra <code>WHERE ${escHtml(rel.parentCol)} IN (SELECT ${escHtml(rel.childCol)} FROM ${escHtml(child.name)})</code>.`,
      solution: `SELECT ${quoteIdent(pLabel.name)}\nFROM ${qp}\nWHERE ${quoteIdent(rel.parentCol)} IN (\n  SELECT ${quoteIdent(rel.childCol)} FROM ${qc}\n);`,
      checkType: 'result_unordered',
      requireSubquery: true,
    });
    if (tInSub) tasks.push(tInSub);
  }

  return {
    id: 'topic-subqueries',
    number: 'E1',
    shortTitle: 'Subconsultas (Subqueries)',
    title: 'Tema Avanzado 1: Subconsultas anidadas',
    category: 'advanced',
    mode: 'select',
    focusTables,
    defaultQuery: `SELECT * FROM ${qt};`,
    theoryHtml: `
      <p>Una <strong>subconsulta</strong> es una consulta <code>SELECT</code> anidada dentro de otra consulta (en <code>WHERE</code>, <code>FROM</code> o <code>SELECT</code>). Permite comparar cada fila con agregados globales (como el promedio) o filtrar por membresía (<code>IN</code> / <code>EXISTS</code>).</p>
      <div class="syntax-box">
        <div class="syntax-label">Subconsulta escalar en WHERE</div>
        <pre><code>SELECT ${escHtml(labelCol.name)}, ${escHtml(numCol ? numCol.name : 'valor')}
FROM ${escHtml(numTable.name)}
WHERE ${escHtml(numCol ? numCol.name : 'valor')} &gt; (
  SELECT AVG(${escHtml(numCol ? numCol.name : 'valor')}) FROM ${escHtml(numTable.name)}
);</code></pre>
      </div>
    `,
    tasks,
  };
}

// ---------------------------------------------------------------------------
// TEMA EXTRA 2: Operaciones de Conjuntos (UNION, INTERSECT, EXCEPT)
// ---------------------------------------------------------------------------
function buildTopicSetOps(db, tables, primaryTable, rng) {
  const table = tables.find((t) => t.numericCols.length >= 1 && t.rowCount >= 4) || primaryTable;
  const qt = quoteIdent(table.name);
  const labelCol = table.labelCol || table.columns[0];
  const numCol = table.numericCols[0];
  const tasks = [];
  const focusTables = [table.name];

  if (tables.length >= 2) {
    const t2 = tables.find((t) => t.name !== table.name && t.labelCol);
    if (t2) {
      focusTables.push(t2.name);
      const l1 = labelCol;
      const l2 = t2.labelCol;
      const tUnion = verifySelectTask(db, {
        id: 'set-t1',
        text: `Combina en una sola lista los nombres de ${codeTag(`${table.name}.${l1.name}`)} y ${codeTag(`${t2.name}.${l2.name}`)} usando ${codeTag('UNION')}.`,
        hint: `Une dos consultas <code>SELECT</code> con el mismo número de columnas mediante <code>UNION</code>.`,
        solution: `SELECT ${quoteIdent(l1.name)} AS nombre FROM ${qt}\nUNION\nSELECT ${quoteIdent(l2.name)} AS nombre FROM ${quoteIdent(t2.name)};`,
        checkType: 'result_unordered',
        ignoreAliases: true,
        requireKeywords: ['UNION'],
      });
      if (tUnion) tasks.push(tUnion);
    }
  }

  if (numCol && numCol.numericStats) {
    const { p25, p75, median } = numCol.numericStats;
    const qn = quoteIdent(numCol.name);
    const ql = quoteIdent(labelCol.name);
    if (p25 !== null && p75 !== null && p25 < p75) {
      const tExtremes = verifySelectTask(db, {
        id: 'set-t2',
        text: `Usando ${codeTag('UNION')}, obtén el ${codeTag(labelCol.name)} de las filas de ${codeTag(table.name)} cuyo ${codeTag(numCol.name)} sea menor o igual a ${codeTag(formatNum(p25))} junto con las que tengan ${codeTag(numCol.name)} mayor o igual a ${codeTag(formatNum(p75))}.`,
        hint: `Escribe dos consultas <code>SELECT ${escHtml(labelCol.name)} FROM ${escHtml(table.name)} WHERE ...</code> separadas por <code>UNION</code>.`,
        solution: `SELECT ${ql} FROM ${qt} WHERE ${qn} <= ${formatNum(p25)}\nUNION\nSELECT ${ql} FROM ${qt} WHERE ${qn} >= ${formatNum(p75)};`,
        checkType: 'result_unordered',
        requireKeywords: ['UNION'],
      });
      if (tExtremes) tasks.push(tExtremes);
    }

    if (median !== null) {
      const tExcept = verifySelectTask(db, {
        id: 'set-t3',
        text: `Usando ${codeTag('EXCEPT')}, obtén todos los ${codeTag(labelCol.name)} de ${codeTag(table.name)} <strong>excepto</strong> aquellos cuyo ${codeTag(numCol.name)} sea mayor que ${codeTag(formatNum(median))}.`,
        hint: `Resta el segundo conjunto del primero: <code>SELECT ... EXCEPT SELECT ... WHERE ${escHtml(numCol.name)} > ${formatNum(median)};</code>`,
        solution: `SELECT ${ql} FROM ${qt}\nEXCEPT\nSELECT ${ql} FROM ${qt} WHERE ${qn} > ${formatNum(median)};`,
        checkType: 'result_unordered',
        requireKeywords: ['EXCEPT'],
      });
      if (tExcept) tasks.push(tExcept);
    }
  }

  return {
    id: 'topic-sets',
    number: 'E2',
    shortTitle: 'UNION, INTERSECT y EXCEPT',
    title: 'Tema Avanzado 2: Operaciones de conjuntos',
    category: 'advanced',
    mode: 'select',
    focusTables,
    defaultQuery: `SELECT ${quoteIdent(labelCol.name)} FROM ${qt};`,
    theoryHtml: `
      <p>Los operadores de conjuntos combinan los resultados de dos o más consultas <code>SELECT</code> que devuelvan el mismo número de columnas:</p>
      <ul>
        <li><code>UNION</code>: combina ambos resultados eliminando duplicados (<code>UNION ALL</code> conserva duplicados).</li>
        <li><code>INTERSECT</code>: devuelve únicamente las filas presentes en ambos resultados.</li>
        <li><code>EXCEPT</code>: devuelve las filas de la primera consulta que no están en la segunda.</li>
      </ul>
      <div class="syntax-box">
        <div class="syntax-label">Ejemplo de UNION</div>
        <pre><code>SELECT ${escHtml(labelCol.name)} FROM ${escHtml(table.name)} WHERE ...
UNION
SELECT ${escHtml(labelCol.name)} FROM ${escHtml(table.name)} WHERE ...;</code></pre>
      </div>
    `,
    tasks,
  };
}
