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

	constructor(config: KyselyTypeORMDialectConfig) {
		this.#config = config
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
		if (this.#config.typeORMDataSource.options.type === 'mssql') {
			return
		}

		await connection.executeQuery(
			compileQuery(
				parseSavepointCommand('release savepoint', savepointName),
				createQueryId(),
			),
		)
	}

	async rollbackToSavepoint(
		connection: KyselyTypeORMConnection,
		savepointName: string,
		compileQuery: QueryCompiler['compileQuery'],
	): Promise<void> {
		await connection.executeQuery(
			compileQuery(
				parseSavepointCommand(
					this.#config.typeORMDataSource.options.type === 'mssql'
						? 'rollback transaction'
						: 'rollback to savepoint',
					savepointName,
				),
				createQueryId(),
			),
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
		await connection.executeQuery(
			compileQuery(
				parseSavepointCommand(
					this.#config.typeORMDataSource.options.type === 'mssql'
						? 'save transaction'
						: 'savepoint',
					savepointName,
				),
				createQueryId(),
			),
		)
	}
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
