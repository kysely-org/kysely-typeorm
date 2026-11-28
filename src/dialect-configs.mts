import type { DialectAdapter } from 'kysely'

import type { KyselyTypeORMDialectConfig } from './config.mjs'

export const DIALECT_CONFIGS = new WeakMap<
	DialectAdapter,
	KyselyTypeORMDialectConfig
>()
