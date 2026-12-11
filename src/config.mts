import type { Dialect } from 'kysely'
import type { DataSource, EventSubscriber } from 'typeorm'

export interface KyselyTypeORMDialectConfig {
	kyselySubDialect: KyselySubDialect
	typeORMDataSource: DataSource
	/**
	 * TypeORM's `EventSubscriber` decorator.
	 *
	 * When given, Kysely tells apart a shared transaction that TypeORM committed
	 * from one it rolled back. See the README's Transactions section.
	 */
	TypeORMEventSubscriber?: typeof EventSubscriber
}

export type KyselySubDialect = Omit<Dialect, 'createDriver'>
