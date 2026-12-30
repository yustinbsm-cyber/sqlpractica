// Motor de ejecución y validación inteligente de consultas SQL

import { cloneDatabase } from './db-loader.js';
import { isEn } from './i18n.js';

function normalizeCell(val) {
  if (val === null || val === undefined) return '__NULL__';
  if (typeof val === 'number') {
    if (Number.isNaN(val)) return '__NAN__';
    // Tolerancia de redondeo flotante a 4 decimales
    return `N:${Math.round(val * 10000) / 10000}`;
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    // Si es un número formateado como string numérico exacto, mantener como string
    return `S:${trimmed}`;
  }
  if (val instanceof Uint8Array) {
    return `B:${val.length}`;
  }
  return `O:${String(val)}`;
}

function rowKey(row) {
  return row.map(normalizeCell).join('\u001f');
}

function stripSqlComments(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/--[^\n]*/g, ' ');
}

function checkRequiredSyntax(userSql, task) {
  const en = isEn();
  const clean = stripSqlComments(userSql).toUpperCase();

  if (task.requireSubquery) {
    const selectMatches = clean.match(/\bSELECT\b/g) || [];
    if (selectMatches.length < 2) {
      return en
        ? 'The result matches, but this task requires using a subquery (a nested SELECT inside another).'
        : 'El resultado coincide, pero esta tarea requiere usar una subconsulta (un SELECT anidado dentro de otro).';
    }
  }

  if (task.requireKeywords && task.requireKeywords.length > 0) {
    for (const kw of task.requireKeywords) {
      const pattern = new RegExp(`\\b${kw.replace(/\s+/g, '\\s+')}\\b`, 'i');
      if (!pattern.test(clean)) {
        return en
          ? `The result is close, but make sure to practice the ${kw} clause in your query.`
          : `El resultado es parecido, pero asegúrate de practicar la cláusula ${kw} en tu consulta.`;
      }
    }
  }

  return null;
}

