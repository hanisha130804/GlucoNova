import 'dotenv/config';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from '@shared/schema';

// Use only DATABASE_URL for Railway compatibility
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
  console.warn('\u26a0\ufe0f  Running in limited mode - frontend will work, but API requests will fail.');
  // Create a mock database object for development
  pool = null as any;
  db = null;
}

// Test database connectivity at startup
async function testDbConnection(): Promise<boolean> {
  if (!pool) return false;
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

export { pool, db, dbAvailable, testDbConnection };