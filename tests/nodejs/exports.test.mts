import { expect, it } from 'vitest'

it('should only export the public API', async () => {
	expect(Object.keys(await import('../../src/index.mjs')).sort()).to.deep.equal(
		['KyselyTypeORMDialect', 'KyselyTypeORMDriver'],
	)
})

it('should only export the transaction helpers from transactions', async () => {
	expect(
		Object.keys(await import('../../src/transactions.mjs')).sort(),
	).to.deep.equal(['fromKyselyTransaction', 'fromTypeORMQueryRunner'])
})
