import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { BookOpen, Check, Clapperboard, Cloud, FilePlus2, FolderOpen, GitBranch, LayoutDashboard, LogOut, Plus, Search, Settings2, Users, Save, Download, Trash2, ArrowUp, ArrowDown } from 'lucide-react'
import { deleteDraft, readDraftRecord, saveDraft } from './lib/local'
import { ScreenplayNodes } from './editor/ScreenplayNodes'
import SceneComposer from './editor/SceneComposer'
import { printScreenplay } from './lib/export'
import { screenplayRepository } from './lib/screenplayRepository'
import { api, ApiMaterial, ApiProject, ApiScene, getToken, setToken } from './lib/api'
import { getDefaultMaterialTargets, getMaterialDefinition, materialTypeOptions } from './domain/materials'
import { projectTypes } from './domain/projectTypes'
import { EMPTY_DOCUMENT as emptyDoc, initialMaterialContent, normalizeMaterialHtml } from './domain/materialContent'
import { isMaterialConflictError, materialTargetsChanged } from './domain/materialSave'

import { getWorkflowStages, getWorkflowView } from './domain/workflows'
import { nextSceneNumber } from './domain/screenplay'
import { parseScreenplayFile } from './domain/screenplayImport'
import AuthPage from './features/auth/AuthPage'
import { initMotion } from './motion/motion-kit.js'
import { titleCard } from './motion/title-card.js'
import './screenplay-workspace.css'


type User = {id:string;email:string;role:string;project_limit?:number;status?:string}
type AdminUser = {id:string;email:string;role:string;status:string;project_limit:number;project_count:number;created_at:string}
type StoryboardShot = {id:string;shotNumber:string;duration:string;shotSize:string;angle:string;movement:string;content:string;lighting:string;sound:string;lens:string;notes:string}
const emptyShot=(number:number):StoryboardShot=>({id:crypto.randomUUID(),shotNumber:String(number).padStart(3,'0'),duration:'',shotSize:'',angle:'',movement:'',content:'',lighting:'',sound:'',lens:'',notes:''})


