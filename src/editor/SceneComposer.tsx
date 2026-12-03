import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { Bold, Italic } from 'lucide-react'
import { ScreenplayNodes } from './ScreenplayNodes'

type Scene = {id:string;heading?:string;plain_text?:string;content_json?:Record<string,unknown>;updated_at?:string}
type Props = {scene:Scene;onSave:(id:string,html:string,plainText:string,expectedUpdatedAt:string)=>Promise<string>}

function initialContent(scene:Scene){
  const html=scene.content_json?.html
  if(typeof html==='string'&&html.trim())return html
  const text=scene.plain_text??''
  return text?'<p>'+text.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\n/g,'</p><p>')+'</p>':'<p></p>'
}

export default function SceneComposer({scene,onSave}:Props){
  const [revision,setRevision]=useState(0)
  const [status,setStatus]=useState<'saved'|'saving'|'error'|'conflict'>('saved')
  const [ready,setReady]=useState(false)
  const saveRef=useRef(onSave)
  const suppress=useRef(true)
  const updatedAt=useRef(scene.updated_at??'')
  const saveQueue=useRef<Promise<void>>(Promise.resolve())
  const editor=useEditor({
    extensions:[StarterKit,Placeholder.configure({placeholder:'在这里写本场动作、人物与对白……'}),...ScreenplayNodes],
    content:initialContent(scene),
    editorProps:{attributes:{class:'scene-prose',spellcheck:'false'}},
    onUpdate:()=>{if(!suppress.current){setStatus('saving');setRevision(n=>n+1)}},
  },[scene.id])
  useEffect(()=>{saveRef.current=onSave},[onSave])
  useEffect(()=>{
    if(!editor)return
    suppress.current=true
    updatedAt.current=scene.updated_at??''
    editor.commands.setContent(initialContent(scene))
    setStatus('saved');setReady(true)
    const frame=requestAnimationFrame(()=>{suppress.current=false})
    return()=>cancelAnimationFrame(frame)
  },[editor,scene.id])
  useEffect(()=>{
    if(!editor||!ready||suppress.current||revision===0)return
    const timer=window.setTimeout(()=>{
      const html=editor.getHTML()
      const plainText=editor.getText()
      const requestedRevision=revision
      setStatus('saving')
      saveQueue.current=saveQueue.current.catch(()=>undefined).then(async()=>{
        try{
          updatedAt.current=await saveRef.current(scene.id,html,plainText,updatedAt.current)
          if(requestedRevision===revision)setStatus('saved')
        }catch(error){
          const message=error instanceof Error?error.message:'保存失败'
          setStatus(message.includes('冲突')||message.includes('其他位置更新')?'conflict':'error')
        }
      })
    },850)
    return()=>window.clearTimeout(timer)
  },[editor,revision,ready,scene.id])
  if(!editor)return <div className="scene-composer-loading">正在载入场次编辑器…</div>
  const insert=(type:string,text?:string)=>editor.chain().focus().insertContent({type,content:text?[{type:'text',text}]:undefined}).run()
  return <div className="scene-composer">
    <div className="scene-composer-toolbar">
      <div className="scene-format-tools">
        <button type="button" title="粗体" className={editor.isActive('bold')?'active':''} onClick={()=>editor.chain().focus().toggleBold().run()}><Bold size={13}/></button>
        <button type="button" title="斜体" className={editor.isActive('italic')?'active':''} onClick={()=>editor.chain().focus().toggleItalic().run()}><Italic size={13}/></button>
        <i/>
        <button type="button" onClick={()=>insert('sceneHeading',scene.heading||'日 外 地点')}>场景</button>
        <button type="button" onClick={()=>insert('action')}>动作</button>
        <button type="button" onClick={()=>insert('characterCue')}>人物</button>
        <button type="button" onClick={()=>insert('dialogue')}>对白</button>
        <button type="button" onClick={()=>insert('parenthetical')}>括号</button>
        <button type="button" onClick={()=>insert('transition','切至：')}>转场</button>
      </div>
      <span className={status==='error'||status==='conflict'?'scene-save-status error':'scene-save-status'}>{status==='saving'?'正在保存…':status==='conflict'?'版本冲突：未覆盖云端内容，请刷新后核对':status==='error'?'保存失败，请检查网络后重试':'场次已同步'}</span>
    </div>
    <div className="scene-composer-paper"><EditorContent editor={editor}/></div>
  </div>
}
