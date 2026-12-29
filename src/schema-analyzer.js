// Analizador profundo de esquema y perfilado de datos para cualquier base de datos SQLite

export function quoteIdent(name) {
  if (/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(name)) return name;
  return `"${name.replace(/"/g, '""')}"`;
}

export function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number') return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

function queryScalar(db, sql) {
  try {
    const res = db.exec(sql);
    if (!res.length || !res[0].values.length) return null;
    return res[0].values[0][0];
  } catch {
    return null;
  }
}

function queryRows(db, sql) {
  try {
    const res = db.exec(sql);
    if (!res.length) return [];
    return res[0].values;
  } catch {
    return [];
  }
}

function singularize(word) {
  const lower = word.toLowerCase();
  if (lower.endsWith('iones')) return lower.slice(0, -2); // inscripciones -> inscripcion (aprox)
  if (lower.endsWith('ces')) return lower.slice(0, -3) + 'z';
  if (lower.endsWith('ies') && lower.length > 4) return lower.slice(0, -3) + 'y';
  if (lower.endsWith('es') && lower.length > 4 && !lower.endsWith('tes')) {
    return lower.slice(0, -2);
  }
  if (lower.endsWith('s') && lower.length > 3) return lower.slice(0, -1);
  return lower;
}

/**
 * Analiza todas las tablas, columnas, distribuciones de valores y relaciones FK
 * (explícitas o inferidas) de la base de datos.
 */
