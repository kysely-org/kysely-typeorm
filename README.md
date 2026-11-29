![The Kysely duck mascot in a yellow hoodie stands beside an exhausted knight in orange and purple armor, representing TypeORM. The duck holds a glowing 'K' icon, while the knight holds a tattered scroll of complex code and bears a 'v1.0.0' emblem on their armor.](./assets/banner.jpeg)

[![NPM Version](https://img.shields.io/npm/v/kysely-typeorm?style=flat&label=latest)](https://github.com/kysely-org/kysely-typeorm/releases/latest)
[![Socket Badge](https://badge.socket.dev/npm/package/kysely-typeorm/0.3.0)](https://socket.dev/npm/package/kysely/overview/0.3.0)
[![Tests](https://github.com/kysely-org/kysely-typeorm/actions/workflows/test.yml/badge.svg)](https://github.com/kysely-org/kysely-typeorm)
[![License](https://img.shields.io/github/license/kysely-org/kysely-typeorm?style=flat)](https://github.com/kysely-org/kysely-typeorm/blob/main/LICENSE)
[![Issues](https://img.shields.io/github/issues-closed/kysely-org/kysely-typeorm?logo=github)](https://github.com/kysely-org/kysely-typeorm/issues?q=is%3Aissue+is%3Aopen+sort%3Aupdated-desc)
[![Pull Requests](https://img.shields.io/github/issues-pr-closed/kysely-org/kysely-typeorm?label=PRs&logo=github&style=flat)](https://github.com/kysely-org/kysely-typeorm/pulls?q=is%3Apr+is%3Aopen+sort%3Aupdated-desc)
![GitHub contributors](https://img.shields.io/github/contributors/kysely-org/kysely-typeorm)
[![Downloads](https://img.shields.io/npm/dw/kysely-typeorm?logo=npm)](https://www.npmjs.com/package/kysely-typeorm)
[![JSR Downloads](https://jsr.io/badges/@kysely/kysely/weekly-downloads)](https://jsr.io/@kysely/kysely)
[![JSR Score](https://jsr.io/badges/@kysely/kysely/score)](https://jsr.io/@kysely/kysely)

TypeORM is an ORM that can run in NodeJS, Browser, Cordova, PhoneGap, Ionic, React Native, NativeScript, Expo, and Electron platforms and can be used with TypeScript and JavaScript (ES2021). Its goal is to always support the latest JavaScript features and provide additional features that help you to develop any kind of application that uses databases - from small applications with a few tables to large-scale enterprise applications with multiple databases.

As of Mar 17, 2024, TypeORM [has 2,104,650 weekly downloads on npm](https://npmtrends.com/prisma-vs-sequelize-vs-typeorm) (2nd most popular ORM). It is a very popular ORM for Node.js and TypeScript.

Just like most ORMs for Node.js, TypeORM has poor TypeScript support when it comes to writing queries outside the ORM's CRUD methods - something that happens more often than you might imagine - usually due to performance optimizations OR as a general escape hatch. This is where Kysely comes in.

Kysely (pronounced “Key-Seh-Lee”) is a type-safe and autocompletion-friendly TypeScript SQL query builder. Inspired by Knex. Mainly developed for Node.js but also runs on Deno and in the browser.

A match made in heaven, on paper. Let's see how it works in practice, with `kysely-typeorm` - a toolkit (dialect, type translators, etc.) that allows using your existing TypeORM setup with Kysely.

## Installation

Main dependencies:

```sh
pnpm i kysely kysely-typeorm typeorm
```

PostgreSQL:

```sh
pnpm i pg
```

MySQL:

```sh
pnpm i mysql2
```

MS SQL Server (MSSQL):

> [!IMPORTANT]  
>  While Kysely supports `tedious` with its core MS SQL Server (MSSQL) dialect, TypeORM uses `mssql` under the hood. This library doesn't use Kysely's own drivers.

```sh
npm i mssql
```

SQLite:

```sh
npm i better-sqlite3
```

## Usage

### Entities & Types

Update your entities using this library's `NonAttribute`, `Generated` and `GeneratedAlways` types.

`src/entities/Person.ts`:

```diff
+import type {Generated, JSONColumnType, NonAttribute, SimpleArray} from 'kysely-typeorm'
import {BaseEntity, Column, Entity, OneToMany, PrimaryGeneratedColumn} from 'typeorm'
import {PetEntity} from './Pet'

@Entity({name: 'person'})
export class PersonEntity extends BaseEntity {
  @PrimaryGeneratedColumn()
- id: number
+ id: Generated<number>

  @Column({type: 'varchar', length: 255, nullable: true})
  firstName: string | null

  @Column({type: 'varchar', length: 255, nullable: true})
  middleName: string | null

  @Column({type: 'varchar', length: 255, nullable: true})
  lastName: string | null

  @Column({type: 'varchar', length: 50})
  gender: 'male' | 'female' | 'other'

  @Column({type: 'varchar', length: 50, nullable: true})
  maritalStatus: 'single' | 'married' | 'divorced' | 'widowed' | null

  @Column({type: 'simple-array', nullable: true})
- listOfDemands: string[] | null
+ listOfDemands: SimpleArray<string[] | null>

  @Column({type: 'simple-json', nullable: true})
- metadata: Record<string, unknown> | null
+ metadata: JSONColumnType<Record<string, unknown> | null>

  @Column({type: 'jsonb', nullable: true})
- lastSession: { loggedInAt: string } | null
+ lastSession: JSONColumnType<{ loggedInAt: string } | null>

  @OneToMany(() => PetEntity, (pet) => pet.owner, {cascade: ['insert']})
- pets: PetEntity[]
+ pets: NonAttribute<PetEntity[]>
}
```

`src/entities/Pet.ts`:

```diff
+import type {Generated, NonAttribute} from 'kysely-typeorm'
import {
  BaseEntity,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  RelationId,
} from 'typeorm'
import {PersonEntity} from './Person'
import {ToyEntity} from './Toy'

@Entity({name: 'pet'})
export class PetEntity extends BaseEntity {
  @PrimaryGeneratedColumn()
- id: number
+ id: Generated<number>

  @Column({type: 'varchar', length: 255, unique: true})
  name: string

  @ManyToOne(() => PersonEntity, (person) => person.pets, {onDelete: 'CASCADE'})
  @JoinColumn({name: 'owner_id', referencedColumnName: 'id'})
  @Index('pet_owner_id_index')
- owner: PersonEntity
+ owner: NonAttribute<PersonEntity>

  @RelationId((pet: PetEntity) => pet.owner)
  ownerId: number

  @Column({type: 'varchar', length: 50})
  species: 'dog' | 'cat' | 'hamster'

  @OneToMany(() => ToyEntity, (toy) => toy.pet, {cascade: ['insert']})
- toys: ToyEntity[]
+ toys: NonAttribute<ToyEntity[]>
}
```

`src/entities/Toy.ts`:

```diff
+import type {Generated, NonAttribute} from 'kysely-typeorm'
import {BaseEntity, Column, Entity, JoinColumn, ManyToOne, PrimaryGeneratedColumn, RelationId} from 'typeorm'
import {PetEntity} from './Pet'

@Entity({name: 'toy'})
export class ToyEntity extends BaseEntity {
  @PrimaryGeneratedColumn({type: 'integer'})
- id: number
+ id: Generated<number>

  @Column({type: 'varchar', length: 255, unique: true})
  name: string

  @Column({type: 'double precision'})
  price: number

  @ManyToOne(() => PetEntity, (pet) => pet.toys, {onDelete: 'CASCADE'})
  @JoinColumn({name: 'pet_id', referencedColumnName: 'id'})
- pet: PetEntity
+ pet: NonAttribute<PetEntity>

  @RelationId((toy: ToyEntity) => toy.pet)
  petId: number
}
```

Translate your entities to Kysely table schema types via the `KyselifyEntity` helper type.

`src/types/database.ts`:

```ts
import type { KyselifyEntity } from 'kysely-typeorm'
import type { PersonEntity } from '../entities/Person'
import type { PetEntity } from '../entities/Pet'
import type { ToyEntity } from '../entities/Toy'

export type PersonTable = KyselifyEntity<PersonEntity>
//               ^? { id: Generated<number>, firstName: string | null, ... }
export type PetTable = KyselifyEntity<PetEntity>
export type ToyTable = KyselifyEntity<ToyEntity>

export interface Database {
	person: PersonTable
	pet: PetTable
	toy: ToyTable
}
```

### Kysely Instance

Create a Kysely instance. Pass to it your existing TypeORM DataSource instance.

`src/kysely.ts`:

```ts
import {
	CamelCasePlugin, // optional
	Kysely,
	PostgresAdapter,
	PostgresIntrospector,
	PostgresQueryCompiler,
} from 'kysely'
import { KyselyTypeORMDialect } from 'kysely-typeorm'
import type { Database } from './types/database'
import { dataSource } from './typeorm'

export const kysely = new Kysely<Database>({
	dialect: new KyselyTypeORMDialect({
		// kysely-typeorm also supports MySQL, MS SQL Server (MSSQL), and SQLite.
		kyselySubDialect: {
			createAdapter: () => new PostgresAdapter(),
			createIntrospector: (db) => new PostgresIntrospector(db),
			createQueryCompiler: () => new PostgresQueryCompiler(),
		},
		typeORMDataSource: dataSource,
	}),
	// `CamelCasePlugin` is used to align with `typeorm-naming-strategies`'s `SnakeNamingStrategy`.
	plugins: [new CamelCasePlugin()], // optional
})
```

### Transactions

Kysely and TypeORM can share a transaction, so you can migrate one piece of code at a time without giving up atomicity.

Use `fromTypeORMQueryRunner` to run Kysely queries in a transaction started by TypeORM. The transaction is still owned by TypeORM, so commit, roll back and release the query runner as usual:

```ts
import { fromTypeORMQueryRunner } from 'kysely-typeorm/transactions'
import { kysely } from './kysely'
import { dataSource } from './typeorm'

const queryRunner = dataSource.createQueryRunner()

await queryRunner.connect()
await queryRunner.startTransaction()

try {
	await queryRunner.manager.save(person)

	const trx = fromTypeORMQueryRunner(kysely, queryRunner)

	await trx.insertInto('pet').values(pet).execute()

	await queryRunner.commitTransaction()
} catch (error) {
	await queryRunner.rollbackTransaction()

	throw error
} finally {
	await queryRunner.release()
}
```

Use `fromKyselyTransaction` to run TypeORM queries in a transaction started by Kysely. The transaction is still owned by Kysely, so don't commit, roll back or release the query runner, and don't use it after the transaction ends:

```ts
import { fromKyselyTransaction } from 'kysely-typeorm/transactions'
import { kysely } from './kysely'

await kysely.transaction().execute(async (trx) => {
	await trx.insertInto('person').values(person).execute()

	const queryRunner = await fromKyselyTransaction(trx)

	await queryRunner.manager.save(pet)
})
```

Once TypeORM commits or rolls back a shared transaction, every Kysely query, commit or rollback in it throws instead of reaching the query runner.

To know whether TypeORM committed or rolled back, pass TypeORM's `EventSubscriber` decorator to the dialect. Kysely then registers a subscriber in the data source's `subscribers` option, so it survives a re-initialization, and throws Kysely's `AbortedTransactionError` when TypeORM rolled back:

```ts
import { EventSubscriber } from 'typeorm'

new KyselyTypeORMDialect({
	kyselySubDialect,
	typeORMDataSource: dataSource,
	typeORMEventSubscriber: EventSubscriber,
})
```
