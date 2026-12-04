import { readFileSync } from 'node:fs'
import { Signer } from '@aws-sdk/rds-signer'
import pg from 'pg'

export function required(name: string) {
  const value = process.env[name]
  if (!value) throw new Error('Missing environment setting ' + name)
  return value
}

const connectionTimeoutMillis = 45_000

export function connectionOptions() {
  return {
    host: required('PGHOST'), port: 5432, database: required('PGDATABASE'),
    ssl: { rejectUnauthorized: true, ca: readFileSync('/app/rds-ca.pem', 'utf8') },
    connectionTimeoutMillis,
  }
}

// Aurora may refuse connections while resuming. Only retry acquisition, before any SQL runs.
export async function connectAurora(pool: pg.Pool) {
  const latestRetryStart = Date.now() + 60_000
  for (const delay of [5_000, 10_000, 20_000]) {
    try {
      return await pool.connect()
    } catch (error) {
      if (!(error instanceof Error)) throw error
      const code = (error as NodeJS.ErrnoException).code ?? ''
      const transient = ['57P03', '08001', '08006', 'ECONNREFUSED', 'ECONNRESET', 'ETIMEDOUT', 'EAI_AGAIN'].includes(code)
        || ['Connection terminated due to connection timeout', 'Connection terminated unexpectedly', 'timeout expired'].includes(error.message)
      if (!transient || Date.now() + delay > latestRetryStart) throw error
      await new Promise(resolve => setTimeout(resolve, delay))
    }
  }
  return pool.connect()
}

export function runtimePool() {
  const config = connectionOptions()
  const user = 'study_app'
  const signer = new Signer({ hostname: config.host, port: config.port, username: user, region: required('AWS_REGION') })
  const pool = new pg.Pool({ ...config, user, max: 6, password: () => signer.getAuthToken() })
  pool.on('error', error => console.error('Idle database connection failed', error.name))
  return pool
}
