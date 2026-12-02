import type { DialectAdapter } from 'kysely'

import type { KyselyTypeORMDialectConfig } from './config.mjs'

const PRIVATE_GET_CONFIG_METHOD: unique symbol = Symbol()

type KyselyTypeORMAdapter = DialectAdapter & {
	[PRIVATE_GET_CONFIG_METHOD](): KyselyTypeORMDialectConfig
}

export function createKyselyTypeORMAdapter(
	config: KyselyTypeORMDialectConfig,
): DialectAdapter {
	return new Proxy(config.kyselySubDialect.createAdapter(), {
		get(target, property) {
			if (property === PRIVATE_GET_CONFIG_METHOD) {
				return () => config
			}

			const value = target[property as keyof DialectAdapter]

			return typeof value === 'function' ? value.bind(target) : value
		},
	})
}

export function getDialectConfig(
	adapter: DialectAdapter,
): KyselyTypeORMDialectConfig | undefined {
	return (adapter as Partial<KyselyTypeORMAdapter>)[
		PRIVATE_GET_CONFIG_METHOD
	]?.()
}
