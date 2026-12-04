export type MaterialTargets = { min: number; max: number }

export function materialTargetsChanged(
  saved: MaterialTargets | undefined,
  min: number,
  max: number,
): boolean {
  return !saved || saved.min !== min || saved.max !== max
}

export function isMaterialConflictError(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error ?? '')
  return message.includes('冲突') || /(?:^|\\D)409(?:\\D|$)/.test(message)
}
