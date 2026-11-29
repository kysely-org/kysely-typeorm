import type {
	EntitySubscriberInterface,
	QueryRunner,
	TransactionCommitEvent,
	TransactionRollbackEvent,
} from 'typeorm'

import type { KyselyTypeORMDialectConfig } from './config.mjs'

export type TransactionOutcome = 'committed' | 'rolled back'

const TRANSACTION_OUTCOMES = new WeakMap<QueryRunner, TransactionOutcome>()

class KyselyTypeORMTransactionSubscriber implements EntitySubscriberInterface {
	afterTransactionCommit(event: TransactionCommitEvent): void {
		recordTransactionOutcome(event.queryRunner, 'committed')
	}

	afterTransactionRollback(event: TransactionRollbackEvent): void {
		recordTransactionOutcome(event.queryRunner, 'rolled back')
	}
}

let isSubscriberDecorated = false

export function subscribeToTransactionEvents(
	config: KyselyTypeORMDialectConfig,
): void {
	const { typeORMDataSource: dataSource, TypeORMEventSubscriber } = config

	if (!TypeORMEventSubscriber) {
		return
	}

	if (!isSubscriberDecorated) {
		TypeORMEventSubscriber()(KyselyTypeORMTransactionSubscriber)
		isSubscriberDecorated = true
	}

	const subscribers = dataSource.options.subscribers ?? []

	const subscriberList = Array.isArray(subscribers)
		? subscribers
		: Object.values(subscribers)

	if (!subscriberList.includes(KyselyTypeORMTransactionSubscriber)) {
		dataSource.setOptions({
			subscribers: [...subscriberList, KyselyTypeORMTransactionSubscriber],
		})
	}

	if (
		dataSource.isInitialized &&
		!dataSource.subscribers.some(
			(subscriber) => subscriber instanceof KyselyTypeORMTransactionSubscriber,
		)
	) {
		dataSource.subscribers.push(new KyselyTypeORMTransactionSubscriber())
	}
}

export function getTransactionOutcome(
	queryRunner: QueryRunner,
): TransactionOutcome | undefined {
	return TRANSACTION_OUTCOMES.get(queryRunner)
}

export function forgetTransactionOutcome(queryRunner: QueryRunner): void {
	TRANSACTION_OUTCOMES.delete(queryRunner)
}

function recordTransactionOutcome(
	queryRunner: QueryRunner,
	outcome: TransactionOutcome,
): void {
	if (!queryRunner.isTransactionActive) {
		TRANSACTION_OUTCOMES.set(queryRunner, outcome)
	}
}
