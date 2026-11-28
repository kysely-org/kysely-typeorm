import {
	DeleteResult,
	type InsertResult,
	type Kysely,
	sql,
	UpdateResult,
} from 'kysely'
import { jsonArrayFrom as jsonArrayFromMssql } from 'kysely/helpers/mssql'
import { jsonArrayFrom as jsonArrayFromMySQL } from 'kysely/helpers/mysql'
import { jsonArrayFrom as jsonArrayFromPostgres } from 'kysely/helpers/postgres'
import { jsonArrayFrom as jsonArrayFromSQLite } from 'kysely/helpers/sqlite'
import { omit } from 'lodash'
import { DataSource } from 'typeorm'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'

import {
	queryRunnerFromTransaction,
	transactionFromQueryRunner,
} from '../../src/index.mjs'

import { PersonEntity } from './entity/Person.mjs'
import {
	CONFIGS,
	type Database,
	DEFAULT_DATA_SET,
	initTest,
	type PerDialect,
	seedDatabase,
	type TestContext,
	type TestedDialect,
} from './test-setup.mjs'

const SETTLED_ERROR_MESSAGE =
	'The transaction was already committed or rolled back outside of Kysely!'

for (const dialect of [
	'mssql',
	'mysql',
	'postgres',
	'sqljs',
] satisfies TestedDialect[]) {
	describe(`KyselyTypeORMDialect: ${dialect}`, () => {
		let ctx: TestContext

		const jsonArrayFrom = {
			'better-sqlite3': jsonArrayFromSQLite,
			mssql: jsonArrayFromMssql,
			mysql: jsonArrayFromMySQL,
			postgres: jsonArrayFromPostgres,
			sqljs: jsonArrayFromSQLite,
		}[dialect] as typeof jsonArrayFromMySQL

		beforeEach(async () => {
			ctx = await initTest(dialect)
			await seedDatabase(ctx)
		})

		afterEach(async () => {
			await ctx.typeORMDataSource.dropDatabase()
		})

		afterAll(async () => {
			await ctx.kysely.destroy()
		})

		it('should be able to perform select queries', async () => {
			const ormPeople = await PersonEntity.find({
				select: {
					firstName: true,
					gender: true,
					lastName: true,
					maritalStatus: true,
					middleName: true,
					pets: {
						name: true,
						species: true,
						toys: true,
					},
					listOfDemands: true,
					obj: true,
					record: true,
				},
				relations: {
					pets: {
						toys: true,
					},
				},
				order: { id: 1 },
			})

			expect(ormPeople).to.have.lengthOf(DEFAULT_DATA_SET.length)

			const normalizedOrmPeople = ormPeople.map((ormPerson) =>
				omit(
					{
						...ormPerson,
						pets: ormPerson.pets.map((pet) =>
							omit(pet, ['id', 'owner', 'ownerId']),
						),
						// temporary, until we have a kysely plugin that can return array for these.
						listOfDemands: ormPerson.listOfDemands?.join(',') || null,
					},
					['id'],
				),
			)

			// expect(normalizedOrmPeople).to.deep.equal(DEFAULT_DATA_SET)

			const queryBuilderPeople = await ctx.kysely
				.selectFrom('person')
				.select((eb) => [
					'firstName',
					'gender',
					'lastName',
					'maritalStatus',
					'middleName',
					jsonArrayFrom(
						eb
							.selectFrom('pet')
							.whereRef('pet.ownerId', '=', 'person.id')
							.select(['pet.name', 'pet.species', sql`'[]'`.as('toys')]),
					).as('pets'),
					'record',
					'obj',
					'listOfDemands',
				])
				.execute()

			expect(queryBuilderPeople).to.deep.equal(normalizedOrmPeople)
		})

		it('should be able to perform insert queries', async () => {
			const result = await ctx.kysely
				.insertInto('person')
				.values({
					gender: 'female',
					listOfDemands: JSON.stringify(['crypto']),
					obj: JSON.stringify({ hello: 'world!' }),
					record: JSON.stringify({ key: 'value' }),
				})
				.executeTakeFirstOrThrow()

			expect(result).to.deep.equal(
				(
					{
						'better-sqlite3': {
							insertId: BigInt(DEFAULT_DATA_SET.length + 1),
							numInsertedOrUpdatedRows: BigInt(1),
						},
						mssql: { insertId: undefined, numInsertedOrUpdatedRows: BigInt(1) },
						mysql: {
							insertId: BigInt(DEFAULT_DATA_SET.length + 1),
							numInsertedOrUpdatedRows: BigInt(1),
						},
						postgres: {
							insertId: undefined,
							numInsertedOrUpdatedRows: BigInt(1),
						},
						sqljs: {
							insertId: undefined,
							numInsertedOrUpdatedRows: BigInt(1),
						},
					} satisfies PerDialect<{ [K in keyof InsertResult]: InsertResult[K] }>
				)[dialect],
			)
		})

		if (dialect === 'postgres' || dialect === 'sqljs') {
			it('should be able to perform insert queries with returning', async () => {
				const result = await ctx.kysely
					.insertInto('person')
					.values({
						gender: 'female',
						record: JSON.stringify({ key: 'value' }),
						listOfDemands: JSON.stringify(['crypto']),
						obj: JSON.stringify({ hello: 'world!' }),
					})
					.returning('id')
					.executeTakeFirst()

				expect(result).to.deep.equal({ id: DEFAULT_DATA_SET.length + 1 })
			})
		}

		it('should be able to perform update queries', async () => {
			const result = await ctx.kysely
				.updateTable('person')
				.set({ maritalStatus: 'widowed' })
				.where('id', '=', 1)
				.executeTakeFirstOrThrow()

			expect(result).to.deep.equal(
				(
					{
						'better-sqlite3': new UpdateResult(BigInt(1), undefined),
						mssql: new UpdateResult(BigInt(1), undefined),
						mysql: new UpdateResult(BigInt(1), BigInt(1)),
						postgres: new UpdateResult(BigInt(1), undefined),
						sqljs: new UpdateResult(BigInt(1), undefined),
					} satisfies PerDialect<{ [K in keyof UpdateResult]: UpdateResult[K] }>
				)[dialect],
			)
		})

		if (dialect === 'postgres' || dialect === 'sqljs') {
			it('should be able to perform update queries with returning', async () => {
				const result = await ctx.kysely
					.updateTable('person')
					.set({ maritalStatus: 'widowed' })
					.where('id', '=', 1)
					.returning(['gender'])
					.executeTakeFirstOrThrow()

				expect(result).to.deep.equal({ gender: DEFAULT_DATA_SET[0].gender })
			})
		}

		it('should be able to perform delete queries', async () => {
			const result = await ctx.kysely
				.deleteFrom('person')
				.where('id', '=', 1)
				.executeTakeFirstOrThrow()

			expect(result).to.deep.equal(new DeleteResult(1n))
		})

		if (dialect === 'postgres' || dialect === 'sqljs') {
			it('should be able to perform delete queries with returning', async () => {
				const result = await ctx.kysely
					.deleteFrom('person')
					.where('id', '=', 1)
					.returning('gender')
					.executeTakeFirstOrThrow()

				expect(result).to.deep.equal({ gender: DEFAULT_DATA_SET[0].gender })
			})
		}

		if (dialect === 'postgres' || dialect === 'mysql' || dialect === 'mssql') {
			it('should be able to stream query results', async () => {
				const people = []

				for await (const person of ctx.kysely
					.selectFrom('person')
					.selectAll()
					.stream()) {
					people.push(person)
				}

				expect(people).to.have.lengthOf(DEFAULT_DATA_SET.length)
				expect(people).to.deep.equal(
					DEFAULT_DATA_SET.map((datum, index) => ({
						id: index + 1,
						...omit(datum, ['pets']),
						listOfDemands: datum.listOfDemands?.join(',') || null,
					})),
				)
			})
		}

		it('should be able to run queries in a typeorm transaction', async () => {
			const queryRunner = ctx.typeORMDataSource.createQueryRunner()

			await queryRunner.connect()
			await queryRunner.startTransaction()

			try {
				await queryRunner.manager.save(
					PersonEntity.create({ firstName: 'TypeORM', gender: 'other' }),
				)

				const trx = transactionFromQueryRunner(ctx.kysely, queryRunner)

				expect(trx.isTransaction).to.equal(true)

				await trx
					.insertInto('person')
					.values({ firstName: 'Kysely', gender: 'other' })
					.execute()

				expect(await getFirstNames(trx)).to.include.members([
					'TypeORM',
					'Kysely',
				])

				await queryRunner.commitTransaction()
			} finally {
				await queryRunner.release()
			}

			expect(await getFirstNames(ctx.kysely)).to.include.members([
				'TypeORM',
				'Kysely',
			])
		})

		it('should roll back queries in a typeorm transaction', async () => {
			const queryRunner = ctx.typeORMDataSource.createQueryRunner()

			await queryRunner.connect()
			await queryRunner.startTransaction()

			try {
				await queryRunner.manager.save(
					PersonEntity.create({ firstName: 'TypeORM', gender: 'other' }),
				)

				await transactionFromQueryRunner(ctx.kysely, queryRunner)
					.insertInto('person')
					.values({ firstName: 'Kysely', gender: 'other' })
					.execute()

				await queryRunner.rollbackTransaction()
			} finally {
				await queryRunner.release()
			}

			expect(await getFirstNames(ctx.kysely)).to.not.include.members([
				'TypeORM',
			])
			expect(await getFirstNames(ctx.kysely)).to.have.lengthOf(
				DEFAULT_DATA_SET.length,
			)
		})

		it('should be able to run typeorm queries in a transaction', async () => {
			await ctx.kysely.transaction().execute(async (trx) => {
				await trx
					.insertInto('person')
					.values({ firstName: 'Kysely', gender: 'other' })
					.execute()

				const queryRunner = await queryRunnerFromTransaction(trx)

				expect(queryRunner.isTransactionActive).to.equal(true)

				await queryRunner.manager.save(
					PersonEntity.create({ firstName: 'TypeORM', gender: 'other' }),
				)

				expect(await getFirstNames(trx)).to.include.members([
					'TypeORM',
					'Kysely',
				])
			})

			expect(await getFirstNames(ctx.kysely)).to.include.members([
				'TypeORM',
				'Kysely',
			])
		})

		it('should roll back typeorm queries in a transaction', async () => {
			const trx = await ctx.kysely.startTransaction().execute()

			await trx
				.insertInto('person')
				.values({ firstName: 'Kysely', gender: 'other' })
				.execute()

			await (await queryRunnerFromTransaction(trx)).manager.save(
				PersonEntity.create({ firstName: 'TypeORM', gender: 'other' }),
			)

			await trx.rollback().execute()

			expect(await getFirstNames(ctx.kysely)).to.have.lengthOf(
				DEFAULT_DATA_SET.length,
			)
		})

		for (const method of [
			'commitTransaction',
			'rollbackTransaction',
		] as const) {
			it(`should abort the transaction when typeorm calls ${method} on its query runner`, async () => {
				const queryRunner = ctx.typeORMDataSource.createQueryRunner()

				await queryRunner.connect()
				await queryRunner.startTransaction()

				try {
					const trx = transactionFromQueryRunner(ctx.kysely, queryRunner)

					await queryRunner[method]()

					await expect(getFirstNames(trx)).rejects.toThrow(
						SETTLED_ERROR_MESSAGE,
					)
				} finally {
					await queryRunner.release()
				}
			})

			it(`should abort the transaction when typeorm calls ${method} on the transaction's query runner`, async () => {
				await expect(
					ctx.kysely.transaction().execute(async (trx) => {
						await trx
							.insertInto('person')
							.values({ firstName: 'Kysely', gender: 'other' })
							.execute()

						await (await queryRunnerFromTransaction(trx))[method]()

						await getFirstNames(trx)
					}),
				).rejects.toThrow(SETTLED_ERROR_MESSAGE)

				const firstNames = await getFirstNames(ctx.kysely)

				if (method === 'commitTransaction') {
					expect(firstNames).to.include('Kysely')
				} else {
					expect(firstNames).to.have.lengthOf(DEFAULT_DATA_SET.length)
				}
			})

			it(`should abort the controlled transaction when typeorm calls ${method} on its query runner`, async () => {
				const trx = await ctx.kysely.startTransaction().execute()

				await (await queryRunnerFromTransaction(trx))[method]()

				await expect(trx.commit().execute()).rejects.toThrow(
					SETTLED_ERROR_MESSAGE,
				)

				await expect(trx.rollback().execute()).rejects.toThrow(
					SETTLED_ERROR_MESSAGE,
				)
			})
		}

		it('should throw when the query runner is not in a transaction', async () => {
			const queryRunner = ctx.typeORMDataSource.createQueryRunner()

			try {
				expect(() =>
					transactionFromQueryRunner(ctx.kysely, queryRunner),
				).to.throw("The query runner isn't in a transaction!")
			} finally {
				await queryRunner.release()
			}

			expect(() =>
				transactionFromQueryRunner(ctx.kysely, queryRunner),
			).to.throw(
				dialect === 'sqljs'
					? "The query runner isn't in a transaction!"
					: 'The query runner is released!',
			)
		})

		it("should throw when the query runner doesn't belong to the data source", async () => {
			const queryRunner = new DataSource(
				CONFIGS[dialect].typeORMDataSourceOptions,
			).createQueryRunner()

			expect(() =>
				transactionFromQueryRunner(ctx.kysely, queryRunner),
			).to.throw(
				"The query runner doesn't belong to the Kysely instance's data source!",
			)
		})

		it('should roll back to a savepoint in a controlled transaction', async () => {
			const trx = await ctx.kysely.startTransaction().execute()

			await trx
				.insertInto('person')
				.values({ firstName: 'Before', gender: 'other' })
				.execute()

			const trxAfterSavepoint = await trx.savepoint('sp1').execute()

			await trxAfterSavepoint
				.insertInto('person')
				.values({ firstName: 'After', gender: 'other' })
				.execute()

			await trxAfterSavepoint.rollbackToSavepoint('sp1').execute()
			await trx.commit().execute()

			const firstNames = await getFirstNames(ctx.kysely)

			expect(firstNames).to.include('Before')
			expect(firstNames).to.not.include('After')
		})

		it('should release a savepoint in a controlled transaction', async () => {
			const trx = await ctx.kysely.startTransaction().execute()

			const trxAfterSavepoint = await trx.savepoint('sp1').execute()

			await trxAfterSavepoint
				.insertInto('person')
				.values({ firstName: 'After', gender: 'other' })
				.execute()

			await trxAfterSavepoint.releaseSavepoint('sp1').execute()
			await trx.commit().execute()

			expect(await getFirstNames(ctx.kysely)).to.include('After')
		})
	})
}

async function getFirstNames(db: Kysely<Database>): Promise<(string | null)[]> {
	const people = await db.selectFrom('person').select('firstName').execute()

	return people.map((person) => person.firstName)
}
