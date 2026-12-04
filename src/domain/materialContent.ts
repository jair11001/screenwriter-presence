import type { ApiMaterial } from '../lib/api'
import { getMaterialDefinition } from './materials'

export const EMPTY_DOCUMENT = '<p></p>'

function escapeHtml(value:string):string {
  return value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]??char))
}
function textParagraph(value:string,kind='') {
  const safe=escapeHtml(value).replace(/\r?\n/g,'<br>')
  return '<p'+(kind?' data-screenplay="'+kind+'"':'')+'>'+safe+'</p>'
}
function scaffold(type:string):string {
  const definition=getMaterialDefinition(type)
  if(definition.writingMode==='screenplay')return EMPTY_DOCUMENT
  return definition.sections.map((section,index)=>
    '<h3>'+String(index+1).padStart(2,'0')+'　'+escapeHtml(section)+'</h3>'+EMPTY_DOCUMENT
  ).join('')
}
export function normalizeMaterialHtml(value: string): string {
  const html = value.trim()
  if (!html) return EMPTY_DOCUMENT
  const isUntouchedSceneScaffold = /^\s*<h2(?:\s[^>]*)?>\s*第一场\s*日\s*外\s*地点\s*<\/h2>\s*<p>(?:\s|<br\s*\/?\s*>|&nbsp;)*<\/p>\s*$/i.test(html)
  return isUntouchedSceneScaffold ? EMPTY_DOCUMENT : html
}

export function initialMaterialContent(material: ApiMaterial): string {
  const content=material.content_json as Record<string,unknown>|null
  const html=typeof content?.html==='string'?normalizeMaterialHtml(content.html):''
  if(html&&html!==EMPTY_DOCUMENT)return html

  // Migrate the legacy v2 editor model into safe, semantic HTML without discarding saved text.
  if(content?.v===2&&Array.isArray(content.f)){
    const definition=getMaterialDefinition(material.material_type)
    const fields=content.f as unknown[]
    const body=definition.sections.map((section,index)=>
      '<h3>'+String(index+1).padStart(2,'0')+'　'+escapeHtml(section)+'</h3>'+
      textParagraph(typeof fields[index]==='string'?fields[index]:'')
    ).join('')
    const lists=Array.isArray(content.l)?(content.l as unknown[]).flatMap((group,index)=>
      Array.isArray(group)?group.map((item,itemIndex)=>{
        const values=Array.isArray(item)?item.map(value=>typeof value==='string'?value:'').filter(Boolean):[]
        return '<h4>补充记录 '+(index+1)+'-'+(itemIndex+1)+'</h4>'+values.map(value=>textParagraph(value)).join('')
      }):[]
    ).join(''):''
    if(body.replace(/<[^>]+>/g,'').trim()||lists)return body+lists
  }
  if(content?.v===2&&Array.isArray(content.b)){
    const kinds:Record<string,string>={s:'sceneHeading',c:'characterCue',d:'dialogue',b:'parenthetical',t:'transition'}
    const body=(content.b as unknown[]).map(item=>{
      const row=Array.isArray(item)?item:[]
      const type=typeof row[0]==='string'?row[0]:''
      const value=typeof row[1]==='string'?row[1]:''
      if(type==='pb')return '<p data-screenplay="pageBreak"></p>'
      return textParagraph(value,kinds[type]??'action')
    }).join('')
    if(body)return body
  }
  if(material.plain_text?.trim()){
    return material.plain_text.split(/\n{2,}/).map(paragraph=>textParagraph(paragraph)).join('')
  }
  return scaffold(material.material_type)
}
