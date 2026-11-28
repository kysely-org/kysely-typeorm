import {
	createQueryId,
	type DatabaseConnection,
	type Driver,
	IdentifierNode,
	MysqlDriver,
	PostgresDriver,
	type QueryCompiler,
	RawNode,
	SqliteDriver,
	type TransactionSettings,
} from 'kysely'

import type { KyselyTypeORMDialectConfig } from './config.mjs'
import { KyselyTypeORMConnection } from './connection.mjs'
import type { SupportedDialect } from './supported-dialects.mjs'

type SavepointDriver = Pick<
	Driver,
	'releaseSavepoint' | 'rollbackToSavepoint' | 'savepoint'
>

export class KyselyTypeORMDriver implements Driver {
	readonly #config: KyselyTypeORMDialectConfig
	readonly #savepointDriver: SavepointDriver

	constructor(config: KyselyTypeORMDialectConfig) {
		this.#config = config
		this.#savepointDriver = createSavepointDriver(
			config.typeORMDataSource.options.type as SupportedDialect,
		)
	}

	async acquireConnection(): Promise<DatabaseConnection> {
		const queryRunner = this.#config.typeORMDataSource.createQueryRunner()

		await queryRunner.connect()

		return new KyselyTypeORMConnection(queryRunner)
	}

	async beginTransaction(
		connection: KyselyTypeORMConnection,
		settings: TransactionSettings,
	): Promise<void> {
		await connection.beginTransaction(settings)
	}

	async commitTransaction(connection: KyselyTypeORMConnection): Promise<void> {
		await connection.commitTransaction()
	}

	async destroy(): Promise<void> {
		if (this.#config.typeORMDataSource.isInitialized) {
			await this.#config.typeORMDataSource.destroy()
		}
	}

	async init(): Promise<void> {
		if (!this.#config.typeORMDataSource.isInitialized) {
			await this.#config.typeORMDataSource.initialize()
		}
	}

	async releaseConnection(connection: KyselyTypeORMConnection): Promise<void> {
		await connection.release()
	}

	async releaseSavepoint(
		connection: KyselyTypeORMConnection,
		savepointName: string,
		compileQuery: QueryCompiler['compileQuery'],
	): Promise<void> {
		await this.#savepointDriver.releaseSavepoint?.(
			connection,
			savepointName,
			compileQuery,
		)
	}

	async rollbackToSavepoint(
		connection: KyselyTypeORMConnection,
		savepointName: string,
		compileQuery: QueryCompiler['compileQuery'],
	): Promise<void> {
		await this.#savepointDriver.rollbackToSavepoint?.(
			connection,
			savepointName,
			compileQuery,
		)
	}

	async rollbackTransaction(
		connection: KyselyTypeORMConnection,
	): Promise<void> {
		await connection.rollbackTransaction()
	}

	async savepoint(
		connection: KyselyTypeORMConnection,
		savepointName: string,
		compileQuery: QueryCompiler['compileQuery'],
	): Promise<void> {
		await this.#savepointDriver.savepoint?.(
			connection,
			savepointName,
			compileQuery,
		)
	}
}

function createSavepointDriver(dialect: SupportedDialect): SavepointDriver {
	switch (dialect) {
		case 'aurora-mysql':
		case 'mysql':
			return new MysqlDriver({} as never)
		case 'aurora-postgres':
		case 'postgres':
			return new PostgresDriver({} as never)
		case 'mssql':
			return MSSQL_SAVEPOINT_DRIVER
		default:
			return new SqliteDriver({} as never)
	}
}

const MSSQL_SAVEPOINT_DRIVER: SavepointDriver = {
	async rollbackToSavepoint(connection, savepointName, compileQuery) {
		await connection.executeQuery(
			compileQuery(
				parseSavepointCommand('rollback transaction', savepointName),
				createQueryId(),
			),
		)
	},
	async savepoint(connection, savepointName, compileQuery) {
		await connection.executeQuery(
			compileQuery(
				parseSavepointCommand('save transaction', savepointName),
				createQueryId(),
			),
		)
	},
}

function parseSavepointCommand(
	command: string,
	savepointName: string,
): RawNode {
	return RawNode.createWithChildren([
		RawNode.createWithSql(`${command} `),
		IdentifierNode.create(savepointName),
	])
}
