import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
export function localDB(path = ":memory:") {
  const sqlite = new DatabaseSync(path);
  sqlite.exec(
    readFileSync(
      new URL("../drizzle/0000_orderdesk.sql", import.meta.url),
      "utf8",
    ),
  );
  function statement(sql, values = []) {
    return {
      bind(...v) {
        return statement(sql, v);
      },
      first() {
        return sqlite.prepare(sql).get(...values) || null;
      },
      all() {
        return { results: sqlite.prepare(sql).all(...values) };
      },
      run() {
        const r = sqlite.prepare(sql).run(...values);
        return { meta: { changes: Number(r.changes) } };
      },
    };
  }
  return {
    prepare: statement,
    batch(stmts) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = [];
        for (const s of stmts) results.push(s.run());
        sqlite.exec("COMMIT");
        return results;
      } catch (e) {
        sqlite.exec("ROLLBACK");
        throw e;
      }
    },
    close() {
      sqlite.close();
    },
  };
}
