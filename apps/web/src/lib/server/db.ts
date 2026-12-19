import dns from "node:dns";
import net from "node:net";
import { Pool, type PoolClient, type QueryResult, type QueryResultRow } from "pg";
import { getServerConfig } from "./config";

const PG_POOL_VERSION = 2;

const globalForPg = globalThis as unknown as {
  __spPgPool?: Pool;
  __spPgUrl?: string;
  __spPgVersion?: number;
};

export type DBClient = Pick<Pool, "query"> | Pick<PoolClient, "query">;

const fallbackResolver = new dns.Resolver();
fallbackResolver.setServers(["8.8.8.8", "1.1.1.1"]);

/**
 * Uses OS DNS first and falls back to public DNS (8.8.8.8 / 1.1.1.1) when
 * local ISP/hotspot resolvers fail to resolve *.aws.neon.tech CNAMEs.
 */
function fallbackLookup(
  hostname: string,
  options: dns.LookupOptions,
  callback: (
    err: NodeJS.ErrnoException | null,
    address: string | dns.LookupAddress[],
    family?: number,
  ) => void,
): void {
  dns.lookup(hostname, options, (err, address, family) => {
    if (!err) {
      callback(null, address, family);
      return;
    }
    fallbackResolver.resolve4(hostname, (rErr, addrs) => {
      if (rErr || !addrs || addrs.length === 0) {
        callback(err, "", 4);
        return;
      }
      if (options.all) {
        callback(
          null,
          addrs.map((addr) => ({ address: addr, family: 4 })),
        );
        return;
      }
      callback(null, addrs[0], 4);
    });
  });
}

function createPgSocket(): net.Socket {
  const socket = new net.Socket();
  const origConnect = socket.connect.bind(socket);

  socket.connect = ((
    portOrOpts: number | string | net.SocketConnectOpts,
    hostOrCb?: string | (() => void),
    cb?: () => void,
  ) => {
    if (typeof portOrOpts === "number") {
      return origConnect(
        {
          port: portOrOpts,
          host: typeof hostOrCb === "string" ? hostOrCb : "localhost",
          lookup: fallbackLookup as net.LookupFunction,
        },
        typeof hostOrCb === "function" ? hostOrCb : cb,
      );
    }
    if (typeof portOrOpts === "object" && portOrOpts !== null) {
      return origConnect(
        {
          ...portOrOpts,
          lookup: fallbackLookup as net.LookupFunction,
        },
        typeof hostOrCb === "function" ? hostOrCb : cb,
      );
    }
    return origConnect(
      portOrOpts,
      typeof hostOrCb === "function" ? hostOrCb : cb,
    );
  }) as typeof socket.connect;

  return socket;
}

export function getPool(): Pool {
  const { databaseUrl } = getServerConfig();
  if (!databaseUrl) {
    throw new Error("DATABASE_URL is not configured.");
  }

  if (
    globalForPg.__spPgPool &&
    globalForPg.__spPgUrl === databaseUrl &&
    globalForPg.__spPgVersion === PG_POOL_VERSION
  ) {
    return globalForPg.__spPgPool;
  }

  if (globalForPg.__spPgPool) {
    void globalForPg.__spPgPool.end().catch(() => {});
  }

  const pool = new Pool({
    connectionString: databaseUrl,
    max: 10,
    idleTimeoutMillis: 30_000,
    connectionTimeoutMillis: 15_000,
    stream: createPgSocket as unknown as undefined,
  });

  globalForPg.__spPgPool = pool;
  globalForPg.__spPgUrl = databaseUrl;
  globalForPg.__spPgVersion = PG_POOL_VERSION;
  return pool;
}

export async function dbQuery<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = [],
  client?: DBClient,
): Promise<QueryResult<T>> {
  const target = client ?? getPool();
  return target.query<T>(sql, params);
}

export async function dbQueryOne<T extends QueryResultRow = QueryResultRow>(
  sql: string,
  params: unknown[] = [],
  client?: DBClient,
): Promise<T | null> {
  const res = await dbQuery<T>(sql, params, client);
  return res.rows[0] ?? null;
}

export async function withTx<T>(fn: (client: PoolClient) => Promise<T>): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    try {
      await client.query("ROLLBACK");
    } catch {
      // Ignore rollback errors
    }
    throw err;
  } finally {
    client.release();
  }
}
