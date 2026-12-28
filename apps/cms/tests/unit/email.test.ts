import { email } from 'payload/shared'
import { expect, it } from 'vitest'
import { buildContactSchema, initialContactValues, type ContactFormConfig } from '@portfolio/content/contact-form'

const validation = { required: 'r', invalidEmail: 'e', invalidDate: 'd', invalidOption: 'o', tooLong: 'l', tooShort: 's' }
const schema = buildContactSchema({ validation } as unknown as ContactFormConfig)
const values = { ...initialContactValues(), fullName: 'Jana', message: 'I need a website for my shop.' }

const formTakes = (address: string) => schema.safeParse({ ...values, email: address }).success
const cmsTakes = (address: string) =>
	email(address, { required: true, siblingData: {}, req: { payload: { config: {} }, t: (key: string) => key } } as never) === true

it('takes exactly the addresses that the email field of the CMS takes', () => {
	const pieces = ['a', 'Z', '0', '.', '-', '_', '+', "'", '"', '@', ' ', 'ž', ',', 'cz', 'x.cz', '..']
	const names = ['', ...pieces, ...pieces.flatMap(first => pieces.map(second => first + second))]
	const hosts = [
		...names,
		'example.com',
		'a.b.museum',
		'-a.cz',
		'a-.cz',
		'a--b.cz',
		'a.c',
		'a.c1',
		'a_b.cz',
		'a.cz.',
		'127.0.0.1',
		'[::1]',
		'xn--a.cz',
		'žába.cz'
	]
	const addresses = [...names.flatMap(name => hosts.map(host => `${name}@${host}`)), 'jana', 'jana@example.com\n', 'a@b@example.com']
		// The form takes the spaces around an address away before it looks.
		.filter(address => address === address.trim())

	expect(addresses.filter(address => formTakes(address) !== cmsTakes(address))).toEqual([])
	const taken = addresses.filter(cmsTakes).length
	expect(taken).toBeGreaterThan(100)
	expect(addresses.length - taken).toBeGreaterThan(100)
})
