import { expect, it } from 'vitest'
import { smartypants } from '../../src/rich-text/smartypants'

it.each([
	['"a" \'b\'', '“a” ‘b’'],
	["don't", 'don’t'],
	['1--2', '1\u20132'],
	['wait...', 'wait…'],
	['', '']
])('turns %j into %j', (input, output) => expect(smartypants(input)).toBe(output))

it('closes a quote that opened in the text node before', () => expect(smartypants('" x', 'a')).toBe('” x'))
