export function printScreenplay(html:string,title:string,projectName:string,targetWindow?:Window|null) {
  const parsed=new DOMParser().parseFromString(html,'text/html')
  parsed.querySelectorAll('script,style,iframe,object,embed,form,svg,math').forEach(node=>node.remove())
  parsed.body.querySelectorAll('*').forEach(node=>Array.from(node.attributes).forEach(attr=>{if(attr.name.toLowerCase().startsWith('on')||attr.value.trim().toLowerCase().startsWith('javascript:'))node.removeAttribute(attr.name)}))
  const content=parsed.body.innerHTML
  const win=targetWindow===undefined?window.open('','_blank','width=1000,height=800'):targetWindow
  if(!win)throw new Error('浏览器阻止了打印窗口，请允许本站打开弹窗后重试。')
  win.opener=null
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
