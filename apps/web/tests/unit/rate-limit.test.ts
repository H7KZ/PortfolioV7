import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { addressKey, createLimit } from '../../server/utils/rate-limit'

describe('addressKey', () => {
	it.each([
		['203.0.113.7', '203.0.113.7'],
		['::ffff:203.0.113.7', '203.0.113.7'],
		['2001:db8:1:2:aaaa::1', '2001:db8:1:2'],
		['2001:DB8:1:2:bbbb:cccc:dddd:eeee', '2001:db8:1:2'],
		['2001:db8::1', '2001:db8:0:0'],
		['::1', '0:0:0:0']
	])('puts %s under %s', (address, key) => expect(addressKey(address)).toBe(key))
	it.each(['', 'unknown', '1.2.3', 'x'.repeat(10_000)])('has no key for %j', address => expect(addressKey(address)).toBeUndefined())
})

describe('createLimit', () => {
	beforeEach(() => void vi.useFakeTimers())
	afterEach(() => void vi.useRealTimers())

	it('is free again ten minutes after the first place was taken, however often it refused in between', () => {
		const limit = createLimit(2)
		expect(limit.take('a')).toBeTypeOf('function')
		expect(limit.take('a')).toBeTypeOf('function')
		vi.advanceTimersByTime(9 * 60_000)
		for (let i = 0; i < 5; i++) expect(limit.take('a')).toBeNull()
		expect(limit.take('b')).toBeTypeOf('function')
		vi.advanceTimersByTime(60_000)
		expect(limit.take('a')).toBeTypeOf('function')
	})
	it('gives a returned place to the next one', () => {
		const limit = createLimit(1)
		limit.take('a')?.()
		expect(limit.take('a')).toBeTypeOf('function')
		expect(limit.take('a')).toBeNull()
	})
	it('forgets the address seen longest ago above ten thousand', () => {
		const limit = createLimit(1)
		for (let i = 0; i < 10_001; i++) limit.take(String(i))
		expect(limit.size()).toBe(10_000)
		expect(limit.take('1')).toBeNull()
		expect(limit.take('0')).toBeTypeOf('function')
	})
})
