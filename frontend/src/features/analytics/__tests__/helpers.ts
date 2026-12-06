import { parseWhatsAppChat } from '../../chat/parser'
import { DEFAULT_PARSER_OPTIONS } from '../../chat/constants'
import type { Conversation, Message, ParserOptions } from '../../chat/types'
import { analyzeConversation } from '../engine'
import type { AnalyticsInputOptions } from '../types'
export const parserOptions: ParserOptions = { ...DEFAULT_PARSER_OPTIONS, dateConvention: 'DMY', twoDigitYear: { mode: 'confirmed-century', century: 2000 }, conversationType: { mode: 'confirmed', value: 'group' } }
export function chat(lines: readonly string[]): Conversation {
  const result = parseWhatsAppChat(lines.join('\n'), parserOptions)
  if (result.status !== 'success' && result.status !== 'success-with-warnings') throw new Error('Synthetic parse failed')
  return result.conversation
}
export function record(day: number, time: string, sender: string, body: string): string { return `[${day}/02/26, ${time}\u202fAM] ${sender}: ${body}` }
export function report(c: Conversation, options?: AnalyticsInputOptions) { const result = analyzeConversation(c, options); if (result.status !== 'success') throw new Error(JSON.stringify(result.diagnostics)); return result.report }
export const clone = (c: Conversation, messages: readonly Message[]): Conversation => ({ ...c, messages, participants: c.participants })
