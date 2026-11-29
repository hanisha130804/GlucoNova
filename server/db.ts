import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@shared/schema';

// Use DATABASE_URL for Railway and Render compatibility
const databaseUrl = process.env.DATABASE_URL;

let pool: Pool;
let db: any;
let dbAvailable = false;

try {
  if (!databaseUrl) {
    throw new Error('DATABASE_URL environment variable is required');
  }

  pool = new Pool({
    connectionString: databaseUrl,
    // Reduce connection timeout for quicker failure detection
    connectionTimeoutMillis: 5000,
  });

  db = drizzle(pool, { schema });

  pool.on('error', (err) => {
    console.warn('\u26a0\ufe0f  PostgreSQL connection error:', err.message);
  });

  pool.on('connect', () => {
    console.log('\u2705 PostgreSQL connected successfully');
    dbAvailable = true;
  });
} catch (error: any) {
  console.warn('\u26a0\ufe0f  Database initialization warning:', error.message);
  console.warn('⚠️  Running in limited mode - in-memory storage will be used.');
  // Create a mock database object for development
  pool = null as any;
  db = null;
  dbAvailable = false;
}

// Test database connectivity at startup
async function testDbConnection(): Promise<boolean> {
  if (!pool || !db) {
    dbAvailable = false;
    return false;
  }
  try {
    const client = await pool.connect();
    client.release();
    dbAvailable = true;
    return true;
  } catch (err: any) {
    console.warn('\u26a0\ufe0f  Database connection test failed:', err.message);
    dbAvailable = false;
    return false;
  }
}

export function isDatabaseAvailable(): boolean {
  return Boolean(pool && db && dbAvailable);
}

export { pool, db, dbAvailable, testDbConnection };