function compareResultSets(userRes, expectedRes, task) {
  const en = isEn();
  const uCols = userRes.columns || [];
  const eCols = expectedRes.columns || [];
  const uRows = userRes.values || [];
  const eRows = expectedRes.values || [];

  if (uCols.length !== eCols.length) {
    return {
      passed: false,
      feedback: en
        ? `Your query returns ${uCols.length} column${uCols.length === 1 ? '' : 's'}, but the task expects ${eCols.length}.`
        : `Tu consulta devuelve ${uCols.length} columna${uCols.length === 1 ? '' : 's'}, pero la tarea espera ${eCols.length}.`,
    };
  }

  // Verificar nombres exactos de columnas si la tarea lo pide (ej. Lección 1)
  if (task.checkType === 'exact_cols_and_rows' && task.expectedCols) {
    const uNorm = uCols.map((c) => c.toLowerCase());
    const eNorm = task.expectedCols.map((c) => c.toLowerCase());
    const colsMatch = uNorm.length === eNorm.length && uNorm.every((c, i) => c === eNorm[i]);
    if (!colsMatch) {
      // Comprobar si las tiene en otro orden
      const sameSet =
        uNorm.length === eNorm.length && [...uNorm].sort().join(',') === [...eNorm].sort().join(',');
      if (sameSet) {
        return {
          passed: false,
          feedback: en
            ? `You selected the right columns, but in a different order. Expected: ${task.expectedCols.join(', ')}.`
            : `Seleccionaste las columnas correctas, pero en orden distinto. Se espera: ${task.expectedCols.join(', ')}.`,
        };
      }
      return {
        passed: false,
        feedback: en
          ? `Expected columns (${task.expectedCols.join(', ')}), but got (${uCols.join(', ')}).`
          : `Se esperan las columnas (${task.expectedCols.join(', ')}), pero devolviste (${uCols.join(', ')}).`,
      };
    }
  }

  if (uRows.length !== eRows.length) {
    return {
      passed: false,
      feedback: en
        ? `Your query returned ${uRows.length} row${uRows.length === 1 ? '' : 's'}, but ${eRows.length} ${eRows.length === 1 ? 'is' : 'are'} expected.`
        : `Tu consulta devolvió ${uRows.length} fila${uRows.length === 1 ? '' : 's'}, pero se esperan ${eRows.length}.`,
    };
  }

  const uKeys = uRows.map(rowKey);
  const eKeys = eRows.map(rowKey);

  if (task.checkType === 'result_ordered') {
    const exactOrder = uKeys.every((k, i) => k === eKeys[i]);
    if (!exactOrder) {
      // Ver si los datos coinciden pero el orden no
      const sortedU = [...uKeys].sort();
      const sortedE = [...eKeys].sort();
      const sameData = sortedU.every((k, i) => k === sortedE[i]);
      if (sameData) {
        return {
          passed: false,
          feedback: en
            ? 'The rows match, but the order is different! Check your ORDER BY clause (ASC or DESC).'
            : '¡Las filas coinciden, pero el orden no es el esperado! Revisa tu cláusula ORDER BY (ASC o DESC).',
        };
      }
      return {
        passed: false,
        feedback: en
          ? 'The returned data does not match the expected result. Check your conditions or columns.'
          : 'Los datos devueltos no coinciden exactamente con el resultado esperado. Revisa tus condiciones o columnas.',
      };
    }
  } else {
    const sortedU = [...uKeys].sort();
    const sortedE = [...eKeys].sort();
    const sameSet = sortedU.every((k, i) => k === sortedE[i]);
    if (!sameSet) {
      return {
        passed: false,
        feedback: en
          ? 'Row and column counts match, but the values differ. Check your filters or selected columns.'
          : 'El número de filas y columnas coincide, pero los valores no son los esperados. Revisa los filtros o columnas seleccionadas.',
      };
    }
  }

  // Verificar requisitos pedagógicos de sintaxis (ej. usar DISTINCT, JOIN, HAVING, subconsulta...)
  const syntaxWarn = checkRequiredSyntax(task._userSql || '', task);
  if (syntaxWarn) {
    return { passed: false, feedback: syntaxWarn };
  }

  return {
    passed: true,
    feedback: en ? 'Correct! Query validated.' : '¡Correcto! Consulta validada.',
  };
}

/**
 * Ejecuta una consulta SELECT del usuario en la base de datos de solo lectura
 * y la evalúa contra todas las tareas pendientes o la tarea activa de la lección.
 */
export function evaluateSelectLesson(db, userSql, tasks, activeTaskId) {
  const trimmed = userSql.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: null,
      columns: [],
      values: [],
      elapsedMs: 0,
      matchedTaskIds: [],
      activeFeedback: null,
    };
  }

  // Bloquear mutaciones accidentales en modo SELECT
  if (/^\s*(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|DETACH)\b/i.test(stripSqlComments(trimmed))) {
    return {
      ok: false,
      error: isEn()
        ? 'Only read-only SELECT queries are allowed in this lesson. Use Lessons 13–18 or the Free SQL Console to modify data.'
        : 'En esta lección solo se permiten consultas SELECT de lectura. Usa las Lecciones 13–18 o la Consola Libre para modificar datos.',
      columns: [],
      values: [],
      elapsedMs: 0,
      matchedTaskIds: [],
      activeFeedback: null,
    };
  }

  const t0 = performance.now();
  let userRes;
  try {
    const raw = db.exec(trimmed);
    const elapsedMs = performance.now() - t0;
    if (!raw.length) {
      userRes = { columns: [], values: [], elapsedMs };
    } else {
      const last = raw[raw.length - 1];
      userRes = { columns: last.columns, values: last.values, elapsedMs };
    }
  } catch (err) {
    return {
      ok: false,
      error: err.message,
      columns: [],
      values: [],
      elapsedMs: performance.now() - t0,
      matchedTaskIds: [],
      activeFeedback: null,
    };
  }

  const matchedTaskIds = [];
  let activeFeedback = null;

  for (const task of tasks) {
    if (task.checkType === 'dml_check') continue;
    let expRes;
    try {
      const rawExp = db.exec(task.solution);
      expRes = rawExp.length ? rawExp[rawExp.length - 1] : { columns: [], values: [] };
    } catch {
      continue;
    }

    const cmp = compareResultSets(userRes, expRes, { ...task, _userSql: trimmed });
    if (cmp.passed) {
      matchedTaskIds.push(task.id);
    }
    if (task.id === activeTaskId) {
      activeFeedback = cmp;
    }
  }

  return {
    ok: true,
    error: null,
    columns: userRes.columns,
    values: userRes.values,
    elapsedMs: userRes.elapsedMs,
    matchedTaskIds,
    activeFeedback,
  };
}

