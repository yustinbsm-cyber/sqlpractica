// Cargador universal de bases de datos para sql.js (SQLite WASM)
// Soporta: .sqlite / .db / .sqlite3, scripts .sql (SQLite, PostgreSQL, MySQL), y archivos .csv

import { isEn } from './i18n.js';

let sqlPromise = null;

export async function initSqlEngine() {
  if (!sqlPromise) {
    sqlPromise = window.initSqlJs({
      locateFile: (file) => `./vendor/${file}`,
    });
  }
  return sqlPromise;
}

function isSqliteBinary(uint8) {
  if (!uint8 || uint8.length < 16) return false;
  const header = 'SQLite format 3\0';
  for (let i = 0; i < header.length; i++) {
    if (uint8[i] !== header.charCodeAt(i)) return false;
  }
  return true;
}

/**
 * Normaliza scripts SQL de PostgreSQL, MySQL o SQLite a sentencias compatibles con SQLite.
 * Incluye soporte para PostgreSQL COPY ... FROM stdin; ... \.
 */
export function normalizeSqlDump(rawSql) {
  const warnings = [];
  let text = rawSql.replace(/^\uFEFF/, ''); // strip BOM
  text = text.replace(/\r\n/g, '\n');

  // 1. Convertir bloques PostgreSQL COPY table (col1, col2) FROM stdin; ... \.
  const copyRegex = /^COPY\s+([^\s(]+)\s*(\([^)]*\))?\s+FROM\s+stdin;\n([\s\S]*?)^\\\.$/gim;
  text = text.replace(copyRegex, (_match, rawTable, colsPart, body) => {
    const tableName = stripSchemaPrefix(rawTable);
    const cols = colsPart ? ` ${colsPart}` : '';
    const lines = body.split('\n').filter((l) => l.length > 0);
    const inserts = lines.map((line) => {
      const fields = line.split('\t').map((val) => {
        if (val === '\\N') return 'NULL';
        const unescaped = val
          .replace(/\\t/g, '\t')
          .replace(/\\n/g, '\n')
          .replace(/\\r/g, '\r')
          .replace(/\\\\/g, '\\');
        if (/^-?\d+(\.\d+)?$/.test(unescaped) && !/^0\d+/.test(unescaped)) {
          return unescaped;
        }
        return `'${unescaped.replace(/'/g, "''")}'`;
      });
      return `INSERT INTO ${tableName}${cols} VALUES (${fields.join(', ')});`;
    });
    return inserts.join('\n');
  });

  // 2. Eliminar comentarios condicionales de MySQL /*!40101 ... */;
  text = text.replace(/\/\*![\s\S]*?\*\/;?/g, '');

  // 3. Eliminar comentarios de bloque estándar /* ... */
  text = text.replace(/\/\*[\s\S]*?\*\//g, '');

  // 4. Eliminar comentarios de línea -- y # (fuera de comillas simples, aproximado por línea)
  const cleanedLines = text
    .split('\n')
    .map((line) => {
      const trimmed = line.trim();
      if (trimmed.startsWith('--') || trimmed.startsWith('#') || trimmed.startsWith('\\')) {
        return '';
      }
      return line;
    });
  text = cleanedLines.join('\n');

  // 5. Dividir en sentencias respetando strings con comillas simples y dobles
  const statements = splitSqlStatements(text);
  const translated = [];

  for (let stmt of statements) {
    stmt = stmt.trim();
    if (!stmt) continue;

    // Ignorar comandos administrativos de Postgres / MySQL
    if (
      /^(SET|USE|LOCK\s+TABLES|UNLOCK\s+TABLES|CREATE\s+DATABASE|DROP\s+DATABASE|CREATE\s+SCHEMA|DROP\s+SCHEMA|CREATE\s+EXTENSION|COMMENT\s+ON|GRANT|REVOKE|ALTER\s+DATABASE|ALTER\s+SCHEMA|CREATE\s+SEQUENCE|ALTER\s+SEQUENCE|SELECT\s+pg_catalog\.|START\s+TRANSACTION|BEGIN|COMMIT|DELIMITER)\b/i.test(
        stmt
      )
    ) {
      continue;
    }

    // Ignorar ALTER TABLE ... OWNER TO / ADD CONSTRAINT ... FOREIGN KEY complejos que SQLite no admite en ALTER
    if (/^ALTER\s+TABLE\s+[\s\S]*?\bOWNER\s+TO\b/i.test(stmt)) continue;
    if (/^ALTER\s+TABLE\s+ONLY\b/i.test(stmt)) {
      if (/\bADD\s+CONSTRAINT\b/i.test(stmt) || /\bALTER\s+COLUMN\b/i.test(stmt)) {
        warnings.push(
          isEn()
            ? `Skipped PostgreSQL-specific ALTER TABLE: ${stmt.slice(0, 65)}...`
            : `Omitido ALTER TABLE específico de PostgreSQL: ${stmt.slice(0, 65)}...`
        );
        continue;
      }
    }

    // Limpiar prefijo public. o dbo. en nombres de tabla
    stmt = stmt.replace(/\b(?:public|dbo)\.(["`]?[a-zA-Z_][a-zA-Z0-9_]*["`]?)/gi, '$1');

    // Convertir escapes MySQL \' dentro de strings a '' (SQLite)
    stmt = convertMySqlStringEscapes(stmt);

    // Convertir backticks MySQL a comillas dobles
    stmt = stmt.replace(/`([^`]+)`/g, '"$1"');

    // Eliminar casts PostgreSQL ::type (ej: 'valor'::character varying, now()::date)
    stmt = stmt.replace(/::[a-zA-Z_][a-zA-Z0-9_\s\[\]]*/g, '');

    if (/^CREATE\s+TABLE\b/i.test(stmt)) {
      stmt = normalizeCreateTable(stmt);
    }

    translated.push(stmt);
  }

  return { statements: translated, warnings };
}

function stripSchemaPrefix(name) {
  return name.replace(/^(?:public|dbo)\./i, '').replace(/`/g, '"');
}

function convertMySqlStringEscapes(sql) {
  let out = '';
  let inSingle = false;
  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    if (ch === "'" && !inSingle) {
      inSingle = true;
      out += ch;
    } else if (inSingle) {
      if (ch === '\\' && i + 1 < sql.length) {
        const next = sql[i + 1];
        if (next === "'") {
          out += "''";
          i++;
        } else if (next === '\\') {
          out += '\\';
          i++;
        } else if (next === 'n') {
          out += '\n';
          i++;
        } else if (next === 'r') {
          out += '\r';
          i++;
        } else if (next === 't') {
          out += '\t';
          i++;
        } else {
          out += next;
          i++;
        }
      } else if (ch === "'") {
        if (sql[i + 1] === "'") {
          out += "''";
          i++;
        } else {
          inSingle = false;
          out += ch;
        }
      } else {
        out += ch;
      }
    } else {
      out += ch;
    }
  }
  return out;
}

function normalizeCreateTable(stmt) {
  // Eliminar opciones de tabla de MySQL al final: ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 ...
  const lastParen = stmt.lastIndexOf(')');
  if (lastParen !== -1) {
    stmt = stmt.slice(0, lastParen + 1);
  }

  // Normalizar tipos de Postgres / MySQL
  stmt = stmt
    .replace(/\b(?:BIG|SMALL)?SERIAL\b/gi, 'INTEGER')
    .replace(/\bAUTO_INCREMENT\b/gi, '')
    .replace(/\bUNSIGNED\b/gi, '')
    .replace(/\bZEROFILL\b/gi, '')
    .replace(/\bCHARACTER\s+VARYING(?:\s*\(\d+\))?/gi, 'TEXT')
    .replace(/\bVARCHAR\s*\(\d+\)/gi, 'TEXT')
    .replace(/\bNVARCHAR\s*\(\d+\)/gi, 'TEXT')
    .replace(/\bCHAR\s*\(\d+\)/gi, 'TEXT')
    .replace(/\bDOUBLE\s+PRECISION\b/gi, 'REAL')
    .replace(/\b(?:DECIMAL|NUMERIC)\s*\(\d+(?:\s*,\s*\d+)?\)/gi, 'REAL')
    .replace(/\b(?:TINY|SMALL|MEDIUM|BIG)?INT\b(?:\s*\(\d+\))?/gi, 'INTEGER')
    .replace(/\bBOOLEAN\b/gi, 'INTEGER')
    .replace(/\bBOOL\b/gi, 'INTEGER')
    .replace(/\bTIMESTAMP(?:\s+WITH(?:OUT)?\s+TIME\s+ZONE)?/gi, 'TEXT')
    .replace(/\bDATETIME\b/gi, 'TEXT')
    .replace(/\bUUID\b/gi, 'TEXT')
    .replace(/\bJSONB?\b/gi, 'TEXT')
    .replace(/\bBYTEA\b/gi, 'BLOB')
    .replace(/\bENUM\s*\([^)]*\)/gi, 'TEXT')
    .replace(/\bCHARACTER\s+SET\s+[a-zA-Z0-9_]+/gi, '')
    .replace(/\bCOLLATE\s+[a-zA-Z0-9_]+/gi, '')
    .replace(/\bON\s+UPDATE\s+CURRENT_TIMESTAMP(?:\(\))?/gi, '')
    .replace(/\bGENERATED\s+(?:ALWAYS|BY\s+DEFAULT)\s+AS\s+IDENTITY(?:\s*\([^)]*\))?/gi, '')
    .replace(/\bDEFAULT\s+nextval\s*\([^)]*\)/gi, '')
    .replace(/\bDEFAULT\s+now\s*\(\s*\)/gi, 'DEFAULT CURRENT_TIMESTAMP')
    .replace(/\bDEFAULT\s+true\b/gi, 'DEFAULT 1')
    .replace(/\bDEFAULT\s+false\b/gi, 'DEFAULT 0')
    .replace(/\bCOMMENT\s+'(?:''|[^'])*'/gi, '');

  // Eliminar líneas internas de MySQL tipo KEY `idx` (`col`), FULLTEXT KEY ..., INDEX ...
  const firstParen = stmt.indexOf('(');
  if (firstParen !== -1) {
    const header = stmt.slice(0, firstParen + 1);
    const body = stmt.slice(firstParen + 1, -1);
    const parts = splitTopLevelCommas(body).filter((part) => {
      const t = part.trim();
      if (!t) return false;
      if (/^(?:FULLTEXT\s+|SPATIAL\s+)?(?:KEY|INDEX)\b/i.test(t)) return false;
      return true;
    }).map((part) => {
      // Limpiar UNIQUE KEY "name" ("col") -> UNIQUE ("col")
      return part.replace(/^\s*UNIQUE\s+(?:KEY|INDEX)\s+(?:"[^"]+"|[a-zA-Z0-9_]+)\s*\(/i, 'UNIQUE (');
    });
    stmt = `${header}\n  ${parts.join(',\n  ')}\n)`;
  }

  return stmt;
}

function splitTopLevelCommas(str) {
  const parts = [];
  let current = '';
  let depth = 0;
  let inSingle = false;
  let inDouble = false;

  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'" && !inDouble) {
      inSingle = !inSingle;
      current += ch;
    } else if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
    } else if (!inSingle && !inDouble) {
      if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === ',' && depth === 0) {
        parts.push(current);
        current = '';
        continue;
      }
      current += ch;
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current);
  return parts;
}

export function splitSqlStatements(sql) {
  const statements = [];
  let current = '';
  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;

  for (let i = 0; i < sql.length; i++) {
    const ch = sql[i];
    const next = sql[i + 1];

    if (inLineComment) {
      if (ch === '\n') {
        inLineComment = false;
        current += ch;
      }
      continue;
    }

    if (!inSingle && !inDouble && ch === '-' && next === '-') {
      inLineComment = true;
      i++;
      continue;
    }

    if (ch === "'" && !inDouble) {
      current += ch;
      if (inSingle && next === "'") {
        current += next;
        i++;
      } else {
        inSingle = !inSingle;
      }
      continue;
    }

    if (ch === '"' && !inSingle) {
      inDouble = !inDouble;
      current += ch;
      continue;
    }

    if (ch === ';' && !inSingle && !inDouble) {
      if (current.trim()) statements.push(current.trim());
      current = '';
      continue;
    }

    current += ch;
  }

  if (current.trim()) statements.push(current.trim());
  return statements;
}

/**
 * Parsea un CSV con autodetección de delimitador y carga en una tabla SQLite.
 */
function parseCsvAndInsert(db, tableName, csvText) {
  const cleanText = csvText.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const firstLine = cleanText.split('\n')[0] || '';
  const delimiters = [',', ';', '\t'];
  let delimiter = ',';
  let bestCount = -1;
  for (const d of delimiters) {
    const count = firstLine.split(d).length;
    if (count > bestCount) {
      bestCount = count;
      delimiter = d;
    }
  }

  const rows = parseCsvRows(cleanText, delimiter).filter((r) => r.some((c) => c.trim() !== ''));
  if (rows.length < 2) {
    throw new Error(
      isEn()
        ? `The CSV file for "${tableName}" needs at least a header row and 1 data row.`
        : `El archivo CSV para "${tableName}" necesita al menos cabecera y 1 fila de datos.`
    );
  }

  const rawHeaders = rows[0];
  const usedNames = new Set();
  const headers = rawHeaders.map((h, idx) => {
    let clean = h
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!clean || /^\d/.test(clean)) clean = `col_${idx + 1}`;
    let candidate = clean;
    let suffix = 2;
    while (usedNames.has(candidate)) {
      candidate = `${clean}_${suffix++}`;
    }
    usedNames.add(candidate);
    return candidate;
  });

  const dataRows = rows.slice(1);
  // Inferir tipos por columna
  const colTypes = headers.map((_, colIdx) => {
    let hasValue = false;
    let allInt = true;
    let allNum = true;
    const sampleLimit = Math.min(dataRows.length, 300);
    for (let r = 0; r < sampleLimit; r++) {
      const val = (dataRows[r][colIdx] ?? '').trim();
      if (val === '' || val.toLowerCase() === 'null' || val.toLowerCase() === 'na') continue;
      hasValue = true;
      if (!/^-?\d+$/.test(val)) allInt = false;
      if (!/^-?\d+(\.\d+)?$/.test(val)) allNum = false;
    }
    if (!hasValue) return 'TEXT';
    if (allInt) return 'INTEGER';
    if (allNum) return 'REAL';
    return 'TEXT';
  });

  const safeTable = sanitizeIdentifier(tableName);
  const colDefs = headers.map((h, i) => `"${h}" ${colTypes[i]}`).join(', ');
  db.run(`CREATE TABLE "${safeTable}" (${colDefs});`);

  const placeholders = headers.map(() => '?').join(', ');
  const stmt = db.prepare(`INSERT INTO "${safeTable}" VALUES (${placeholders});`);

  db.run('BEGIN TRANSACTION;');
  try {
    for (const row of dataRows) {
      const values = headers.map((_, idx) => {
        const raw = (row[idx] ?? '').trim();
        if (raw === '' || raw.toLowerCase() === 'null') return null;
        if (colTypes[idx] === 'INTEGER') {
          const n = parseInt(raw, 10);
          return Number.isNaN(n) ? raw : n;
        }
        if (colTypes[idx] === 'REAL') {
          const n = parseFloat(raw);
          return Number.isNaN(n) ? raw : n;
        }
        return raw;
      });
      stmt.run(values);
    }
    db.run('COMMIT;');
  } catch (err) {
    db.run('ROLLBACK;');
    throw err;
  } finally {
    stmt.free();
  }

  return safeTable;
}

function parseCsvRows(text, delimiter) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === delimiter) {
        row.push(field);
        field = '';
      } else if (ch === '\n') {
        row.push(field);
        rows.push(row);
        row = [];
        field = '';
      } else {
        field += ch;
      }
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

export function sanitizeIdentifier(name) {
  let clean = name
    .replace(/\.[^.]+$/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!clean || /^\d/.test(clean)) clean = `tabla_${clean || 'datos'}`;
  return clean;
}

/**
 * Carga una lista de File (desde input o drag-and-drop) en una instancia fresca de sql.js Database.
 * Retorna { db, snapshot: Uint8Array, name, warnings, sourceType }
 */
export async function loadDatabaseFromFiles(files) {
  const en = isEn();
  const fileList = Array.from(files || []);
  if (fileList.length === 0) {
    throw new Error(en ? 'No file was selected.' : 'No se seleccionó ningún archivo.');
  }
  const SQL = await initSqlEngine();

  const warnings = [];
  const first = fileList[0];
  const ext = first.name.split('.').pop().toLowerCase();

  // Caso 1: Archivo binario SQLite (.db, .sqlite, .sqlite3)
  if (fileList.length === 1 && ['db', 'sqlite', 'sqlite3', 's3db'].includes(ext)) {
    const buffer = await first.arrayBuffer();
    const uint8 = new Uint8Array(buffer);
    if (!isSqliteBinary(uint8)) {
      // Quizás es un dump SQL guardado con extensión .db
      const text = new TextDecoder().decode(uint8);
      if (/CREATE\s+TABLE/i.test(text)) {
        return loadDatabaseFromSqlText(text, first.name);
      }
      throw new Error(
        en
          ? 'The file does not have a valid SQLite 3 header.'
          : 'El archivo no tiene una cabecera válida de SQLite 3.'
      );
    }
    const db = new SQL.Database(uint8);
    // Verificar que se puede leer
    const tablesRes = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';");
    if (!tablesRes.length || !tablesRes[0].values.length) {
      db.close();
      throw new Error(
        en
          ? 'The SQLite database does not contain any user tables.'
          : 'La base de datos SQLite no contiene ninguna tabla de usuario.'
      );
    }
    return {
      db,
      snapshot: db.export(),
      name: first.name,
      warnings,
      sourceType: 'sqlite',
    };
  }

  // Caso 2: Uno o más archivos .csv
  if (fileList.every((f) => f.name.toLowerCase().endsWith('.csv'))) {
    const db = new SQL.Database();
    for (const file of fileList) {
      const text = await file.text();
      parseCsvAndInsert(db, file.name, text);
    }
    const label = fileList.length === 1 ? fileList[0].name : en ? `${fileList.length} CSV files` : `${fileList.length} archivos CSV`;
    return {
      db,
      snapshot: db.export(),
      name: label,
      warnings,
      sourceType: 'csv',
    };
  }

  // Caso 3: Uno o más archivos .sql
  if (fileList.every((f) => ['sql', 'txt', 'ddl'].includes(f.name.split('.').pop().toLowerCase()))) {
    const texts = await Promise.all(fileList.map((f) => f.text()));
    const combined = texts.join('\n;\n');
    const label = fileList.length === 1 ? fileList[0].name : en ? `${fileList.length} SQL scripts` : `${fileList.length} scripts SQL`;
    return loadDatabaseFromSqlText(combined, label);
  }

  throw new Error(
    en
      ? 'Unsupported format. Upload a SQLite file (.db, .sqlite, .sqlite3), a .sql script/dump (SQLite, PostgreSQL, or MySQL), or one or more .csv files.'
      : 'Formato no compatible. Sube un archivo SQLite (.db, .sqlite, .sqlite3), un script/dump .sql (SQLite, PostgreSQL o MySQL) o uno o más archivos .csv.'
  );
}

/**
 * Carga un script SQL directamente (usado tanto para demos como para archivos .sql subidos).
 */
export async function loadDatabaseFromSqlText(rawSql, name = 'base_datos.sql') {
  const SQL = await initSqlEngine();
  const db = new SQL.Database();
  const { statements, warnings } = normalizeSqlDump(rawSql);

  let executed = 0;
  let failed = 0;

  db.run('PRAGMA foreign_keys = OFF;');
  for (const stmt of statements) {
    try {
      db.run(stmt);
      executed++;
    } catch (err) {
      failed++;
      if (warnings.length < 10) {
        warnings.push(
          isEn()
            ? `Skipped statement (${err.message}): ${stmt.slice(0, 75)}${stmt.length > 75 ? '...' : ''}`
            : `Sentencia omitida (${err.message}): ${stmt.slice(0, 75)}${stmt.length > 75 ? '...' : ''}`
        );
      }
    }
  }
  db.run('PRAGMA foreign_keys = ON;');

  const tablesRes = db.exec("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%';");
  if (!tablesRes.length || !tablesRes[0].values.length) {
    db.close();
    throw new Error(
      isEn()
        ? `Could not create any table from "${name}". ` +
            (warnings[0] ? `First error: ${warnings[0]}` : 'Make sure the file contains CREATE TABLE and INSERT statements.')
        : `No se pudo crear ninguna tabla a partir del archivo "${name}". ` +
            (warnings[0] ? `Primer error: ${warnings[0]}` : 'Verifica que el archivo incluya sentencias CREATE TABLE e INSERT.')
    );
  }

  if (failed > 0) {
    warnings.unshift(
      isEn()
        ? `Executed ${executed} statements successfully and skipped ${failed} incompatible statements.`
        : `Se ejecutaron ${executed} sentencias con éxito y se omitieron ${failed} sentencias incompatibles.`
    );
  }

  return {
    db,
    snapshot: db.export(),
    name,
    warnings,
    sourceType: 'sql',
  };
}

/**
 * Crea una copia limpia en memoria a partir del snapshot Uint8Array.
 */
export async function cloneDatabase(snapshot) {
  const SQL = await initSqlEngine();
  return new SQL.Database(new Uint8Array(snapshot));
}
