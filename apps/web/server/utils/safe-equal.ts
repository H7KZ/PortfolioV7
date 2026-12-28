import { timingSafeEqual } from 'node:crypto'

/** Compares a secret in the same time however much of it is right. An empty one is never right, because a missing setting must not open anything. */
export function safeEqual(given: string | undefined, secret: string): boolean {
	const [left, right] = [Buffer.from(given ?? ''), Buffer.from(secret)]
	return right.length > 0 && left.length === right.length && timingSafeEqual(left, right)
}
