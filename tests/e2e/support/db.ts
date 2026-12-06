import pg from "pg";

/**
 * Read-only observation of durable processing state. The acceptance suite
 * never writes to PostgreSQL: accounts are verified through the emailed link
 * and videos reach "ready" only through the real workers.
 */
let pool: pg.Pool | undefined;

export async function query<T extends pg.QueryResultRow>(text: string, values: unknown[] = []) {
  if (!/^\s*select\b/i.test(text)) throw Error("The e2e suite only reads from PostgreSQL");
  pool ??= new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });
  return (await pool.query<T>(text, values)).rows;
}

export async function closeDb() {
  await pool?.end();
  pool = undefined;
}
