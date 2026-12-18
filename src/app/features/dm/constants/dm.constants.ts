export const DM_LIMITS = {
  textMaxLength: 1000,
  correctionMaxLength: 300,
  editWindowMs: 15 * 60_000,
  maxVoiceDurationMs: 120_000,
  minVoiceDurationMs: 500,
  maxVoiceBytes: 5 * 1024 * 1024,
  maxWaveformPeaks: 48,
  typingThrottleMs: 3000,
  typingClearMs: 4000,
  jumpHighlightMs: 1500,
  visibilityCatchupThresholdMs: 10_000,
  signedUrlCacheMaxEntries: 40,
  signedUrlSafetyMarginMs: 15_000,
  changesPageSize: 100,
  maxCatchupPages: 5,
  requestTimeoutMs: 12_000,
} as const;

export const DM_REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🔥', '🙏', '👏', '😊'] as const;
export type DmEmoji = (typeof DM_REACTIONS)[number];
export const ALLOWED_KLIPY_HOSTS = ['media.klipy.com', 'cdn.klipy.com', 'static.klipy.com'] as const;
export const VOICE_RECORDING_TYPES = ['audio/ogg;codecs=opus', 'audio/mp4', 'audio/aac'] as const;
