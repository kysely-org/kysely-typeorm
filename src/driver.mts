import {
	createQueryId,
	type DatabaseConnection,
	type Driver,
	IdentifierNode,
	type QueryCompiler,
	RawNode,
	type TransactionSettings,
} from 'kysely'

import type { KyselyTypeORMDialectConfig } from './config.mjs'
import { KyselyTypeORMConnection } from './connection.mjs'

export class KyselyTypeORMDriver implements Driver {
	readonly #config: KyselyTypeORMDialectConfig
	readonly #isMssql: boolean

	constructor(config: KyselyTypeORMDialectConfig) {
		this.#config = config
		this.#isMssql = config.typeORMDataSource.options.type === 'mssql'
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
		if (!this.#isMssql) {
			await this.#executeSavepointCommand(
				connection,
				'release savepoint',
				savepointName,
				compileQuery,
			)
		}
	}

	async rollbackToSavepoint(
		connection: KyselyTypeORMConnection,
		savepointName: string,
		compileQuery: QueryCompiler['compileQuery'],
	): Promise<void> {
		await this.#executeSavepointCommand(
			connection,
			this.#isMssql ? 'rollback transaction' : 'rollback to savepoint',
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
		await this.#executeSavepointCommand(
			connection,
			this.#isMssql ? 'save transaction' : 'savepoint',
			savepointName,
			compileQuery,
		)
	}

	async #executeSavepointCommand(
		connection: DatabaseConnection,
		command: string,
		savepointName: string,
		compileQuery: QueryCompiler['compileQuery'],
	): Promise<void> {
		await connection.executeQuery(
			compileQuery(
				RawNode.createWithChildren([
					RawNode.createWithSql(`${command} `),
					IdentifierNode.create(savepointName),
				]),
				createQueryId(),
			),
		)
	}
}
