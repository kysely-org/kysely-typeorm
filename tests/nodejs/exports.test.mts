import { expect, it } from 'vitest'

it('should only export the public API', async () => {
	expect(Object.keys(await import('../../src/index.mjs')).sort()).to.deep.equal(
		[
			'KyselyTypeORMDialect',
			'KyselyTypeORMDriver',
			'queryRunnerFromTransaction',
			'transactionFromQueryRunner',
		],
	)
})
