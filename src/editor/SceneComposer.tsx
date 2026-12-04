import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { Bold, Italic, Undo2, Redo2, Type, Clapperboard, MessageSquareText, Brackets, ArrowRight } from 'lucide-react'
import { ScreenplayNodes } from './ScreenplayNodes'
import { readDraftRecord, saveDraft } from '../lib/local'

type Scene = {id:string;heading?:string;plain_text?:string;content_json?:Record<string,unknown>;updated_at?:string}
type Props = {scene:Scene;onSave:(id:string,html:string,plainText:string,expectedUpdatedAt:string)=>Promise<string>;onReload:(id:string)=>Promise<Scene|null>;onConfirm:(title:string,message:string,confirmLabel?:string)=>Promise<boolean>}

function initialContent(scene:Scene){
  const html=scene.content_json?.html
  if(typeof html==='string'&&html.trim())return html
  const text=scene.plain_text??''
  return text?'<p>'+text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'</p><p>')+'</p>':'<p></p>'
}

export default function SceneComposer({scene,onSave,onReload,onConfirm}:Props){
  const [revision,setRevision]=useState(0)
  const [status,setStatus]=useState<'saved'|'saving'|'offline'|'error'|'conflict'>('saved')
  const [retryNonce,setRetryNonce]=useState(0)
  const statusRef=useRef(status)
  statusRef.current=status
  const [ready,setReady]=useState(false)
  const [wordCount,setWordCount]=useState((scene.plain_text??'').replace(/\s/g,'').length)
  const [saveError,setSaveError]=useState('')
  const [reloadBusy,setReloadBusy]=useState(false)
  const latestRevision=useRef(0)
  const saveRef=useRef(onSave)
  const activeSceneIdRef=useRef(scene.id)
  activeSceneIdRef.current=scene.id
  const suppress=useRef(true)
  const updatedAt=useRef(scene.updated_at??'')
  const saveQueue=useRef<Promise<void>>(Promise.resolve())
  const editor=useEditor({
    extensions:[StarterKit,Placeholder.configure({placeholder:'在这里写本场动作、人物与对白……'}),...ScreenplayNodes],
    content:initialContent(scene),
    editorProps:{attributes:{class:'scene-prose',spellcheck:'false'}},
    onUpdate:({editor})=>{if(!suppress.current){latestRevision.current+=1;setStatus('saving');setSaveError('');setWordCount(editor.getText().replace(/\s/g,'').length);setRevision(latestRevision.current);void saveDraft(scene.id,{html:editor.getHTML()}).catch(()=>setSaveError('本地草稿写入失败'))}}, 
  },[scene.id])
  useEffect(()=>{saveRef.current=onSave},[onSave])
  useEffect(()=>{
    const handleOffline=()=>{if(latestRevision.current>0&&statusRef.current!=='conflict')setStatus('offline')}
    const handleOnline=()=>{
      if(latestRevision.current>0&&statusRef.current==='offline'){
        setStatus('saving')
        setRetryNonce(value=>value+1)
      }
    }
    window.addEventListener('offline',handleOffline)
    window.addEventListener('online',handleOnline)
    return()=>{
      window.removeEventListener('offline',handleOffline)
      window.removeEventListener('online',handleOnline)
    }
  },[])
  useEffect(()=>{
    if(!editor)return
    let live=true
    suppress.current=true
    updatedAt.current=scene.updated_at??''
    editor.commands.setContent(initialContent(scene))
    latestRevision.current=0
    setRevision(0)
    setWordCount((scene.plain_text??'').replace(/\s/g,'').length)
    setSaveError('')
    setStatus('saved')
    setReady(false)
    readDraftRecord<{html:string}>(scene.id).then(record=>{
      if(!live)return
      const cloudTime=new Date(scene.updated_at??0).getTime()
      const localTime=record?new Date(record.savedAt).getTime():0
      if(record&&localTime>cloudTime&&typeof record.value.html==='string'){
        editor.commands.setContent(record.value.html)
        latestRevision.current=1
        setRevision(1)
        setWordCount(editor.getText().replace(/\s/g,'').length)
        setStatus('saving')
        setSaveError('发现比云端更新的本地草稿，正在尝试安全同步')
      }
      requestAnimationFrame(()=>{if(live){suppress.current=false;setReady(true)}})
    }).catch(()=>{
      if(!live)return
      requestAnimationFrame(()=>{if(live){suppress.current=false;setReady(true)}})
    })
    return()=>{live=false}
  },[editor,scene.id])
  useEffect(()=>{
    if(!editor||!ready||suppress.current||revision===0||statusRef.current==='conflict')return
    const timer=window.setTimeout(()=>{
      const html=editor.getHTML()
      const plainText=editor.getText()
      const requestedRevision=revision
      setStatus('saving')
      saveQueue.current=saveQueue.current.catch(()=>undefined).then(async()=>{
        try{
          const savedAt=await saveRef.current(scene.id,html,plainText,updatedAt.current)
          if(activeSceneIdRef.current!==scene.id)return
          updatedAt.current=savedAt
          if(requestedRevision===latestRevision.current){setStatus('saved');setSaveError('')}
        }catch(error){
          const message=error instanceof Error?error.message:'保存失败'
          if(activeSceneIdRef.current===scene.id&&requestedRevision===latestRevision.current){setSaveError(message);setStatus(message.includes('冲突')||message.includes('其他位置更新')||message.includes('409')?'conflict':navigator.onLine?'error':'offline')}
        }
      })
    },850)
    return()=>window.clearTimeout(timer)
  },[editor,revision,ready,scene.id,retryNonce])
  useEffect(()=>{
    if(!editor)return
    return()=>{
      if(latestRevision.current===0)return
      const html=editor.getHTML()
      const plain=editor.getText()
      const flush=saveQueue.current.catch(()=>undefined).then(async()=>{
        updatedAt.current=await saveRef.current(scene.id,html,plain,updatedAt.current)
      }).catch(()=>undefined)
      saveQueue.current=flush
    }
  },[editor,scene.id])
  if(!editor)return <div className="scene-composer-loading">正在载入场次编辑器…</div>
  const copyLocalDraft=async()=>{
    try{await navigator.clipboard.writeText(editor.getText());setSaveError('本地稿已复制，可先粘贴到安全位置保存。')}
    catch{setSaveError('浏览器未允许剪贴板访问，请选中正文并手动复制。')}
  }
  const reloadCloudVersion=async()=>{
    const targetSceneId=scene.id
    if(!(await onConfirm('载入云端版本','载入云端版本会替换当前编辑器中的本地内容。建议先复制本地稿。确定继续吗？','载入云端版本')))return
    if(activeSceneIdRef.current!==targetSceneId)return
    setReloadBusy(true)
    try{
      await saveQueue.current.catch(()=>undefined)
      if(activeSceneIdRef.current!==targetSceneId)return
      const latest=await onReload(targetSceneId)
      if(activeSceneIdRef.current!==targetSceneId)return
      if(!latest)throw new Error('未能从云端找到该场次，请刷新项目后重试。')
      suppress.current=true
      editor.commands.setContent(initialContent(latest))
      updatedAt.current=latest.updated_at??''
      latestRevision.current=0
      setRevision(0)
      setWordCount((latest.plain_text??'').replace(/\s/g,'').length)
      setSaveError('')
      setStatus('saved')
      requestAnimationFrame(()=>{suppress.current=false})
    }catch(error){if(activeSceneIdRef.current===targetSceneId)setSaveError(error instanceof Error?error.message:'载入云端版本失败')}
    finally{if(activeSceneIdRef.current===targetSceneId)setReloadBusy(false)}
  }
  const insert=(type:string,text?:string)=>editor.chain().focus().insertContent({type,content:text?[{type:'text',text}]:undefined}).run()
  return <div className="scene-composer">
    <div className="scene-composer-toolbar">
      <div className="scene-toolbar-main">
        <div className="scene-format-tools scene-history-tools" aria-label="编辑历史">
          <button type="button" title="撤销（⌘/Ctrl+Z）" aria-label="撤销" disabled={!editor.can().undo()} onClick={()=>editor.chain().focus().undo().run()}><Undo2 size={14}/></button>
          <button type="button" title="重做（⌘/Ctrl+Shift+Z）" aria-label="重做" disabled={!editor.can().redo()} onClick={()=>editor.chain().focus().redo().run()}><Redo2 size={14}/></button>
        </div>
        <span className="scene-toolbar-divider"/>
        <div className="scene-format-tools">
          <button type="button" title="粗体" aria-label="粗体" className={editor.isActive('bold')?'active':''} onClick={()=>editor.chain().focus().toggleBold().run()}><Bold size={13}/></button>
          <button type="button" title="斜体" aria-label="斜体" className={editor.isActive('italic')?'active':''} onClick={()=>editor.chain().focus().toggleItalic().run()}><Italic size={13}/></button>
        </div>
        <span className="scene-toolbar-divider"/>
        <div className="scene-format-tools scene-node-tools" aria-label="插入剧本格式">
          <button type="button" title="插入场景标题" onClick={()=>insert('sceneHeading',scene.heading||'日 外 地点')}><Clapperboard size={12}/><span>场景</span></button>
          <button type="button" title="插入动作" onClick={()=>insert('action')}><Type size={12}/><span>动作</span></button>
          <button type="button" title="插入人物" onClick={()=>insert('characterCue')}><span>人物</span></button>
          <button type="button" title="插入对白" onClick={()=>insert('dialogue')}><MessageSquareText size={12}/><span>对白</span></button>
          <button type="button" title="插入括号提示" onClick={()=>insert('parenthetical')}><Brackets size={12}/><span>括号</span></button>
          <button type="button" title="插入转场" onClick={()=>insert('transition','切至：')}><ArrowRight size={12}/><span>转场</span></button>
        </div>
      </div>
      <div className="scene-toolbar-meta">
        <span className="scene-word-count">{wordCount.toLocaleString('zh-CN')} 字</span>
        <span className={`scene-save-dot ${status}`}/>
        <span role="status" aria-live="polite" title={saveError||undefined} className={status==='error'||status==='conflict'?'scene-save-status error':'scene-save-status'}>{status==='saving'?'保存中':status==='conflict'?'版本冲突：云端内容未覆盖':status==='offline'?'离线保存于本机':status==='error'?'保存失败':'已同步'}</span>
      </div>
    </div>
    {status==='conflict'&&<div className="scene-conflict-panel" role="alert"><div><b>检测到云端版本已变化</b><p>为避免覆盖其他设备或协作者的修改，本次保存已停止。请先复制本地稿，再决定是否载入云端版本。</p>{saveError&&<small>{saveError}</small>}</div><div className="scene-conflict-actions"><button type="button" onClick={()=>void copyLocalDraft()}>复制本地稿</button><button type="button" disabled={reloadBusy} onClick={()=>void reloadCloudVersion()}>{reloadBusy?'正在载入…':'载入云端版本'}</button></div></div>}
    <div className="scene-composer-paper"><EditorContent editor={editor}/></div>
  </div>
}
