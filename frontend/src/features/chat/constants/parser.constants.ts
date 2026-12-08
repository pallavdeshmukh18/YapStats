export const CONTRACT_VERSION = '1.0.0' as const
export const PARSER_VERSION = '0.2.0' as const

// Implemented structural profiles. Reserved vocabulary does not imply support.
export const SOURCE_FORMAT_IDS = {
  ANDROID_NUMERIC: 'whatsapp-android-numeric-v1',
  BRACKETED_NUMERIC_12H_SECONDS: 'whatsapp-bracketed-numeric-12h-seconds-v1',
} as const

export const FORMAT_CAPABILITIES = {
  [SOURCE_FORMAT_IDS.ANDROID_NUMERIC]: {
    status: 'implemented', encoding: 'utf-8',
    timestampGrammar: 'D/M/YY|YYYY, H:mm[:ss][ AM|PM] - body',
    supportedDateConventions: ['DMY', 'MDY'],
    timeConventions: ['12-hour', '24-hour'], timestampPrecisions: ['minute', 'second'],
    mediaTypes: ['unspecified', 'image', 'video', 'audio', 'video-note', 'sticker', 'gif', 'document'],
    systemEventTypes: ['call', 'participant-joined', 'participant-left', 'participant-removed', 'group-metadata-changed', 'security-notification', 'admin-related'],
  },
  [SOURCE_FORMAT_IDS.BRACKETED_NUMERIC_12H_SECONDS]: {
    status: 'implemented',
    encoding: 'utf-8',
    timestampGrammar: '[DD/MM/YY, h:mm:ss<U+202F>AM|PM]',
    verifiedDateConvention: 'DMY',
    supportedDateConventions: ['DMY', 'MDY'],
    timeConvention: '12-hour',
    timestampPrecision: 'second',
    mediaTypes: ['image', 'video', 'audio', 'video-note', 'sticker', 'gif', 'document'],
    systemEventTypes: ['call'],
  },
} as const

export const DATE_CONVENTIONS = ['DMY', 'MDY', 'YMD'] as const
export const TIME_CONVENTIONS = ['12-hour', '24-hour'] as const
export const TIMESTAMP_PRECISIONS = ['minute', 'second'] as const

export const DEFAULT_SESSION_INACTIVITY_THRESHOLD_MS = 6 * 60 * 60 * 1000

export const DEFAULT_CONVERSATION_DYNAMICS_OPTIONS = {
  sessionInactivityThresholdMs: DEFAULT_SESSION_INACTIVITY_THRESHOLD_MS,
} as const

export const DEFAULT_PARSER_OPTIONS = {
  dateConvention: 'auto',
  timeConvention: 'auto',
  format: 'auto',
  twoDigitYear: { mode: 'require-confirmation' },
  timezone: { mode: 'unspecified' },
  conversationType: { mode: 'unconfirmed' },
} as const
