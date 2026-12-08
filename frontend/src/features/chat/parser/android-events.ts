import type { SystemEventType } from '../types'

// Only senderless Android envelopes use these complete English export templates.
// Actors/targets are retained in the body; events never create participant identities.
const TEMPLATES: readonly [RegExp, Exclude<SystemEventType, 'call'>][] = [
  [/^Messages and calls are end-to-end encrypted\. Only (?:people in this chat|members of this group) can read, listen to, or share them\. (?:\*Learn more\*|Learn more|Tap to learn more)$/, 'security-notification'],
  [/^.+ changed their phone number to a new number\. Message or add the new number$/, 'security-notification'],
  [/^.+ created group [“"].+[”"]$/, 'group-metadata-changed'],
  [/^(?:You|.+) joined using (?:this group's invite link|a group link)$/, 'participant-joined'],
  [/^.+ (?:added .+|was added)$/, 'participant-joined'],
  [/^.+ left$/, 'participant-left'],
  [/^.+ removed .+$/, 'participant-removed'],
  [/^.+ changed (?:this group's icon|the group description|the group name from .+ to .+)$/, 'group-metadata-changed'],
  [/^.+ changed (?:this group's settings to allow (?:only admins|all participants|all members) to (?:(?:send messages|add others) to this group|invite people to this group using a group link)|the settings so only admins can edit the group settings)$/, 'admin-related'],
  [/^.+ pinned a message$/, 'admin-related'],
  [/^.+ turned off admin approval to join this group$/, 'admin-related'],
  [/^Only admins can message this group$/, 'admin-related'],
]

export function androidEvent(body: string): Exclude<SystemEventType, 'call'> | null {
  if (body.includes(': ')) return null
  const clean = body.replace(/[\u200e\u200f\u2068\u2069]/gu, '').trim().replace(/\.$/u, '')
  return TEMPLATES.find(([pattern]) => pattern.test(clean))?.[1] ?? null
}
