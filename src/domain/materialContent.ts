import type { ApiMaterial } from '../lib/api'

export const EMPTY_DOCUMENT = '<p></p>'

export function normalizeMaterialHtml(value: string): string {
  const html = value.trim()
  if (!html) return EMPTY_DOCUMENT

  const isUntouchedSceneScaffold = /^\s*<h2(?:\s[^>]*)?>\s*第一场\s*日\s*外\s*地点\s*<\/h2>\s*<p>(?:\s|<br\s*\/?\s*>|&nbsp;)*<\/p>\s*$/i.test(html)
  return isUntouchedSceneScaffold ? EMPTY_DOCUMENT : html
}

export function initialMaterialContent(material: ApiMaterial): string {
  const html = typeof material.content_json?.html === 'string' ? material.content_json.html : ''
  return normalizeMaterialHtml(html)
}