export function analyzeDatabase(db, dbName = 'base_datos') {
  const tableNames = queryRows(
    db,
    "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
  ).map((r) => r[0]);

  const tables = [];
  let totalRows = 0;

  for (const name of tableNames) {
    const qTable = quoteIdent(name);
    const rowCount = Number(queryScalar(db, `SELECT COUNT(*) FROM ${qTable};`) || 0);
    totalRows += rowCount;

    const colInfos = queryRows(db, `PRAGMA table_info(${qTable});`);
    const fkInfos = queryRows(db, `PRAGMA foreign_key_list(${qTable});`);

    const fkByCol = new Map();
    for (const fk of fkInfos) {
      // pragma foreign_key_list: [id, seq, table, from, to, on_update, on_delete, match]
      fkByCol.set(fk[3], { targetTable: fk[2], targetColumn: fk[4] || 'id' });
    }

    const columns = [];
    for (const info of colInfos) {
      // pragma table_info: [cid, name, type, notnull, dflt_value, pk]
      const colName = info[1];
      const declaredType = (info[2] || '').toUpperCase();
      const notNull = Boolean(info[3]);
      const isPk = Boolean(info[5]);
      const qCol = quoteIdent(colName);
      const fk = fkByCol.get(colName) || null;

      // Perfilar valores (muestreo rápido si la tabla es muy grande)
      const nonNullCount = Number(
        queryScalar(db, `SELECT COUNT(${qCol}) FROM ${qTable};`) || 0
      );
      const nullCount = rowCount - nonNullCount;
      const distinctCount = Number(
        queryScalar(db, `SELECT COUNT(DISTINCT ${qCol}) FROM ${qTable};`) || 0
      );

      // Muestrear hasta 400 valores no nulos para clasificar tipo real
      const sampleRows = queryRows(
        db,
        `SELECT ${qCol} FROM ${qTable} WHERE ${qCol} IS NOT NULL LIMIT 400;`
      ).map((r) => r[0]);

      const kind = classifyColumnKind(colName, declaredType, isPk, fk, sampleRows, distinctCount, rowCount);

      const profile = {
        name: colName,
        declaredType: declaredType || 'TEXT',
        notNull,
        isPk,
        fk,
        kind, // 'id' | 'numeric' | 'text' | 'date'
        rowCount,
        nonNullCount,
        nullCount,
        distinctCount,
        isCategorical:
          nonNullCount >= 3 &&
          distinctCount >= 2 &&
          distinctCount <= Math.min(25, Math.max(2, Math.floor(nonNullCount * 0.75))) &&
          !isPk &&
          kind !== 'id',
        samples: [],
        numericStats: null,
        textStats: null,
        topValues: [],
      };

      // Top valores más frecuentes
      const topRows = queryRows(
        db,
        `SELECT ${qCol}, COUNT(*) AS cnt FROM ${qTable} WHERE ${qCol} IS NOT NULL GROUP BY ${qCol} ORDER BY cnt DESC, ${qCol} ASC LIMIT 12;`
      );
      profile.topValues = topRows.map((r) => ({ value: r[0], count: Number(r[1]) }));
      profile.samples = profile.topValues.slice(0, 6).map((t) => t.value);

      if (kind === 'numeric' && nonNullCount > 0) {
        const statsRow = queryRows(
          db,
          `SELECT MIN(${qCol}), MAX(${qCol}), AVG(${qCol}), SUM(${qCol}) FROM ${qTable} WHERE ${qCol} IS NOT NULL;`
        )[0];
        const sortedVals = queryRows(
          db,
          `SELECT ${qCol} FROM ${qTable} WHERE ${qCol} IS NOT NULL ORDER BY ${qCol} ASC LIMIT 2000;`
        )
          .map((r) => Number(r[0]))
          .filter((n) => !Number.isNaN(n));

        const len = sortedVals.length;
        const p25 = len ? sortedVals[Math.floor(len * 0.25)] : null;
        const median = len ? sortedVals[Math.floor(len * 0.5)] : null;
        const p75 = len ? sortedVals[Math.floor(len * 0.75)] : null;
        const isInteger = sortedVals.every((n) => Number.isInteger(n));

        profile.numericStats = {
          min: Number(statsRow[0]),
          max: Number(statsRow[1]),
          avg: Number(statsRow[2]),
          sum: Number(statsRow[3]),
          p25,
          median,
          p75,
          isInteger,
        };
      }

      if ((kind === 'text' || kind === 'date') && nonNullCount > 0) {
        const distinctText = queryRows(
          db,
          `SELECT DISTINCT CAST(${qCol} AS TEXT) FROM ${qTable} WHERE ${qCol} IS NOT NULL LIMIT 200;`
        ).map((r) => String(r[0]));

        const prefixes = findUsefulPrefixes(distinctText);
        const substrings = findUsefulSubstrings(distinctText);

        profile.textStats = {
          distinctSamples: distinctText.slice(0, 15),
          prefixes,
          substrings,
        };
      }

      columns.push(profile);
    }

    const pkCol = columns.find((c) => c.isPk) || columns.find((c) => c.name.toLowerCase() === 'id') || null;
    const labelCol = pickLabelColumn(columns);
    const numericCols = columns.filter((c) => c.kind === 'numeric' && !c.isPk && !c.fk);
    const textCols = columns.filter((c) => c.kind === 'text');
    const dateCols = columns.filter((c) => c.kind === 'date');
    const categoricalCols = columns.filter((c) => c.isCategorical);
    const nullableCols = columns.filter((c) => c.nullCount > 0 && c.nonNullCount > 0);

    tables.push({
      name,
      rowCount,
      columns,
      pkCol,
      labelCol,
      numericCols,
      textCols,
      dateCols,
      categoricalCols,
      nullableCols,
    });
  }

  // Construir relaciones (explícitas + inferidas heurísticamente)
  const relationships = discoverRelationships(db, tables);

  // Calcular huella digital para persistir progreso por base de datos
  const fingerprint = computeFingerprint(dbName, tables);

  // Ordenar tablas más ricas primero para priorizar en ejercicios
  const rankedTables = [...tables]
    .filter((t) => t.rowCount > 0)
    .sort((a, b) => scoreTableRichness(b) - scoreTableRichness(a));

  return {
    dbName,
    fingerprint,
    tables,
    rankedTables,
    tableMap: new Map(tables.map((t) => [t.name, t])),
    relationships,
    totalTables: tables.length,
    totalRows,
  };
}

