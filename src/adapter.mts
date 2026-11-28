import type { DialectAdapter, Kysely, MigrationLockOptions } from 'kysely'

import type { KyselyTypeORMDialectConfig } from './config.mjs'

export const PRIVATE_GET_CONFIG_METHOD: unique symbol = Symbol()

export class KyselyTypeORMAdapter implements DialectAdapter {
	readonly #adapter: DialectAdapter
	readonly #config: KyselyTypeORMDialectConfig

	constructor(config: KyselyTypeORMDialectConfig) {
		this.#adapter = config.kyselySubDialect.createAdapter()
		this.#config = config
	}

	get supportsCreateIfNotExists(): boolean | undefined {
		return this.#adapter.supportsCreateIfNotExists
	}

	get supportsMultipleConnections(): boolean | undefined {
		return this.#adapter.supportsMultipleConnections
	}

	get supportsOutput(): boolean | undefined {
		return this.#adapter.supportsOutput
	}

	get supportsReturning(): boolean | undefined {
		return this.#adapter.supportsReturning
	}

	get supportsTransactionalDdl(): boolean | undefined {
		return this.#adapter.supportsTransactionalDdl
	}

	async acquireMigrationLock(
		// biome-ignore lint/suspicious/noExplicitAny: this is fine.
		db: Kysely<any>,
		options: MigrationLockOptions,
	): Promise<void> {
		await this.#adapter.acquireMigrationLock(db, options)
	}

	async releaseMigrationLock(
		// biome-ignore lint/suspicious/noExplicitAny: this is fine.
		db: Kysely<any>,
		options: MigrationLockOptions,
	): Promise<void> {
		await this.#adapter.releaseMigrationLock(db, options)
	}

	[PRIVATE_GET_CONFIG_METHOD](): KyselyTypeORMDialectConfig {
		return this.#config
	}
}
