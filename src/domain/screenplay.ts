import type { ApiScene } from '../lib/api'

export type ScreenplaySection = {
  episodeId:string|null
  episodeNumber:number|null
  episodeTitle:string
  scenes:ApiScene[]
}

export function orderScenes(scenes:ApiScene[]):ApiScene[] {
  return [...scenes].sort((a,b)=>
    (a.episode_sort_order??-1)-(b.episode_sort_order??-1) ||
    (a.episode_number??0)-(b.episode_number??0) ||
    a.sort_order-b.sort_order ||
    a.id.localeCompare(b.id)
  )
}

export function groupScenes(scenes:ApiScene[]):ScreenplaySection[] {
  const groups=new Map<string,ScreenplaySection>()
  for(const scene of orderScenes(scenes)){
    const key=scene.episode_id??'__project__'
    let group=groups.get(key)
    if(!group){
      group={episodeId:scene.episode_id,episodeNumber:scene.episode_number??null,episodeTitle:scene.episode_title??'',scenes:[]}
      groups.set(key,group)
    }
    group.scenes.push(scene)
  }
  return [...groups.values()]
}

function escapeHtml(value:string):string {
  return value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]??char))
}

function sceneBody(scene:ApiScene):string {
  const html=scene.content_json?.html
  if(typeof html==='string'&&html.trim())return html
  return scene.plain_text.split(/\r?\n/).map(line=>'<p>'+escapeHtml(line)+'</p>').join('')
}

export function composeScreenplayHtml(scenes:ApiScene[]):string {
  return groupScenes(scenes).map(group=>{
    const episodeHeading=group.episodeId
      ? '<h1>'+escapeHtml('第'+(group.episodeNumber??'')+'集 '+group.episodeTitle)+'</h1>'
      : ''
    const body=group.scenes.map((scene,index)=>{
      const number=scene.scene_number||String(index+1)
      const heading=scene.heading.trim()||scene.location.trim()||'未命名场景'
      return '<h2 data-screenplay="sceneHeading">'+escapeHtml(number+' '+heading)+'</h2>'+sceneBody(scene)
    }).join('')
    return episodeHeading+body
  }).join('')
}

export function screenplayPlainText(scenes:ApiScene[]):string {
  return groupScenes(scenes).map(group=>{
    const heading=group.episodeId?'第'+(group.episodeNumber??'')+'集 '+group.episodeTitle+'\n':''
    return heading+group.scenes.map((scene,index)=>
      (scene.scene_number||String(index+1))+' '+(scene.heading||scene.location||'未命名场景')+'\n'+scene.plain_text
    ).join('\n\n')
  }).join('\n\n')
}

export function nextSceneNumber(scenes:Array<{scene_number?:string|null}>,episodeNumber?:number|null):string {
  const existing=new Set(scenes.map(scene=>(scene.scene_number??'').trim()).filter(Boolean))
  const values=[...existing]
  if(episodeNumber!=null){
    const prefixPattern=new RegExp('^'+episodeNumber+'-(\\d+)$')
    const prefixed=values.map(value=>value.match(prefixPattern)).filter(Boolean) as RegExpMatchArray[]
    if(prefixed.length){
      const width=Math.max(2,...prefixed.map(match=>match[1].length))
      const next=Math.max(...prefixed.map(match=>Number(match[1])))+1
      return episodeNumber+'-'+String(next).padStart(width,'0')
    }
    if(values.length===0)return episodeNumber+'-01'
  }
  const numeric=values.filter(value=>/^\\d+$/.test(value))
  if(numeric.length){
    const width=Math.max(...numeric.map(value=>value.length))
    const next=Math.max(...numeric.map(Number))+1
    return String(next).padStart(width,'0')
  }
  let candidate=String(scenes.length+1).padStart(2,'0')
  while(existing.has(candidate))candidate=String(Number(candidate)+1).padStart(2,'0')
  return candidate
}