function classifyColumnKind(colName, declaredType, isPk, fk, samples, distinctCount, rowCount) {
  const lower = colName.toLowerCase();

  if (fk) return 'id';
  if (isPk && (declaredType.includes('INT') || lower === 'id' || lower.endsWith('_id'))) {
    return 'id';
  }

  if (samples.length === 0) {
    if (declaredType.includes('INT') || declaredType.includes('REAL') || declaredType.includes('NUM') || declaredType.includes('FLOAT') || declaredType.includes('DEC')) {
      return 'numeric';
    }
    return 'text';
  }

  // Comprobar si son fechas ISO (YYYY-MM-DD...)
  const allStrings = samples.every((v) => typeof v === 'string');
  if (allStrings) {
    const isoDateMatches = samples.filter((v) => /^\d{4}-\d{2}-\d{2}/.test(v.trim())).length;
    if (isoDateMatches / samples.length >= 0.8) {
      return 'date';
    }
  }

  // Comprobar si son valores numéricos
  const numericMatches = samples.filter((v) => typeof v === 'number' && !Number.isNaN(v)).length;
  if (numericMatches / samples.length >= 0.85) {
    if ((lower === 'id' || lower.endsWith('_id') || lower.startsWith('id_')) && distinctCount >= rowCount * 0.8) {
      return 'id';
    }
    return 'numeric';
  }

  return 'text';
}

function pickLabelColumn(columns) {
  const preferred = [
    'nombre', 'name', 'titulo', 'title', 'descripcion', 'description',
    'producto', 'cliente', 'curso', 'ciudad', 'pais', 'codigo', 'email', 'marca'
  ];
  for (const pref of preferred) {
    const found = columns.find((c) => c.name.toLowerCase().includes(pref) && c.kind === 'text');
    if (found) return found;
  }
  return columns.find((c) => c.kind === 'text') || columns.find((c) => !c.isPk) || columns[0] || null;
}

function findUsefulPrefixes(values) {
  if (values.length < 2) return [];
  const counts = new Map();
  for (const v of values) {
    const trimmed = v.trim();
    if (trimmed.length >= 2) {
      const p1 = trimmed.slice(0, 1);
      if (/[a-zA-ZáéíóúñÁÉÍÓÚÑ]/.test(p1)) {
        counts.set(p1, (counts.get(p1) || 0) + 1);
      }
      if (trimmed.length >= 4) {
        const p2 = trimmed.slice(0, 2);
        if (/^[a-zA-Z]{2}$/.test(p2)) {
          counts.set(p2, (counts.get(p2) || 0) + 1);
        }
      }
    }
  }
  return Array.from(counts.entries())
    .filter(([, cnt]) => cnt >= 1 && cnt < values.length)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([prefix, count]) => ({ prefix, count }));
}

function findUsefulSubstrings(values) {
  if (values.length < 3) return [];
  const wordCounts = new Map();
  for (const v of values) {
    const tokens = v
      .split(/[\s\-_.,/@]+/)
      .map((w) => w.trim())
      .filter((w) => w.length >= 3 && /^[a-zA-ZáéíóúñÁÉÍÓÚÑ0-9]+$/.test(w));
    const seenInRow = new Set();
    for (const tok of tokens) {
      const lower = tok.toLowerCase();
      if (seenInRow.has(lower)) continue;
      seenInRow.add(lower);
      wordCounts.set(tok, (wordCounts.get(tok) || 0) + 1);
    }
  }
  return Array.from(wordCounts.entries())
    .filter(([, cnt]) => cnt >= 1 && cnt < values.length)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([token, count]) => ({ token, count }));
}

