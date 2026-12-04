const API_BASE = import.meta.env.VITE_API_BASE_URL ?? ''
const TOKEN_KEY = 'screenwriter-presence-token'

export type ApiProject = { id:string; title:string; project_type:string; status:string; target_words:number; updated_at:string }
export type ApiScene = {
  id:string;project_id:string;episode_id:string|null;scene_number:string;heading:string;
  interior_exterior:string|null;time_of_day:string|null;location:string;characters:string[];
  content_json:Record<string,unknown>;plain_text:string;dramatic_goal:string;conflict:string;
  sort_order:number;updated_at:string;episode_number?:number|null;episode_title?:string|null;
  episode_sort_order?:number|null
}
export type ApiMaterial = { id:string; material_type:string; title:string; content_json:Record<string,unknown>; plain_text:string; target_min_words:number|null; target_max_words:number|null; status:string; updated_at:string }

export function getToken(){ return localStorage.getItem(TOKEN_KEY) }
export function setToken(token:string|null){ if(token) localStorage.setItem(TOKEN_KEY,token); else localStorage.removeItem(TOKEN_KEY) }

async function request<T>(path:string, init:RequestInit = {}):Promise<T>{
  const headers = new Headers(init.headers)
  headers.set('Content-Type','application/json')
  const token = getToken()
  if(token) headers.set('Authorization',`Bearer ${token}`)
  const response = await fetch(`${API_BASE}/api${path}`,{...init,headers})
  const data = await response.json().catch(()=>({error:'服务器返回了无法识别的数据'}))
  if(!response.ok) {
    const code = typeof data.code === 'string' ? `（诊断码：${data.code}）` : ''
    const diagnostic = typeof data.diagnostic === 'string' ? `（错误类型：${data.diagnostic}）` : ''
    const reason = typeof data.reason === 'string' ? `（原因：${data.reason}）` : ''
    throw new Error(`${data.error ?? `请求失败（${response.status}）`}${code}${diagnostic}${reason}`)
  }
  return data as T
}
export const api = {
  register:(email:string,password:string)=>request<{user:{id:string;email:string;role:string;project_limit:number;status:string};token:string}>('/auth/register',{method:'POST',body:JSON.stringify({email,password})}),
  login:(email:string,password:string)=>request<{user:{id:string;email:string;role:string;project_limit:number;status:string};token:string}>('/auth/login',{method:'POST',body:JSON.stringify({email,password})}),
  me:()=>request<{user:{id:string;email:string;role:string;project_limit:number;status:string}}>('/auth/me'),
  projects:()=>request<{projects:ApiProject[]}>('/projects'),
  createProject:(title:string,projectType:string,targetWords:number)=>request<{project:ApiProject}>('/projects',{method:'POST',body:JSON.stringify({title,projectType,targetWords})}),
  updateProject:(id:string,patch:Record<string,unknown>)=>request<{project:ApiProject}>(`/projects/${id}`,{method:'PATCH',body:JSON.stringify(patch)}),
  deleteMaterial:(id:string)=>request<{ok:boolean}>(`/materials/${id}`,{method:'DELETE'}),
  adminUsers:()=>request<{users:Array<{id:string;email:string;role:string;status:string;project_limit:number;project_count:number;created_at:string}>}>('/admin/users'),
  adminUpdateUser:(id:string,patch:Record<string,unknown>)=>request<{user:Record<string,unknown>}>(`/admin/users/${id}`,{method:'PATCH',body:JSON.stringify(patch)}),
  deleteProject:(id:string)=>request<{ok:boolean}>(`/projects/${id}`,{method:'DELETE'}),
  materials:(projectId:string)=>request<{materials:ApiMaterial[]}>(`/projects/${projectId}/materials`),
  material:(id:string)=>request<{material:ApiMaterial}>(`/materials/${id}`),
  createMaterial:(projectId:string,materialType:string,title:string)=>request<{material:ApiMaterial}>(`/projects/${projectId}/materials`,{method:'POST',body:JSON.stringify({materialType,title})}),
  updateMaterial:(id:string,contentJson:Record<string,unknown>,plainText:string,expectedUpdatedAt:string,targetMinWords?:number,targetMaxWords?:number)=>request<{material:{id:string;updated_at:string;target_min_words:number|null;target_max_words:number|null}}>(`/materials/${id}`,{method:'PATCH',body:JSON.stringify({contentJson,plainText,expectedUpdatedAt,targetMinWords,targetMaxWords})}),
  revisions:(id:string)=>request<{revisions:Array<{id:string;version_label:string;revision_number:number;plain_text:string;created_at:string}>}>(`/materials/${id}/revisions`),
  createRevision:(id:string,label:string,changeNote:string)=>request<{revision:{id:string;version_label:string;revision_number:number;created_at:string}}>(`/materials/${id}/revisions`,{method:'POST',body:JSON.stringify({label,changeNote})}),
  revision:(id:string)=>request<{revision:{id:string;material_id:string;version_label:string;revision_number:number;content_json:Record<string,unknown>;plain_text:string;change_note:string;created_at:string}}>(`/revisions/${id}`),
  restoreRevision:(id:string,expectedUpdatedAt:string)=>request<{material:ApiMaterial;restoredFrom:string;snapshotCreated:boolean}>(`/revisions/${id}/restore`,{method:'POST',body:JSON.stringify({expectedUpdatedAt})}),

  episodes:(projectId:string)=>request<{episodes:Array<{id:string;episode_number:number;title:string;synopsis:string;outline:string;target_words:number;duration_seconds:number|null;core_conflict:string;ending_hook:string;sort_order:number}>}>(`/projects/${projectId}/episodes`),
  structureSummary:(projectId:string)=>request<{episodes:Array<{id:string;episode_number:number;title:string;target_words:number;duration_seconds:number|null;scenes_count:number;actual_words:number}>;totals:{target_words:number;actual_words:number;scenes_count:number}}>(`/projects/${projectId}/structure-summary`),
  createEpisodes:(projectId:string,count:number,startNumber?:number)=>request<{created:Array<{id:string;episode_number:number;title:string}>;count:number}>(`/projects/${projectId}/episodes/batch`,{method:'POST',body:JSON.stringify({count,startNumber})}),
  updateEpisode:(id:string,patch:Record<string,unknown>)=>request<{episode:Record<string,unknown>}>(`/episodes/${id}`,{method:'PATCH',body:JSON.stringify(patch)}),
  scenes:(episodeId:string)=>request<{scenes:Array<{id:string;scene_number:string;heading:string;location:string;content_json:Record<string,unknown>;plain_text:string;sort_order:number}>}>(`/episodes/${episodeId}/scenes`),
  createScene:(episodeId:string,scene:Record<string,unknown>)=>request<{scene:Record<string,unknown>}>(`/episodes/${episodeId}/scenes`,{method:'POST',body:JSON.stringify(scene)}),
  updateScene:(id:string,scene:Record<string,unknown>,expectedUpdatedAt?:string)=>request<{scene:{id:string;updated_at:string}}>(`/scenes/${id}`,{method:'PATCH',body:JSON.stringify({...scene,expectedUpdatedAt})}),
  deleteScene:(id:string)=>request<{ok:boolean}>(`/scenes/${id}`,{method:'DELETE'}),
  screenplayScenes:(projectId:string)=>request<{scenes:ApiScene[]}>(`/projects/${projectId}/screenplay-scenes`),
  createProjectScene:(projectId:string,scene:{episodeId?:string|null;heading:string;sceneNumber?:string;location?:string;interiorExterior?:string;timeOfDay?:string})=>request<{scene:ApiScene}>(`/projects/${projectId}/screenplay-scenes`,{method:'POST',body:JSON.stringify(scene)}),
  reorderScreenplayScenes:(projectId:string,episodeId:string|null,sceneIds:string[])=>request<{ok:boolean;sceneIds:string[]}>(`/projects/${projectId}/screenplay-scenes/reorder`,{method:'POST',body:JSON.stringify({episodeId,sceneIds})}),
  characters:(projectId:string)=>request<{characters:Array<Record<string,unknown>>}>(`/projects/${projectId}/characters`),
  createCharacter:(projectId:string,name:string)=>request<{character:Record<string,unknown>}>(`/projects/${projectId}/characters`,{method:'POST',body:JSON.stringify({name})}),
  updateCharacter:(id:string,patch:Record<string,unknown>)=>request<{character:Record<string,unknown>}>(`/characters/${id}`,{method:'PATCH',body:JSON.stringify(patch)}),
  characterRelations:(projectId:string)=>request<{relations:Array<Record<string,unknown>>}>(`/projects/${projectId}/character-relations`),
  createCharacterRelation:(projectId:string,fromCharacterId:string,toCharacterId:string,relationType:string,description:string)=>request<{relation:Record<string,unknown>}>(`/projects/${projectId}/character-relations`,{method:'POST',body:JSON.stringify({fromCharacterId,toCharacterId,relationType,description})}),
  deleteCharacterRelation:(id:string)=>request<{ok:boolean}>(`/character-relations/${id}`,{method:'DELETE'}),
  plotThreads:(projectId:string)=>request<{threads:Array<Record<string,unknown>>}>(`/projects/${projectId}/plot-threads`),
  createPlotThread:(projectId:string,title:string,description:string,links?:{characterId?:string|null;plantedSceneId?:string|null;expectedPayoffSceneId?:string|null;actualPayoffSceneId?:string|null})=>request<{thread:Record<string,unknown>}>(`/projects/${projectId}/plot-threads`,{method:'POST',body:JSON.stringify({title,description,...links})}),
  updatePlotThread:(id:string,patch:Record<string,unknown>)=>request<{thread:Record<string,unknown>}>(`/plot-threads/${id}`,{method:'PATCH',body:JSON.stringify(patch)}),
  deletePlotThread:(id:string)=>request<{ok:boolean}>(`/plot-threads/${id}`,{method:'DELETE'}),

}