export default function App() {
  const motionRef = useRef<ReturnType<typeof initMotion>|null>(null)
  const [user,setUser] = useState<User|null>(null)
  const [authReady,setAuthReady] = useState(false)
  const [authMode,setAuthMode] = useState<'login'|'register'>('login')
  const [email,setEmail] = useState('')
  const [password,setPassword] = useState('')
  const [authError,setAuthError] = useState('')
  const [authBusy,setAuthBusy] = useState(false)
  const [projects,setProjects] = useState<ApiProject[]>([])
  const [activeId,setActiveId] = useState('')
  const [materials,setMaterials] = useState<ApiMaterial[]>([])
  const [materialId,setMaterialId] = useState('')
  const [view,setView] = useState<'editor'|'projects'|'characters'|'episodes'|'threads'|'storyboard'|'admin'>('projects')
  const [drawerOpen,setDrawerOpen] = useState(false)
  const [workspacePanel,setWorkspacePanel] = useState<'scenes'|'pages'|'assist'|'versions'>('scenes')
  const transitionView=(next:typeof view)=>{if(motionRef.current)motionRef.current.navigate(()=>setView(next));else setView(next)}
  const [query,setQuery] = useState('')
  const [showNew,setShowNew] = useState(false)
  const [showSettings,setShowSettings] = useState(false)
  const [projectSettings,setProjectSettings] = useState({title:'',status:'开发中',targetWords:0})
  const [newTitle,setNewTitle] = useState('')
  const [newKind,setNewKind] = useState('电影')
  const [showNewMaterial,setShowNewMaterial] = useState(false)
  const [dialog,setDialog] = useState<{kind:'prompt'|'confirm';title:string;message:string;value:string;confirmLabel:string}|null>(null)
  const dialogResolverRef = useRef<((value:string|null)=>void)|null>(null)
  const [newMaterialType,setNewMaterialType] = useState('文学剧本')
  const [wordTarget,setWordTarget] = useState(0)
  const [targetMinWords,setTargetMinWords] = useState(0)
  const [saved,setSaved] = useState<'saved'|'saving'|'offline'|'conflict'|'error'>('saved')
  const [editorRevision,setEditorRevision] = useState(0)
  const [materialSaveTrigger,setMaterialSaveTrigger] = useState(0)
  const [loadingMaterials,setLoadingMaterials] = useState(false)
  const [notice,setNotice] = useState('')
  const [materialUpdatedAt,setMaterialUpdatedAt] = useState('')
  const [materialConflictMessage,setMaterialConflictMessage] = useState('')
  const currentMaterialIdRef = useRef('')
  const activeProjectIdRef = useRef(activeId)
  activeProjectIdRef.current = activeId
  const projectsRequestRef = useRef(0)
  const materialLoadRequestRef = useRef(0)
  const materialConflictIdsRef = useRef(new Set<string>())
  const materialSuppressRef = useRef(true)
  const materialRevisionCounterRef = useRef(0)
  const materialRevisionsRef = useRef(new Map<string,number>())
  const materialSavedRevisionsRef = useRef(new Map<string,number>())
  const materialUpdatedAtByIdRef = useRef(new Map<string,string>())
  const materialTargetsRef = useRef(new Map<string,{min:number;max:number}>())
  const materialSaveQueuesRef = useRef(new Map<string,Promise<void>>())
  const [suppressSave,setSuppressSave] = useState(true)
  const [characters,setCharacters] = useState<Array<Record<string,unknown>>>([])
  const [charactersLoading,setCharactersLoading] = useState(false)
  const [episodes,setEpisodes] = useState<Array<Record<string,unknown>>>([])
  const [structureSummary,setStructureSummary] = useState<{episodes:Array<{id:string;episode_number:number;title:string;target_words:number;actual_words:number;scenes_count:number}>;totals:{target_words:number;actual_words:number;scenes_count:number}}|null>(null)
  const [selectedEpisodeId,setSelectedEpisodeId] = useState('')
  const [scenes,setScenes] = useState<Array<Record<string,unknown>>>([])
  const [projectScenes,setProjectScenes] = useState<ApiScene[]>([])
  const [episodesLoading,setEpisodesLoading] = useState(false)
  const [sceneBusy,setSceneBusy] = useState(false)
  const [importingScript,setImportingScript] = useState(false)
  const importScriptInputRef=useRef<HTMLInputElement|null>(null)
  const [showHistory,setShowHistory] = useState(false)
  const [revisions,setRevisions] = useState<Array<{id:string;version_label:string;revision_number:number;plain_text:string;created_at:string}>>([])
  const [selectedRevision,setSelectedRevision] = useState<{id:string;version_label:string;revision_number:number;plain_text:string;change_note:string;created_at:string}|null>(null)
  const [selectedCharacterId,setSelectedCharacterId] = useState('')
  const [characterDraft,setCharacterDraft] = useState<Record<string,string>>({})
  const [relations,setRelations] = useState<Array<Record<string,unknown>>>([])
  const [relationFrom,setRelationFrom] = useState('')
  const [relationTo,setRelationTo] = useState('')
  const [relationType,setRelationType] = useState('亲属')
  const [relationDescription,setRelationDescription] = useState('')
  const [threads,setThreads] = useState<Array<Record<string,unknown>>>([])
  const [threadTitle,setThreadTitle] = useState('')
  const [threadDescription,setThreadDescription] = useState('')
  const [threadCharacterId,setThreadCharacterId] = useState('')
  const [threadPlantedSceneId,setThreadPlantedSceneId] = useState('')
  const [threadExpectedSceneId,setThreadExpectedSceneId] = useState('')
  const [threadActualSceneId,setThreadActualSceneId] = useState('')
  const [episodeDraft,setEpisodeDraft] = useState<Record<string,string>>({})
  const [storyboardShots,setStoryboardShots] = useState<StoryboardShot[]>([])
  const storyboardDirtyRef=useRef(false)
  const storyboardRevisionRef=useRef(0)
  const [adminUsers,setAdminUsers] = useState<AdminUser[]>([])
  const [adminLoading,setAdminLoading] = useState(false)
  const [adminQuotaDrafts,setAdminQuotaDrafts] = useState<Record<string,string>>({})
  const finishDialog=(value:string|null)=>{
    dialogResolverRef.current?.(value)
    dialogResolverRef.current=null
    setDialog(null)
  }
  const promptValue=(title:string,message:string,value='',confirmLabel='确定')=>new Promise<string|null>(resolve=>{
    dialogResolverRef.current=resolve
    setDialog({kind:'prompt',title,message,value,confirmLabel})
  })
  const confirmAction=(title:string,message:string,confirmLabel='确认')=>new Promise<boolean>(resolve=>{
    dialogResolverRef.current=value=>resolve(value==='confirm')
    setDialog({kind:'confirm',title,message,value:'',confirmLabel})
  })
  useEffect(()=>{
    if(!dialog)return
    const handleKeyDown=(event:KeyboardEvent)=>{
      if(event.key==='Escape'){event.preventDefault();finishDialog(null)}
    }
    window.addEventListener('keydown',handleKeyDown)
    return()=>window.removeEventListener('keydown',handleKeyDown)
  },[dialog])
  const active = projects.find(p=>p.id===activeId)
  const workflowStages=getWorkflowStages(active?.project_type??'')
  const isEpisodicProject=['电视剧','网络剧','网络微短剧'].includes(active?.project_type??'')
  const activeMaterial = materials.find(m=>m.id===materialId)
  const materialDefinition = getMaterialDefinition(activeMaterial?.material_type ?? '')

  const editor = useEditor({
    extensions:[StarterKit.configure({paragraph:{HTMLAttributes:{class:'m-para'}}}),Placeholder.configure({placeholder:'从一个场景开始写作。可先写场景标题，再写动作、人物与对白……'}),...ScreenplayNodes],
    content:emptyDoc,
    editorProps:{attributes:{class:'script-prose m-script',spellcheck:'false'}},
    onUpdate:({editor})=>{
      const id=currentMaterialIdRef.current
      if(!id||materialSuppressRef.current)return
      const revision=++materialRevisionCounterRef.current
      materialRevisionsRef.current.set(id,revision)
      console.info('[material-autosave] onUpdate', {materialId:id,revision})
      setSaved('saving')
      setEditorRevision(n=>n+1)
      setMaterialSaveTrigger(n=>n+1)
      void saveDraft(id,{html:editor.getHTML()}).catch(()=>{if(currentMaterialIdRef.current===id)setSaved('offline')})
    },
  })

  const refreshProjects = useCallback(async (preferredId?:string) => {
    const requestId = ++projectsRequestRef.current
    const result = await api.projects()
    if (requestId !== projectsRequestRef.current) return
    setProjects(result.projects)
    const currentId = activeProjectIdRef.current
    const nextId = preferredId && result.projects.some(p=>p.id===preferredId)
      ? preferredId
      : currentId && result.projects.some(p=>p.id===currentId)
        ? currentId
        : result.projects[0]?.id ?? ''
    setActiveId(nextId)
    if(!nextId) transitionView('projects')
  },[])

  useEffect(()=>{
    const instance=initMotion()
    motionRef.current=instance
    return()=>{instance.destroy();motionRef.current=null}
  },[])

  useEffect(()=>{motionRef.current?.scan()},[authReady,user,view,projects.length,activeId])

  useEffect(()=>{
    const onKeyDown=(event:KeyboardEvent)=>{
      if(event.key.toLowerCase()!=='f'||event.metaKey||event.ctrlKey||event.altKey||view!=='episodes')return
      const target=event.target as HTMLElement|null
      if(target?.closest('input,textarea,select,[contenteditable="false"]'))return
      event.preventDefault()
      motionRef.current?.setFocus(!document.documentElement.classList.contains('m-focus'))
    }
    window.addEventListener('keydown',onKeyDown)
    return()=>window.removeEventListener('keydown',onKeyDown)
  },[view])

  useEffect(()=>{
    if(!getToken()){setAuthReady(true);return}
    api.me().then(async r=>{setUser(r.user);await refreshProjects()}).catch(()=>{setToken(null)}).finally(()=>setAuthReady(true))
  },[])

  const submitAuth = async () => {
    setAuthError('')
    if(!email.trim() || !password){setAuthError('请填写邮箱和密码');return}
    setAuthBusy(true)
    try{
      const result = authMode==='register' ? await api.register(email,password) : await api.login(email,password)
      await titleCard({text:'第一场',sub:'内景 · 书房 · 夜',hold:700},async()=>{
        setToken(result.token);setUser(result.user)
        await refreshProjects()
        await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
        motionRef.current?.scan()
      })
    }catch(e){setAuthError(e instanceof Error?e.message:'登录失败，请稍后重试')}
    finally{setAuthBusy(false)}
  }

  useEffect(()=>{
    const requestId = ++materialLoadRequestRef.current
    currentMaterialIdRef.current = ''
    materialSuppressRef.current = true
    setSuppressSave(true)
    setLoadingMaterials(false)
    setMaterials([])
    setMaterialId('')
    setMaterialUpdatedAt('')
    setMaterialConflictMessage('')
    if(!user || !activeId) return
    let cancelled=false
    setLoadingMaterials(true)
    api.materials(activeId).then(async r=>{
      if(cancelled || requestId !== materialLoadRequestRef.current || activeProjectIdRef.current !== activeId)return
      let list=r.materials
      if(!list.length){
        const created=await api.createMaterial(activeId,'文学剧本','文学剧本')
        list=[created.material]
      }
      if(cancelled || requestId !== materialLoadRequestRef.current || activeProjectIdRef.current !== activeId)return
      setMaterials(list)
      currentMaterialIdRef.current=list[0]?.id??''
      setMaterialId(list[0]?.id??'')
      setLoadingMaterials(false)
    }).catch(e=>{
      if(!cancelled && requestId === materialLoadRequestRef.current && activeProjectIdRef.current === activeId){
        setNotice(e instanceof Error?e.message:'创作材料加载失败')
        setLoadingMaterials(false)
      }
    })
    return()=>{cancelled=true}
  },[user,activeId])

  useEffect(()=>{
    if(view==='editor'&&activeMaterial?.material_type==='分镜头脚本')transitionView('storyboard')
    if(view==='editor'&&activeMaterial?.material_type==='文学剧本'){
      transitionView('episodes')
      setNotice('文学剧本正文统一在“分集与场次”中按场次编辑；原材料正文保留为历史内容，不会被自动覆盖。')
    }
  },[view,activeMaterial?.id,activeMaterial?.material_type])

  useEffect(()=>{
    if(activeMaterial?.material_type!=='分镜头脚本'){setStoryboardShots([]);storyboardDirtyRef.current=false;return}
    storyboardDirtyRef.current=false
    let live=true
    api.material(activeMaterial.id).then(async({material})=>{
      if(!live)return
      setMaterials(items=>items.map(item=>item.id===material.id?material:item))
      const stored=material.content_json?.shots
      const cloudRows=Array.isArray(stored)?(stored as Array<Record<string,unknown>>).map((row,index)=>({
        id:typeof row.id==='string'?row.id:crypto.randomUUID(),
        shotNumber:String(row.shotNumber??String(index+1).padStart(3,'0')),
        duration:String(row.duration??''),shotSize:String(row.shotSize??''),angle:String(row.angle??''),
        movement:String(row.movement??''),content:String(row.content??''),lighting:String(row.lighting??''),
        sound:String(row.sound??''),lens:String(row.lens??''),notes:String(row.notes??'')
      })):[emptyShot(1)]
      const record=await readDraftRecord<{shots:StoryboardShot[]}>(material.id)
      if(!live)return
      const localTime=record?new Date(record.savedAt).getTime():0
      const cloudTime=new Date(material.updated_at).getTime()
      if(record&&Array.isArray(record.value?.shots)&&localTime>cloudTime){
        setStoryboardShots(record.value.shots)
        storyboardDirtyRef.current=true
        storyboardRevisionRef.current++
        setSaved('saving')
      }else{
        setStoryboardShots(cloudRows)
        storyboardDirtyRef.current=false
        setSaved('saved')
      }
    }).catch(error=>{if(live){setSaved('error');setNotice(error instanceof Error?error.message:'分镜头材料读取失败')}})
    return()=>{live=false}
  },[activeMaterial?.id])

  useEffect(()=>{
    if(!editor || !materialId || !activeMaterial || activeMaterial.material_type==='分镜头脚本') return
    let live=true
    currentMaterialIdRef.current=materialId
    setSaved(materialConflictIdsRef.current.has(materialId)?'conflict':'saved');setMaterialConflictMessage('')
    materialSuppressRef.current=true
    setSuppressSave(true)
    api.material(materialId).then(async({material})=>{
      if(!live)return
      setMaterials(items=>items.map(item=>item.id===materialId?material:item))
      const html=initialMaterialContent(material)
      const record=await readDraftRecord<{html:string}>(materialId)
      if(!live)return
      const cloudTime=new Date(material.updated_at).getTime()
      const localTime=record ? new Date(record.savedAt).getTime() : 0
      const localIsNewer=!!record && localTime>cloudTime
      editor.commands.setContent(localIsNewer ? normalizeMaterialHtml(record.value.html) : html)
      materialUpdatedAtByIdRef.current.set(materialId,material.updated_at)
      if(localIsNewer){
        const revision=++materialRevisionCounterRef.current
        materialRevisionsRef.current.set(materialId,revision)
      }
      setMaterialUpdatedAt(material.updated_at)
      const defaults=getDefaultMaterialTargets(material.material_type,active?.project_type)
      const minTarget=material.target_min_words??defaults.min
      const maxTarget=material.target_max_words??defaults.max
      setTargetMinWords(minTarget)
      setWordTarget(maxTarget)
      materialTargetsRef.current.set(materialId,{min:material.target_min_words??0,max:material.target_max_words??0})
      setEditorRevision(n=>n+1)
      window.setTimeout(()=>{if(live){materialSuppressRef.current=false;setSuppressSave(false)}},0)
    }).catch(error=>{
      if(!live)return
      setSaved('error')
      setNotice(error instanceof Error?error.message:'材料正文读取失败；本地草稿仍保留')
    })
    return()=>{live=false}
  },[editor,materialId,activeMaterial?.id])

  useEffect(()=>{
    console.info('[material-autosave] render-effect '+JSON.stringify({hasEditor:!!editor,materialId,hasMaterial:!!activeMaterial,materialType:activeMaterial?.material_type,suppressSave,conflicted:materialConflictIdsRef.current.has(materialId),editorRevision,materialSaveTrigger,saved}))
    if(!editor || !materialId || !activeMaterial || activeMaterial.material_type==='文学剧本' || activeMaterial.material_type==='分镜头脚本' || suppressSave) return
    if(materialConflictIdsRef.current.has(materialId))return
    const requestedRevision=materialRevisionsRef.current.get(materialId)??0
    const savedRevision=materialSavedRevisionsRef.current.get(materialId)??0
    console.info('[material-autosave] effect', {materialId,requestedRevision,savedRevision,suppressSave,materialType:activeMaterial.material_type})
    const savedTargets=materialTargetsRef.current.get(materialId)
    const targetsChanged=materialTargetsChanged(savedTargets,targetMinWords,wordTarget)
    if(requestedRevision<=savedRevision&&!targetsChanged)return
    if(requestedRevision>savedRevision&&saved!=='saving'&&!targetsChanged)return
    const timer=window.setTimeout(()=>{
      console.info('[material-autosave] debounce-fired', {materialId,requestedRevision})
      const html=editor.getHTML()
      const plain=editor.getText()
      const queue=materialSaveQueuesRef.current.get(materialId)??Promise.resolve()
      const nextQueue=queue.catch(()=>undefined).then(async()=>{
        try{
          await saveDraft(materialId,{html}).catch(()=>undefined)
          if(!navigator.onLine){
            if(currentMaterialIdRef.current===materialId && (materialRevisionsRef.current.get(materialId)??0)===requestedRevision)setSaved('offline')
            return
          }
          const expectedUpdatedAt=materialUpdatedAtByIdRef.current.get(materialId)??activeMaterial.updated_at
          console.info('[material-autosave] patch-start', {materialId,requestedRevision,expectedUpdatedAt})
          const result=await api.updateMaterial(materialId,{html},plain,expectedUpdatedAt,targetMinWords,wordTarget)
          materialUpdatedAtByIdRef.current.set(materialId,result.material.updated_at)
          materialSavedRevisionsRef.current.set(materialId,requestedRevision)
          materialTargetsRef.current.set(materialId,{min:targetMinWords,max:wordTarget})
          if(currentMaterialIdRef.current===materialId){
            setMaterialUpdatedAt(result.material.updated_at)
            if((materialRevisionsRef.current.get(materialId)??0)===requestedRevision){setSaved('saved');setMaterialConflictMessage('')}
          }
        }catch(e){
          const message=e instanceof Error?e.message:'保存失败'
          if(currentMaterialIdRef.current===materialId && (materialRevisionsRef.current.get(materialId)??0)===requestedRevision){
            const conflict=isMaterialConflictError(e)
            if(conflict)materialConflictIdsRef.current.add(materialId)
            setSaved(conflict?'conflict':navigator.onLine?'error':'offline')
            setMaterialConflictMessage(conflict?message:'')
            if(!conflict)setNotice(message)
          }
        }
      })
      materialSaveQueuesRef.current.set(materialId,nextQueue)
    },900)
    return()=>window.clearTimeout(timer)
  },[editorRevision,materialSaveTrigger,materialId,suppressSave,targetMinWords,wordTarget,saved])

  useEffect(()=>{
    if(!editor||!materialId||!activeMaterial||activeMaterial.material_type==='文学剧本'||activeMaterial.material_type==='分镜头脚本')return
    return()=>{
      const id=materialId
      if(materialConflictIdsRef.current.has(id))return
      const revision=materialRevisionsRef.current.get(id)??0
      const savedRevision=materialSavedRevisionsRef.current.get(id)??0
      const html=editor.getHTML()
      const plain=editor.getText()
      const min=targetMinWords
      const max=wordTarget
      const savedTargets=materialTargetsRef.current.get(id)
      const targetsChanged=materialTargetsChanged(savedTargets,min,max)
      if(revision<=savedRevision&&!targetsChanged)return
      const queue=materialSaveQueuesRef.current.get(id)??Promise.resolve()
      const flush=queue.catch(()=>undefined).then(async()=>{
        await saveDraft(id,{html})
        if(!navigator.onLine)return
        const expected=materialUpdatedAtByIdRef.current.get(id)??activeMaterial.updated_at
        const result=await api.updateMaterial(id,{html},plain,expected,min,max)
        materialUpdatedAtByIdRef.current.set(id,result.material.updated_at)
        materialSavedRevisionsRef.current.set(id,revision)
        materialTargetsRef.current.set(id,{min,max})
      }).catch(error=>{
        const message=error instanceof Error?error.message:'离开材料前保存失败'
        if(currentMaterialIdRef.current===id){
          const conflict=isMaterialConflictError(error)
          if(conflict){materialConflictIdsRef.current.add(id);setSaved('conflict');setMaterialConflictMessage(message)}
          else setNotice(message+'；本地草稿仍保留，请检查网络后重试。')
        }
      })
      materialSaveQueuesRef.current.set(id,flush)
    }
  },[editor,materialId,activeMaterial?.id,targetMinWords,wordTarget])
  useEffect(()=>{
    if(!user||user.role!=='admin'||view!=='admin')return
    let cancelled=false
    setAdminLoading(true)
    api.adminUsers().then(result=>{
      if(cancelled)return
      setAdminUsers(result.users)
      setAdminQuotaDrafts(Object.fromEntries(result.users.map(item=>[item.id,String(item.project_limit)])))
    }).catch(error=>{if(!cancelled)setNotice(error instanceof Error?error.message:'用户列表加载失败')}).finally(()=>{if(!cancelled)setAdminLoading(false)})
    return()=>{cancelled=true}
  },[user,view])

  const updateAdminAccount=async(id:string,patch:Record<string,unknown>)=>{
    try{
      await api.adminUpdateUser(id,patch)
      const result=await api.adminUsers()
      setAdminUsers(result.users)
      setAdminQuotaDrafts(Object.fromEntries(result.users.map(item=>[item.id,String(item.project_limit)])))
      setNotice('账户管理操作已生效')
    }catch(error){setNotice(error instanceof Error?error.message:'账户管理操作失败')}
  }
  useEffect(()=>{
    if(!user || !activeId || view!=='episodes') return
    let cancelled=false
    setEpisodesLoading(true)
    Promise.all([api.episodes(activeId),api.structureSummary(activeId)]).then(([r,summary])=>{
      if(cancelled)return
      setEpisodes(r.episodes);setStructureSummary(summary)
      setSelectedEpisodeId(current=>r.episodes.some(ep=>ep.id===current)?current:(r.episodes[0]?.id as string??''))
    }).catch(e=>{if(!cancelled)setNotice(e instanceof Error?e.message:'剧集加载失败')}).finally(()=>{if(!cancelled)setEpisodesLoading(false)})
    return()=>{cancelled=true}
  },[user,activeId,view])

  useEffect(()=>{
    const ep=episodes.find(x=>x.id===selectedEpisodeId)
    if(!ep){setEpisodeDraft({});return}
    setEpisodeDraft({title:String(ep.title??''),synopsis:String(ep.synopsis??''),outline:String(ep.outline??''),targetWords:String(ep.target_words??0),durationMinutes:ep.duration_seconds==null?'':String(Math.round(Number(ep.duration_seconds)/60)),coreConflict:String(ep.core_conflict??''),endingHook:String(ep.ending_hook??'')})
  },[selectedEpisodeId,episodes])

  useEffect(()=>{
    if(!user||!activeId||(view!=='episodes'&&view!=='editor')||isEpisodicProject)return
    let cancelled=false
    setProjectScenes([])
    api.screenplayScenes(activeId).then(r=>{if(!cancelled)setProjectScenes(r.scenes)}).catch(e=>{if(!cancelled)setNotice(e instanceof Error?e.message:'整部剧本场次加载失败')})
    return()=>{cancelled=true}
  },[user,activeId,view,isEpisodicProject])

  useEffect(()=>{
    if(!user || !selectedEpisodeId || view!=='episodes')return
    let cancelled=false
    setScenes([])
    api.scenes(selectedEpisodeId).then(r=>{if(!cancelled)setScenes(r.scenes)}).catch(e=>{if(!cancelled)setNotice(e instanceof Error?e.message:'场次加载失败')})
    return()=>{cancelled=true}
  },[user,selectedEpisodeId,view])

  useEffect(()=>{
    if(!user || !activeId || view!=='characters') return
    let cancelled=false
    setCharactersLoading(true)
    Promise.all([api.characters(activeId),api.characterRelations(activeId)]).then(([c,r])=>{
      if(cancelled)return
      setCharacters(c.characters);setRelations(r.relations)
      setSelectedCharacterId(current=>c.characters.some(x=>x.id===current)?current:String(c.characters[0]?.id??''))
    }).catch(e=>{if(!cancelled)setNotice(e instanceof Error?e.message:'人物资料加载失败')}).finally(()=>{if(!cancelled)setCharactersLoading(false)})
    return()=>{cancelled=true}
  },[user,activeId,view])

  useEffect(()=>{
    if(!user || !activeId || view!=='threads')return
    let cancelled=false
    Promise.all([api.plotThreads(activeId),api.characters(activeId),api.screenplayScenes(activeId)]).then(([t,c,s])=>{
      if(cancelled)return
      setThreads(t.threads);setCharacters(c.characters);setProjectScenes(s.scenes)
    }).catch(e=>{if(!cancelled)setNotice(e instanceof Error?e.message:'伏笔关联资料加载失败')})
    return()=>{cancelled=true}
  },[user,activeId,view])

  useEffect(()=>{
    const character=characters.find(x=>x.id===selectedCharacterId)
    if(!character){setCharacterDraft({});return}
    setCharacterDraft({
      name:String(character.name??''),aliases:Array.isArray(character.aliases)?character.aliases.join('、'):'',
      ageText:String(character.age_text??''),identity:String(character.identity??''),occupation:String(character.occupation??''),
      appearance:String(character.appearance??''),personality:String(character.personality??''),background:String(character.background??''),
      desire:String(character.desire??''),need:String(character.need??''),flaw:String(character.flaw??''),secret:String(character.secret??''),
      arc:String(character.arc??''),notes:String(character.notes??'')
    })
  },[selectedCharacterId,characters])

  useEffect(()=>{
    const warn=(event:BeforeUnloadEvent)=>{if(['saving','offline','error','conflict'].includes(saved)){event.preventDefault();event.returnValue=''}}
    window.addEventListener('beforeunload',warn)
    return()=>window.removeEventListener('beforeunload',warn)
  },[saved])

  useEffect(()=>{
    const online=()=>{setNotice('网络已恢复，正在重试尚未同步的本地草稿。');setEditorRevision(n=>n+1)}
    const offline=()=>{setSaved('offline');setNotice('当前处于离线状态，内容会先保存在本机。')}
    window.addEventListener('online',online);window.addEventListener('offline',offline)
    return()=>{window.removeEventListener('online',online);window.removeEventListener('offline',offline)}
  },[])

  const words=useMemo(()=>editor?.getText().replace(/\s/g,'').length??0,[editorRevision,editor])
  const progressTarget=wordTarget||targetMinWords
  const progress=progressTarget>0?Math.min(100,Math.round(words/progressTarget*100)):0
  const filtered=projects.filter(p=>p.title.toLowerCase().includes(query.toLowerCase()))

  const openProjectSettings=()=>{
    if(!active)return
    setProjectSettings({title:active.title,status:active.status,targetWords:active.target_words})
    setShowSettings(true)
  }
  const saveProjectSettings=async()=>{
    const projectId=activeProjectIdRef.current
    if(!projectId||!projectSettings.title.trim())return
    try{
      const result=await api.updateProject(projectId,{title:projectSettings.title.trim(),status:projectSettings.status,targetWords:Math.max(0,Math.floor(projectSettings.targetWords||0))})
      setProjects(items=>items.map(item=>item.id===projectId?{...item,...result.project}:item))
      if(activeProjectIdRef.current===projectId){
        setShowSettings(false)
        setNotice('项目设置已保存')
      }
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'项目设置保存失败')}
  }
  const deleteMaterial=async(target:ApiMaterial)=>{
    if(target.id===materialId&&saved!=='saved'){setNotice('当前材料仍有未同步内容，请等待云端同步完成后再删除。');return}
    if(!(await confirmAction('删除创作材料','确定删除“'+(target.title||target.material_type)+'”吗？该材料将从项目目录移除，历史版本不会在工作台中显示。','删除材料')))return
    const projectId=activeProjectIdRef.current
    try{
      await api.deleteMaterial(target.id)
      const remaining=materials.filter(item=>item.id!==target.id)
      setMaterials(remaining)
      if(materialId===target.id){
        const next=remaining[0]
        currentMaterialIdRef.current=next?.id??''
        setMaterialId(next?.id??'')
        if(next)transitionView(getWorkflowView(next.material_type))
        else transitionView('projects')
      }
      if(activeProjectIdRef.current===projectId)setNotice('材料已删除')
    }catch(error){setNotice(error instanceof Error?error.message:'材料删除失败')}
  }
  const deleteProject=async()=>{
    const projectId=activeProjectIdRef.current
    if(!projectId||!active)return
    if(!(await confirmAction('删除项目','确定删除“'+active.title+'”吗？项目将从工作台移除，其创作材料、场次、人物与版本记录也将不再显示。此操作不能在工作台内撤销。','删除项目')))return
    try{
      await api.deleteProject(projectId)
      setShowSettings(false)
      await refreshProjects()
      transitionView('projects')
      setNotice('项目已删除')
    }catch(e){setNotice(e instanceof Error?e.message:'项目删除失败')}
  }
  const createProject=async()=>{
    const title=newTitle.trim()
    if(!title)return
    try{
      const result=await api.createProject(title,newKind,newKind==='电影'?10000:45000)
      await refreshProjects(result.project.id)
      setWordTarget(result.project.target_words||10000)
      setNewTitle('');setShowNew(false);transitionView('editor')
    }catch(e){setNotice(e instanceof Error?e.message:'项目创建失败')}
  }
  const createMaterial=async()=>{
    const projectId=activeProjectIdRef.current
    if(!projectId)return
    try{
      const r=await api.createMaterial(projectId,newMaterialType,newMaterialType)
      if(activeProjectIdRef.current!==projectId)return
      setMaterials(items=>items.some(item=>item.id===r.material.id)?items:[...items,r.material])
      currentMaterialIdRef.current=r.material.id
      setMaterialId(r.material.id)
      setShowNewMaterial(false)
      if(newMaterialType==='分镜头脚本')transitionView('storyboard')
    }catch(e){
      if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'材料创建失败')
    }
  }
  const openHistory=async()=>{
    const targetMaterialId=materialId
    const projectId=activeProjectIdRef.current
    if(!targetMaterialId||!projectId)return
    const isCurrent=()=>activeProjectIdRef.current===projectId&&currentMaterialIdRef.current===targetMaterialId
    try{
      const r=await api.revisions(targetMaterialId)
      if(!isCurrent())return
      setRevisions(r.revisions)
      setSelectedRevision(null)
      setShowHistory(true)
    }catch(e){if(isCurrent())setNotice(e instanceof Error?e.message:'历史版本加载失败')}
  }
  const inspectRevision=async(id:string)=>{
    const targetMaterialId=materialId
    const projectId=activeProjectIdRef.current
    if(!targetMaterialId||!projectId)return
    const isCurrent=()=>activeProjectIdRef.current===projectId&&currentMaterialIdRef.current===targetMaterialId
    try{const r=await api.revision(id);if(isCurrent())setSelectedRevision(r.revision)}
    catch(e){if(isCurrent())setNotice(e instanceof Error?e.message:'版本详情读取失败')}
  }
  const restoreRevision=async()=>{
    const targetMaterialId=materialId
    const targetRevision=selectedRevision
    if(!targetMaterialId||!targetRevision||!(await confirmAction('恢复历史版本',`确定将“${targetRevision.version_label}”恢复为当前内容吗？系统会另存一条恢复记录，不会删除现有版本。`,'恢复版本')))return
    const loadRequestId=materialLoadRequestRef.current
    const isCurrent=()=>materialId===targetMaterialId&&currentMaterialIdRef.current===targetMaterialId&&materialLoadRequestRef.current===loadRequestId
    try{
      await (materialSaveQueuesRef.current.get(targetMaterialId)??Promise.resolve()).catch(()=>undefined)
      if(!isCurrent())return
      const expectedUpdatedAt=materialUpdatedAtByIdRef.current.get(targetMaterialId)??materialUpdatedAt
      if(!expectedUpdatedAt)throw new Error('当前材料版本信息缺失，请刷新材料后重试')
      const r=await api.restoreRevision(targetRevision.id,expectedUpdatedAt)
      if(!isCurrent())return
      const html=initialMaterialContent(r.material)
      await saveDraft(targetMaterialId,{html})
      if(!isCurrent())return
      setSuppressSave(true)
      materialSuppressRef.current=true
      editor?.commands.setContent(html)
      materialUpdatedAtByIdRef.current.set(targetMaterialId,r.material.updated_at)
      materialSavedRevisionsRef.current.set(targetMaterialId,materialRevisionsRef.current.get(targetMaterialId)??0)
      setMaterialUpdatedAt(r.material.updated_at)
      setEditorRevision(n=>n+1)
      window.setTimeout(()=>{if(isCurrent()){materialSuppressRef.current=false;setSuppressSave(false)}},0)
      setShowHistory(false)
      setNotice(`已恢复版本：${r.restoredFrom}。恢复前内容已自动保存为独立快照。`)
    }catch(e){if(isCurrent())setNotice(e instanceof Error?e.message:'版本恢复失败')}
  }
  const createEpisodes=async()=>{
    const projectId=activeProjectIdRef.current
    if(!projectId)return
    const raw=await promptValue('批量创建剧集','请输入需要建立的集数（1–300）。','12','创建剧集')
    if(raw===null||activeProjectIdRef.current!==projectId)return
    const count=Number(raw)
    if(!Number.isInteger(count)||count<1||count>300){setNotice('集数须为 1–300 之间的整数');return}
    try{
      const r=await api.createEpisodes(projectId,count)
      if(activeProjectIdRef.current!==projectId)return
      const list=await api.episodes(projectId)
      if(activeProjectIdRef.current!==projectId)return
      setEpisodes(list.episodes)
      setSelectedEpisodeId(list.episodes[0]?.id??'')
      setNotice(`已创建 ${r.count} 集。已有集数不会被覆盖。`)
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'创建剧集失败')}
  }
  const createScene=async()=>{
    const episodeId=selectedEpisodeId
    if(!episodeId||sceneBusy)return
    const heading=await promptValue('新增场次','填写场景标题，例如：日 外 老城区街道。','日 外 新场景','创建场次')
    if(heading===null||selectedEpisodeId!==episodeId)return
    const normalized=heading.trim()
    if(!normalized){setNotice('场次标题不能为空');return}
    setSceneBusy(true)
    try{
      const r=await api.createScene(episodeId,{heading:normalized,sceneNumber:nextSceneNumber(scenes,Number(episodes.find(episode=>episode.id===episodeId)?.episode_number??0)||null),location:normalized,contentJson:{html:'<p></p>'},plainText:''})
      if(selectedEpisodeId!==episodeId)return
      setScenes(items=>items.some(scene=>String(scene.id)===String(r.scene.id))?items:[...items,r.scene])
      setNotice('场次已创建')
    }catch(e){if(selectedEpisodeId===episodeId)setNotice(e instanceof Error?e.message:'创建场次失败')}
    finally{if(selectedEpisodeId===episodeId)setSceneBusy(false)}
  }
  const importScriptFile=async(file:File|null)=>{
    if(!file)return
    const projectId=activeProjectIdRef.current
    if(!projectId){setNotice('请先选择一个项目');return}
    const episodeId=isEpisodicProject?selectedEpisodeId:null
    if(isEpisodicProject&&!episodeId){setNotice('请先选择要导入的第几集，再导入剧本');return}
    let imported=0
    try{
      setImportingScript(true)
      const parsed=await parseScreenplayFile(file)
      if(!(await confirmAction('导入剧本','已识别 '+parsed.length+' 场。系统将按场次拆分为可编辑的场景标题、动作、人物、对白和转场记录。是否导入？','导入 '+parsed.length+' 场')))return
      const episodeNumber=episodes.find(item=>String(item.id)===episodeId)?.episode_number
      const usedNumbers=(episodeId?scenes.filter(item=>String(item.episode_id)===episodeId):projectScenes).map(item=>({scene_number:String(item.scene_number??'')}))
      for(let index=0;index<parsed.length;index++){
        if(activeProjectIdRef.current!==projectId)throw new Error('项目已切换，导入已停止')
        const scene=parsed[index]
        const number=nextSceneNumber(usedNumbers,episodeId?Number(episodeNumber??1):null)
        usedNumbers.push({scene_number:number})
        const created=await api.createProjectScene(projectId,{episodeId,heading:scene.heading,sceneNumber:number})
        await api.updateScene(created.scene.id,{heading:scene.heading,contentJson:{html:scene.html},plainText:scene.plainText},created.scene.updated_at)
        imported++
      }
      if(episodeId){const result=await api.scenes(episodeId);setScenes(result.scenes)}
      else {const result=await api.screenplayScenes(projectId);setProjectScenes(result.scenes)}
      if(isEpisodicProject){const summary=await api.structureSummary(projectId);setStructureSummary(summary)}
      setNotice('剧本导入完成：成功拆分并保存 '+imported+' 场。请逐场检查场景标题、人物与对白识别。')
    }catch(error){
      setNotice((error instanceof Error?error.message:'剧本导入失败')+(imported?'；已成功导入 '+imported+' 场，请检查后继续。':''))
    }finally{
      setImportingScript(false)
      if(importScriptInputRef.current)importScriptInputRef.current.value=''
    }
  }
  const createProjectScene=async()=>{
    const projectId=activeProjectIdRef.current
    if(!projectId||sceneBusy)return
    const heading=await promptValue('新增场次','填写场景标题，例如：日 外 老城区街道。','日 外 新场景','创建场次')
    if(heading===null||activeProjectIdRef.current!==projectId)return
    const normalized=heading.trim()
    if(!normalized){setNotice('场次标题不能为空');return}
    setSceneBusy(true)
    try{
      const r=await api.createProjectScene(projectId,{heading:normalized,sceneNumber:nextSceneNumber(projectScenes),location:normalized})
      if(activeProjectIdRef.current!==projectId)return
      setProjectScenes(items=>[...items,r.scene])
      setNotice('场次已创建，可直接在场次编辑器中创作')
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'场次创建失败')}
    finally{if(activeProjectIdRef.current===projectId)setSceneBusy(false)}
  }
  const reorderScenes=async(episodeId:string|null,index:number,direction:-1|1)=>{
    const projectId=activeProjectIdRef.current
    const targetEpisodeId=episodeId
    const current=episodeId===null?projectScenes:scenes as unknown as ApiScene[]
    const nextIndex=index+direction
    if(!projectId||nextIndex<0||nextIndex>=current.length)return
    const reordered=[...current]
    const [moved]=reordered.splice(index,1)
    reordered.splice(nextIndex,0,moved)
    try{
      await api.reorderScreenplayScenes(projectId,targetEpisodeId,reordered.map(scene=>scene.id))
      if(activeProjectIdRef.current!==projectId||(targetEpisodeId!==null&&selectedEpisodeId!==targetEpisodeId))return
      if(targetEpisodeId===null)setProjectScenes(reordered)
      else setScenes(reordered)
      setNotice('场次顺序已保存')
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'场次排序失败，请刷新后重试')}
  }
  const removeScene=async(id:string,episodeId:string|null)=>{
    const projectId=activeProjectIdRef.current
    if(!(await confirmAction('删除场次','确定删除这场吗？删除后无法直接恢复，请先确认已保存正文。','删除场次'))||activeProjectIdRef.current!==projectId||(episodeId!==null&&selectedEpisodeId!==episodeId))return
    try{
      await api.deleteScene(id)
      if(activeProjectIdRef.current!==projectId||(episodeId!==null&&selectedEpisodeId!==episodeId))return
      if(episodeId===null)setProjectScenes(items=>items.filter(scene=>scene.id!==id))
      else setScenes(items=>items.filter(scene=>String(scene.id)!==id))
      setNotice('场次已删除')
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'场次删除失败')}
  }
  const reloadScene=async(id:string)=>{
    const projectId=activeProjectIdRef.current
    const episodeId=isEpisodicProject?selectedEpisodeId:null
    if(isEpisodicProject){
      if(!episodeId)return null
      const result=await api.scenes(episodeId)
      if(activeProjectIdRef.current!==projectId||selectedEpisodeId!==episodeId)return null
      setScenes(result.scenes)
      const scene=result.scenes.find(item=>String(item.id)===id)
      return scene?{id:String(scene.id),heading:String(scene.heading??''),plain_text:String(scene.plain_text??''),content_json:scene.content_json??{},updated_at:String((scene as Record<string,unknown>).updated_at??'')}:null
    }
    if(!projectId)return null
    const result=await api.screenplayScenes(projectId)
    if(activeProjectIdRef.current!==projectId)return null
    setProjectScenes(result.scenes)
    const scene=result.scenes.find(item=>item.id===id)
    return scene?{id:scene.id,heading:scene.heading,plain_text:scene.plain_text,content_json:scene.content_json,updated_at:scene.updated_at}:null
  }
  const updateSceneText=async(id:string,html:string,plainText:string,expectedUpdatedAt:string):Promise<string>=>{
    const projectId=activeProjectIdRef.current
    const episodeId=isEpisodicProject?selectedEpisodeId:null
    const r=await api.updateScene(id,{contentJson:{html},plainText},expectedUpdatedAt)
    if(activeProjectIdRef.current===projectId){
      setScenes(items=>items.map(scene=>scene.id===id?{...scene,content_json:{html},plain_text:plainText,updated_at:r.scene.updated_at}:scene))
      setProjectScenes(items=>items.map(scene=>scene.id===id?{...scene,content_json:{html},plain_text:plainText,updated_at:r.scene.updated_at}:scene))
      void api.structureSummary(projectId).then(summary=>{
        if(activeProjectIdRef.current===projectId&&(!episodeId||selectedEpisodeId===episodeId))setStructureSummary(summary)
      }).catch(()=>undefined)
    }
    return String(r.scene.updated_at??'')
  }
  const copyLocalMaterialDraft=async()=>{
    if(!editor)return
    try{await navigator.clipboard.writeText(editor.getText());setNotice('本地材料稿已复制，请先妥善保存。')}
    catch{setNotice('浏览器未允许剪贴板访问，请在编辑区选中正文并手动复制。')}
  }
  const reloadCloudMaterial=async()=>{
    const projectId=activeProjectIdRef.current
    const targetMaterialId=materialId
    if(!projectId||!targetMaterialId||!editor)return
    if(!(await confirmAction('载入云端材料','这将用云端最新版本替换当前本地材料稿。建议先复制本地稿，再继续。','载入云端版本')))return
    const loadRequestId=materialLoadRequestRef.current
    const isCurrent=()=>activeProjectIdRef.current===projectId&&currentMaterialIdRef.current===targetMaterialId&&materialLoadRequestRef.current===loadRequestId
    setSuppressSave(true)
    materialSuppressRef.current=true
    setSaved('saving')
    try{
      await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
      if(!isCurrent())return
      await materialSaveQueuesRef.current.get(targetMaterialId)?.catch(()=>undefined)
      if(!isCurrent())return
      const result=await api.materials(projectId)
      if(!isCurrent())return
      const latest=result.materials.find(item=>item.id===targetMaterialId)
      if(!latest)throw new Error('云端材料已不存在，请刷新项目后重试。')
      const html=initialMaterialContent(latest)
      await deleteDraft(targetMaterialId)
      if(!isCurrent())return
      editor.commands.setContent(html)
      setMaterials(items=>items.map(item=>item.id===targetMaterialId?latest:item))
      materialUpdatedAtByIdRef.current.set(targetMaterialId,latest.updated_at)
      materialTargetsRef.current.set(targetMaterialId,{min:latest.target_min_words??0,max:latest.target_max_words??0})
      materialConflictIdsRef.current.delete(targetMaterialId)
      const resolvedRevision=materialRevisionCounterRef.current+1
      materialRevisionCounterRef.current=resolvedRevision
      materialRevisionsRef.current.set(targetMaterialId,resolvedRevision)
      materialSavedRevisionsRef.current.set(targetMaterialId,resolvedRevision)
      setMaterialUpdatedAt(latest.updated_at)
      setTargetMinWords(latest.target_min_words??0)
      setWordTarget(latest.target_max_words??0)
      setEditorRevision(n=>n+1)
      setMaterialConflictMessage('')
      setSaved('saved')
      setNotice('已载入云端最新版本，本地冲突稿已替换。')
    }catch(error){
      if(!isCurrent())return
      const message=error instanceof Error?error.message:'载入云端材料失败'
      materialConflictIdsRef.current.add(targetMaterialId)
      setMaterialConflictMessage(message)
      setNotice(message)
      setSaved('conflict')
    }finally{
      if(isCurrent()){
        materialSuppressRef.current=false
        setSuppressSave(false)
      }
    }
  }
  const updateStoryboardShot=(id:string,key:keyof Omit<StoryboardShot,'id'>,value:string)=>{
    const next=storyboardShots.map(item=>item.id===id?{...item,[key]:value}:item)
    storyboardDirtyRef.current=true
    storyboardRevisionRef.current++
    setSaved('saving')
    setStoryboardShots(next)
    void saveDraft(materialId,{shots:next}).catch(()=>setSaved('offline'))
  }
  const saveStoryboard=async()=>{
    const targetMaterial=activeMaterial
    const projectId=activeProjectIdRef.current
    if(!targetMaterial||!projectId||targetMaterial.material_type!=='分镜头脚本')return
    const rows=storyboardShots.map((shot,index)=>({...shot,shotNumber:shot.shotNumber.trim()||String(index+1).padStart(3,'0')}))
    const revision=storyboardRevisionRef.current
    const plain=rows.map(shot=>[shot.shotNumber,shot.duration,shot.shotSize,shot.angle,shot.movement,shot.content,shot.lighting,shot.sound,shot.lens,shot.notes].join(' | ')).join('\n')
    try{
      setSaved('saving')
      const expected=materialUpdatedAtByIdRef.current.get(targetMaterial.id)??targetMaterial.updated_at
      const result=await api.updateMaterial(targetMaterial.id,{v:3,kind:'storyboard',shots:rows},plain,expected,targetMaterial.target_min_words??0,targetMaterial.target_max_words??0)
      if(activeProjectIdRef.current!==projectId||materialId!==targetMaterial.id)return
      materialUpdatedAtByIdRef.current.set(targetMaterial.id,result.material.updated_at)
      setMaterials(items=>items.map(item=>item.id===targetMaterial.id?{...item,content_json:{v:3,kind:'storyboard',shots:rows},plain_text:plain,updated_at:result.material.updated_at}:item))
      setMaterialUpdatedAt(result.material.updated_at)
      if(storyboardRevisionRef.current===revision){
        storyboardDirtyRef.current=false
        await deleteDraft(targetMaterial.id).catch(()=>undefined)
        setSaved('saved')
      }else setSaved('saving')
    }catch(error){
      setSaved('error')
      setNotice(error instanceof Error?error.message:'分镜头表保存失败；本地草稿仍保留，请重试')
    }
  }
  const exportStoryboardCsv=()=>{
    const rows=storyboardShots.filter(shot=>Object.entries(shot).some(([key,value])=>key!=='id'&&String(value).trim()))
    if(!rows.length){setNotice('请先填写至少一条镜头记录，再导出表格');return}
    const headers=['镜号','时长（秒）','景别','拍摄角度','运动方式','画面内容 / 调度','光线 / 影调','声音设计','镜头 / 焦段','备注']
    const values=rows.map(shot=>[shot.shotNumber,shot.duration,shot.shotSize,shot.angle,shot.movement,shot.content,shot.lighting,shot.sound,shot.lens,shot.notes])
    const csv=[headers,...values].map(row=>row.map(value=>'"'+String(value??'').replace(/"/g,'""')+'"').join(',')).join('\r\n')
    const blob=new Blob(['\ufeff'+csv],{type:'text/csv;charset=utf-8'})
    const url=URL.createObjectURL(blob),anchor=document.createElement('a')
    anchor.href=url;anchor.download=(active?.title??'项目')+'-分镜头脚本.csv';anchor.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  }
  useEffect(()=>{
    if(view!=='storyboard'||activeMaterial?.material_type!=='分镜头脚本'||!storyboardDirtyRef.current)return
    const timer=window.setTimeout(()=>{void saveStoryboard()},850)
    return()=>window.clearTimeout(timer)
  },[storyboardShots,activeMaterial?.id,view])

  const saveEpisode=async()=>{
    const episodeId=selectedEpisodeId
    const projectId=activeProjectIdRef.current
    if(!episodeId||!projectId)return
    try{
      const r=await api.updateEpisode(episodeId,{title:episodeDraft.title,synopsis:episodeDraft.synopsis,outline:episodeDraft.outline,targetWords:Math.max(0,Number(episodeDraft.targetWords)||0),durationSeconds:episodeDraft.durationMinutes.trim()?Math.max(0,Number(episodeDraft.durationMinutes)||0)*60:null,coreConflict:episodeDraft.coreConflict,endingHook:episodeDraft.endingHook})
      if(activeProjectIdRef.current!==projectId||selectedEpisodeId!==episodeId)return
      setEpisodes(items=>items.map(ep=>ep.id===episodeId?{...ep,...r.episode}:ep))
      try{const summary=await api.structureSummary(projectId);if(activeProjectIdRef.current!==projectId||selectedEpisodeId!==episodeId)return;setStructureSummary(summary)}catch{if(activeProjectIdRef.current===projectId&&selectedEpisodeId===episodeId)setNotice('本集资料已保存，统计数据暂时无法刷新');return}
      setNotice('本集资料已保存')
    }catch(e){if(activeProjectIdRef.current===projectId&&selectedEpisodeId===episodeId)setNotice(e instanceof Error?e.message:'本集资料保存失败')}
  }
  const saveCharacter=async()=>{
    const characterId=selectedCharacterId
    const projectId=activeProjectIdRef.current
    if(!characterId||!projectId)return
    try{
      const patch={...characterDraft,aliases:characterDraft.aliases.split(/[、,，]/).map(x=>x.trim()).filter(Boolean)}
      const r=await api.updateCharacter(characterId,patch)
      if(activeProjectIdRef.current!==projectId||selectedCharacterId!==characterId)return
      setCharacters(items=>items.map(x=>x.id===characterId?r.character:x))
      setNotice('人物档案已保存')
    }catch(e){if(activeProjectIdRef.current===projectId&&selectedCharacterId===characterId)setNotice(e instanceof Error?e.message:'人物档案保存失败')}
  }
  const addCharacterRelation=async()=>{
    const projectId=activeProjectIdRef.current
    if(!projectId||!relationFrom||!relationTo||!relationType.trim()){
      setNotice('请先选择关系双方，并填写关系类型')
      return
    }
    if(relationFrom===relationTo){setNotice('人物不能与自己建立人物关系，请重新选择关联人物');return}
    const duplicate=relations.some(item=>
      String(item.from_character_id??item.from_id??'')===relationFrom&&
      String(item.to_character_id??item.to_id??'')===relationTo&&
      String(item.relation_type??'')===relationType
    )
    if(duplicate){setNotice('这条人物关系已经存在');return}
    try{
      await api.createCharacterRelation(projectId,relationFrom,relationTo,relationType,relationDescription.trim())
      if(activeProjectIdRef.current!==projectId)return
      const r=await api.characterRelations(projectId)
      if(activeProjectIdRef.current!==projectId)return
      setRelations(r.relations)
      setRelationDescription('')
      setNotice('人物关系已保存')
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'人物关系保存失败')}
  }
  const removeCharacterRelation=async(id:string)=>{
    const projectId=activeProjectIdRef.current
    if(!(await confirmAction('删除人物关系','确定删除这条人物关系吗？','删除关系'))||activeProjectIdRef.current!==projectId)return
    try{await api.deleteCharacterRelation(id);if(activeProjectIdRef.current===projectId)setRelations(items=>items.filter(x=>x.id!==id))}
    catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'关系删除失败')}
  }
  const createPlotThread=async()=>{
    const projectId=activeProjectIdRef.current
    if(!projectId||!threadTitle.trim())return
    try{
      const r=await api.createPlotThread(projectId,threadTitle.trim(),threadDescription,{characterId:threadCharacterId||null,plantedSceneId:threadPlantedSceneId||null,expectedPayoffSceneId:threadExpectedSceneId||null,actualPayoffSceneId:threadActualSceneId||null})
      if(activeProjectIdRef.current!==projectId)return
      setThreads(items=>[r.thread,...items]);setThreadTitle('');setThreadDescription('');setThreadCharacterId('');setThreadPlantedSceneId('');setThreadExpectedSceneId('');setThreadActualSceneId('');setNotice('伏笔已建立')
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'伏笔创建失败')}
  }
  const changeThreadStatus=async(id:string,status:string)=>{
    const projectId=activeProjectIdRef.current
    try{const r=await api.updatePlotThread(id,{status});if(activeProjectIdRef.current!==projectId)return;setThreads(items=>items.map(x=>x.id===id?r.thread:x));setNotice('伏笔状态已更新')}
    catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'伏笔状态更新失败')}
  }
  const updateThreadReference=async(id:string,field:'characterId'|'plantedSceneId'|'expectedPayoffSceneId'|'actualPayoffSceneId',value:string)=>{
    const projectId=activeProjectIdRef.current
    try{
      const r=await api.updatePlotThread(id,{[field]:value||null})
      if(activeProjectIdRef.current!==projectId)return
      setThreads(items=>items.map(x=>x.id===id?{...x,...r.thread}:x))
      setNotice('伏笔关联已保存')
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'伏笔关联保存失败')}
  }
  const removeThread=async(id:string)=>{
    const projectId=activeProjectIdRef.current
    if(!(await confirmAction('删除伏笔记录','确定删除这条伏笔记录吗？','删除伏笔'))||activeProjectIdRef.current!==projectId)return
    try{await api.deletePlotThread(id);if(activeProjectIdRef.current===projectId)setThreads(items=>items.filter(x=>x.id!==id))}
    catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'伏笔删除失败')}
  }
  const openWorkflowStage=async(type:string)=>{
    const projectId=activeProjectIdRef.current
    if(!projectId)return
    const existing=materials.find(item=>item.material_type===type)
    if(existing){
      currentMaterialIdRef.current=existing.id
      setMaterialId(existing.id)
      transitionView(getWorkflowView(type))
      return
    }
    try{
      const result=await api.createMaterial(projectId,type,type)
      if(activeProjectIdRef.current!==projectId)return
      setMaterials(items=>items.some(item=>item.id===result.material.id)?items:[...items,result.material])
      currentMaterialIdRef.current=result.material.id
      setMaterialId(result.material.id)
      transitionView(getWorkflowView(type))
      setNotice('已建立'+type+'材料，可以开始创作')
    }catch(error){
      if(activeProjectIdRef.current===projectId)setNotice(error instanceof Error?error.message:'创建创作阶段失败')
    }
  }
  const createCharacter=async()=>{
    const projectId=activeProjectIdRef.current
    if(!projectId)return
    const name=await promptValue('新增人物','填写人物姓名。建立后可继续补充完整人物小传。','','建立人物')
    if(!name?.trim()||activeProjectIdRef.current!==projectId)return
    const normalized=name.trim()
    const existing=characters.find(item=>String(item.name??'').trim()===normalized)
    if(existing){setSelectedCharacterId(String(existing.id));setNotice('该人物已经存在，已定位到现有人物档案');return}
    try{
      const r=await api.createCharacter(projectId,normalized)
      if(activeProjectIdRef.current!==projectId)return
      setCharacters(items=>items.some(item=>String(item.id)===String(r.character.id))?items:[...items,r.character])
      setSelectedCharacterId(String(r.character.id))
      setNotice(`已建立人物档案：${normalized}。请补充人物欲望、需求、缺陷与人物弧光。`)
    }catch(e){if(activeProjectIdRef.current===projectId)setNotice(e instanceof Error?e.message:'人物创建失败')}
  }
  const saveVersion=async()=>{
    const targetMaterialId=materialId
    const projectId=activeProjectIdRef.current
    const targetEditor=editor
    const targetMaterial=activeMaterial
    const targetMin=targetMinWords
    const targetMax=wordTarget
    if(!targetMaterialId||!projectId||!targetEditor||!targetMaterial)return
    const isCurrent=()=>activeProjectIdRef.current===projectId&&currentMaterialIdRef.current===targetMaterialId
    try{
      const r=await api.revisions(targetMaterialId)
      if(!isCurrent())return
      const label=await promptValue('保存创作版本','为当前正文命名，便于后续对比和恢复。',`修改稿 ${r.revisions.length+1}`,'保存版本')
      if(!label?.trim()||!isCurrent())return
      await (materialSaveQueuesRef.current.get(targetMaterialId)??Promise.resolve()).catch(()=>undefined)
      if(!isCurrent())return
      const html=targetEditor.getHTML()
      const plain=targetEditor.getText()
      const expectedUpdatedAt=materialUpdatedAtByIdRef.current.get(targetMaterialId)??targetMaterial.updated_at
      const saved=await api.updateMaterial(targetMaterialId,{html},plain,expectedUpdatedAt,targetMin,targetMax)
      materialUpdatedAtByIdRef.current.set(targetMaterialId,saved.material.updated_at)
      materialTargetsRef.current.set(targetMaterialId,{min:targetMin,max:targetMax})
      materialSavedRevisionsRef.current.set(targetMaterialId,materialRevisionsRef.current.get(targetMaterialId)??0)
      const created=await api.createRevision(targetMaterialId,label.trim(),'编剧手动保存版本')
      if(isCurrent()){
        setMaterialUpdatedAt(saved.material.updated_at)
        setNotice(`已保存版本：${created.revision.version_label}`)
      }
    }catch(e){if(isCurrent())setNotice(e instanceof Error?e.message:'版本保存失败')}
  }
  const exportXiaYanSubmission=async()=>{
    const projectId=activeId,projectTitle=active?.title
    if(!projectId||!projectTitle||active?.project_type!=='电影')return
    const synopsisMaterial=materials.find(item=>item.material_type==='投稿梗概（300—500字）')
    if(!synopsisMaterial){setNotice('当前项目缺少“投稿梗概（300—500字）”材料，请先新增该材料。');return}
    try{
      const synopsisResult=await api.material(synopsisMaterial.id)
      const synopsis=synopsisResult.material.plain_text.trim()
      const count=synopsis.replace(/\s/g,'').length
      if(count<300||count>500){
        setNotice('投稿梗概目前为 '+count+' 字；夏衍杯征集启事要求 300—500 字。请先补齐或精简“投稿梗概（300—500字）”材料。')
        currentMaterialIdRef.current=synopsisMaterial.id;setMaterialId(synopsisMaterial.id);transitionView('editor')
        return
      }
      const screenplay=await screenplayRepository.load(projectId)
      if(!screenplay.scenes.length){setNotice('整部剧本尚无已保存场次正文，暂不能生成投稿准备版');return}
      const {exportScreenplayDocx}=await import('./lib/exportDocx')
      if(activeProjectIdRef.current!==projectId)return
      await exportScreenplayDocx(screenplay.html,projectTitle,'电影文学剧本',synopsis)
      if(activeProjectIdRef.current===projectId){const scriptCount=screenplay.scenes.reduce((total,scene)=>total+String(scene.plain_text??'').replace(/\\s/g,'').length,0);setNotice(scriptCount<25000||scriptCount>50000?'已生成排版预览，但正文当前 '+scriptCount+' 字，尚未满足夏衍杯 2.5 万—5 万字要求；请补足或精简后再投稿。':'已生成投稿准备版 DOCX：剧名页、300—500 字梗概、剧本正文。请按当届征集启事复核后投稿。')}
    }catch(error){if(activeProjectIdRef.current===projectId)setNotice(error instanceof Error?error.message:'投稿准备版导出失败')}
  }
  const exportCanonicalScreenplay=async(format:'docx'|'pdf'|'txt')=>{
    const projectId=activeId
    const projectTitle=active?.title
    if(!projectId||!projectTitle)return
    const printWindow=format==='pdf'?window.open('about:blank','_blank'):undefined
    if(format==='pdf'&&!printWindow){setNotice('浏览器阻止了打印窗口，请允许本站打开弹窗后重试。');return}
    const isCurrent=()=>activeProjectIdRef.current===projectId
    try{
      const screenplay=await screenplayRepository.load(projectId)
      if(!isCurrent()){printWindow?.close();return}
      if(!screenplay.scenes.length){printWindow?.close();setNotice('当前项目还没有已保存的场次正文，暂不能导出整部剧本');return}
      const title='文学剧本'
      if(format==='docx'){const {exportScreenplayDocx}=await import('./lib/exportDocx');if(!isCurrent())return;await exportScreenplayDocx(screenplay.html,title,projectTitle)}
      else if(format==='pdf')printScreenplay(screenplay.html,title,projectTitle,printWindow)
      else{
        const blob=new Blob(['\ufeff'+screenplay.plainText],{type:'text/plain;charset=utf-8'})
        const url=URL.createObjectURL(blob)
        const anchor=document.createElement('a')
        anchor.href=url;anchor.download=projectTitle+'-文学剧本.txt';anchor.click()
        URL.revokeObjectURL(url)
      }
      if(isCurrent())setNotice('已按场次目录导出云端已保存的整部剧本文本')
    }catch(e){printWindow?.close();if(isCurrent())setNotice(e instanceof Error?e.message:'整部剧本导出失败')}
  }
  const exportDocx=async()=>{
    const targetEditor=editor
    const targetMaterial=activeMaterial
    const targetProject=active
    const projectId=activeId
    const materialKey=materialId
    if(!targetEditor||!targetMaterial||!targetProject||!projectId||!materialKey)return
    const html=targetEditor.getHTML()
    const isCurrent=()=>activeProjectIdRef.current===projectId&&currentMaterialIdRef.current===materialKey
    try{const {exportScreenplayDocx}=await import('./lib/exportDocx');if(!isCurrent())return;await exportScreenplayDocx(html,targetMaterial.title,targetProject.title);if(isCurrent())setNotice('DOCX 文件已生成')}
    catch(e){if(isCurrent())setNotice(e instanceof Error?e.message:'DOCX 导出失败')}
  }
  const exportPdf=()=>{
    if(!editor||!activeMaterial||!active)return
    try{printScreenplay(editor.getHTML(),activeMaterial.title,active.title)}
    catch(e){setNotice(e instanceof Error?e.message:'打印窗口打开失败')}
  }
  const exportTxt=()=>{
    const text=editor?.getText()??''
    const blob=new Blob(['\ufeff'+text],{type:'text/plain;charset=utf-8'})
    const url=URL.createObjectURL(blob);const a=document.createElement('a')
    a.href=url;a.download=(active?.title??'剧本')+'-'+(activeMaterial?.title??'文稿')+'.txt';a.click();URL.revokeObjectURL(url)
  }
  const logout=()=>{setToken(null);setUser(null);setProjects([]);setActiveId('');setMaterials([]);setMaterialId('')}

  if(!authReady)return <div className="loading-screen">正在载入创作空间…</div>
  if(!user)return <AuthPage
    mode={authMode}
    onModeChange={mode=>{setAuthMode(mode);setAuthError('')}}
    email={email}
    onEmailChange={setEmail}
    password={password}
    onPasswordChange={setPassword}
    error={authError}
    busy={authBusy}
    onSubmit={()=>void submitAuth()}
  />

  return <div className="app-shell dashboard-shell">
    <aside className="rail" aria-label="主导航"><div className="brand-mark">在</div><button className={view==='projects'?'rail-btn active':'rail-btn'} title="项目工作台" aria-label="项目工作台" onClick={()=>transitionView('projects')}><LayoutDashboard size={18}/><span>项目</span></button><button className={view==='editor'?'rail-btn active':'rail-btn'} title="剧本创作" aria-label="剧本创作" onClick={()=>transitionView(getWorkflowView(activeMaterial?.material_type??''))}><BookOpen size={18}/><span>创作</span></button><button className={view==='episodes'?'rail-btn active':'rail-btn'} title="分集与场次" aria-label="分集与场次" onClick={()=>transitionView('episodes')}><FilePlus2 size={18}/><span>场次</span></button><button className={view==='threads'?'rail-btn active':'rail-btn'} title="伏笔追踪" aria-label="伏笔追踪" onClick={()=>transitionView('threads')}><GitBranch size={18}/><span>伏笔</span></button><button className={view==='storyboard'?'rail-btn active':'rail-btn'} title="分镜头创作" aria-label="分镜头创作" onClick={()=>{const m=materials.find(item=>item.material_type==='分镜头脚本');if(m){currentMaterialIdRef.current=m.id;setMaterialId(m.id);transitionView('storyboard')}else{setNewMaterialType('分镜头脚本');setShowNewMaterial(true)}}}><Clapperboard size={18}/><span>分镜</span></button>{user?.role==='admin'&&<button className={view==='admin'?'rail-btn active':'rail-btn'} title="用户管理" aria-label="用户管理" onClick={()=>transitionView('admin')}><Users size={18}/><span>用户</span></button>}<div className="rail-spacer"/><button className={view==='characters'?'rail-btn active':'rail-btn'} title="人物资料" aria-label="人物资料" onClick={()=>transitionView('characters')}><Users size={18}/><span>人物</span></button><button className="rail-btn" title="项目设置" aria-label="项目设置" onClick={openProjectSettings} disabled={!activeId}><Settings2 size={18}/><span>设置</span></button><button className="rail-btn" title="退出登录" aria-label="退出登录" onClick={logout}><LogOut size={18}/><span>退出</span></button></aside>
    <aside className="sidebar"><div className="sidebar-head"><div><span className="eyebrow">SCREENWRITER PRESENCE</span><h1>编剧在场</h1></div></div><div className="workspace-label">创作空间</div><div className="side-nav"><button className={view==='projects'?'side-link selected':'side-link'} onClick={()=>transitionView('projects')}><FolderOpen size={16}/> 全部项目 <span>{projects.length}</span></button></div><div className="project-head"><span>最近项目</span><button className="tiny-btn" onClick={()=>setShowNew(true)} title="新建项目"><Plus size={16}/></button></div><div className="project-list">{projects.map(p=><button key={p.id} className={activeId===p.id?'project-item current':'project-item'} onClick={()=>{setActiveId(p.id);setWordTarget(p.target_words||10000);transitionView('editor')}}><span className="project-icon">{p.project_type==='电影'?'影':'剧'}</span><span className="project-copy"><b>{p.title}</b><small>{p.project_type} · {new Date(p.updated_at).toLocaleDateString('zh-CN')}</small></span><span className="project-dot"/></button>)}</div><div className="sidebar-bottom"><div className="storage-card"><div className="storage-top"><span>账户</span><span className="local-pill">{user.email}</span></div><p>本地草稿与云端项目分别保存</p><div className="storage-track"><i/></div></div><div className="producer">晋师在场出品 <span>© 2026</span></div></div></aside>
    <main className="main-area"><header className="topbar"><div className="breadcrumbs">项目 / <b>{active?.title??'项目工作台'}</b></div><div className="top-actions"><span className="save-state">{saved==='saved'?<><Check size={14}/> 云端已同步</>:saved==='saving'?'正在保存…':saved==='conflict'?'同步冲突：需处理':saved==='error'?'保存失败：查看提示':'本地保存 / 待同步'}</span><button className="outline-btn" onClick={()=>void refreshProjects()}><Cloud size={15}/> 刷新项目</button></div></header>
      {view!=='editor'&&notice&&<div className="global-notice" role="status" aria-live="polite"><span>{notice}</span><button type="button" className="tiny-btn" aria-label="关闭提示" onClick={()=>setNotice('')}>×</button></div>}
      {view==='episodes'?<section className="projects-page episodes-page"><div className="page-intro"><div><span className="eyebrow">EPISODES & SCENES</span><h2>分集与场次</h2><p>{active?.title??'请选择项目'} · 以全剧—单集—场次结构组织连续剧和微短剧创作。</p></div><div className="page-actions"><input ref={importScriptInputRef} type="file" accept=".docx,.fdx,.txt,.fountain" style={{display:'none'}} onChange={event=>void importScriptFile(event.target.files?.[0]??null)}/><button className="outline-btn" disabled={!activeId||importingScript} onClick={()=>importScriptInputRef.current?.click()}><FilePlus2 size={14}/> {importingScript?'正在导入…':'导入剧本'}</button><button className="outline-btn" disabled={!activeId} onClick={()=>void exportCanonicalScreenplay('docx')}><Download size={14}/> 导出整部 DOCX</button>{active?.project_type==='电影'&&<button className="outline-btn" disabled={!activeId} onClick={()=>void exportXiaYanSubmission()}><Download size={14}/> 夏衍杯投稿准备版</button>}<button className="outline-btn" disabled={!activeId} onClick={()=>void exportCanonicalScreenplay('pdf')}>PDF / 打印</button><button className="outline-btn" disabled={!activeId} onClick={()=>void exportCanonicalScreenplay('txt')}>TXT</button><button className="primary-btn" disabled={!activeId||!['电视剧','网络剧','网络微短剧'].includes(active?.project_type??'')} onClick={()=>void createEpisodes()}><Plus size={16}/> 批量创建剧集</button></div></div>{active?.project_type==='电影'&&<div className="submission-format-note">夏衍杯（2026 年第二十一届）要求完整中文电影剧本 2.5 万—5 万字、Word 文档、剧名页和 300—500 字梗概，并须匿名。启事未统一规定字体、字号和行距；本平台采用宋体 12pt、A4、约 1.5 倍行距及页码作为排版预设，并非主办方发布的唯一官方版式。</div>}{structureSummary&&<div className="structure-summary-panel"><div className="structure-summary-head"><div><span className="eyebrow">ACTUAL STRUCTURE</span><b>全剧实际创作进度</b></div><span>按已保存场次正文统计，不套用固定比例</span></div><div className="structure-total-metrics"><div><small>实际字数</small><b>{structureSummary.totals.actual_words.toLocaleString()}</b></div><div><small>目标字数</small><b>{structureSummary.totals.target_words.toLocaleString()}</b></div><div><small>已建立场次</small><b>{structureSummary.totals.scenes_count}</b></div><div><small>剧集数量</small><b>{structureSummary.episodes.length}</b></div></div><div className="episode-progress-list">{structureSummary.episodes.map(item=>{const pct=item.target_words>0?Math.round(item.actual_words/item.target_words*100):0;return <div className="episode-progress-row" key={item.id}><span>第 {item.episode_number} 集</span><div className="episode-progress-track"><i style={{width:Math.min(100,pct)+'%'}}/></div><small>{item.actual_words.toLocaleString()} / {item.target_words.toLocaleString()} 字 · {item.scenes_count} 场</small></div>})}</div></div>}<div className="episodes-layout" style={{display:isEpisodicProject?undefined:'none'}}><aside className="episodes-list"><div className="panel-title">剧集目录 <span>{episodes.length} 集</span></div>{episodes.map((ep,i)=><button key={String(ep.id)} className={selectedEpisodeId===ep.id?'episode-item selected':'episode-item'} onClick={()=>setSelectedEpisodeId(String(ep.id))}><span className="episode-no">{String(ep.episode_number??i+1).padStart(2,'0')}</span><span><b>{String(ep.title??'未命名剧集')}</b><small>{Number(ep.target_words??0).toLocaleString()} 字目标</small></span></button>)}{episodesLoading&&<p className="muted">正在加载剧集…</p>}{!episodesLoading&&!episodes.length&&<div className="empty-hint">当前项目尚无剧集。可一次性建立剧集目录，之后逐集补充梗概、大纲和场次。</div>}</aside><div className="episode-detail">{(()=>{const ep=episodes.find(x=>x.id===selectedEpisodeId);return ep?<><div className="episode-detail-head"><div><span className="eyebrow">EPISODE {String(ep.episode_number??'')}</span><h3>{episodeDraft.title||'未命名剧集'}</h3><p>分集梗概、分集大纲、核心冲突与结尾钩子均可独立编辑。</p></div><button className="outline-btn" onClick={()=>void createScene()} disabled={sceneBusy}><Plus size={15}/> 新增场次</button></div><div className="episode-facts"><div><small>目标字数</small><b>{Number(episodeDraft.targetWords??0).toLocaleString()}</b></div><div><small>预计时长</small><b>{episodeDraft.durationMinutes?episodeDraft.durationMinutes+' 分钟':'待设置'}</b></div><div><small>场次数</small><b>{scenes.length}</b></div></div><div className="episode-writing-fields"><label>本集标题<input value={episodeDraft.title??''} onChange={e=>setEpisodeDraft(d=>({...d,title:e.target.value}))}/></label><label>目标字数<input type="number" min="0" value={episodeDraft.targetWords??'0'} onChange={e=>setEpisodeDraft(d=>({...d,targetWords:e.target.value}))}/></label><label>预计时长（分钟）<input type="number" min="0" value={episodeDraft.durationMinutes??''} onChange={e=>setEpisodeDraft(d=>({...d,durationMinutes:e.target.value}))}/></label><label className="wide">分集梗概<textarea value={episodeDraft.synopsis??''} onChange={e=>setEpisodeDraft(d=>({...d,synopsis:e.target.value}))}/></label><label className="wide">分集大纲<textarea value={episodeDraft.outline??''} onChange={e=>setEpisodeDraft(d=>({...d,outline:e.target.value}))}/></label><label>本集核心冲突<textarea value={episodeDraft.coreConflict??''} onChange={e=>setEpisodeDraft(d=>({...d,coreConflict:e.target.value}))}/></label><label>结尾悬念 / 钩子<textarea value={episodeDraft.endingHook??''} onChange={e=>setEpisodeDraft(d=>({...d,endingHook:e.target.value}))}/></label><button className="outline-btn" onClick={()=>void saveEpisode()}><Save size={14}/> 保存本集资料</button></div><div className="scene-list-head"><b>场次目录与正文</b><span>场次内容独立保存，支持语义化剧本元素</span></div>{scenes.map((scene,i)=><article className="episode-scene" key={String(scene.id)}><div className="episode-scene-title"><span>{String(i+1).padStart(2,'0')}</span><b>{String(scene.heading??scene.location??'未命名场景')}</b><div className="scene-row-actions"><button type="button" title="上移场次" disabled={i===0} onClick={()=>void reorderScenes(selectedEpisodeId,i,-1)}><ArrowUp size={13}/></button><button type="button" title="下移场次" disabled={i===scenes.length-1} onClick={()=>void reorderScenes(selectedEpisodeId,i,1)}><ArrowDown size={13}/></button><button type="button" title="删除场次" onClick={()=>void removeScene(String(scene.id),selectedEpisodeId)}><Trash2 size={13}/></button></div></div><SceneComposer scene={{id:String(scene.id),heading:String(scene.heading??''),plain_text:String(scene.plain_text??''),content_json:(scene.content_json??{}) as Record<string,unknown>,updated_at:String(scene.updated_at??'')}} onSave={updateSceneText} onReload={reloadScene} onConfirm={confirmAction}/></article>)}{!scenes.length&&<div className="empty-hint">本集尚未建立场次。点击“新增场次”开始规划。</div>}</>:<div className="empty-state">先批量创建剧集，再选择某一集管理场次。</div>})()}</div></div>{!isEpisodicProject&&<><div className="import-format-note">支持 DOCX、FDX、TXT、Fountain。导入会按场次拆分为可编辑结构；复杂 Word 样式、分页和批注不会原样保留，导入后请检查场次与人物对白。</div><div className="project-scene-workspace"><div className="episode-detail-head"><div><span className="eyebrow">FEATURE SCREENPLAY</span><h3>整部剧本 · 场次目录</h3><p>电影、短片及纪录片使用项目级场次结构；正文只保存在场次记录中。</p></div><button className="primary-btn" onClick={()=>void createProjectScene()} disabled={!activeId||sceneBusy}><Plus size={15}/> 新增场次</button></div><div className="scene-list-head"><b>场次目录与正文</b><span>{projectScenes.length} 场 · 按场次顺序组成整部剧本</span></div>{projectScenes.map((scene,i)=><article className="episode-scene" key={scene.id}><div className="episode-scene-title"><span>{String(i+1).padStart(2,'0')}</span><b>{scene.heading||scene.location||'未命名场景'}</b><div className="scene-row-actions"><button type="button" title="上移场次" disabled={i===0} onClick={()=>void reorderScenes(null,i,-1)}><ArrowUp size={13}/></button><button type="button" title="下移场次" disabled={i===projectScenes.length-1} onClick={()=>void reorderScenes(null,i,1)}><ArrowDown size={13}/></button><button type="button" title="删除场次" onClick={()=>void removeScene(scene.id,null)}><Trash2 size={13}/></button></div></div><SceneComposer scene={{id:scene.id,heading:scene.heading,plain_text:scene.plain_text,content_json:scene.content_json,updated_at:scene.updated_at}} onSave={updateSceneText} onReload={reloadScene} onConfirm={confirmAction}/></article>)}{!projectScenes.length&&<div className="empty-hint">当前项目尚无场次。点击“新增场次”建立整部剧本的第一个场景。</div>}</div></>}</section>:view==='characters'?<section className="projects-page"><div className="page-intro"><div><span className="eyebrow">CHARACTER DATABASE</span><h2>人物资料库</h2><p>{active?.title??'请选择项目'} · 统一管理人物设定，减少跨材料、跨集的人物信息不一致。</p></div><button className="primary-btn" disabled={!activeId} onClick={()=>void createCharacter()}><Plus size={16}/> 新增人物</button></div><div className="character-grid">{characters.map((ch,i)=><button type="button" className={selectedCharacterId===ch.id?'character-card selected':'character-card'} key={String(ch.id??i)} onClick={()=>setSelectedCharacterId(String(ch.id))}><div className="character-card-top"><span className="project-icon large">人</span><span className="eyebrow">CHARACTER / {String(i+1).padStart(2,'0')}</span></div><h3>{String(ch.name??'未命名人物')}</h3><p>{String(ch.identity||ch.occupation||'尚未填写身份信息')}</p><div className="character-meta"><span>年龄：{String(ch.age_text||'待补充')}</span><span>人物弧光：{String(ch.arc||'待补充')}</span></div></button>)}</div>{charactersLoading&&<div className="empty-state">正在读取人物资料…</div>}{!charactersLoading&&!characters.length&&<div className="empty-state">当前项目还没有人物档案。建立人物后，可逐步补充身份、背景、欲望、缺陷与人物弧光。</div>}{!!characters.length&&<div className="character-workspace"><div className="character-editor"><div className="panel-title">人物设定 <span>编辑后点击保存</span></div><div className="character-fields">{[['name','姓名'],['aliases','别名（用顿号分隔）'],['ageText','年龄'],['identity','身份'],['occupation','职业'],['appearance','外貌'],['personality','性格'],['background','人物背景'],['desire','核心欲望'],['need','内在需求'],['flaw','人物缺陷'],['secret','人物秘密'],['arc','人物弧光'],['notes','其他备注']].map(([key,label])=><label key={key}>{label}{['appearance','personality','background','desire','need','flaw','secret','arc','notes'].includes(key)?<textarea value={characterDraft[key]??''} onChange={e=>setCharacterDraft(d=>({...d,[key]:e.target.value}))}/>:<input value={characterDraft[key]??''} onChange={e=>setCharacterDraft(d=>({...d,[key]:e.target.value}))}/>}</label>)}</div><div className="character-editor-footer"><span>人物设定用于统一人物动机、行为逻辑与跨集连续性；保存后可在关系区建立人物之间的联系。</span><button className="primary-btn" onClick={()=>void saveCharacter()} disabled={!String(characterDraft.name??'').trim()}><Save size={14}/> 保存人物档案</button></div></div><div className="relations-panel"><div className="panel-title">人物关系 <span>{relations.length} 条</span></div><div className="relation-form"><select value={relationFrom} onChange={e=>setRelationFrom(e.target.value)}><option value="">选择人物</option>{characters.map(c=><option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select><select value={relationType} onChange={e=>setRelationType(e.target.value)}><option>亲属</option><option>恋人</option><option>夫妻</option><option>朋友</option><option>同事</option><option>上下级</option><option>对立</option><option>师徒</option><option>其他</option></select><select value={relationTo} onChange={e=>setRelationTo(e.target.value)}><option value="">关联人物</option>{characters.map(c=><option key={String(c.id)} value={String(c.id)}>{String(c.name)}</option>)}</select><input value={relationDescription} onChange={e=>setRelationDescription(e.target.value)} placeholder="关系补充说明（选填）"/><button className="outline-btn" onClick={()=>void addCharacterRelation()}>添加关系</button></div><div className="relation-list">{relations.map(r=><div className="relation-row" key={String(r.id)}><span><b>{String(r.from_name)}</b><i>{String(r.relation_type)}</i><b>{String(r.to_name)}</b></span><small>{String(r.description??'')}</small><button className="tiny-btn" title="删除关系" onClick={()=>void removeCharacterRelation(String(r.id))}><Trash2 size={14}/></button></div>)}</div>{!relations.length&&<div className="empty-hint">为人物建立亲属、合作、对立等关系，形成项目人物关系资料。</div>}</div></div>}</section>:view==='threads'?<section className="projects-page"><div className="page-intro"><div><span className="eyebrow">PLOT THREADS</span><h2>伏笔与情节线索</h2><p>{active?.title??'请选择项目'} · 记录埋设、预期回收与实际回收，避免长篇叙事线索遗失。</p></div></div><div className="thread-create"><input value={threadTitle} onChange={e=>setThreadTitle(e.target.value)} placeholder="伏笔名称，例如：老照片背后的日期"/><input value={threadDescription} onChange={e=>setThreadDescription(e.target.value)} placeholder="伏笔内容与叙事作用（选填）"/><select aria-label="关联人物" value={threadCharacterId} onChange={e=>setThreadCharacterId(e.target.value)}><option value="">关联人物（选填）</option>{characters.map(ch=><option key={String(ch.id)} value={String(ch.id)}>{String(ch.name)}</option>)}</select><select aria-label="埋设场次" value={threadPlantedSceneId} onChange={e=>setThreadPlantedSceneId(e.target.value)}><option value="">埋设场次（选填）</option>{projectScenes.map(sc=><option key={sc.id} value={sc.id}>{sc.episode_number?('第'+sc.episode_number+'集 · '):''}{sc.scene_number} {sc.heading}</option>)}</select><select aria-label="预期回收场次" value={threadExpectedSceneId} onChange={e=>setThreadExpectedSceneId(e.target.value)}><option value="">预期回收场次（选填）</option>{projectScenes.map(sc=><option key={sc.id} value={sc.id}>{sc.episode_number?('第'+sc.episode_number+'集 · '):''}{sc.scene_number} {sc.heading}</option>)}</select><select aria-label="实际回收场次" value={threadActualSceneId} onChange={e=>setThreadActualSceneId(e.target.value)}><option value="">实际回收场次（选填）</option>{projectScenes.map(sc=><option key={sc.id} value={sc.id}>{sc.episode_number?('第'+sc.episode_number+'集 · '):''}{sc.scene_number} {sc.heading}</option>)}</select><button className="primary-btn" onClick={()=>void createPlotThread()} disabled={!threadTitle.trim()}><Plus size={15}/> 新增伏笔</button></div><div className="thread-grid">{threads.map(t=><article className="thread-card" key={String(t.id)}><div className="thread-card-head"><span className="eyebrow">STORY THREAD</span><button className="tiny-btn" title="删除伏笔" onClick={()=>void removeThread(String(t.id))}><Trash2 size={14}/></button></div><h3>{String(t.title)}</h3><p>{String(t.description||'尚未填写伏笔说明')}</p>{(()=>{const person=characters.find(ch=>String(ch.id)===String(t.character_id));const planted=projectScenes.find(sc=>sc.id===String(t.planted_scene_id));const expected=projectScenes.find(sc=>sc.id===String(t.expected_payoff_scene_id));const actual=projectScenes.find(sc=>sc.id===String(t.actual_payoff_scene_id));const sceneLabel=(scene:ApiScene|undefined)=>scene?(scene.episode_number?'第'+scene.episode_number+'集 · ':'')+scene.scene_number+' '+(scene.heading||scene.location):'场次暂不可用';return <div className="thread-link-summary">{person&&<span><b>人物</b>{String(person.name??'未命名人物')}</span>}{planted&&<span><b>埋设</b>{sceneLabel(planted)}</span>}{expected&&<span><b>预期回收</b>{sceneLabel(expected)}</span>}{actual&&<span><b>实际回收</b>{sceneLabel(actual)}</span>}{!person&&!planted&&!expected&&!actual&&<span className="empty-link">尚未关联人物或场次</span>}</div>})()}{String(t.status)==='已回收'&&!t.actual_payoff_scene_id&&<div className="thread-warning">已标记回收，但尚未定位实际回收场次。</div>}{String(t.status)!=='已回收'&&Boolean(t.actual_payoff_scene_id)&&<div className="thread-warning">已填写实际回收场次，请核对当前状态。</div>}<div className="thread-reference-grid">
<label>关联人物<select value={String(t.character_id??'')} onChange={e=>void updateThreadReference(String(t.id),'characterId',e.target.value)}><option value="">暂不关联</option>{characters.map(ch=><option key={String(ch.id)} value={String(ch.id)}>{String(ch.name)}</option>)}</select></label>
<label>埋设场次<select value={String(t.planted_scene_id??'')} onChange={e=>void updateThreadReference(String(t.id),'plantedSceneId',e.target.value)}><option value="">尚未定位</option>{projectScenes.map(sc=><option key={sc.id} value={sc.id}>{sc.episode_number?('第'+sc.episode_number+'集 · '):''}{sc.scene_number} {sc.heading}</option>)}</select></label>
<label>预期回收场次<select value={String(t.expected_payoff_scene_id??'')} onChange={e=>void updateThreadReference(String(t.id),'expectedPayoffSceneId',e.target.value)}><option value="">尚未确定</option>{projectScenes.map(sc=><option key={sc.id} value={sc.id}>{sc.episode_number?('第'+sc.episode_number+'集 · '):''}{sc.scene_number} {sc.heading}</option>)}</select></label>
<label>实际回收场次<select value={String(t.actual_payoff_scene_id??'')} onChange={e=>void updateThreadReference(String(t.id),'actualPayoffSceneId',e.target.value)}><option value="">尚未回收</option>{projectScenes.map(sc=><option key={sc.id} value={sc.id}>{sc.episode_number?('第'+sc.episode_number+'集 · '):''}{sc.scene_number} {sc.heading}</option>)}</select></label>
</div><div className="thread-status-row"><label>当前状态<select value={String(t.status)} onChange={e=>void changeThreadStatus(String(t.id),e.target.value)}><option>已埋设</option><option>待回收</option><option>已回收</option><option>已废弃</option></select></label><small>更新于 {t.updated_at?new Date(String(t.updated_at)).toLocaleDateString('zh-CN'):'刚刚'}</small></div></article>)}</div>{!threads.length&&<div className="empty-state">尚未记录伏笔。建议从关键道具、人物秘密、未解释事件和跨集线索开始建立记录。</div>}</section>
:view==='storyboard'?<section className="projects-page storyboard-page"><div className="page-intro"><div><span className="eyebrow">SHOT LIST / STORYBOARD</span><h2>分镜头创作</h2><p>{active?.title??'请选择项目'} · 以镜头为单位组织拍摄执行表，景别、角度、运动、光线和声音均可选择或自由填写。</p></div><div className="page-actions"><button className="outline-btn" onClick={()=>void exportStoryboardCsv()}><Download size={14}/> 导出 Excel 兼容表格</button><button className="primary-btn" onClick={()=>{const next=[...storyboardShots,emptyShot(storyboardShots.length+1)];storyboardDirtyRef.current=true;storyboardRevisionRef.current++;setSaved('saving');setStoryboardShots(next);void saveDraft(materialId,{shots:next}).catch(()=>setSaved('offline'))}}><Plus size={15}/> 添加镜头</button><button className="primary-btn" onClick={()=>void saveStoryboard()}><Save size={14}/> 保存分镜</button></div></div><div className="storyboard-note">镜头表为独立结构化数据，不是普通文字材料。表格内容保存在当前项目的“分镜头脚本”材料中；CSV 可直接用 Excel / WPS 打开。</div><div className="storyboard-table-wrap"><table className="storyboard-table"><thead><tr>{['镜号','时长（秒）','景别','角度','运动方式','画面内容 / 调度','光线 / 影调','声音设计','镜头 / 焦段','备注','操作'].map(label=><th key={label}>{label}</th>)}</tr></thead><tbody>{storyboardShots.map((shot,index)=><tr key={shot.id}><td><input aria-label="镜号" value={shot.shotNumber} onChange={e=>updateStoryboardShot(shot.id,'shotNumber',e.target.value)}/></td><td><input aria-label="时长（秒）" type="number" min="0" step="0.5" value={shot.duration} onChange={e=>updateStoryboardShot(shot.id,'duration',e.target.value)}/></td><td><input aria-label="景别" list="shot-size-options" value={shot.shotSize} onChange={e=>updateStoryboardShot(shot.id,'shotSize',e.target.value)} placeholder="选择或填写"/></td><td><input aria-label="角度" list="shot-angle-options" value={shot.angle} onChange={e=>updateStoryboardShot(shot.id,'angle',e.target.value)} placeholder="选择或填写"/></td><td><input aria-label="运动方式" list="shot-movement-options" value={shot.movement} onChange={e=>updateStoryboardShot(shot.id,'movement',e.target.value)} placeholder="选择或填写"/></td><td><textarea aria-label="画面内容 / 调度" value={shot.content} onChange={e=>updateStoryboardShot(shot.id,'content',e.target.value)} placeholder="人物动作、构图、画面变化"/></td><td><input aria-label="光线 / 影调" list="shot-light-options" value={shot.lighting} onChange={e=>updateStoryboardShot(shot.id,'lighting',e.target.value)} placeholder="选择或填写"/></td><td><textarea aria-label="声音设计" value={shot.sound} onChange={e=>updateStoryboardShot(shot.id,'sound',e.target.value)} placeholder="同期声、对白、环境声、音乐"/></td><td><input aria-label="镜头 / 焦段" value={shot.lens} onChange={e=>updateStoryboardShot(shot.id,'lens',e.target.value)} placeholder="如 35mm"/></td><td><input aria-label="备注" value={shot.notes} onChange={e=>updateStoryboardShot(shot.id,'notes',e.target.value)}/></td><td><button type="button" className="tiny-btn" title={'删除镜头 '+(index+1)} onClick={()=>{const next=storyboardShots.filter(item=>item.id!==shot.id);storyboardDirtyRef.current=true;storyboardRevisionRef.current++;setSaved('saving');setStoryboardShots(next);void saveDraft(materialId,{shots:next}).catch(()=>setSaved('offline'))}}><Trash2 size={14}/></button></td></tr>)}</tbody></table></div><datalist id="shot-size-options">{['大远景','远景','全景','中景','近景','特写','大特写','空镜'].map(x=><option key={x} value={x}/>)}</datalist><datalist id="shot-angle-options">{['平视','俯拍','仰拍','鸟瞰','主观视角','过肩'].map(x=><option key={x} value={x}/>)}</datalist><datalist id="shot-movement-options">{['固定','推','拉','摇','移','跟','升降','手持','轨道','航拍','变焦'].map(x=><option key={x} value={x}/>)}</datalist><datalist id="shot-light-options">{['自然光','顺光','侧光','逆光','顶光','人工光','混合光','低照度'].map(x=><option key={x} value={x}/>)}</datalist><div className="storyboard-footer"><span>{storyboardShots.length} 个镜头 · 可直接填写，也可从建议值中选择</span><span>{saved==='saving'?'正在保存…':saved==='saved'?'云端已保存':saved==='error'?'保存失败':'有未保存修改'}</span></div></section>:view==='admin'?<section className="projects-page admin-page"><div className="page-intro"><div><span className="eyebrow">PLATFORM ADMINISTRATION</span><h2>用户与账户管理</h2><p>仅平台管理员可访问。封禁会阻止后续请求，踢出登录会立即使该账户现有会话失效。</p></div><button className="outline-btn" onClick={()=>void api.adminUsers().then(result=>setAdminUsers(result.users)).catch(error=>setNotice(error.message))}><Cloud size={14}/> 刷新账户</button></div><div className="admin-summary"><b>{adminUsers.length} 个注册账户</b><span>普通账户默认最多创建 10 个项目；管理员可调整 1–500 个项目配额。</span></div><div className="admin-table-wrap"><table className="admin-table"><thead><tr><th>账户</th><th>角色</th><th>状态</th><th>项目数 / 上限</th><th>注册时间</th><th>操作</th></tr></thead><tbody>{adminUsers.map(account=><tr key={account.id}><td>{account.email}</td><td>{account.role==='admin'?'管理员':'普通用户'}</td><td><span className={account.status==='active'?'admin-status active':'admin-status disabled'}>{account.status==='active'?'正常':'已封禁'}</span></td><td><div className="admin-quota"><b>{account.project_count}</b><span>/</span><input aria-label={account.email+' 项目上限'} type="number" min="1" max="500" value={adminQuotaDrafts[account.id]??String(account.project_limit)} onChange={e=>setAdminQuotaDrafts(items=>({...items,[account.id]:e.target.value}))}/><button className="tiny-btn" title="保存项目上限" onClick={()=>void updateAdminAccount(account.id,{projectLimit:Number(adminQuotaDrafts[account.id])})}>保存</button></div></td><td>{new Date(account.created_at).toLocaleDateString('zh-CN')}</td><td><div className="admin-actions"><button className="outline-btn" onClick={()=>void updateAdminAccount(account.id,{revokeSessions:true})}>踢出登录</button>{account.role!=='admin'&&<button className={account.status==='active'?'danger-btn':'outline-btn'} onClick={()=>void updateAdminAccount(account.id,{status:account.status==='active'?'disabled':'active',revokeSessions:true})}>{account.status==='active'?'封禁':'解除封禁'}</button>}</div></td></tr>)}</tbody></table></div>{adminLoading&&<div className="empty-hint">正在读取账户…</div>}{!adminLoading&&!adminUsers.length&&<div className="empty-state">暂时没有注册账户。</div>}</section>:view==='projects'?<section className="desk-main concept-desk">
  <div className="topline"><div className="greeting">故事，继续发生。<small>每一个项目，都是一段正在发生的创作。</small></div><div className="top-actions"><span className="save-state">{projects.length.toString().padStart(2,'0')} 个项目 · 云端空间</span><button className="quiet-btn" onClick={()=>void refreshProjects()}><Cloud size={14}/> 刷新项目</button><span className="avatar">{(user.email||'在').slice(0,1).toUpperCase()}</span></div></div>
  {(active??[...projects].sort((a,b)=>new Date(b.updated_at).getTime()-new Date(a.updated_at).getTime())[0])&&(()=>{const p=active??[...projects].sort((a,b)=>new Date(b.updated_at).getTime()-new Date(a.updated_at).getTime())[0];return <section className="continue"><div><span className="continue-meta">最近在场 · {p.project_type}</span><h2>{p.title}</h2><p>最近更新于 {new Date(p.updated_at).toLocaleString('zh-CN',{month:'long',day:'numeric',hour:'2-digit',minute:'2-digit'})}</p><span className="resume-line">故事还在继续，回到上一次停下的地方。</span></div><button className="resume-btn" onClick={()=>{setActiveId(p.id);setWordTarget(p.target_words||10000);transitionView('editor')}}>继续创作　↗</button></section>})()}
  <div className="section-head"><div><h3>项目档案</h3><span>选择一个项目，回到它的创作现场。</span></div><span>{projects.length.toString().padStart(2,'0')} / YOUR STORIES</span></div>
  <div className="project-groups">{projectTypes.map(type=>{const items=filtered.filter(p=>p.project_type===type);if(!items.length)return null;const kind=({'电影':'film','电视剧':'series','网络剧':'web-series','网络微短剧':'micro-series','纪录片':'documentary','短片':'short-film','动画':'animation','其他视听项目':'other','分镜头创作':'storyboard'} as Record<string,string>)[type]||'other';return <section className="project-type-group" data-kind={kind} key={type}><header><b>{type}</b><span>{String(items.length).padStart(2,'0')} 个项目</span></header><div className="project-grid">{items.map(p=><button type="button" className="project-card" data-kind={kind} key={p.id} onClick={()=>{setActiveId(p.id);setWordTarget(p.target_words||10000);transitionView('editor')}}><div className={'cover kind-'+kind} data-initial={p.title.trim().slice(0,1)||'在'}><span className="stamp">在</span></div><div className="project-info"><small>{p.project_type}　／　{p.status||'创作中'}</small><h4>{p.title}</h4><p>更新于 {new Date(p.updated_at).toLocaleDateString('zh-CN')}</p></div></button>)}</div></section>})}<button type="button" className="new-card" onClick={()=>setShowNew(true)}><div><span style={{fontSize:30}}>＋</span><span>开启一个新故事</span></div></button></div>
  {!filtered.length&&projects.length>0&&<div className="empty-state">没有找到匹配的项目，请调整搜索词。</div>}
  {!projects.length&&<div className="empty-state"><h3>这里还没有故事。</h3><p>从一个念头开始，建立你的第一个剧本项目。</p><button className="dashboard-create" onClick={()=>setShowNew(true)}>创建第一个项目 ↗</button></div>}
  <div className="desk-bottom"><span>晋师在场出品　／　故事仍在发生</span><strong>你的作品 · 由你掌握</strong></div>
</section>:<section id="write" className="editor-layout concept-write screenplay-workspace">
        {!active?<div className="empty-state"><h2>还没有创作项目</h2><p>先创建一个项目，再开始整理创作材料。</p><button className="primary-btn" onClick={()=>setShowNew(true)}><Plus size={15}/> 新建项目</button></div>:<>
          <header className="sw-topbar">
            <button className="sw-back" onClick={()=>transitionView('projects')}>← 项目档案</button>
            <div className="sw-project-title"><span>SCREENWRITER / WORKSPACE</span><h2>{active.title}</h2><small>{active.project_type}　·　{active.status}　·　{activeMaterial?.title??'正在加载材料'}</small></div>
            <div className="sw-top-actions"><button type="button" className="sw-inspector-toggle" aria-expanded={drawerOpen} onClick={()=>setDrawerOpen(v=>!v)}>创作面板</button><span className={'sw-save-state '+saved}><i/>{saved==='saving'?'正在同步':saved==='offline'?'离线草稿':saved==='conflict'?'保存冲突':saved==='error'?'保存失败':'已同步'}</span><button onClick={()=>void saveVersion()}><Save size={14}/> 保存版本</button><button onClick={()=>void openHistory()}><BookOpen size={14}/> 历史版本</button><details className="export-menu"><summary><Download size={14}/> 导出</summary><div className="export-menu-popover"><button type="button" onClick={()=>void exportDocx()}>Word 文档（DOCX）</button><button type="button" onClick={exportPdf}>打印 / 保存 PDF</button><button type="button" onClick={exportTxt}>纯文本（TXT）</button></div></details></div>
          </header>
          <div className="sw-workspace-grid">
            <aside className="sw-material-rail" aria-label="真实创作材料">
              <div className="sw-rail-heading"><span>创作材料</span><button className="tiny-btn" aria-label="新增材料" onClick={()=>setShowNewMaterial(true)}><Plus size={15}/></button></div>
              <div className="sw-material-list">{materials.map((m,i)=><div className="sw-material-row" key={m.id}><button type="button" className={materialId===m.id?'sw-material-item active':'sw-material-item'} onClick={()=>{currentMaterialIdRef.current=m.id;setSaved(materialConflictIdsRef.current.has(m.id)?'conflict':'saved');setMaterialConflictMessage('');setMaterialId(m.id);transitionView(getWorkflowView(m.material_type))}}><span>{String(i+1).padStart(2,'0')}</span><b>{m.title||m.material_type}</b><small>{m.material_type}</small></button><button type="button" className="sw-material-delete" aria-label={'删除材料 '+(m.title||m.material_type)} title="删除材料" onClick={()=>void deleteMaterial(m)}><Trash2 size={13}/></button></div>)}</div>
              {loadingMaterials&&<p className="muted">正在读取云端材料…</p>}{!loadingMaterials&&!materials.length&&<p className="muted">当前项目尚无材料</p>}
              <button className="sw-add-material" onClick={()=>setShowNewMaterial(true)}><Plus size={14}/> 新建材料</button>
              <div className="sw-rail-foot">晋师在场出品</div>
            </aside>
            <div className="sw-writing-column">
              <div className="sw-writing-toolbar">
                <div className="format-tools"><button onClick={()=>editor?.chain().focus().toggleBold().run()} className={editor?.isActive('bold')?'tool active':'tool'}>B</button><button onClick={()=>editor?.chain().focus().toggleItalic().run()} className={editor?.isActive('italic')?'tool active':'tool'}>I</button><span className="tool-divider"/>{activeMaterial?.material_type==='文学剧本'&&<><button className="tool text-tool" onClick={()=>editor?.chain().focus().insertContent({type:'sceneHeading',content:[{type:'text',text:'1. 日 外 地点'}]}).run()}>场景</button><button className="tool text-tool" onClick={()=>editor?.chain().focus().insertContent({type:'action'}).run()}>动作</button><button className="tool text-tool" onClick={()=>editor?.chain().focus().insertContent({type:'characterCue'}).run()}>人物</button><button className="tool text-tool" onClick={()=>editor?.chain().focus().insertContent({type:'dialogue'}).run()}>对白</button><button className="tool text-tool" onClick={()=>editor?.chain().focus().insertContent({type:'parenthetical'}).run()}>括号</button><button className="tool text-tool" onClick={()=>editor?.chain().focus().insertContent({type:'transition',content:[{type:'text',text:'切至：'}]}).run()}>转场</button></>}</div>
                <span className="sw-document-type">{activeMaterial?.title??'创作材料'}　/　中文创作稿</span>
              </div>
              <div className="sw-paper-scroll" data-material-ready={suppressSave?'false':'true'} data-editor-revision={editorRevision} data-material-id={materialId} data-save-state={saved} data-save-debug={`${activeMaterial?.material_type??'none'}|${materialRevisionsRef.current.get(materialId)??0}|${materialSavedRevisionsRef.current.get(materialId)??0}|${suppressSave?'suppressed':'enabled'}|${materialSuppressRef.current?'ref-suppressed':'ref-enabled'}|${navigator.onLine?'online':'offline'}`}>
                {saved==='conflict'&&<div className="scene-conflict-panel material-conflict-panel" role="alert"><div><b>材料版本发生冲突</b><p>云端内容已在其他位置更新。为避免覆盖他人的修改，自动保存已暂停。请先复制本地稿，再选择载入云端版本。</p>{materialConflictMessage&&<small>{materialConflictMessage}</small>}</div><div className="scene-conflict-actions"><button type="button" onClick={()=>void copyLocalMaterialDraft()}>复制本地稿</button><button type="button" onClick={()=>void reloadCloudMaterial()}>载入云端版本</button></div></div>}
                <details className="material-guide"><summary><span>写作结构参考 · {materialDefinition.title}</span><small>按需使用，不限制自由写作</small></summary><div className="material-guide-content"><p>{materialDefinition.description}</p><ol>{materialDefinition.sections.map((section,index)=><li key={section}><span>{String(index+1).padStart(2,'0')}</span>{section}</li>)}</ol></div></details>
                <article className="sw-paper"><div className="sw-paper-kicker">{activeMaterial?.title??'创作材料'}</div><EditorContent editor={editor}/></article>
              </div>
              <footer className="sw-editor-footer"><span>{notice||'自动保存开启 · 支持离线草稿'}</span><span>{words.toLocaleString()} 字</span><span>目标 {targetMinWords.toLocaleString()}–{wordTarget.toLocaleString()} 字</span></footer>
            </div>
            <aside className={drawerOpen?"sw-inspector is-open":"sw-inspector"} aria-label="创作辅助面板">
              <nav className="sw-inspector-tabs" aria-label="创作辅助面板">
                <button className={workspacePanel==='scenes'?'active':''} onClick={()=>setWorkspacePanel('scenes')}>场景</button><button className={workspacePanel==='pages'?'active':''} onClick={()=>setWorkspacePanel('pages')}>页面</button><button className={workspacePanel==='assist'?'active':''} onClick={()=>setWorkspacePanel('assist')}>辅助</button><button className={workspacePanel==='versions'?'active':''} onClick={()=>{setWorkspacePanel('versions');void openHistory()}}>版本</button>
              </nav>
              {workspacePanel==='scenes'&&<div className="sw-inspector-body"><div className="sw-panel-title">场次目录 <span>{projectScenes.length+(scenes.length)} 场</span></div>{isEpisodicProject?<><p className="sw-panel-note">分集剧本按集管理，场次正文保存在独立场次记录中。</p><button className="sw-panel-action" onClick={()=>transitionView('episodes')}>打开分集与场次管理 ↗</button></>:projectScenes.map((scene,i)=><button key={scene.id} className="sw-scene-link" onClick={()=>transitionView('episodes')}><span>{String(i+1).padStart(2,'0')}</span><b>{scene.heading||scene.location||'未命名场景'}</b><small>{scene.scene_number}</small></button>)}{!projectScenes.length&&!isEpisodicProject&&<p className="sw-panel-note">尚未建立场次。剧本正文的场次结构请在“分集与场次”中维护。</p>}<button className="sw-panel-action" onClick={()=>transitionView('episodes')}>管理完整场次结构 ↗</button></div>}
              {workspacePanel==='pages'&&<div className="sw-inspector-body"><div className="sw-panel-title">文稿统计</div><div className="sw-stat"><small>当前字数</small><b>{words.toLocaleString()}</b></div><div className="sw-stat"><small>目标字数范围</small><b>{targetMinWords.toLocaleString()} — {wordTarget.toLocaleString()}</b></div><label className="sw-target-field">最低字数<input type="number" min="0" value={targetMinWords} onChange={e=>setTargetMinWords(Math.max(0,Number(e.target.value)||0))}/></label><label className="sw-target-field">最高字数<input type="number" min="0" value={wordTarget} onChange={e=>setWordTarget(Math.max(0,Number(e.target.value)||0))}/></label><p className="sw-panel-note">页面分页以打印版式为准。使用导出菜单可生成 Word、PDF 或纯文本文件。</p><button className="sw-panel-action" onClick={exportPdf}>打印预览 / PDF ↗</button></div>}
              {workspacePanel==='assist'&&<div className="sw-inspector-body"><div className="sw-panel-title">创作检查</div><div className="sw-assist-card"><b>材料结构</b><p>{materialDefinition.description}</p></div><div className="sw-assist-card"><b>当前完成度</b><p>{progress}% · {words.toLocaleString()} 字</p></div><div className="sw-assist-card"><b>写作提示</b><p>检查人物目标是否清晰、场景是否产生有效冲突，以及每一场是否推动故事发生变化。</p></div><p className="sw-panel-note">此处为编辑辅助提示，不会伪装成已接入的 AI 审稿服务。</p></div>}
              {workspacePanel==='versions'&&<div className="sw-inspector-body"><div className="sw-panel-title">历史版本 <button className="tiny-btn" onClick={()=>void openHistory()}><BookOpen size={13}/></button></div><p className="sw-panel-note">版本来自当前材料的正式云端历史记录。</p><button className="sw-panel-action" onClick={()=>void saveVersion()}>保存当前版本</button><button className="sw-panel-action" onClick={()=>void openHistory()}>查看与恢复历史版本 ↗</button></div>}
              <div className="sw-progress-card"><div><small>材料完成度</small><b>{progress}%</b></div><div className="progress-track"><i style={{width:progress+'%'}}/></div></div>
            </aside>
          </div>
        </>}
      </section>}
    </main>
    {dialog&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)finishDialog(null)}}><form role="dialog" aria-modal="true" aria-labelledby="app-dialog-title" className="modal app-dialog" onSubmit={e=>{e.preventDefault();finishDialog(dialog.kind==='prompt'?dialog.value:'confirm')}}><div className="modal-head"><div><span className="eyebrow">{dialog.kind==='prompt'?'CREATIVE INPUT':'CONFIRM ACTION'}</span><h3 id="app-dialog-title">{dialog.title}</h3></div><button type="button" className="icon-btn" onClick={()=>finishDialog(null)}>×</button></div><p className="app-dialog-message">{dialog.message}</p>{dialog.kind==='prompt'&&<input className="modal-input" aria-label={dialog.title} autoFocus value={dialog.value} onChange={e=>setDialog(current=>current?{...current,value:e.target.value}:current)}/>}<div className="modal-actions"><button type="button" className="outline-btn" onClick={()=>finishDialog(null)}>取消</button><button type="submit" className="primary-btn" autoFocus={dialog.kind==='confirm'}>{dialog.confirmLabel}</button></div></form></div>}
    {showSettings&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowSettings(false)}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">PROJECT SETTINGS</span><h3>项目设置</h3></div><button className="icon-btn" onClick={()=>setShowSettings(false)}>×</button></div><label>项目名称</label><input className="modal-input" value={projectSettings.title} onChange={e=>setProjectSettings(s=>({...s,title:e.target.value}))}/><label>项目状态</label><select className="modal-input" value={projectSettings.status} onChange={e=>setProjectSettings(s=>({...s,status:e.target.value}))}><option>开发中</option><option>暂停</option><option>已完成</option><option>归档</option></select><label>全项目目标字数</label><input className="modal-input" type="number" min="0" value={projectSettings.targetWords} onChange={e=>setProjectSettings(s=>({...s,targetWords:Math.max(0,Number(e.target.value)||0)}))}/><div className="modal-actions"><button className="outline-btn" onClick={()=>setShowSettings(false)}>取消</button><button className="primary-btn" onClick={()=>void saveProjectSettings()}>保存设置</button></div><button type="button" className="danger-btn" onClick={()=>void deleteProject()}><Trash2 size={14}/> 删除当前项目</button></div></div>}
    {showNew&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowNew(false)}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">NEW PROJECT</span><h3>创建创作项目</h3></div><button className="icon-btn" onClick={()=>setShowNew(false)}>×</button></div><label>项目名称</label><input className="modal-input" autoFocus value={newTitle} onChange={e=>setNewTitle(e.target.value)} placeholder="输入项目名称"/><label>项目类型</label><select className="modal-input" value={newKind} onChange={e=>setNewKind(e.target.value)}>{projectTypes.map(x=><option key={x}>{x}</option>)}</select><div className="modal-actions"><button className="outline-btn" onClick={()=>setShowNew(false)}>取消</button><button className="primary-btn" onClick={()=>void createProject()}>创建项目</button></div></div></div>}
    {showHistory&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowHistory(false)}}><div className="modal history-modal"><div className="modal-head"><div><span className="eyebrow">REVISION HISTORY</span><h3>历史版本</h3></div><button className="icon-btn" onClick={()=>setShowHistory(false)}>×</button></div><div className="history-layout"><div className="history-list">{revisions.map(r=><button key={r.id} className={selectedRevision?.id===r.id?'history-item selected':'history-item'} onClick={()=>void inspectRevision(r.id)}><b>{r.version_label}</b><small>版本 {r.revision_number} · {new Date(r.created_at).toLocaleString('zh-CN')}</small></button>)}{!revisions.length&&<div className="empty-hint">当前材料还没有手动保存的历史版本。</div>}</div><div className="history-preview">{selectedRevision?<><div className="history-preview-head"><b>{selectedRevision.version_label}</b><small>{selectedRevision.change_note||'未填写修改说明'}</small></div><pre>{selectedRevision.plain_text||'（此版本正文为空）'}</pre><button className="primary-btn" onClick={()=>void restoreRevision()}>恢复此版本</button></>:<div className="empty-hint">选择左侧版本，查看保存时间与正文内容。恢复时会保留当前内容，并创建新的恢复快照。</div>}</div></div></div></div>}
    {showNewMaterial&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowNewMaterial(false)}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">CREATIVE MATERIAL</span><h3>新增创作材料</h3></div><button className="icon-btn" onClick={()=>setShowNewMaterial(false)}>×</button></div><label>材料类型</label><select className="modal-input" value={newMaterialType} onChange={e=>setNewMaterialType(e.target.value)}>{materialTypeOptions.map(x=><option key={x}>{x}</option>)}</select><div className="modal-actions"><button className="outline-btn" onClick={()=>setShowNewMaterial(false)}>取消</button><button className="primary-btn" onClick={()=>void createMaterial()}>创建材料</button></div></div></div>}
  </div>
}
