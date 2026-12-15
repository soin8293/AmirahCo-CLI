import { conflictsWithAmirahCoCoreSkill } from './bundled/amirahcoCore.js'
import { conflictsWithAmirahCoQualitySkill } from './bundled/amirahcoQuality.js'

export function conflictsWithAmirahCoProductSkill(name: string): boolean {
  return conflictsWithAmirahCoCoreSkill(name) || conflictsWithAmirahCoQualitySkill(name)
}

// /simplify is a native command, separate from the nine public product skills.
export function conflictsWithNativeCommand(name: string): boolean {
  return name === 'simplify' || conflictsWithAmirahCoProductSkill(name)
}
