import { readFileSync } from 'node:fs'
import { Signer } from '@aws-sdk/rds-signer'
import pg from 'pg'

export function required(name: string) {
  const value = process.env[name]
  if (!value) throw new Error('Missing environment setting ' + name)
  return value
}

export function connectionOptions() {
  return {
    host: required('PGHOST'), port: 5432, database: required('PGDATABASE'),
    ssl: { rejectUnauthorized: true, ca: readFileSync('/app/rds-ca.pem', 'utf8') },
    connectionTimeoutMillis: 15000,
  }
}
export function runtimePool() {
  const config = connectionOptions()
  const user = 'study_app'
  const signer = new Signer({ hostname: config.host, port: config.port, username: user, region: required('AWS_REGION') })
  const pool = new pg.Pool({ ...config, user, max: 6, password: () => signer.getAuthToken() })
  pool.on('error', error => console.error('Idle database connection failed', error.name))
  return pool
}
