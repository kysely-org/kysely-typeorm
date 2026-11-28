import {
	AbortedTransactionError,
	type CompiledQuery,
	type DatabaseConnection,
	type QueryResult,
	type TransactionSettings,
} from 'kysely'
import type { QueryRunner } from 'typeorm'

import { ISOLATION_LEVELS } from './isolation-levels.mjs'
import { isObject } from './type-utils.mjs'

const PRIVATE_GET_QUERY_RUNNER_METHOD: unique symbol = Symbol()

export class KyselyTypeORMConnection implements DatabaseConnection {
	#isInTransaction: boolean
	readonly #queryRunner: QueryRunner

	constructor(queryRunner: QueryRunner, isInTransaction = false) {
		this.#isInTransaction = isInTransaction
		this.#queryRunner = queryRunner
	}

	async beginTransaction(settings: TransactionSettings): Promise<void> {
		const { isolationLevel: kyselyIsolationLevel } = settings

		const isolationLevel =
			kyselyIsolationLevel && ISOLATION_LEVELS[kyselyIsolationLevel]

		if (isolationLevel === null) {
			throw new Error(
				`Isolation level '${kyselyIsolationLevel}' is not supported!`,
			)
		}

		await this.#queryRunner.startTransaction(isolationLevel)

		this.#isInTransaction = true
	}

	async commitTransaction(): Promise<void> {
		this.#assertTransactionNotEnded()

		await this.#queryRunner.commitTransaction()

		this.#isInTransaction = false
	}

	async release(): Promise<void> {
		this.#isInTransaction = false

		await this.#queryRunner.release()
	}

	async rollbackTransaction(): Promise<void> {
		try {
			this.#assertTransactionNotEnded()

			await this.#queryRunner.rollbackTransaction()
		} finally {
			this.#isInTransaction = false
		}
	}

	async executeQuery<R>(
		compiledQuery: CompiledQuery<unknown>,
	): Promise<QueryResult<R>> {
		this.#assertTransactionNotEnded()

		const result = await this.#queryRunner.query(
			compiledQuery.sql,
			[...compiledQuery.parameters],
			true,
		)

		const { affected, raw, records } = result

		return {
			insertId: Number.isInteger(raw)
				? BigInt(raw)
				: isObject(raw) && 'insertId' in raw && Number.isInteger(raw.insertId)
					? BigInt(raw.insertId as number)
					: undefined,
			numAffectedRows: Number.isInteger(affected)
				? // biome-ignore lint/style/noNonNullAssertion: it's alright.
					BigInt(affected!)
				: undefined,
			numChangedRows:
				isObject(raw) &&
				'changedRows' in raw &&
				Number.isInteger(raw.changedRows)
					? BigInt(raw.changedRows as number)
					: undefined,
			rows: records || [],
		}
	}

	async *streamQuery<R>(
		compiledQuery: CompiledQuery<unknown>,
	): AsyncIterableIterator<QueryResult<R>> {
		this.#assertTransactionNotEnded()

		for await (const row of await this.#queryRunner.stream(compiledQuery.sql, [
			...compiledQuery.parameters,
		])) {
			yield { rows: [row] }
		}
	}

	#assertTransactionNotEnded(): void {
		if (
			this.#isInTransaction &&
			(this.#queryRunner.isReleased || !this.#queryRunner.isTransactionActive)
		) {
			throw new AbortedTransactionError()
		}
	}

	[PRIVATE_GET_QUERY_RUNNER_METHOD](): QueryRunner {
		return this.#queryRunner
	}
}

export function getQueryRunner(
	connection: DatabaseConnection,
): QueryRunner | undefined {
	return (connection as Partial<KyselyTypeORMConnection>)[
		PRIVATE_GET_QUERY_RUNNER_METHOD
	]?.()
}
