import { AlignmentType, Document, Footer, PageNumber, Packer, Paragraph, TextRun, HeadingLevel } from 'docx'

function inlineRuns(element: Element): TextRun[] {
  const runs: TextRun[] = []
  const walk = (node: Node, marks: {bold?:boolean;italic?:boolean} = {}) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const value = node.textContent ?? ''
      if (value) runs.push(new TextRun({text:value,bold:marks.bold,italics:marks.italic,font:'宋体',size:24}))
      return
    }
    if (!(node instanceof Element)) return
    const next = {...marks,bold:marks.bold||node.tagName==='STRONG'||node.tagName==='B',italic:marks.italic||node.tagName==='EM'||node.tagName==='I'}
    node.childNodes.forEach(child=>walk(child,next))
  }
  element.childNodes.forEach(child=>walk(child))
  return runs.length ? runs : [new TextRun({text:'',font:'宋体',size:24})]
}

export async function exportScreenplayDocx(html: string, title: string, projectName: string) {
  const parsed = new DOMParser().parseFromString(html,'text/html')
  const paragraphs: Paragraph[] = []
  parsed.body.querySelectorAll('h1,h2,h3,p,li').forEach(node => {
    const el=node as HTMLElement
    const kind=el.dataset.screenplay ?? ''
    const tag=el.tagName
    const runs=inlineRuns(el)
    if (tag==='H1'||tag==='H2'||kind==='sceneHeading') {
      paragraphs.push(new Paragraph({children:runs,heading:tag==='H1'?HeadingLevel.HEADING_1:undefined,spacing:{before:260,after:120,line:360},keepNext:true}))
    } else if (kind==='characterCue') {
      paragraphs.push(new Paragraph({children:runs,alignment:AlignmentType.CENTER,spacing:{before:180,after:0,line:300},keepNext:true}))
    } else if (kind==='dialogue') {
      paragraphs.push(new Paragraph({children:runs,indent:{left:1800,right:1200},spacing:{after:80,line:340}}))
    } else if (kind==='parenthetical') {
      paragraphs.push(new Paragraph({children:runs,alignment:AlignmentType.CENTER,indent:{left:1200,right:1200},spacing:{after:50,line:300}}))
    } else if (kind==='transition') {
      paragraphs.push(new Paragraph({children:runs,alignment:AlignmentType.RIGHT,spacing:{before:120,after:120,line:300}}))
    } else {
      paragraphs.push(new Paragraph({children:runs,spacing:{after:90,line:360}}))
    }
  })
  const doc = new Document({
    creator:'编剧在场创作平台·晋师在场出品',
    title,
    description:`项目：${projectName}`,
    sections:[{
      properties:{page:{size:{width:11906,height:16838},margin:{top:1440,right:1440,bottom:1440,left:1700}}},
      headers:{default:{children:[new Paragraph({children:[new TextRun({text:projectName+'  /  '+title,font:'宋体',size:18,color:'888888'})],alignment:AlignmentType.RIGHT})]}},
      footers:{default:new Footer({children:[new Paragraph({children:[new TextRun({children:['第 ',PageNumber.CURRENT,' 页'],font:'宋体',size:18})],alignment:AlignmentType.CENTER})]})},
      children:[new Paragraph({children:[new TextRun({text:projectName,font:'宋体',size:24,color:'777777'})],alignment:AlignmentType.CENTER,spacing:{after:1200}}),new Paragraph({children:[new TextRun({text:title,font:'宋体',bold:true,size:36})],alignment:AlignmentType.CENTER,spacing:{after:900}}),...paragraphs]
    }]
  })
  const blob=await Packer.toBlob(doc)
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a');a.href=url;a.download=`${projectName}-${title}.docx`;a.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}

export function printScreenplay(html:string,title:string,projectName:string) {
  const parsed=new DOMParser().parseFromString(html,'text/html')
  parsed.querySelectorAll('script,style,iframe,object,embed,form,svg,math').forEach(node=>node.remove())
  parsed.body.querySelectorAll('*').forEach(node=>Array.from(node.attributes).forEach(attr=>{if(attr.name.toLowerCase().startsWith('on')||attr.value.trim().toLowerCase().startsWith('javascript:'))node.removeAttribute(attr.name)}))
  const content=parsed.body.innerHTML
  const win=window.open('','_blank','noopener,noreferrer,width=1000,height=800')
  if(!win)throw new Error('浏览器阻止了打印窗口，请允许本站打开弹窗后重试。')
  win.document.open()
  win.document.write(`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>${escapeHtml(projectName+'-'+title)}</title><style>
    @page{size:A4;margin:25mm 25mm 23mm 30mm}
    *{box-sizing:border-box}body{font-family:"Songti SC","SimSun",serif;color:#111;font-size:12pt;line-height:1.8}
    .cover{text-align:center;page-break-after:always;padding-top:35vh}.cover .project{font-size:12pt;color:#555;margin-bottom:30mm}.cover h1{font-size:22pt;font-weight:600}
    h1,h2{font-size:12pt;font-weight:600;margin:16pt 0 8pt;break-after:avoid}
    p{margin:0 0 6pt;white-space:pre-wrap}.screenplay-character{text-align:center;margin:12pt 0 0}.screenplay-dialogue{margin:0 18% 6pt}.screenplay-parenthetical{text-align:center;margin:0 20%}.screenplay-transition{text-align:right;margin:12pt 0}
    @media screen{body{max-width:210mm;margin:20px auto;padding:20mm;background:white;box-shadow:0 2px 18px #0002}}
  </style></head><body><section class="cover"><div class="project">${escapeHtml(projectName)}</div><h1>${escapeHtml(title)}</h1></section>${content}<script>window.onload=()=>window.print()<\/script></body></html>`)
  win.document.close()
}
function escapeHtml(value:string){return value.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c))}
