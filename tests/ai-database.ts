import { readFileSync } from 'node:fs'
import { DatabaseSync, type SQLInputValue } from 'node:sqlite'

export function database() {
  const sqlite = new DatabaseSync(':memory:')
  for (const migration of ['0001_study', '0002_session_initial_attempt', '0003_ai_requests', '0005_review_schedule', '0007_ai_web_evidence', '0008_ai_purpose', '0009_words', '0010_word_ai', '0011_word_interval']) {
    sqlite.exec(readFileSync(new URL(`../migrations/${migration}.sql`, import.meta.url), 'utf8'))
  }
  const prepare = (sql: string, values: SQLInputValue[] = []) => ({
    bind: (...bound: SQLInputValue[]) => prepare(sql, bound),
    get: () => sqlite.prepare(sql).get(...values) ?? null,
    rows: () => ({ results: sqlite.prepare(sql).all(...values) }),
    run: () => ({ meta: { changes: Number(sqlite.prepare(sql).run(...values).changes) } }),
  })
  const db = {
    prepare: (sql: string) => {
      const statement = prepare(sql)
      return {
        ...statement,
        bind: (...values: SQLInputValue[]) => {
          const bound = prepare(sql, values)
          return { ...bound, first: bound.get, all: bound.rows, sql }
        },
      }
    },
    batch: async (statements: Array<ReturnType<typeof prepare> & { sql: string }>) => {
      sqlite.exec('BEGIN')
      try {
        const results = statements.map(statement => /^(SELECT|WITH)/.test(statement.sql.trimStart()) ? statement.rows() : statement.run())
        sqlite.exec('COMMIT')
        return results
      } catch (error) {
        sqlite.exec('ROLLBACK')
        throw error
      }
    },
  } as unknown as D1Database
  return { sqlite, db }
}
