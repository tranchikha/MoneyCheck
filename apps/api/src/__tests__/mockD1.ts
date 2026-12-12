type Row = Record<string, unknown>;

export interface MockD1Handle {
  db: D1Database;
  tables: Map<string, Map<string, Row>>;
  seed: (table: string, row: Row) => void;
}

const pkOf = (table: string, row: Row): string =>
  String(table === 'entitlements' ? row.user_id : row.id);

export function createMockD1(): MockD1Handle {
  const tables = new Map<string, Map<string, Row>>();
  const getTable = (name: string): Map<string, Row> => {
    let t = tables.get(name);
    if (!t) tables.set(name, (t = new Map()));
    return t;
  };
  function runSql(sql: string, params: unknown[]): Row[] {
    const ins = /^INSERT INTO (\w+) \(([^)]+)\) VALUES \(([^)]+)\)/i.exec(sql);
    if (ins && ins[1] && ins[2] && ins[3]) {
      const tbl = getTable(ins[1]);
      const cols = ins[2].split(',').map((s) => s.trim());
      const vals = ins[3].split(',').map((s) => s.trim());
      const row: Row = {};
      let pi = 0;
      cols.forEach((c, i) => { row[c] = vals[i]?.toUpperCase() === 'NULL' ? null : params[pi++]; });
      const key = pkOf(ins[1], row);
      const cur = tbl.get(key);
      if (!cur || (cur.user_id === row.user_id && Number(row.updated_at) >= Number(cur.updated_at))) {
        tbl.set(key, { ...cur, ...row });
      }
      return [];
    }
    const pull = /^SELECT \* FROM (\w+) WHERE user_id = \? AND \(server_updated_at/i.exec(sql);
    if (pull && pull[1]) {
      const [uid, ts1, ts2, idCursor, limit] = params;
      return [...getTable(pull[1]).values()]
        .filter((r) => r.user_id === uid && (Number(r.server_updated_at) > Number(ts1) || (Number(r.server_updated_at) === Number(ts2) && String(r.id) > String(idCursor))))
        .sort((a, b) => Number(a.server_updated_at) - Number(b.server_updated_at) || (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0))
        .slice(0, Number(limit));
    }
    const sel = /^SELECT .+ FROM (\w+) WHERE (\w+) = \?/i.exec(sql);
    if (sel && sel[1] && sel[2]) return [...getTable(sel[1]).values()].filter((r) => r[sel[2]!] === params[0]);
    const upd = /^UPDATE (\w+) SET (\w+) = \? WHERE (\w+) = \?/i.exec(sql);
    if (upd && upd[1] && upd[2] && upd[3]) {
      for (const r of getTable(upd[1]).values()) if (r[upd[3]] === params[1]) r[upd[2]] = params[0];
      return [];
    }
    const del = /^DELETE FROM (\w+) WHERE (\w+) = \?/i.exec(sql);
    if (del && del[1] && del[2]) {
      const tbl = getTable(del[1]);
      for (const [k, r] of tbl.entries()) if (r[del[2]] === params[0]) tbl.delete(k);
      return [];
    }
    throw new Error(`Unsupported mock SQL: ${sql}`);
  }
  const makeStmt = (sql: string, params: unknown[] = []): D1PreparedStatement =>
    ({
      bind: (...args: unknown[]) => makeStmt(sql, args),
      first: async <T = Row>() => (runSql(sql, params)[0] ?? null) as T | null,
      all: async <T = Row>() => ({ results: runSql(sql, params) as T[], success: true, meta: {} }),
      run: async () => ({ results: runSql(sql, params), success: true, meta: {} }),
    }) as unknown as D1PreparedStatement;
  const db = {
    prepare: (sql: string) => makeStmt(sql),
    batch: async <T = Row>(stmts: D1PreparedStatement[]) => Promise.all(stmts.map((s) => s.all<T>())),
  } as unknown as D1Database;
  return { db, tables, seed: (table, row) => void getTable(table).set(pkOf(table, row), { ...row }) };
}