/**
 * Ejecuta una sentencia DML/DDL en un clon fresco de la base de datos (sandbox seguro)
 * y evalúa la tarea activa (y cualquier otra tarea DML de la lección).
 */
export async function evaluateDmlTask(snapshot, userSql, task) {
  const trimmed = userSql.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: isEn() ? 'Write a SQL statement before running.' : 'Escribe una sentencia SQL antes de ejecutar.',
      columns: [],
      values: [],
      passed: false,
      feedback: '',
    };
  }

  const sandboxDb = await cloneDatabase(snapshot);
  const t0 = performance.now();
  try {
    sandboxDb.run(trimmed);
    const elapsedMs = performance.now() - t0;

    // Obtener vista previa de la tabla modificada
    let preview = { columns: [], values: [] };
    if (task.previewQuery) {
      try {
        const res = sandboxDb.exec(task.previewQuery);
        if (res.length) {
          preview = { columns: res[0].columns, values: res[0].values };
        }
      } catch {
        // Por ejemplo si se borró la tabla
      }
    }

    const check = task.verifyFn ? task.verifyFn(sandboxDb) : { passed: false, message: '' };
    return {
      ok: true,
      error: null,
      columns: preview.columns,
      values: preview.values,
      elapsedMs,
      passed: check.passed,
      feedback: check.message,
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message,
      columns: [],
      values: [],
      elapsedMs: performance.now() - t0,
      passed: false,
      feedback: err.message,
    };
  } finally {
    sandboxDb.close();
  }
}

/**
 * Ejecuta cualquier consulta en el modo Consola Libre (sobre un clon temporal editable).
 */
export function runPlaygroundQuery(playgroundDb, sql) {
  const trimmed = sql.trim();
  if (!trimmed) {
    return {
      ok: false,
      error: isEn() ? 'Write a SQL query.' : 'Escribe una consulta SQL.',
      columns: [],
      values: [],
      elapsedMs: 0,
      message: '',
    };
  }

  const t0 = performance.now();
  try {
    const res = playgroundDb.exec(trimmed);
    const elapsedMs = performance.now() - t0;
    if (!res.length) {
      const changes = playgroundDb.getRowsModified();
      return {
        ok: true,
        error: null,
        columns: [],
        values: [],
        elapsedMs,
        message: isEn()
          ? `Statement executed successfully (${changes} row${changes === 1 ? '' : 's'} affected).`
          : `Sentencia ejecutada correctamente (${changes} fila${changes === 1 ? '' : 's'} afectada${changes === 1 ? '' : 's'}).`,
      };
    }
    const last = res[res.length - 1];
    return {
      ok: true,
      error: null,
      columns: last.columns,
      values: last.values,
      elapsedMs,
      message: '',
    };
  } catch (err) {
    return {
      ok: false,
      error: err.message,
      columns: [],
      values: [],
      elapsedMs: performance.now() - t0,
      message: '',
    };
  }
}
