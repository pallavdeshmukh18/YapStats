import { DEFAULT_PARSER_OPTIONS } from '../../constants'
import type { Conversation, ParserOptions, ParseResult } from '../../types'

export const OPTIONS: ParserOptions = {
  ...DEFAULT_PARSER_OPTIONS, dateConvention: 'DMY',
  twoDigitYear: { mode: 'confirmed-century', century: 2000 },
  conversationType: { mode: 'confirmed', value: 'unknown' },
}
export const header = (body: string, time = '9:00:00', date = '17/02/26', period = 'AM') => `[${date}, ${time}\u202f${period}] ${body}`
export function conversation(result: ParseResult): Conversation {
  const value = result.status === 'success' || result.status === 'success-with-warnings' ? result.conversation : result.partialConversation
  if (!value) throw new Error('Expected normalized synthetic data')
  return value
}
export function codes(result: ParseResult) { return Object.values(result.diagnostics).flat().map(diagnostic => diagnostic.code) }
export function lexical(result: ParseResult): string {
  const content = conversation(result).messages[0].content
  const excluded = new Set(content.exclusions.flatMap(exclusion => Array.from({ length: exclusion.span.end - exclusion.span.start }, (_, i) => i + exclusion.span.start)))
  return content.text.split('').filter((_, i) => !excluded.has(i)).join('')
}
