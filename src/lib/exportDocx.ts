import { AlignmentType, Document, Footer, PageNumber, Packer, Paragraph, TextRun, HeadingLevel, PageBreak } from 'docx'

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

export async function exportScreenplayDocx(html: string, title: string, projectName: string, synopsis?:string) {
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
      footers:{default:new Footer({children:[new Paragraph({children:[new TextRun({text:'第 ',font:'宋体',size:18}),new TextRun({children:[PageNumber.CURRENT],font:'宋体',size:18}),new TextRun({text:' 页',font:'宋体',size:18})],alignment:AlignmentType.CENTER})]})},
      children:[
        new Paragraph({children:[new TextRun({text:projectName,font:'宋体',size:24,color:'777777'})],alignment:AlignmentType.CENTER,spacing:{before:4200,after:900}}),
        new Paragraph({children:[new TextRun({text:title,font:'宋体',bold:true,size:36})],alignment:AlignmentType.CENTER,spacing:{after:900}}),
        new Paragraph({children:[new PageBreak()]}),
        ...(synopsis!==undefined?[
          new Paragraph({children:[new TextRun({text:'内容梗概',font:'宋体',bold:true,size:28})],alignment:AlignmentType.CENTER,spacing:{after:360}}),
          ...synopsis.split(/\\r?\\n/).filter(Boolean).map(line=>new Paragraph({children:[new TextRun({text:line,font:'宋体',size:24})],spacing:{after:120,line:360}})),
          new Paragraph({children:[new PageBreak()]})
        ]:[]),
        ...paragraphs
      ]
    }]
  })
  const blob=await Packer.toBlob(doc)
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a');a.href=url;a.download=`${projectName}-${title}.docx`;a.click()
  window.setTimeout(()=>URL.revokeObjectURL(url),1000)
}
