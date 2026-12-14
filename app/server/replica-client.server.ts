import type {
	Client,
	InArgs,
	InStatement,
	ResultSet,
	Transaction,
	TransactionMode,
} from "@libsql/client";

// Reads hit a local embedded replica (microseconds); writes and transactions go
// to the primary unchanged, then the replica syncs so the next read sees them.
//
// Why not hand everything to the embedded replica client: with a syncUrl the
// libsql client has exactly one connection, and an interactive write
// transaction holds it across network round trips. Every concurrent request
// would fail until it commits. Keeping writes on the remote client avoids that.

const WRITE_KEYWORDS =
	/\b(?:insert|update|delete|replace|create|drop|alter|attach|detach|vacuum|reindex)\b/i;

export function isReadOnlySql(sql: string): boolean {
	return /^\s*(?:select|with)\b/i.test(sql) && !WRITE_KEYWORDS.test(sql);
}

type Logger = Pick<Console, "error">;

export function createRoutedClient(
	primary: Client,
	replica: Client,
	log: Logger = console,
): Client {
	const syncReplica = async () => {
		try {
			await replica.sync();
		} catch (error) {
			// Reads stay available; they catch up on the next periodic sync.
			log.error("replica sync failed", error);
		}
	};

	const readLocal = async <T>(local: () => Promise<T>, remote: () => Promise<T>): Promise<T> => {
		try {
			return await local();
		} catch (error) {
			log.error("replica read failed; using primary", error);
			return remote();
		}
	};

	const wrapTransaction = (tx: Transaction): Transaction =>
		new Proxy(tx, {
			get(target, prop, receiver) {
				if (prop === "commit") {
					return async () => {
						await target.commit();
						await syncReplica();
					};
				}
				const value: unknown = Reflect.get(target, prop, receiver);
				return typeof value === "function" ? value.bind(target) : value;
			},
		});

	function execute(stmt: InStatement): Promise<ResultSet>;
	function execute(sql: string, args?: InArgs): Promise<ResultSet>;
	async function execute(stmtOrSql: InStatement | string, args?: InArgs): Promise<ResultSet> {
		const stmt: InStatement =
			typeof stmtOrSql === "string" && args !== undefined ? { sql: stmtOrSql, args } : stmtOrSql;
		const sql = typeof stmt === "string" ? stmt : stmt.sql;
		if (isReadOnlySql(sql)) {
			return readLocal(
				() => replica.execute(stmt),
				() => primary.execute(stmt),
			);
		}
		const result = await primary.execute(stmt);
		await syncReplica();
		return result;
	}

	function transaction(mode?: TransactionMode): Promise<Transaction>;
	function transaction(): Promise<Transaction>;
	async function transaction(mode?: TransactionMode): Promise<Transaction> {
		return wrapTransaction(await primary.transaction(mode));
	}

	return {
		execute,
		async batch(stmts, mode) {
			if (mode === "read") {
				return readLocal(
					() => replica.batch(stmts, mode),
					() => primary.batch(stmts, mode),
				);
			}
			const results = await primary.batch(stmts, mode);
			await syncReplica();
			return results;
		},
		async migrate(stmts) {
			const results = await primary.migrate(stmts);
			await syncReplica();
			return results;
		},
		transaction,
		async executeMultiple(sql) {
			await primary.executeMultiple(sql);
			await syncReplica();
		},
		sync: () => replica.sync(),
		close() {
			replica.close();
			primary.close();
		},
		reconnect() {
			replica.reconnect();
			primary.reconnect();
		},
		get closed() {
			return primary.closed;
		},
		get protocol() {
			return primary.protocol;
		},
	};
}
