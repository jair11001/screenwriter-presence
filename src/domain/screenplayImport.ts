export type ImportedParagraph={type:'sceneHeading'|'action'|'characterCue'|'dialogue'|'parenthetical'|'transition';text:string}
export type ImportedScene={heading:string;html:string;plainText:string}
const xmlNS='http://schemas.openxmlformats.org/wordprocessingml/2006/main'
const escapeHtml=(value:string)=>value.replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]??char))
function classifyLine(line:string,previous:string,next:string):ImportedParagraph['type']{
 const value=line.trim()
 if(/^(内景|外景|内外景|INT\.?|EXT\.?|INT\.\/EXT\.?|I\/E\.?)\s*[·. ]/i.test(value))return 'sceneHeading'
 if(/^(切至|切入|淡出|淡入|叠化|转场|CUT TO:|FADE (IN|OUT)|DISSOLVE TO:)/i.test(value))return 'transition'
 if(/^（[^）]+）$|^\([^)]{1,40}\)$/.test(value))return 'parenthetical'
 if(/^[\u4e00-\u9fa5·]{2,6}$/.test(value)&&next.trim()&&next.trim().length<100&&!/^(内景|外景|内外景|INT\.|EXT\.)/i.test(next.trim()))return 'characterCue'
 if(/^[A-Z][A-Z0-9 .()'_-]{1,28}$/.test(value)&&next.trim())return 'characterCue'
 if(previous.trim()&&/^[\u4e00-\u9fa5·]{2,6}$/.test(previous.trim()))return 'dialogue'
 if(/^[A-Z][A-Z0-9 .()'_-]{1,28}$/.test(previous.trim()))return 'dialogue'
 return 'action'
}
function paragraphsFromText(value:string):ImportedParagraph[]{
 const lines=value.replace(/\r\n?/g,'\n').split('\n').map(line=>line.trim()).filter(Boolean)
 return lines.map((line,index)=>({text:line,type:classifyLine(line,lines[index-1]??'',lines[index+1]??'')}))
}
function paragraphsFromFdx(value:string):ImportedParagraph[]{
 const xml=new DOMParser().parseFromString(value,'application/xml')
 if(xml.querySelector('parsererror'))throw new Error('Final Draft 文件结构无法解析')
 return Array.from(xml.getElementsByTagName('Paragraph')).map(node=>{
  const type=(node.getAttribute('Type')??'Action').toLowerCase()
  const text=Array.from(node.getElementsByTagName('Text')).map(item=>item.textContent??'').join('').trim()
  const kind:ImportedParagraph['type']=type.includes('scene heading')?'sceneHeading':type==='character'?'characterCue':type==='dialogue'?'dialogue':type==='parenthetical'?'parenthetical':type==='transition'?'transition':'action'
  return {type:kind,text}
 }).filter(item=>item.text)
}
async function readZipEntry(buffer:ArrayBuffer,entryName:string):Promise<string>{
 const bytes=new Uint8Array(buffer),view=new DataView(buffer)
 let eocd=-1
 for(let i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--){if(view.getUint32(i,true)===0x06054b50){eocd=i;break}}
 if(eocd<0)throw new Error('DOCX 压缩包目录损坏')
 const count=view.getUint16(eocd+10,true),centralOffset=view.getUint32(eocd+16,true)
 let offset=centralOffset
 for(let i=0;i<count;i++){
  if(view.getUint32(offset,true)!==0x02014b50)throw new Error('DOCX 文件目录格式不正确')
  const method=view.getUint16(offset+10,true),compressedSize=view.getUint32(offset+20,true)
  const nameLength=view.getUint16(offset+28,true),extraLength=view.getUint16(offset+30,true),commentLength=view.getUint16(offset+32,true)
  const name=new TextDecoder().decode(bytes.slice(offset+46,offset+46+nameLength))
  if(name===entryName){
   const localOffset=view.getUint32(offset+42,true)
   if(view.getUint32(localOffset,true)!==0x04034b50)throw new Error('DOCX 正文数据损坏')
   const localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true)
   const start=localOffset+30+localNameLength+localExtraLength
   const compressed=bytes.slice(start,start+compressedSize)
   if(method===0)return new TextDecoder().decode(compressed)
   if(method===8){
    if(typeof DecompressionStream==='undefined')throw new Error('当前浏览器不支持 DOCX 解压，请改用 Final Draft 或 TXT 文件')
    const stream=new Blob([compressed]).stream().pipeThrough(new DecompressionStream('deflate-raw'))
    return await new Response(stream).text()
   }
   throw new Error('DOCX 使用了暂不支持的压缩方式')
  }
  offset+=46+nameLength+extraLength+commentLength
 }
 throw new Error('DOCX 文件中没有找到正文')
}
async function paragraphsFromDocx(buffer:ArrayBuffer):Promise<ImportedParagraph[]>{
 const xml=await readZipEntry(buffer,'word/document.xml')
 const document=new DOMParser().parseFromString(xml,'application/xml')
 if(document.querySelector('parsererror'))throw new Error('Word 正文 XML 无法解析')
 const nodes=Array.from(document.getElementsByTagNameNS(xmlNS,'p'))
 const texts=nodes.map(node=>Array.from(node.getElementsByTagNameNS(xmlNS,'t')).map(item=>item.textContent??'').join('').trim())
 const result:ImportedParagraph[]=[]
 for(let index=0;index<nodes.length;index++){
  const text=texts[index]
  if(!text)continue
  const styleNode=nodes[index].getElementsByTagNameNS(xmlNS,'pStyle')[0]
  const style=(styleNode?.getAttributeNS(xmlNS,'val')??'').toLowerCase()
  let type:ImportedParagraph['type']='action'
  if(/scene.?heading|场景标题|场次标题|heading[23]/.test(style))type='sceneHeading'
  else if(/character|人物/.test(style))type='characterCue'
  else if(/dialogue|对白/.test(style))type='dialogue'
  else if(/parenthetical|括号/.test(style))type='parenthetical'
  else if(/transition|转场/.test(style))type='transition'
  else type=classifyLine(text,texts[index-1]??'',texts[index+1]??'')
  result.push({type,text})
 }
 return result
}
export function groupImportedParagraphs(paragraphs:ImportedParagraph[]):ImportedScene[]{
 let usable=paragraphs.filter(item=>item.text.trim())
 const firstSceneHeading=usable.findIndex(item=>item.type==='sceneHeading')
 if(firstSceneHeading>0)usable=usable.slice(firstSceneHeading)
 if(!usable.length)throw new Error('文件中没有识别到可导入的剧本文字')
 const scenes:ImportedScene[]=[]
 let current:ImportedParagraph[]=[]
 let heading='导入剧本'
 const flush=()=>{
  if(!current.length)return
  const body=current.filter(item=>item.type!=='sceneHeading')
  const html=body.map(item=>'<p data-screenplay="'+item.type+'">'+escapeHtml(item.text)+'</p>').join('')
  scenes.push({heading,html,plainText:body.map(item=>item.text).join('\n')})
 }
 usable.forEach(item=>{
  if(item.type==='sceneHeading'){
   flush()
   current=[]
   heading=item.text
  }
  current.push(item)
 })
 flush()
 if(!scenes.length)throw new Error('未能识别剧本场次')
 if(scenes.length>500)throw new Error('单次最多导入 500 场，请拆分文件后分批导入')
 return scenes
}
export async function parseScreenplayFile(file:File):Promise<ImportedScene[]>{
 const name=file.name.toLowerCase()
 let paragraphs:ImportedParagraph[]
 if(name.endsWith('.fdx'))paragraphs=paragraphsFromFdx(await file.text())
 else if(name.endsWith('.docx'))paragraphs=await paragraphsFromDocx(await file.arrayBuffer())
 else if(name.endsWith('.txt')||name.endsWith('.fountain'))paragraphs=paragraphsFromText(await file.text())
 else throw new Error('目前支持 DOCX、FDX、TXT 和 Fountain 格式；旧版 DOC 或 PDF 请先转换为 DOCX / TXT')
 return groupImportedParagraphs(paragraphs)
}
