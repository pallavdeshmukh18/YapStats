export const CONVERSATION_TYPES = ['personal', 'group', 'unknown'] as const

export const RECORD_CATEGORIES = [
  'participant-message', 'system-event', 'unknown',
] as const

export const PARTICIPANT_MESSAGE_TYPES = [
  'text', 'media', 'deleted', 'empty', 'other',
] as const

// Vocabulary is broader than current format support. See FORMAT_CAPABILITIES.
export const MEDIA_TYPES = [
  'image', 'video', 'audio', 'voice-note', 'video-note', 'sticker', 'gif',
  'document', 'contact', 'location', 'unspecified', 'unknown',
] as const

export const SYSTEM_EVENT_TYPES = [
  'call', 'participant-joined', 'participant-left', 'participant-removed',
  'group-metadata-changed', 'security-notification', 'admin-related', 'unknown',
] as const
