import { useEffect, useRef, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { Bold, Italic, Undo2, Redo2, Type, Clapperboard, MessageSquareText, Brackets, ArrowRight } from 'lucide-react'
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
  const [wordCount,setWordCount]=useState((scene.plain_text??'').replace(/\s/g,'').length)
  const [saveError,setSaveError]=useState('')
  const latestRevision=useRef(0)
  const saveRef=useRef(onSave)
  const suppress=useRef(true)
  const updatedAt=useRef(scene.updated_at??'')
  const saveQueue=useRef<Promise<void>>(Promise.resolve())
  const editor=useEditor({
    extensions:[StarterKit,Placeholder.configure({placeholder:'在这里写本场动作、人物与对白……'}),...ScreenplayNodes],
    content:initialContent(scene),
    editorProps:{attributes:{class:'scene-prose',spellcheck:'false'}},
    onUpdate:({editor})=>{if(!suppress.current){latestRevision.current+=1;setStatus('saving');setSaveError('');setWordCount(editor.getText().replace(/\s/g,'').length);setRevision(latestRevision.current)}}, 
  },[scene.id])
  useEffect(()=>{saveRef.current=onSave},[onSave])
  useEffect(()=>{
    if(!editor)return
    suppress.current=true
    updatedAt.current=scene.updated_at??''
    editor.commands.setContent(initialContent(scene))
    latestRevision.current=0
    setRevision(0)
    setWordCount((scene.plain_text??'').replace(/\s/g,'').length)
    setSaveError('')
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
          if(requestedRevision===latestRevision.current){setStatus('saved');setSaveError('')}
        }catch(error){
          const message=error instanceof Error?error.message:'保存失败'
          if(requestedRevision===latestRevision.current){setSaveError(message);setStatus(message.includes('冲突')||message.includes('其他位置更新')||message.includes('409')?'conflict':'error')}
        }
      })
    },850)
    return()=>window.clearTimeout(timer)
  },[editor,revision,ready,scene.id])
  if(!editor)return <div className="scene-composer-loading">正在载入场次编辑器…</div>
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
        <span role="status" aria-live="polite" title={saveError||undefined} className={status==='error'||status==='conflict'?'scene-save-status error':'scene-save-status'}>{status==='saving'?'保存中':status==='conflict'?'版本冲突：云端内容未覆盖':status==='error'?'保存失败':'已同步'}</span>
      </div>
    </div>
    <div className="scene-composer-paper"><EditorContent editor={editor}/></div>
  </div>
}
