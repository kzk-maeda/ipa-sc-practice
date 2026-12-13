import pg from 'pg'
import { connectAurora } from './connection'
import type { Database, Statement } from '../database'

// Counts, token costs and millisecond timestamps are read as numbers by both stores.
pg.types.setTypeParser(20, value => {
  const parsed = Number(value)
  if (!Number.isSafeInteger(parsed)) throw new RangeError('Database integer exceeds safe precision')
  return parsed
})

type Scalar = string | number | null

class PgStatement implements Statement {
  constructor(readonly db: PgDatabase, readonly sql: string, readonly values: Scalar[] = []) {}
  bind(...values: Scalar[]) { return new PgStatement(this.db, this.sql, values) }
  async first<T>() { return (await this.all<T>()).results[0] ?? null }
  async all<T>() {
    const client = await connectAurora(this.db.pool)
    try {
      return { results: (await client.query(this.sql, this.values)).rows as T[] }
    } finally {
      client.release()
    }
  }
  async run() {
    const [result] = await this.db.execute([this])
    return { meta: { changes: result.rowCount ?? 0 } }
  }
}

export class PgDatabase implements Database {
  constructor(readonly pool: pg.Pool) {}
  prepare(sql: string) {
    let position = 0
    return new PgStatement(this, sql.replace(/\?/g, () => '$' + ++position))
  }
  async batch<T>(statements: PgStatement[]) {
    return (await this.execute(statements)).map(result => ({ results: result.rows as T[] }))
  }
  async execute(statements: PgStatement[]) {
    // Quota checks and reservations must see a serial order, including across ECS tasks.
    for (let attempt = 1; ; attempt++) {
      const conn = await connectAurora(this.pool)
      try {
        await conn.query('BEGIN ISOLATION LEVEL SERIALIZABLE')
        const results = []
        for (const statement of statements) results.push(await conn.query(statement.sql, statement.values))
        await conn.query('COMMIT')
        return results
      } catch (error) {
        await conn.query('ROLLBACK')
        const code = (error as pg.DatabaseError).code
        if (attempt >= 5 || (code !== '40001' && code !== '40P01')) throw error
      } finally {
        conn.release()
      }
      // A conflicting transaction can still be committing. Back off outside the
      // pool and stagger retries so competing requests don't all restart together.
      const baseMs = 10 * 2 ** (attempt - 1)
      await new Promise(resolve => setTimeout(resolve, baseMs + Math.floor(Math.random() * baseMs)))
    }
  }
}
