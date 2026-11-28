import { type Kysely, SingleConnectionProvider, Transaction } from 'kysely'
import type { QueryRunner } from 'typeorm'

import { KyselyTypeORMAdapter, PRIVATE_GET_CONFIG_METHOD } from './adapter.mjs'
import {
	KyselyTypeORMConnection,
	PRIVATE_GET_QUERY_RUNNER_METHOD,
} from './connection.mjs'
import { KyselyTypeORMDialect } from './dialect.mjs'

/**
 * Creates a Kysely {@link Transaction} that runs its queries in the transaction
 * of the given TypeORM query runner.
 *
 * The transaction is still owned by TypeORM: committing, rolling back and
 * releasing the query runner is up to the code that started it.
 *
 * ```ts
 * const queryRunner = dataSource.createQueryRunner()
 *
 * await queryRunner.connect()
 * await queryRunner.startTransaction()
 *
 * try {
 *   await queryRunner.manager.save(person)
 *
 *   const trx = transactionFromQueryRunner(kysely, queryRunner)
 *
 *   await trx.insertInto('pet').values(pet).execute()
 *
 *   await queryRunner.commitTransaction()
 * } catch (error) {
 *   await queryRunner.rollbackTransaction()
 *
 *   throw error
 * } finally {
 *   await queryRunner.release()
 * }
 * ```
 */
export function transactionFromQueryRunner<DB>(
	db: Kysely<DB>,
	queryRunner: QueryRunner,
): Transaction<DB> {
	const executor = db.getExecutor()

	const { adapter } = executor

	if (!(adapter instanceof KyselyTypeORMAdapter)) {
		throw new Error('The Kysely instance is not using KyselyTypeORMDialect!')
	}

	const config = adapter[PRIVATE_GET_CONFIG_METHOD]()

	if (queryRunner.dataSource !== config.typeORMDataSource) {
		throw new Error(
			"The query runner doesn't belong to the Kysely instance's data source!",
		)
	}

	if (queryRunner.isReleased) {
		throw new Error('The query runner is released!')
	}

	if (!queryRunner.isTransactionActive) {
		throw new Error("The query runner isn't in a transaction!")
	}

	const dialect = new KyselyTypeORMDialect(config)

	return new Transaction<DB>({
		config: { dialect },
		dialect,
		driver: dialect.createDriver(),
		executor: executor.withConnectionProvider(
			new SingleConnectionProvider(new KyselyTypeORMConnection(queryRunner)),
		),
	})
}

/**
 * Returns the TypeORM query runner that a Kysely {@link Transaction} runs its
 * queries in.
 *
 * The transaction is still owned by Kysely: don't commit, roll back or release
 * the query runner, and don't use it after the transaction ends.
 *
 * ```ts
 * await kysely.transaction().execute(async (trx) => {
 *   await trx.insertInto('person').values(person).execute()
 *
 *   const queryRunner = await queryRunnerFromTransaction(trx)
 *
 *   await queryRunner.manager.save(pet)
 * })
 * ```
 */
export async function queryRunnerFromTransaction<DB>(
	trx: Transaction<DB>,
): Promise<QueryRunner> {
	if (!trx.isTransaction) {
		throw new Error('Expected a Kysely transaction!')
	}

	const connection = await trx
		.getExecutor()
		.provideConnection(async (connection) => connection)

	if (!(connection instanceof KyselyTypeORMConnection)) {
		throw new Error('The transaction is not using KyselyTypeORMDialect!')
	}

	return connection[PRIVATE_GET_QUERY_RUNNER_METHOD]()
}
