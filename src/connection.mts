import {
	AbortedTransactionError,
	type CompiledQuery,
	type DatabaseConnection,
	type QueryResult,
	type TransactionSettings,
} from 'kysely'
import type { QueryRunner } from 'typeorm'

import { ISOLATION_LEVELS } from './isolation-levels.mjs'
import {
	forgetTransactionOutcome,
	getTransactionOutcome,
} from './transaction-events.mjs'
import { isObject } from './type-utils.mjs'

const PRIVATE_GET_QUERY_RUNNER_METHOD: unique symbol = Symbol()

export class KyselyTypeORMConnection implements DatabaseConnection {
	#isInTransaction: boolean
	readonly #queryRunner: QueryRunner

	constructor(queryRunner: QueryRunner, isInTransaction = false) {
		this.#isInTransaction = isInTransaction
		this.#queryRunner = queryRunner

		if (isInTransaction) {
			forgetTransactionOutcome(queryRunner)
		}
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

		forgetTransactionOutcome(this.#queryRunner)

		await this.#queryRunner.startTransaction(isolationLevel)

		this.#isInTransaction = true
	}

	async commitTransaction(): Promise<void> {
		this.#assertTransactionNotSettled()

		await this.#queryRunner.commitTransaction()

		this.#isInTransaction = false
	}

	async release(): Promise<void> {
		this.#isInTransaction = false

		await this.#queryRunner.release()
	}

	async rollbackTransaction(): Promise<void> {
		try {
			this.#assertTransactionNotSettled()

			await this.#queryRunner.rollbackTransaction()
		} finally {
			this.#isInTransaction = false
		}
	}

	async executeQuery<R>(
		compiledQuery: CompiledQuery<unknown>,
	): Promise<QueryResult<R>> {
		this.#assertTransactionNotSettled()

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
		this.#assertTransactionNotSettled()

		for await (const row of await this.#queryRunner.stream(compiledQuery.sql, [
			...compiledQuery.parameters,
		])) {
			yield { rows: [row] }
		}
	}

	#assertTransactionNotSettled(): void {
		if (
			!this.#isInTransaction ||
			(!this.#queryRunner.isReleased && this.#queryRunner.isTransactionActive)
		) {
			return
		}

		const outcome = getTransactionOutcome(this.#queryRunner)

		if (outcome === 'rolled back') {
			throw new AbortedTransactionError()
		}

		if (outcome === 'committed') {
			throw new Error(
				'The transaction was already committed outside of Kysely!',
			)
		}

		throw new Error(
			'The transaction was already committed or rolled back outside of Kysely!',
		)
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
