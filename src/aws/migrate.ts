import { readdir, readFile } from 'node:fs/promises'
import pg from 'pg'
import { GetSecretValueCommand, SecretsManagerClient } from '@aws-sdk/client-secrets-manager'
import { connectAurora, connectionOptions, required } from './connection'

const secret = await new SecretsManagerClient({}).send(new GetSecretValueCommand({ SecretId: required('DB_ADMIN_SECRET_ARN') }))
const { username, password } = JSON.parse(secret.SecretString!)
const pool = new pg.Pool({ ...connectionOptions(), user: username, password, max: 1 })
const client = await connectAurora(pool)
try {
  await client.query('BEGIN')
  await client.query('SELECT pg_advisory_xact_lock(4131728)')
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY)')
  for (const name of (await readdir('migrations/postgres')).filter(n => n.endsWith('.sql')).sort()) {
    if ((await client.query('SELECT 1 FROM schema_migrations WHERE name=$1', [name])).rowCount) continue
    await client.query(await readFile('migrations/postgres/' + name, 'utf8'))
    await client.query('INSERT INTO schema_migrations VALUES ($1)', [name])
    console.log('Applied', name)
  }
  await client.query(`DO $$ BEGIN
    IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'study_app') THEN CREATE ROLE study_app LOGIN; END IF;
    END $$`)
  await client.query('GRANT rds_iam TO study_app')
  await client.query('GRANT USAGE ON SCHEMA public TO study_app')
  await client.query('GRANT SELECT, INSERT, UPDATE ON mock_exams TO study_app')
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON study_sessions, attempts, review_marks, ai_requests, afternoon_work TO study_app')
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON review_schedule TO study_app')
  await client.query('GRANT SELECT, INSERT, UPDATE, DELETE ON word_cards, word_reviews, word_sources, word_registrations TO study_app')
  await client.query('GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO study_app')
  await client.query('COMMIT')
} finally {
  client.release(true)
  await pool.end()
}
