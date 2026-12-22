const path = require("path");

let sqlPromise = null;

async function getSqlEngine() {
  if (!sqlPromise) {
    const initSqlJs = require("sql.js");
    const wasmDir = path.dirname(require.resolve("sql.js/dist/sql-wasm.wasm"));
    sqlPromise = initSqlJs({
      locateFile: (file) => path.join(wasmDir, file),
    });
  }
  return sqlPromise;
}

const FORBIDDEN_SQL_PATTERN =
  /\b(attach|detach|pragma|vacuum|load_extension|drop\s+database|create\s+trigger|alter\s+table)\b/i;

function normalizeStatement(sql) {
  return String(sql || "")
    .replace(/--[^\n]*/g, " ")
    .replace(/\/\*[\s\S]*?\*\//g, " ")
    .trim();
}

function assertSafeStudentSql(sql) {
  const cleaned = normalizeStatement(sql);
  if (!cleaned) {
    throw new Error("SQL query cannot be empty.");
  }
  const strippedTrailingSemi = cleaned.replace(/;+\s*$/, "");
  if (strippedTrailingSemi.includes(";")) {
    throw new Error("Only a single SQL statement is permitted in the assessment sandbox.");
  }
  if (FORBIDDEN_SQL_PATTERN.test(strippedTrailingSemi)) {
    throw new Error("That SQL command is not allowed inside the isolated assessment sandbox.");
  }
  if (!/^(select|with)\b/i.test(strippedTrailingSemi)) {
    throw new Error("Only SELECT / WITH (read-only) queries are permitted in SQL assessment evaluation.");
  }
  return strippedTrailingSemi;
}

function formatResultSet(execResults) {
  if (!Array.isArray(execResults) || execResults.length === 0) {
    return { columns: [], rows: [] };
  }
  const last = execResults[execResults.length - 1];
  return {
    columns: Array.isArray(last.columns) ? last.columns : [],
    rows: Array.isArray(last.values) ? last.values : [],
  };
}

function canonicalizeRows(rows, orderMatters = false) {
  const serialized = (rows || []).map((row) =>
    row.map((cell) => {
      if (cell === null || cell === undefined) return "NULL";
      if (typeof cell === "number") return Number.isInteger(cell) ? String(cell) : cell.toFixed(4);
      return String(cell).trim();
    })
  );
  if (!orderMatters) {
    return serialized.map((r) => JSON.stringify(r)).sort();
  }
  return serialized.map((r) => JSON.stringify(r));
}

function compareSqlOutputs(actual, expected, orderMatters = false) {
  const actualCols = (actual.columns || []).map((c) => String(c).toLowerCase());
  const expectedCols = (expected.columns || []).map((c) => String(c).toLowerCase());
  if (actualCols.length !== expectedCols.length) return false;
  if (actual.rows.length !== expected.rows.length) return false;
  const aRows = canonicalizeRows(actual.rows, orderMatters);
  const eRows = canonicalizeRows(expected.rows, orderMatters);
  return aRows.every((val, idx) => val === eRows[idx]);
}

async function runIsolatedSqlQuery({ schemaSql = "", seedSql = "", studentQuery = "", expectedQuery = "", orderMatters = false }) {
  const safeQuery = assertSafeStudentSql(studentQuery);
  const SQL = await getSqlEngine();
  const db = new SQL.Database();
  try {
    if (schemaSql && schemaSql.trim()) {
      db.run(schemaSql);
    }
    if (seedSql && seedSql.trim()) {
      db.run(seedSql);
    }
    const studentExec = db.exec(safeQuery);
    const actual = formatResultSet(studentExec);

    let matchesExpected = null;
    let expected = null;
    if (expectedQuery && expectedQuery.trim()) {
      const expectedExec = db.exec(expectedQuery);
      expected = formatResultSet(expectedExec);
      matchesExpected = compareSqlOutputs(actual, expected, Boolean(orderMatters));
    }

    return {
      success: true,
      isolatedEngine: "SQLite (WebAssembly in-memory)",
      columns: actual.columns,
      rows: actual.rows.slice(0, 100),
      rowCount: actual.rows.length,
      matchesExpected,
      expectedColumns: expected ? expected.columns : undefined,
      expectedRowCount: expected ? expected.rows.length : undefined,
    };
  } finally {
    db.close();
  }
}

module.exports = {
  runIsolatedSqlQuery,
  assertSafeStudentSql,
};