function discoverRelationships(db, tables) {
  const rels = [];
  const seen = new Set();
  const tableMap = new Map(tables.map((t) => [t.name.toLowerCase(), t]));

  const addRel = (childTable, childCol, parentTable, parentCol, explicit) => {
    if (childTable.name === parentTable.name) return;
    const key = `${childTable.name}.${childCol}->${parentTable.name}.${parentCol}`;
    if (seen.has(key)) return;

    const qChild = quoteIdent(childTable.name);
    const qChildCol = quoteIdent(childCol);
    const qParent = quoteIdent(parentTable.name);
    const qParentCol = quoteIdent(parentCol);

    const matchCount = Number(
      queryScalar(
        db,
        `SELECT COUNT(*) FROM ${qChild} c INNER JOIN ${qParent} p ON c.${qChildCol} = p.${qParentCol};`
      ) || 0
    );
    if (matchCount === 0) return;

    const unmatchedParents = Number(
      queryScalar(
        db,
        `SELECT COUNT(*) FROM ${qParent} p LEFT JOIN ${qChild} c ON p.${qParentCol} = c.${qChildCol} WHERE c.${qChildCol} IS NULL;`
      ) || 0
    );

    const unmatchedChildren = Number(
      queryScalar(
        db,
        `SELECT COUNT(*) FROM ${qChild} c LEFT JOIN ${qParent} p ON c.${qChildCol} = p.${qParentCol} WHERE p.${qParentCol} IS NULL;`
      ) || 0
    );

    seen.add(key);
    rels.push({
      childTable: childTable.name,
      childCol,
      parentTable: parentTable.name,
      parentCol,
      explicit,
      matchCount,
      unmatchedParents,
      unmatchedChildren,
    });
  };

  // 1. FKs explícitas declaradas en el esquema
  for (const t of tables) {
    for (const c of t.columns) {
      if (c.fk) {
        const target = tableMap.get(c.fk.targetTable.toLowerCase());
        if (target) {
          const targetCol = target.columns.find((tc) => tc.name.toLowerCase() === c.fk.targetColumn.toLowerCase());
          if (targetCol) {
            addRel(t, c.name, target, targetCol.name, true);
          }
        }
      }
    }
  }

  // 2. FKs inferidas por convención de nombres (ej: cliente_id -> clientes.id, id_producto -> productos.id)
  for (const child of tables) {
    for (const col of child.columns) {
      if (col.isPk) continue;
      const lower = col.name.toLowerCase();
      let stem = null;
      if (lower.endsWith('_id')) stem = lower.slice(0, -3);
      else if (lower.startsWith('id_')) stem = lower.slice(3);
      else if (lower.endsWith('id') && lower.length > 3) stem = lower.slice(0, -2);

      if (!stem) continue;

      for (const parent of tables) {
        if (parent.name === child.name) continue;
        const pLower = parent.name.toLowerCase();
        const pSing = singularize(pLower);
        if (pLower === stem || pSing === stem || pLower.startsWith(stem) || stem === pSing) {
          const pKey = parent.pkCol || parent.columns.find((pc) => pc.name.toLowerCase() === 'id');
          if (pKey) {
            addRel(child, col.name, parent, pKey.name, false);
          }
        }
      }
    }
  }

  // Ordenar: primero las que tienen matchCount saludable y si hay unmatchedParents para LEFT JOIN
  rels.sort((a, b) => {
    const scoreA = (a.explicit ? 10 : 0) + Math.min(a.matchCount, 50) + (a.unmatchedParents > 0 ? 15 : 0);
    const scoreB = (b.explicit ? 10 : 0) + Math.min(b.matchCount, 50) + (b.unmatchedParents > 0 ? 15 : 0);
    return scoreB - scoreA;
  });

  return rels;
}

function scoreTableRichness(t) {
  let score = 0;
  if (t.rowCount >= 5) score += 20;
  if (t.rowCount >= 8 && t.rowCount <= 500) score += 15;
  score += Math.min(t.columns.length, 8) * 3;
  score += Math.min(t.numericCols.length, 3) * 8;
  score += Math.min(t.textCols.length, 3) * 6;
  score += Math.min(t.categoricalCols.length, 2) * 7;
  score += t.nullableCols.length > 0 ? 5 : 0;
  return score;
}

function computeFingerprint(dbName, tables) {
  const sig = `${dbName}|${tables.map((t) => `${t.name}:${t.rowCount}:${t.columns.map((c) => c.name).join(',')}`).join(';')}`;
  let hash = 5381;
  for (let i = 0; i < sig.length; i++) {
    hash = ((hash << 5) + hash + sig.charCodeAt(i)) >>> 0;
  }
  return hash.toString(36);
}
