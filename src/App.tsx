import { useCallback, useEffect, useMemo, useState } from 'react'
import { EditorContent, useEditor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Placeholder from '@tiptap/extension-placeholder'
import { BookOpen, Check, ChevronDown, Cloud, FilePlus2, FolderOpen, LayoutDashboard, MoreHorizontal, Plus, Search, Settings2, Users, WandSparkles } from 'lucide-react'
import { readDraft, saveDraft } from './lib/local'

type Project = { id: string; title: string; kind: string; updatedAt: string; target: number }
const starterProjects: Project[] = [
  { id: 'demo-film', title: '北方来信', kind: '电影', updatedAt: '刚刚', target: 10000 },
  { id: 'demo-series', title: '漫长的夏天', kind: '电视剧', updatedAt: '昨天', target: 45000 },
]
const starterContent = '<h2>1. 日 外 老城区街道</h2><p>清晨。街道刚刚苏醒，早点摊升起薄薄的白雾。</p><p><strong>陈默</strong></p><p>你确定是这里？</p><p><strong>老周</strong></p><p>我在这儿住了三十年，不会记错。</p>'

export default function App() {
  const [projects, setProjects] = useState(starterProjects)
  const [activeId, setActiveId] = useState('demo-film')
  const [view, setView] = useState<'editor' | 'projects'>('editor')
  const [saved, setSaved] = useState<'saved' | 'saving'>('saved')
  const [query, setQuery] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [newTitle, setNewTitle] = useState('')
  const [newKind, setNewKind] = useState('电影')
  const [wordTarget, setWordTarget] = useState(10000)
  const active = projects.find(p => p.id === activeId) ?? projects[0]
  const editor = useEditor({
    extensions: [StarterKit, Placeholder.configure({ placeholder: '从一个场景开始写作。输入场景标题、动作、人物与对白……' })],
    content: starterContent,
    editorProps: { attributes: { class: 'script-prose', spellcheck: 'false' } },
    onUpdate: () => { setSaved('saving') },
  })

  useEffect(() => {
    let live = true
    readDraft<{ html: string }>(activeId).then(draft => {
      if (live && draft?.html && editor) editor.commands.setContent(draft.html)
    })
    return () => { live = false }
  }, [activeId, editor])

  useEffect(() => {
    if (!editor) return
    const timer = window.setTimeout(async () => {
      await saveDraft(activeId, { html: editor.getHTML() })
      setSaved('saved')
    }, 700)
    return () => window.clearTimeout(timer)
  }, [activeId, editor?.state.doc])

  const words = useMemo(() => (editor?.getText() ?? '').replace(/\s/g, '').length, [editor?.state.doc])
  const progress = Math.min(100, Math.round(words / Math.max(1, wordTarget) * 100))
  const filtered = projects.filter(p => p.title.toLowerCase().includes(query.toLowerCase()))
  const createProject = useCallback(() => {
    const title = newTitle.trim()
    if (!title) return
    const project = { id: crypto.randomUUID(), title, kind: newKind, updatedAt: '刚刚', target: newKind === '电影' ? 10000 : 45000 }
    setProjects(items => [project, ...items])
    setActiveId(project.id)
    setWordTarget(project.target)
    editor?.commands.setContent('<h2>1. 日 外 新场景</h2><p></p>')
    setNewTitle('')
    setShowNew(false)
    setView('editor')
  }, [newTitle, newKind, editor])

  return <div className="app-shell">
    <aside className="rail">
      <div className="brand-mark">在</div>
      <button className={view === 'projects' ? 'rail-btn active' : 'rail-btn'} title="项目工作台" onClick={() => setView('projects')}><LayoutDashboard size={19}/></button>
      <button className={view === 'editor' ? 'rail-btn active' : 'rail-btn'} title="剧本创作" onClick={() => setView('editor')}><BookOpen size={19}/></button>
      <div className="rail-spacer"/>
      <button className="rail-btn" title="人物资料"><Users size={19}/></button>
      <button className="rail-btn" title="设置"><Settings2 size={19}/></button>
      <div className="avatar">编</div>
    </aside>
    <aside className="sidebar">
      <div className="sidebar-head"><div><span className="eyebrow">SCREENWRITER PRESENCE</span><h1>编剧在场</h1></div><button className="icon-btn" title="更多"><MoreHorizontal size={18}/></button></div>
      <div className="workspace-label">创作空间 <ChevronDown size={14}/></div>
      <div className="side-nav"><button className={view === 'projects' ? 'side-link selected' : 'side-link'} onClick={() => setView('projects')}><FolderOpen size={16}/> 全部项目 <span>{projects.length}</span></button></div>
      <div className="project-head"><span>最近项目</span><button className="tiny-btn" onClick={() => setShowNew(true)} title="新建项目"><Plus size={16}/></button></div>
      <div className="project-list">
        {projects.map(p => <button key={p.id} className={activeId === p.id ? 'project-item current' : 'project-item'} onClick={() => {setActiveId(p.id); setWordTarget(p.target); setView('editor')}}><span className="project-icon">{p.kind === '电影' ? '影' : '剧'}</span><span className="project-copy"><b>{p.title}</b><small>{p.kind} · {p.updatedAt}</small></span><span className="project-dot"/></button>)}
      </div>
      <div className="sidebar-bottom"><div className="storage-card"><div className="storage-top"><span>本地草稿</span><span className="local-pill"><span/> 已启用</span></div><p>内容自动保存在当前设备</p><div className="storage-track"><i/></div></div><div className="producer">晋师在场出品 <span>© 2026</span></div></div>
    </aside>
    <main className="main-area">
      <header className="topbar"><div className="breadcrumbs">项目 / <b>{active?.title ?? '项目工作台'}</b></div><div className="top-actions"><span className="save-state">{saved === 'saved' ? <><Check size={14}/> 本地已保存</> : '正在保存…'}</span><button className="outline-btn"><Cloud size={15}/> 云端同步待配置</button><button className="avatar small">编</button></div></header>
      {view === 'projects' ? <section className="projects-page"><div className="page-intro"><div><span className="eyebrow">YOUR WORKSPACE</span><h2>项目工作台</h2><p>把创意、人物、结构与剧本，放在同一个创作现场。</p></div><button className="primary-btn" onClick={() => setShowNew(true)}><FilePlus2 size={16}/> 新建项目</button></div><div className="search-box"><Search size={16}/><input value={query} onChange={e => setQuery(e.target.value)} placeholder="搜索项目名称"/></div><div className="project-grid">{filtered.map(p => <button className="project-card" key={p.id} onClick={() => {setActiveId(p.id); setView('editor')}}><div className="card-top"><span className="project-icon large">{p.kind === '电影' ? '影' : '剧'}</span><MoreHorizontal size={18}/></div><h3>{p.title}</h3><p>{p.kind}项目</p><div className="card-foot"><span>最近编辑 {p.updatedAt}</span><span>进入项目 ↗</span></div></button>)}</div>{filtered.length === 0 && <div className="empty-state">没有找到匹配的项目。</div>}</section> : <section className="editor-layout">
        <div className="editor-heading"><div><div className="eyebrow">SCREENPLAY / WORKSPACE</div><h2>{active?.title ?? '未命名项目'}</h2><div className="meta-line"><span>{active?.kind}文学剧本</span><i/> <span>创作中</span><i/> <span>初稿</span></div></div><div className="heading-actions"><button className="outline-btn"><WandSparkles size={15}/> 创作检查</button><button className="primary-btn" onClick={() => { const blob = new Blob([editor?.getText() ?? ''], {type:'text/plain;charset=utf-8'}); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href=url; a.download=(active?.title ?? '剧本')+'.txt'; a.click(); URL.revokeObjectURL(url) }}>导出 TXT</button></div></div>
        <div className="workbench">
          <aside className="outline-panel"><div className="panel-title">剧本结构 <button className="tiny-btn"><Plus size={15}/></button></div><div className="outline-label">第一幕</div><button className="scene-row selected"><span>01</span><div><b>老城区街道</b><small>日 · 外</small></div></button><button className="scene-row"><span>02</span><div><b>早餐铺</b><small>日 · 内</small></div></button><button className="scene-row"><span>03</span><div><b>旧居民楼</b><small>夜 · 内</small></div></button><div className="outline-label second">第二幕</div><button className="scene-row"><span>04</span><div><b>车站候车厅</b><small>日 · 内</small></div></button><button className="add-scene"><Plus size={14}/> 添加场次</button></aside>
          <div className="writing-column"><div className="writing-toolbar"><div className="format-tools"><button onClick={() => editor?.chain().focus().toggleBold().run()} className={editor?.isActive('bold') ? 'tool active' : 'tool'}>B</button><button onClick={() => editor?.chain().focus().toggleItalic().run()} className={editor?.isActive('italic') ? 'tool active' : 'tool'}>I</button><span className="tool-divider"/><button className="tool text-tool" onClick={() => editor?.chain().focus().setParagraph().run()}>正文</button><button className="tool text-tool" onClick={() => editor?.chain().focus().toggleHeading({level:2}).run()}>场景</button><button className="tool text-tool" onClick={() => editor?.chain().focus().toggleBulletList().run()}>列表</button></div><span className="version-tag">初稿 v0.1</span></div><div className="paper-wrap"><div className="paper"><div className="paper-kicker">文学剧本</div><EditorContent editor={editor}/><div className="paper-end">— 本场结束 —</div></div></div><div className="editor-footer"><span>中文剧本编辑区</span><span>{words.toLocaleString()} 字</span></div></div>
          <aside className="insight-panel"><div className="panel-title">创作进度 <span className="live-dot">实时</span></div><div className="progress-card"><div className="progress-number">{progress}<small>%</small></div><p>正文目标完成度</p><div className="progress-track"><i style={{width:progress+'%'}}/></div><div className="target-row"><span>当前 {words.toLocaleString()} 字</span><span>目标 <input aria-label="字数目标" type="number" min="100" value={wordTarget} onChange={e=>setWordTarget(Math.max(100,Number(e.target.value)||100))}/> 字</span></div></div><div className="insight-section"><h4>结构比例</h4><p className="muted">按正文长度估算，后续可按幕/集/场精确统计</p><div className="act-bars"><div><span>第一幕</span><b>25%</b></div><i><em style={{width:'25%'}}/></i><div><span>第二幕</span><b>50%</b></div><i><em style={{width:'50%'}}/></i><div><span>第三幕</span><b>25%</b></div><i><em style={{width:'25%'}}/></i></div></div><div className="insight-section"><h4>创作路径</h4><div className="path-steps"><span className="done">创意与命题</span><span className="done">故事梗概</span><span className="current-step">人物与结构</span><span>分场大纲</span><span>文学剧本</span></div></div><div className="tip-card"><b>写作提示</b><p>场景标题建议统一采用“场次号 + 日/夜 + 内/外 + 场景地点”的方式，便于后续拆分与交付。</p></div></aside>
        </div>
      </section>}
    </main>
    {showNew && <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)setShowNew(false)}}><div className="modal"><div className="modal-head"><div><span className="eyebrow">NEW PROJECT</span><h3>创建创作项目</h3></div><button className="icon-btn" onClick={()=>setShowNew(false)}>×</button></div><label>项目名称</label><input className="modal-input" autoFocus value={newTitle} onChange={e=>setNewTitle(e.target.value)} placeholder="输入项目名称"/><label>项目类型</label><select className="modal-input" value={newKind} onChange={e=>setNewKind(e.target.value)}><option>电影</option><option>电视剧</option><option>网络剧</option><option>网络微短剧</option><option>纪录片</option><option>其他视听项目</option></select><div className="modal-actions"><button className="outline-btn" onClick={()=>setShowNew(false)}>取消</button><button className="primary-btn" onClick={createProject}>创建项目</button></div></div></div>}
  </div>
}
