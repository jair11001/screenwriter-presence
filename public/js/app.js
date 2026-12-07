/* ---------- 真实业务 API ---------- */
/* Prefer durable local storage, fall back to tab storage, then memory for restricted mobile webviews. */
var SW_STORAGE=(function(){
 var memory=Object.create(null),stores=[];
 function add(getter){try{var s=getter(),k="__sw_storage_probe__";s.setItem(k,"1");s.removeItem(k);stores.push(s)}catch(e){}}
 add(function(){return window.localStorage});
 add(function(){return window.sessionStorage});
 function getItem(k){for(var i=0;i<stores.length;i++){try{var v=stores[i].getItem(k);if(v!==null)return v}catch(e){stores.splice(i--,1)}}return Object.prototype.hasOwnProperty.call(memory,k)?memory[k]:null}
 function setItem(k,v){v=String(v);memory[k]=v;var saved=false;for(var i=0;i<stores.length;i++){try{stores[i].setItem(k,v);saved=true}catch(e){stores.splice(i--,1)}}return saved}
 function removeItem(k){for(var i=0;i<stores.length;i++){try{stores[i].removeItem(k)}catch(e){stores.splice(i--,1)}}delete memory[k]}
 function keys(){var found=Object.keys(memory);for(var i=0;i<stores.length;i++){try{for(var j=0;j<stores[i].length;j++){var k=stores[i].key(j);if(k&&found.indexOf(k)<0)found.push(k)}}catch(e){stores.splice(i--,1)}}return found}
 return{getItem:getItem,setItem:setItem,removeItem:removeItem,keys:keys,hasPersistentStorage:function(){return stores.length>0}};
})();
(function(){
 // Production browser requests use the Pages origin; the Pages Function proxies /api/* to Worker.
 // Local development keeps using the standalone Wrangler Worker on port 8787.
 const BASE=(location.hostname==="localhost"||location.hostname==="127.0.0.1")?"http://127.0.0.1:8787":location.origin,KEY="sw_session_token";
 let token=SW_STORAGE.getItem(KEY)||"";
 const times=new Map();
  function error(message,status){var e=new Error(message||"请求失败");e.status=status;e.conflict=status===409;throw e}
 async function req(path,opts){
  opts=opts||{};var headers={};if(opts.headers){if(typeof Headers!=="undefined"&&opts.headers instanceof Headers)opts.headers.forEach(function(v,k){headers[k]=v});else Object.keys(opts.headers).forEach(function(k){headers[k]=opts.headers[k]})}headers["Content-Type"]="application/json";
  var publicAuth=path==="/api/auth/login"||path==="/api/auth/register",hadSession=!!token&&!publicAuth;if(token&&!publicAuth)headers.Authorization="Bearer "+token;
  var useKeepalive=!!opts.keepalive,response,controller=!useKeepalive&&typeof AbortController==="function"?new AbortController():null,timeout=controller?setTimeout(function(){controller.abort()},25000):null,requestOptions={...opts,headers:headers,credentials:"omit"};
  if(controller)requestOptions.signal=controller.signal;
  try{response=await fetch(BASE+path,requestOptions)}
  catch(e){
   if(e&&e.name==="AbortError")error("账户服务连接超时（25秒）。请切换网络后重试。");
   if(typeof navigator!=="undefined"&&navigator.onLine===false)error("设备当前处于离线状态，请恢复网络后重试。");
   var origin=typeof location!=="undefined"?location.origin:"当前页面";error("无法连接创作服务。当前页面来源："+origin+"；请检查网络，或核对该域名是否已加入 API 跨域白名单。");
  }
  finally{if(timeout!==null)clearTimeout(timeout)}
  var data={};try{data=await response.json()}catch(e){}
  if(response.status===401){token="";SW_STORAGE.removeItem(KEY);if(hadSession)window.dispatchEvent(new Event("sw-session-invalid"))}
  if(!response.ok)error(data.error||("服务请求失败（"+response.status+"）"),response.status);
  return data
 }
 function session(data){token=data.token||"";if(token)SW_STORAGE.setItem(KEY,token);return data.user}
 function project(p){return{id:p.id,title:p.title,type:p.project_type,status:p.status,updatedAt:p.updated_at,createdAt:p.created_at,targetWords:p.target_words}}
 function materialTemplate(name,templates){return(templates||[]).find(function(item){return item&&item.name===name})||null}
 function group(n){if(/选题|一句话|梗概|项目创意|核心议题|核心概念/.test(n))return"前期策划";if(/人物|角色|关系|行当/.test(n))return"人物与关系";if(/大纲|结构|分集|集数|场景规划|情节线索/.test(n))return"结构设计";if(/剧本|解说词|唱词|歌词|对白/.test(n))return"正文创作";if(/拍摄|分镜|剪辑|视觉|声音|录音|舞台调度|身段|声腔|音乐/.test(n))return"视听与制作设计";if(/史料|资料|核查|采访|对象/.test(n))return"采风与资料核查";return"创作资料"}
 function plain(c){if(!c)return"";if(c.k==="script")return(c.b||[]).map(function(x){return x[1]||""}).join("\n");var a=(c.f||[]).filter(Boolean);(c.l||[]).forEach(function(x){x.forEach(function(y){a=a.concat(y)})});return a.join("\n")}
 function download(name,mime,data){var u=URL.createObjectURL(new Blob([data],{type:mime})),a=document.createElement("a");a.href=u;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(u)},1500)}
 function xml(v){return String(v||"").replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
 function crc32(bytes){var c=0xffffffff;for(var i=0;i<bytes.length;i++){c^=bytes[i];for(var j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
 function zipStore(files){
  var enc=new TextEncoder(),locals=[],centrals=[],offset=0;
  Object.keys(files).forEach(function(name){
   var n=enc.encode(name),d=enc.encode(files[name]),crc=crc32(d),lh=new Uint8Array(30+n.length+d.length),lv=new DataView(lh.buffer);
   lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint16(6,0,true);lv.setUint16(8,0,true);lv.setUint32(14,crc,true);lv.setUint32(18,d.length,true);lv.setUint32(22,d.length,true);lv.setUint16(26,n.length,true);lh.set(n,30);lh.set(d,30+n.length);locals.push(lh);
   var ch=new Uint8Array(46+n.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0,true);cv.setUint16(10,0,true);cv.setUint32(16,crc,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);ch.set(n,46);centrals.push(ch);offset+=lh.length
  });
  var centralSize=centrals.reduce(function(a,b){return a+b.length},0),end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,centrals.length,true);ev.setUint16(10,centrals.length,true);ev.setUint32(12,centralSize,true);ev.setUint32(16,offset,true);
  var all=locals.concat(centrals,[end]),size=all.reduce(function(a,b){return a+b.length},0),out=new Uint8Array(size),at=0;all.forEach(function(x){out.set(x,at);at+=x.length});return out
 }
 function makeDocx(title,blocks,summary){
  var escx=xml,paragraphs='<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:before="5400" w:after="600"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="SimSun" w:hAnsi="SimSun" w:eastAsia="宋体"/><w:b/><w:sz w:val="48"/></w:rPr><w:t>'+escx(title)+'</w:t></w:r></w:p><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="SimSun" w:hAnsi="SimSun" w:eastAsia="宋体"/><w:sz w:val="28"/></w:rPr><w:t>'+escx(ST.proj.type)+'正文</w:t></w:r></w:p><w:p><w:r><w:br w:type="page"/></w:r></w:p>';
  if(summary){paragraphs+='<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="360"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="SimSun" w:hAnsi="SimSun" w:eastAsia="宋体"/><w:b/><w:sz w:val="28"/></w:rPr><w:t>故事梗概</w:t></w:r></w:p>';String(summary).split(/\n+/).forEach(function(line){if(line.trim())paragraphs+='<w:p><w:pPr><w:spacing w:line="360" w:lineRule="auto"/><w:ind w:firstLine="420"/></w:pPr><w:r><w:rPr><w:rFonts w:eastAsia="宋体"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">'+escx(line)+'</w:t></w:r></w:p>'});paragraphs+='<w:p><w:r><w:br w:type="page"/></w:r></w:p>'}
  paragraphs+='<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="360"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>'+escx(ST.proj.type)+'正文</w:t></w:r></w:p>';
  blocks.forEach(function(row){
   var t=row[0],v=row[1]||"";if(t==="pb"){paragraphs+='<w:p><w:r><w:br w:type="page"/></w:r></w:p>';return}
   var isFilm=["电影","短片","电视剧","网络剧","网络微短剧","动画"].indexOf(ST.proj.type)>=0,unit=SCRIPT_ACTIVE.unitKey||"s",item=T.filter(function(x){return x[1]===t})[0];
   if(!isFilm&&item&&v)v=item[0]+"："+v;
   var ppr='<w:spacing w:line="360" w:lineRule="auto" w:after="80"/>';
   if(isFilm&&t===unit)ppr+='<w:keepNext/><w:ind w:firstLine="420"/>';
   else if(isFilm&&t==="c")ppr+='<w:jc w:val="center"/><w:keepNext/>';
   else if(isFilm&&t==="d")ppr+='<w:ind w:left="2400" w:right="2400"/>';
   else ppr+='<w:ind w:firstLine="420"/>';
   var rpr='<w:rFonts w:ascii="SimSun" w:hAnsi="SimSun" w:eastAsia="宋体"/><w:sz w:val="24"/>';
   if(isFilm&&t===unit)rpr+='<w:b/>';
   if(isFilm&&t==="b")rpr+='<w:i/>';
   paragraphs+='<w:p><w:pPr>'+ppr+'</w:pPr><w:r><w:rPr>'+rpr+'</w:rPr><w:t xml:space="preserve">'+escx(v)+'</w:t></w:r></w:p>'
  });
  var documentXml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><w:body>'+paragraphs+'<w:sectPr><w:footerReference w:type="default" r:id="rId1"/><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>';
  var footer='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:ftr xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText> PAGE </w:instrText></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';
  return zipStore({
   "[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/></Types>',
   "_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',
   "word/document.xml":documentXml,
   "word/_rels/document.xml.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/></Relationships>',
   "word/footer1.xml":footer
  })
 }
 function materialLines(model,root){
  var lines=[];
  [].forEach.call(root.querySelectorAll(".sy,.fd"),function(field){
   if(field.closest(".it"))return;
   var label=field.querySelector("label"),mark=field.querySelector("i"),value=field.querySelector("[contenteditable],input,select,textarea");
   var v=value?(value.matches("input,select,textarea")?value.value:value.textContent):"";
   if(!v||!String(v).trim())return;
   if(label&&label.textContent.trim())lines.push(label.textContent.trim());
   else if(mark&&mark.textContent.trim())lines.push(mark.textContent.trim());
   lines.push(String(v).trim(),"");
  });
  [].forEach.call(root.querySelectorAll(".lst"),function(list){
   [].forEach.call(list.children,function(item){
    if(!item.classList.contains("it")||item.hasAttribute("data-del"))return;
    var vals=[].slice.call(item.querySelectorAll("[data-field],[contenteditable='true'],input,select,textarea")).map(function(e){return e.matches("input,select,textarea")?e.value:e.textContent}).filter(function(v){return v&&v.trim()});
    if(vals.length)lines.push(vals.join("　｜　"),"");
   });
  });
  while(lines.length&&lines[lines.length-1]==="")lines.pop();
  return lines;
 }
 function makeMaterialDocx(title,subtitle,lines){
  var ps='<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="360"/></w:pPr><w:r><w:rPr><w:rFonts w:eastAsia="宋体"/><w:b/><w:sz w:val="32"/></w:rPr><w:t>'+xml(title)+'</w:t></w:r></w:p>';
  if(subtitle)ps+='<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="480"/></w:pPr><w:r><w:rPr><w:rFonts w:eastAsia="宋体"/><w:sz w:val="24"/></w:rPr><w:t>'+xml(subtitle)+'</w:t></w:r></w:p>';
  lines.forEach(function(line){if(!line){ps+='<w:p><w:pPr><w:spacing w:after="100"/></w:pPr></w:p>';return}ps+='<w:p><w:pPr><w:spacing w:line="360" w:lineRule="auto" w:after="120"/><w:ind w:firstLine="420"/></w:pPr><w:r><w:rPr><w:rFonts w:ascii="SimSun" w:hAnsi="SimSun" w:eastAsia="宋体"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">'+xml(line)+'</w:t></w:r></w:p>'});
  var doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+ps+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417"/></w:sectPr></w:body></w:document>';
  return zipStore({"[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',"_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',"word/document.xml":doc});
 }
 function printMaterial(title,subtitle,lines){
  var node=document.createElement("section");node.className="print-document";
  var h=document.createElement("h1");h.textContent=title;node.appendChild(h);
  if(subtitle){var sub=document.createElement("p");sub.className="print-subtitle";sub.textContent=subtitle;node.appendChild(sub)}
  lines.forEach(function(line){var p=document.createElement("p");p.textContent=line;node.appendChild(p)});
  return node;
 }
 async function exportDoc(id,opt){
  var model=readModel(ST.kind,pa),title=ST.proj.title||"未命名剧本";
  if(opt.format==="pdf"){
   var oldTitle=document.title;document.title=title+"—创作材料";
   if(ST.kind!=="script"){
    var lines=materialLines(model,pa),printNode=printMaterial(title,(curDoc()&&curDoc().name)||"创作材料",lines),oldDisplay=pa.style.display;
    $("sc").insertBefore(printNode,pa);pa.style.display="none";window.print();printNode.remove();pa.style.display=oldDisplay;document.title=oldTitle;return{printed:true}
   }
   document.title=title+"—"+ST.proj.type+"正文";
   var sd=ST.docs.find(function(x){return x.kind==="submission"})||ST.docs.find(function(x){return x.kind==="synopsis"}),summary="";
   if(sd){try{var sm=(await req("/api/materials/"+encodeURIComponent(sd.id))).material;summary=plain(sm.content_json).trim()}catch(e){}}
   var front=document.createElement("div");front.className="print-front";
   var cover=document.createElement("div");cover.className="print-cover";var coverTitle=document.createElement("h1");coverTitle.textContent=title;var coverSub=document.createElement("p");coverSub.textContent=ST.proj.type+"正文";cover.append(coverTitle,coverSub);
   front.appendChild(cover);if(summary&&summary.trim()){var synopsis=document.createElement("div");synopsis.className="print-summary";var sh=document.createElement("h2");sh.textContent="故事梗概";var sp=document.createElement("p");sp.textContent=summary.trim();synopsis.append(sh,sp);front.appendChild(synopsis)}
   var hiddenEmpty=[];[].forEach.call(pa.children,function(node){if(node.tagName==="P"&&node.dataset.t!=="pb"&&!node.textContent.trim()){hiddenEmpty.push([node,node.style.display]);node.style.display="none"}});
   $("sc").insertBefore(front,pa);window.print();front.remove();hiddenEmpty.forEach(function(x){x[0].style.display=x[1]});document.title=oldTitle;return{printed:true}
  }

  var rawBlocks=model.b||[],blocks=rawBlocks.filter(function(x){return x[0]==="pb"||String(x[1]||"").trim()});
  blocks=blocks.filter(function(x,i){return x[0]!=="pb"||(i>0&&i<blocks.length-1&&blocks[i-1][0]!=="pb"&&blocks[i+1][0]!=="pb")});
  if(opt.format==="txt"){var txt=ST.kind==="script"?blocks.map(function(x){var t=x[0],v=x[1],item=T.filter(function(y){return y[1]===t})[0];if(t==="pb")return "\n──────── 分页 ────────\n";if(["电影","短片","电视剧","网络剧","网络微短剧","动画"].indexOf(ST.proj.type)<0&&item)return "\n"+item[0]+"："+v;return t===(SCRIPT_ACTIVE.unitKey||"s")?"\n"+v:t==="c"?"\n          "+v:t==="d"?"     "+v:t==="b"?"（"+v+"）":t==="t"?"\n"+v:v}).join("\n"):materialLines(model,pa).join("\n");download(title+".txt","text/plain;charset=utf-8",txt);return{downloaded:true}}
  if(opt.format==="docx"&&ST.kind!=="script"){download(title+".docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",makeMaterialDocx(title,(curDoc()&&curDoc().name)||"创作材料",materialLines(model,pa)));return{downloaded:true}}
  if(opt.format==="fdx"){var map={s:"Scene Heading",c:"Character",d:"Dialogue",b:"Parenthetical",t:"Transition",pb:"Page Break","":"Action"};map[SCRIPT_ACTIVE.unitKey||"s"]="Scene Heading";var body=blocks.map(function(x){return'<Paragraph Type="'+(map[x[0]]||"Action")+'"><Text>'+xml(x[1])+'</Text></Paragraph>'}).join("");download(title+".fdx","application/xml;charset=utf-8",'<?xml version="1.0" encoding="UTF-8"?><FinalDraft DocumentType="Script" Template="No" Version="5"><Content>'+body+'</Content></FinalDraft>');return{downloaded:true}}
  if(opt.format==="docx"){if(ST.kind!=="script")error("DOCX 文学剧本导出仅适用于剧本正文");var summaryDoc=ST.docs.find(function(x){return x.kind==="submission"})||ST.docs.find(function(x){return x.kind==="synopsis"}),summary="";if(summaryDoc){var sm=(await req("/api/materials/"+encodeURIComponent(summaryDoc.id))).material;summary=plain(sm.content_json)}download(title+".docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",makeDocx(title,blocks,summary));return{downloaded:true}}
  error("不支持该导出格式，未生成伪格式文件")
 }
 window.ScreenwriterAPI={
  materialGroup:group,
  auth:{
   me:async function(){if(!token)return null;try{return(await req("/api/auth/me")).user}catch(e){if(e.status===401)return null;throw e}},
   login:async function(v){return session(await req("/api/auth/login",{method:"POST",body:JSON.stringify(v)}))},
   register:async function(v){return session(await req("/api/auth/register",{method:"POST",body:JSON.stringify(v)}))},
   forgot:async function(){error("密码重置邮件服务尚未配置，请联系平台管理员")},
   logout:async function(){token="";SW_STORAGE.removeItem(KEY);return true},
   deleteAccount:async function(){var result=await req("/api/auth/account",{method:"DELETE"});token="";SW_STORAGE.removeItem(KEY);return result}
  },
  projects:{
   list:async function(){return(await req("/api/projects")).projects.map(project)},
   create:async function(v){return project((await req("/api/projects",{method:"POST",body:JSON.stringify({title:v.title,projectType:v.type})})).project)},
   update:async function(id,v){return project((await req("/api/projects/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify({title:v.title})})).project)},
   delete:async function(id){var result=await req("/api/projects/"+encodeURIComponent(id),{method:"DELETE"});SW_STORAGE.keys().filter(function(k){return k.indexOf("sw_draft_"+id+":")===0}).forEach(function(k){SW_STORAGE.removeItem(k)});return result}
  },
  workbench:{
   get:async function(key){return req("/api/workbench-tools/"+encodeURIComponent(key))},
   save:async function(key,payload,options){var body=JSON.stringify({payload:payload});return req("/api/workbench-tools/"+encodeURIComponent(key),{method:"PUT",body:body,keepalive:!!(options&&options.keepalive)&&keepaliveSafe(body)})},
   history:async function(key){return req("/api/workbench-tools/"+encodeURIComponent(key)+"/history")},
   createHistory:async function(key){return req("/api/workbench-tools/"+encodeURIComponent(key)+"/history",{method:"POST",body:"{}"})},
  },
  docs:{
   list:async function(id){var response=await req("/api/projects/"+encodeURIComponent(id)+"/materials"),rows=response.materials||[],templates=Array.isArray(response.templates)?response.templates:[];times.clear();var docs=rows.map(function(m){times.set(m.id,m.updated_at);var meta=materialTemplate(m.material_type||m.title,templates);return{id:m.id,name:m.title,hint:meta&&meta.hint||"核心内容 · 关键细节 · 依据来源 · 待解决问题",group:group(m.title),kind:meta&&meta.renderer||"notes",renderer:meta&&meta.renderer||"notes",templateId:m.material_type||m.title,status:m.plain_text?1:0,materialType:m.material_type,updatedAt:m.updated_at}});docs.availableTemplates=templates;return docs},
   get:async function(projectId,id){var m=(await req("/api/materials/"+encodeURIComponent(id))).material;times.set(id,m.updated_at);return{content:m.content_json&&Object.keys(m.content_json).length?m.content_json:null,rev:Date.parse(m.updated_at)||0,updatedAt:m.updated_at}},
   create:async function(projectId,v,options){var payload={materialType:v.materialType,title:v.title};if(v.content){payload.contentJson=v.content;payload.plainText=plain(v.content)}var body=JSON.stringify(payload);var m=(await req("/api/projects/"+encodeURIComponent(projectId)+"/materials",{method:"POST",body:body,keepalive:!!(options&&options.keepalive)&&keepaliveSafe(body)})).material;times.set(m.id,m.updated_at);var meta=materialTemplate(m.material_type||m.title,ST.docs&&ST.docs.availableTemplates);return{id:m.id,name:m.title,hint:meta&&meta.hint||"核心内容 · 关键细节 · 依据来源 · 待解决问题",group:group(m.title),kind:meta&&meta.renderer||"notes",renderer:meta&&meta.renderer||"notes",templateId:m.material_type||m.title,materialType:m.material_type,updatedAt:m.updated_at,status:m.plain_text?1:0}},
   save:async function(projectId,id,v,options){var body=JSON.stringify({contentJson:v.content,plainText:plain(v.content),expectedUpdatedAt:times.get(id)||null});var m=(await req("/api/materials/"+encodeURIComponent(id),{method:"PATCH",body:body,keepalive:!!(options&&options.keepalive)&&keepaliveSafe(body)})).material;times.set(id,m.updated_at);return{rev:Date.parse(m.updated_at)||Date.now(),updatedAt:m.updated_at}},
   delete:async function(id){return req("/api/materials/"+encodeURIComponent(id),{method:"DELETE"})}
  },
  versions:{
   list:async function(){return(await req("/api/materials/"+encodeURIComponent(ST.cur)+"/revisions")).revisions.map(function(v){return{id:v.id,n:v.revision_number,note:v.change_note||v.version_label,label:v.version_label,plainText:v.plain_text||"",at:v.created_at,expiresAt:v.expires_at}})},
   create:async function(id,v){var x=(await req("/api/materials/"+encodeURIComponent(ST.cur)+"/revisions",{method:"POST",body:JSON.stringify({label:v.note||"手动版本",changeNote:v.note||""})})).revision;return{id:x.id,n:x.revision_number,note:x.change_note,label:x.version_label,at:x.created_at}},
   listForMaterial:async function(id){return(await req("/api/materials/"+encodeURIComponent(id)+"/revisions")).revisions},
   createForMaterial:async function(id,note){return(await req("/api/materials/"+encodeURIComponent(id)+"/revisions",{method:"POST",body:JSON.stringify({label:note||"分镜头历史版本",changeNote:note||"分镜头历史版本"})})).revision},
   get:async function(revision){return(await req("/api/revisions/"+encodeURIComponent(revision))).revision}
  },
  export:exportDoc,
  admin:{
   metrics:async function(){return req("/api/admin/metrics")},
   details:async function(section){return req("/api/admin/metrics/"+encodeURIComponent(section))},
   users:async function(){return(await req("/api/admin/users")).users},
   update:async function(id,v){return req("/api/admin/users/"+encodeURIComponent(id),{method:"PATCH",body:JSON.stringify(v)})}
  },
  assist:{suggest:async function(){error("智能创作服务尚未接入")},decide:async function(){error("智能创作服务尚未接入")}}
 };
})();
var CLOUD_SAVE_DEBOUNCE_MS=1200;
function keepaliveSafe(body){try{return typeof TextEncoder==="function"&&new TextEncoder().encode(body).byteLength<=60000}catch(_){return body.length<=12000}}
var A=function(){return window.ScreenwriterAPI},$=function(i){return document.getElementById(i)},ST={proj:null,docs:[],cur:null,rev:0,user:null,ps:[]};
/* ---------- 通用 ---------- */
function toast(t,act){var e=$("toast");e.textContent=t;e.classList.toggle("act",!!act);if(act){var b=document.createElement("button");b.textContent=act.label;b.onclick=function(){e.classList.remove("on");act.fn()};e.appendChild(b)}e.classList.add("on");clearTimeout(toast._t);toast._t=setTimeout(function(){e.classList.remove("on")},act?6000:2400)}
var NAVIGATION_SEQUENCE=0,WORKSPACE_ROUTE_KEY="sw_route_state_v1";
function readWorkspaceRoute(){try{var raw=sessionStorage.getItem(WORKSPACE_ROUTE_KEY),route=raw?JSON.parse(raw):null;return route&&route.version===1&&typeof route.view==="string"?route:null}catch(e){return null}}
function saveWorkspaceRoute(view){
 if(view==="s-auth")return;
 var route={version:1,view:view};
 if(view==="s-edit"){route.projectId=ST.proj&&ST.proj.id||"";route.materialId=ST.cur||""}
 if(view==="s-storyboard"){route.storyboardProjectId=typeof SB!=="undefined"&&SB.projectId||"";route.storyboardDocId=typeof SB!=="undefined"&&SB.docId||""}
 if(view==="s-festivals")route.festivalId=activeFestivalId||"";
 try{sessionStorage.setItem(WORKSPACE_ROUTE_KEY,JSON.stringify(route))}catch(e){}
}
var WORKSPACE_SCROLL_POSITIONS=Object.create(null);
function workspaceScrollNode(id){var section=$(id);if(!section)return null;if(id==="s-edit")return section.querySelector(".scroll")||section;return section}
function workspaceHasMeaningfulContent(id){
 if(id==="s-storyboard")return typeof SB!=="undefined"&&Array.isArray(SB.shots)&&SB.shots.some(function(x){return(x.values||[]).slice(x.type==="scene"?1:2).some(function(v){return String(v||"").trim()})});
 if(id==="s-production")return typeof wbHasContent==="function"&&typeof wbData!=="undefined"&&!!wbData.production&&wbHasContent("production");
 if(id==="s-pitch")return typeof wbHasContent==="function"&&typeof wbData!=="undefined"&&!!wbData.pitch&&wbHasContent("pitch");
 if(id==="s-edit")return Array.isArray(ST.docs)&&ST.docs.some(function(doc){return !!doc.status});
 return false
}
function go(id,cb){
 if(id==="s-admin"&&(!ST.user||ST.user.role!=="admin"||String(ST.user.email||"").toLowerCase()!=="2301659986@qq.com"||!isDesktopAdminViewport())){toast("管理者控制台仅对指定管理账号开放，且仅支持桌面端。");return}
 if(id!=="s-auth")saveWorkspaceRoute(id);
 var previous=document.querySelector("body > section:not([hidden])");
 if(previous&&previous.id!==id){
  if(previous.id==="s-edit")flush({keepalive:true}).catch(function(){});
  if(previous.id==="s-storyboard"&&typeof sbSave==="function")sbSave({keepalive:true});
  if(previous.id==="s-production"&&typeof wbSave==="function"&&wbLoaded.production)wbSave("production",false,{keepalive:true});
  if(previous.id==="s-pitch"&&typeof wbSave==="function"&&wbLoaded.pitch)wbSave("pitch",false,{keepalive:true});
  var previousScroller=workspaceScrollNode(previous.id);if(previousScroller){if(workspaceHasMeaningfulContent(previous.id))WORKSPACE_SCROLL_POSITIONS[previous.id]=previousScroller.scrollTop;else delete WORKSPACE_SCROLL_POSITIONS[previous.id]}}
 var sequence=++NAVIGATION_SEQUENCE,w=$("wipe"),workspace=["s-home","s-storyboard","s-resources","s-production","s-pitch","s-submissions","s-festivals","s-achievements","s-account","s-admin"].indexOf(id)>=0;
 function applyView(){
  if(sequence!==NAVIGATION_SEQUENCE)return;
  document.querySelectorAll("body > section").forEach(function(s){s.hidden=s.id!==id});
  document.body.classList.toggle("workspace-open",workspace);
  var rail=$("workspace-rail");if(rail)rail.hidden=!workspace;
  if(rail)[].forEach.call(rail.querySelectorAll("[data-view]"),function(b){b.classList.toggle("on",b.dataset.view===id)});
  var targetScroller=workspaceScrollNode(id);if(targetScroller){if(workspaceHasMeaningfulContent(id)&&Object.prototype.hasOwnProperty.call(WORKSPACE_SCROLL_POSITIONS,id))targetScroller.scrollTop=WORKSPACE_SCROLL_POSITIONS[id];else targetScroller.scrollTop=0}
  cb&&cb();
 }
 w.className="in";
 setTimeout(function(){applyView();if(sequence===NAVIGATION_SEQUENCE)w.className="out"},450);
}
function modal(h){$("mc").innerHTML=h;$("md").classList.add("on")}function closeM(){$("md").classList.remove("on")}$("md").onclick=function(e){if(e.target==this)closeM()};
var fmt=function(t){var d=new Date(t);return (d.getMonth()+1)+"月"+d.getDate()+"日 "+("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2)};
/* ---------- 登录 ---------- */
var mode="login",tabs=$("tabs"),ink=tabs.querySelector("i");try{var inviteFromUrl=new URLSearchParams(location.search).get("invite");if(inviteFromUrl)$("registration-invite-code").value=inviteFromUrl.toUpperCase()}catch(e){}
function tabTo(b){mode=b.dataset.m;[].forEach.call(tabs.querySelectorAll("button"),function(x){x.classList.toggle("on",x==b)});ink.style.transform="translateX("+b.offsetLeft+"px)";ink.style.width=b.offsetWidth+"px";$("ab").textContent=mode=="login"?"登陆":"创建账号";$("at").textContent=mode=="login"?"继续您的创作":"开始您的创作";$("pw").autocomplete=mode=="login"?"current-password":"new-password";$("professional-identity-field").hidden=mode!=="register";$("professional-identity").required=mode==="register";$("registration-consent").hidden=mode!=="register";$("registration-invite-field").hidden=mode!=="register";$("terms-accepted").required=mode==="register";$("ae").textContent=""}
tabs.onclick=function(e){if(e.target.dataset.m)tabTo(e.target)};
$("sp").onclick=function(){var p=$("pw"),s=p.type=="password";p.type=s?"text":"password";this.textContent=s?"隐藏":"显示"};
$("af").addEventListener("submit",async function(e){
 e.preventDefault();var b=$("ab"),er=$("ae"),form=$("af"),label=mode==="login"?"登陆":"创建账号";
 if(b.disabled)return;
 var email=$("em").value.trim(),password=$("pw").value;
 if(!email||!password){er.textContent="请填写邮箱和密码。";return}
 ST.user=null;er.textContent="正在连接账户服务…";b.disabled=true;b.setAttribute("aria-busy","true");b.textContent="正在验证…";form.setAttribute("aria-busy","true");
 try{
  var payload={email:email,password:password};if(mode==="register"){payload.professionalIdentity=$("professional-identity").value;if(!payload.professionalIdentity){er.textContent="请选择你的身份。";return}if(!$("terms-accepted").checked){er.textContent="请先阅读并同意《用户服务协议》和《隐私政策》。";return}payload.termsAccepted=true;payload.privacyAccepted=true;payload.termsVersion="2026-12-06-v1";payload.privacyVersion="2026-12-06-v1";payload.inviteCode=$("registration-invite-code").value.trim()}var u=await A().auth[mode](payload);
  if(!u||!u.id)throw new Error("服务端未返回有效账户信息，请重试。");
  ST.user=u;if(!SW_STORAGE.hasPersistentStorage())toast("登录成功，但当前浏览器不允许保存登录状态；关闭页面后需要重新登录，建议使用系统浏览器打开。");showAuthenticatedWorkspace();updateAdminEntry();
  try{await restoreWorkspaceRoute()}catch(x){console.error("Workspace route restore failed after authentication",x);toHome();toast("登录成功，已打开项目档案；上次页面恢复失败。")}
 }catch(x){
  if(ST.user&&ST.user.id){console.error("Authenticated session UI recovery",x);showAuthenticatedWorkspace();toHome();toast("账户已验证，页面恢复异常，已返回项目档案。")}
  else{er.textContent=x&&x.message?x.message:"登录失败，请检查网络后重试。";form.classList.remove("shake");void form.offsetWidth;form.classList.add("shake")}
 }finally{b.disabled=false;b.removeAttribute("aria-busy");b.textContent=label;form.removeAttribute("aria-busy")}
});
var CLASSIC_SCENES=[];
var LOGIN_FILM_WRITERS={
 "《阳光灿烂的日子》":"姜文",
 "《牯岭街少年杀人事件》":"杨德昌、杨顺清、赖铭堂",
 "《悲情城市》":"吴念真、朱天文",
 "《霸王别姬》":"芦苇、李碧华",
 "《小城之春》":"李天济"
};
var LOGIN_FILM_POSTERS={
 "《白鹿原》":["bailuyuan-01.webp","bailuyuan-02.webp","bailuyuan-03.webp"],
 "《霸王别姬》":["bawang-01.WEBP","bawang-02.webp","bawang-03.webp"],
 "《悲情城市》":["beiqing-01.WEBP","beiqing-02.WEBP","beiqing-03.WEBP"],
 "《大象席地而坐》":["daxiang-01.WEBP","daxiang-02.webp","daxiang-03.webp"],
 "《寄生虫》":["jishengchong-01.WEBP","jishengchong-02.WEBP","jishengchong-03.WEBP"],
 "《孔雀》":["kongque-01.webp","kongque-02.webp","kongque-03.webp"],
 "《立春》":["lichun-01.webp","lichun-02.webp","lichun-03.webp"],
 "《任逍遥》":["renxiaoyao-01.webp","renxiaoyao-02.webp","renxiaoyao-03.webp"],
 "《牯岭街少年杀人事件》":["shaonian-01.webp","shaonian-02.webp","shaonian-03.webp"],
 "《诗》":["shi-01.webp","shi-02.webp","shi-03.webp"],
 "《小城之春》":["xiaocheng-01.webp","xiaocheng-02.webp","xiaocheng-03.webp"],
 "《阳光灿烂的日子》":["yangguang-01.webp","yangguang-02.webp","yangguang-03.webp"],
 "《夜宴》":["yeyan-01.webp","yeyan-02.webp","yeyan-03.webp"]
};
function syncLoginRegistrationHint(){
 var field=$("registration-invite-code");if(!field)return;
 if(matchMedia("(max-width:760px)").matches)field.removeAttribute("placeholder");
 else field.setAttribute("placeholder","如有朋友邀请，请填写邀请码");
}
var LOGIN_SCRIPT_LIBRARY_READY=false,LOGIN_SCRIPT_LIBRARY_REQUEST=null;
function loadLoginScriptLibrary(){
 if(LOGIN_SCRIPT_LIBRARY_READY)return Promise.resolve();
 if(LOGIN_SCRIPT_LIBRARY_REQUEST)return LOGIN_SCRIPT_LIBRARY_REQUEST;
 LOGIN_SCRIPT_LIBRARY_REQUEST=fetch("/data/剧本库.json",{cache:"no-cache"}).then(function(response){if(!response.ok)throw new Error("剧本库读取失败："+response.status);return response.json()}).then(function(data){
  var scenes=Array.isArray(data.scenes)?data.scenes:[],known=new Set(CLASSIC_SCENES.map(function(scene){return scene.title+"|"+scene.heading}));
  scenes.forEach(function(scene){if(!scene||typeof scene.title!=="string"||typeof scene.heading!=="string"||typeof scene.excerpt!=="string"||!scene.title||!scene.heading||!scene.excerpt)return;var key=scene.title+"|"+scene.heading;if(known.has(key))return;known.add(key);CLASSIC_SCENES.push(scene)});
  LOGIN_SCRIPT_LIBRARY_READY=true;
  if(!$("s-auth").hidden)startLoginScene();
 }).catch(function(error){LOGIN_SCRIPT_LIBRARY_READY=true;console.warn("登录页剧本库暂不可用，继续展示内置样本。",error)});
 return LOGIN_SCRIPT_LIBRARY_REQUEST;
}
var LOGIN_SCENE_TIMER=null;
var LOGIN_PAPER_REVEAL_MS=1900,LOGIN_POSTER_REVEAL_MS=5600,LOGIN_TYPE_SPEED_FACTOR=4/3;
function startLoginScene(){
 var box=$("typ"),title=$("login-film-title"),poster=$("login-film-poster");
 if(!box||!title)return;
 if(matchMedia("(max-width:760px)").matches){if(LOGIN_SCENE_TIMER!==null)clearTimeout(LOGIN_SCENE_TIMER);LOGIN_SCENE_TIMER=null;box.replaceChildren();return}
 if(poster)poster.hidden=true;
 if(!LOGIN_SCRIPT_LIBRARY_READY){loadLoginScriptLibrary();return;}
 if(!Array.isArray(CLASSIC_SCENES)||!CLASSIC_SCENES.length)return;
 if(LOGIN_SCENE_TIMER!==null)clearTimeout(LOGIN_SCENE_TIMER);
 var scene=CLASSIC_SCENES[Math.floor(Math.random()*CLASSIC_SCENES.length)];
 var posterFiles=LOGIN_FILM_POSTERS[scene.title]||[],posterLoaded=false,paperReady=false,posterRevealed=false;
 function revealPoster(){
  if(!poster||!posterLoaded||!paperReady||posterRevealed)return;
  posterRevealed=true;poster.hidden=false;poster.classList.remove("poster-reveal");void poster.offsetWidth;poster.classList.add("poster-reveal");
 }
 if(poster){
  poster.onload=function(){posterLoaded=true;revealPoster()};
  poster.onerror=function(){posterLoaded=false;poster.hidden=true};
  if(posterFiles.length)poster.src="/fengmian/"+posterFiles[Math.floor(Math.random()*posterFiles.length)];
  else{poster.removeAttribute("src");poster.hidden=true}
 }
 title.textContent=scene.title+" · "+[scene.year,scene.writer||LOGIN_FILM_WRITERS[scene.title]].filter(Boolean).join(" · ");
 var paragraphs=scene.excerpt.split(/\n\s*\n/).filter(Boolean);
 var total=scene.excerpt.length;
 box.dataset.length=total>650?"long":total>300?"medium":"short";
 box.replaceChildren();box.classList.add("is-typing");
 var heading=document.createElement("p");heading.className="login-screenplay-heading";box.appendChild(heading);
 var bodyNodes=paragraphs.map(function(){var p=document.createElement("p");p.className="login-screenplay-action";box.appendChild(p);return p});
 var tasks=[{node:heading,text:scene.heading}].concat(paragraphs.map(function(text,index){return{node:bodyNodes[index],text:text}}));
 var taskIndex=0,charIndex=0,chars=[],cursor=null,rhythmCount=0,rhythmPauseAt=7+Math.floor(Math.random()*6);
 function removeCursor(){if(cursor&&cursor.parentNode)cursor.remove();cursor=null}
 function typeNext(){
  if(taskIndex>=tasks.length){LOGIN_SCENE_TIMER=null;box.classList.remove("is-typing");return}
  var task=tasks[taskIndex];
  if(!chars.length)chars=Array.from(task.text);
  if(charIndex<chars.length){
   removeCursor();
   var ch=chars[charIndex++];task.node.appendChild(document.createTextNode(ch));
   cursor=document.createElement("span");cursor.className="login-typing-caret";cursor.setAttribute("aria-hidden","true");task.node.appendChild(cursor);
   var pause=/[。！？；：]/.test(ch)?749+Math.floor(Math.random()*260):/[，、]/.test(ch)?375+Math.floor(Math.random()*160):/[“”‘’（）]/.test(ch)?216+Math.floor(Math.random()*116):65+Math.floor(Math.random()*39);
   if(/[。！？；：，、]/.test(ch)){rhythmCount=0;rhythmPauseAt=7+Math.floor(Math.random()*6)}else if(!/\\s/.test(ch)&&++rhythmCount>=rhythmPauseAt){pause+=150+Math.floor(Math.random()*130);rhythmCount=0;rhythmPauseAt=7+Math.floor(Math.random()*6)}
   pause=Math.round(pause*LOGIN_TYPE_SPEED_FACTOR);
   LOGIN_SCENE_TIMER=setTimeout(typeNext,pause);return;
  }
  if(taskIndex===tasks.length-1){LOGIN_SCENE_TIMER=null;box.classList.remove("is-typing");return}
  removeCursor();taskIndex++;charIndex=0;chars=[];
  LOGIN_SCENE_TIMER=setTimeout(typeNext,Math.round((taskIndex===1?504:312)*LOGIN_TYPE_SPEED_FACTOR));
 }
 // The paper is the only lead-in. As soon as it finishes, poster development
 // and screenplay typing begin together; a late poster never blocks typing.
 LOGIN_SCENE_TIMER=setTimeout(function(){
  paperReady=true;revealPoster();typeNext();
 },LOGIN_PAPER_REVEAL_MS);
}
var screenwritingLibraryData=null;
function renderScreenwritingLibrary(data){
 var root=$("resource-content");root.replaceChildren();
 var policies=data.policyDocs||[],books=data.books||[],writers=data.writers||[],librarySourceHosts=new Set(),librarySourceUrls=new Set();
 function librarySourceHost(url){var match=String(url||"").match(/^https?:\/\/([^/]+)/i);return match?match[1].toLowerCase():""}
 function claimLibrarySource(url){var href=String(url||"").trim();if(!/^https?:\/\//i.test(href)||librarySourceUrls.has(href))return false;librarySourceUrls.add(href);return true}
 var modules=data.modules||[],modulesById={};modules.forEach(function(module){modulesById[module.id]=module});
 var rightsModule=modulesById.rightsResources||null;
 function appendLibraryModuleContent(panel,module){
  function appendResourceLink(target,resource){if(!resource||!resource.url||!claimLibrarySource(resource.url))return;var a=document.createElement("a");a.className="library-inline-source";a.href=resource.url;a.target="_blank";a.rel="noopener noreferrer";a.textContent=(resource.label||"访问官方网站")+" ↗";target.appendChild(a)}
  (module.items||[]).forEach(function(item){
   var card=document.createElement("details");card.className="library-module-card";card.dataset.search=(module.name+" "+item.title+" "+item.type+" "+item.summary+" "+(item.fields||[]).join(" ")+" "+(item.sample||"")).toLowerCase();
   var summary=document.createElement("summary");summary.innerHTML='<span class="library-card-main"><b>'+esc(item.title)+'</b><small>'+esc(item.type||"资料条目")+'</small></span><span class="library-card-open">展开</span>';card.appendChild(summary);
   var body=document.createElement("div");body.className="library-module-body";body.innerHTML=(item.summary?'<p>'+esc(item.summary)+'</p>':"")+(item.fields&&item.fields.length?'<div class="library-field-tags">'+item.fields.map(function(field){return'<span>'+esc(field)+'</span>'}).join("")+'</div>':"");var itemUrl=item.sourceUrl||item.websiteUrl||item.url;if(itemUrl)appendResourceLink(body,{url:itemUrl,label:item.sourceLabel||"访问官方网站"});(item.resources||[]).forEach(function(resource){appendResourceLink(body,resource)});
   if(item.sample){var sample=document.createElement("section");sample.className="library-sample";var sampleHead=document.createElement("div");sampleHead.className="library-sample-head";sampleHead.innerHTML='<b>'+esc(item.sampleTitle||"实用示例")+'</b>';sample.appendChild(sampleHead);var pre=document.createElement("pre");pre.textContent=item.sample;sample.appendChild(pre);body.appendChild(sample)}
   if(item.downloadUrl){var download=document.createElement("a");download.className="library-template-download";download.href=item.downloadUrl;download.download="";download.textContent="下载可编辑模板 ↓";body.appendChild(download)}
   card.appendChild(body);panel.appendChild(card);
  });
 }
 var toolbar=document.createElement("div");toolbar.className="library-toolbar";
 toolbar.innerHTML='<div class="library-tabs" role="tablist" aria-label="资料库分类"><button type="button" class="on" data-library-tab="filmKnowledge" role="tab" aria-selected="true">电影知识</button><button type="button" data-library-tab="formatTools" role="tab" aria-selected="false">剧本格式示范</button><button type="button" data-library-tab="books" role="tab" aria-selected="false">剧作教材</button><button type="button" data-library-tab="writers" role="tab" aria-selected="false">代表编剧</button><button type="button" data-library-tab="policy" role="tab" aria-selected="false">政策、审查、合同</button></div><label class="library-search-wrap"><input class="in library-search" id="library-search" type="search" placeholder="输入关键词、作者或作品名称" aria-label="检索当前资料分类"></label>';
 root.appendChild(toolbar);
 var resultCount=document.createElement("div");resultCount.className="library-result-count";resultCount.hidden=true;root.appendChild(resultCount);
 var policyPanel=document.createElement("section");policyPanel.className="library-panel";policyPanel.dataset.panel="policy";policyPanel.hidden=true;
 var pHead=document.createElement("header");pHead.className="library-section-head";pHead.innerHTML='<div><h3>政策、审查、合同</h3></div>';policyPanel.appendChild(pHead);
 var policyGroups=[];policies.forEach(function(doc){var group=policyGroups.find(function(x){return x.name===doc.category});if(!group){group={name:doc.category,items:[]};policyGroups.push(group)}group.items.push(doc)});
 policyGroups.forEach(function(group){
  var section=document.createElement("section");section.className="library-category-block";
  var heading=document.createElement("div");heading.className="library-category-heading";heading.innerHTML='<h4>'+esc(group.name)+'</h4><small>'+group.items.length+' 项资料</small>';section.appendChild(heading);
  var grid=document.createElement("div");grid.className="library-policy-grid";
  group.items.forEach(function(doc){
   var card=document.createElement("details");card.className="library-policy-card";card.dataset.search=(doc.title+" "+doc.summary+" "+(doc.keyPoints||[]).join(" ")+" "+doc.issuer+" "+doc.category+" "+doc.date).toLowerCase();
   var summary=document.createElement("summary");summary.innerHTML='<span class="library-card-main"><b>'+esc(doc.title)+'</b><small>'+esc(doc.issuer)+' · '+esc(doc.date)+'</small></span><span class="library-card-open">查看</span>';card.appendChild(summary);
   var body=document.createElement("div");body.className="library-policy-body";
   var policyHost=librarySourceHost(doc.sourceUrl),policySourceLabel=policyHost&&!librarySourceHosts.has(policyHost)?(doc.sourceLabel||"查看官方原文"):"查看原文";if(policyHost)librarySourceHosts.add(policyHost);
   body.innerHTML='<span class="library-policy-tag">'+esc(doc.category)+'</span><p>'+esc(doc.summary)+'</p>'+(doc.keyPoints&&doc.keyPoints.length?'<ul>'+doc.keyPoints.map(function(x){return'<li>'+esc(x)+'</li>'}).join("")+'</ul>':"")+'<div class="library-source-actions"><a href="'+esc(doc.sourceUrl)+'" target="_blank" rel="noopener noreferrer">'+esc(policySourceLabel)+' ↗</a>'+(doc.downloadUrl?'<a href="'+esc(doc.downloadUrl)+'" target="_blank" rel="noopener noreferrer">下载原始文件 ↓</a>':"")+'</div>';
   card.appendChild(body);grid.appendChild(card);
  });section.appendChild(grid);policyPanel.appendChild(section);
 });
 if(rightsModule){
  var contractSection=document.createElement("section");contractSection.className="library-category-block library-contract-category";
  var contractHeading=document.createElement("div");contractHeading.className="library-category-heading";contractHeading.innerHTML='<h4>合同与法律权益</h4><small>'+(rightsModule.items||[]).length+' 项资料</small>';contractSection.appendChild(contractHeading);
  appendLibraryModuleContent(contractSection,rightsModule);policyPanel.appendChild(contractSection);
 }
 root.appendChild(policyPanel);
 var bookPanel=document.createElement("section");bookPanel.className="library-panel";bookPanel.dataset.panel="books";bookPanel.hidden=true;
 var bHead=document.createElement("header");bHead.className="library-section-head";bHead.innerHTML='<div><h3>剧作教材</h3></div>';bookPanel.appendChild(bHead);
 var bookGroups=["中国","世界"];
 bookGroups.forEach(function(group){
  var items=books.filter(function(book){return book.group===group});
  if(!items.length)return;
  var section=document.createElement("section");section.className="library-book-group";section.dataset.search=group;
  var heading=document.createElement("div");heading.className="library-category-heading";heading.innerHTML='<h4>'+group+'剧作教材</h4><small>'+items.length+' 本</small>';section.appendChild(heading);
  var bookGrid=document.createElement("div");bookGrid.className="library-book-grid";
  items.forEach(function(book){
   var card=document.createElement("details");card.className="library-book";card.dataset.search=(book.group+" "+book.title+" "+book.author+" "+book.coreConcept+" "+book.method+" "+book.use+" "+book.originalTitle).toLowerCase();
   var summary=document.createElement("summary");summary.innerHTML='<span class="library-card-main"><b>'+esc(book.title)+'</b><small>'+esc(book.author)+' · '+esc(book.year)+' · '+esc(book.originalTitle)+'</small></span><span class="library-card-open">阅读</span>';card.appendChild(summary);
   var body=document.createElement("div");body.className="library-book-body";var showBookSource=claimLibrarySource(book.sourceUrl);body.innerHTML='<div class="library-book-reading"><p><b>核心概念</b>'+esc(book.coreConcept)+'</p><p><b>创作方法</b>'+esc(book.method)+'</p><p><b>适用场景</b>'+esc(book.use)+'</p><p class="library-caution"><b>阅读边界</b>'+esc(book.caution)+'</p></div>'+(showBookSource?'<a href="'+esc(book.sourceUrl)+'" target="_blank" rel="noopener noreferrer">出版与资料来源 ↗</a>':"");card.appendChild(body);bookGrid.appendChild(card);
  });
  section.appendChild(bookGrid);bookPanel.appendChild(section);
 });root.appendChild(bookPanel);
 var writerPanel=document.createElement("section");writerPanel.className="library-panel";writerPanel.dataset.panel="writers";writerPanel.hidden=true;
 var wHead=document.createElement("header");wHead.className="library-section-head";wHead.innerHTML='<div><h3>编剧代表</h3></div>';writerPanel.appendChild(wHead);
 var writerGroups=["华语编剧","亚洲","美国","欧洲"];
 writerGroups.forEach(function(group){
  var people=writers.filter(function(w){return w.group===group});if(!people.length)return;
  var section=document.createElement("section");section.className="library-writer-group";section.dataset.search=(group+" "+people.map(function(w){return w.name+" "+w.representativeWorks+" "+w.method+" "+w.introduction}).join(" ")).toLowerCase();
  var heading=document.createElement("div");heading.className="library-category-heading";heading.innerHTML='<h4>'+esc(group)+'</h4><small>'+people.length+' 位编剧</small>';section.appendChild(heading);
  var grid=document.createElement("div");grid.className="library-writer-grid";
  people.forEach(function(w){
   var card=document.createElement("details");card.className="library-writer";card.dataset.search=(w.name+" "+w.country+" "+w.representativeWorks+" "+w.introduction+" "+w.method+" "+w.timeline.map(function(t){return t.work+" "+t.note}).join(" ")).toLowerCase();
   var summary=document.createElement("summary");summary.innerHTML='<span class="library-card-main"><b>'+esc(w.name)+'</b><small>'+esc(w.country)+' · '+esc(w.representativeWorks)+'</small></span><span class="writer-expand">展开</span>';card.appendChild(summary);
   var body=document.createElement("div");body.className="writer-detail";
   var showWriterSource=w.sourceUrl&&claimLibrarySource(w.sourceUrl);body.innerHTML='<p><b>人物介绍</b>'+esc(w.introduction||"")+'</p><p><b>创作方法与风格特征</b>'+esc(w.method||"")+'</p><p><b>代表作品</b>'+esc(w.representativeWorks||"")+'</p><div class="writer-timeline"><b>创作年表（代表节点）</b><ol>'+w.timeline.map(function(t){return'<li><time>'+esc(t.year)+'</time><span><strong>'+esc(t.work)+'</strong><small>'+esc(t.note)+'</small></span></li>'}).join("")+'</ol></div>'+(showWriterSource?'<p><a href="'+esc(w.sourceUrl)+'" target="_blank" rel="noopener noreferrer">人物资料来源 ↗</a></p>':"");
   card.appendChild(body);grid.appendChild(card);
  });section.appendChild(grid);writerPanel.appendChild(section);
 });root.appendChild(writerPanel);
 var modulePanels={};
 modules.forEach(function(module){
  if(["rightsResources","processArchives","scriptTexts","narrativeTools"].includes(module.id))return;
  var panel=document.createElement("section");panel.className="library-panel library-module-panel";panel.dataset.panel=module.id;panel.hidden=true;
  var head=document.createElement("header");head.className="library-section-head";head.innerHTML='<div><h3>'+esc(module.name)+'</h3>'+(module.description?'<p>'+esc(module.description)+'</p>':"")+'</div>';panel.appendChild(head);
  appendLibraryModuleContent(panel,module);
  root.appendChild(panel);modulePanels[module.id]=panel;
 });
 var filmKnowledgePanel=document.createElement("section");filmKnowledgePanel.className="library-panel";filmKnowledgePanel.dataset.panel="filmKnowledge";filmKnowledgePanel.hidden=false;filmKnowledgePanel.innerHTML='<header class="library-section-head"><div><h3>电影知识</h3><p>按词条浏览电影专业知识，支持类别切换与全文检索。</p></div></header><nav class="film-knowledge-categories" aria-label="电影知识类别"></nav><div class="film-knowledge-results"><p class="library-note">正在读取电影知识目录…</p></div>';root.appendChild(filmKnowledgePanel);var filmKnowledgeCache={};var filmKnowledgeLoaded=false;function loadFilmKnowledge(){if(filmKnowledgeLoaded)return;filmKnowledgeLoaded=true;var nav=filmKnowledgePanel.querySelector(".film-knowledge-categories"),results=filmKnowledgePanel.querySelector(".film-knowledge-results");fetch("./data/film-knowledge/index.json",{cache:"default"}).then(function(r){if(!r.ok)throw new Error("电影知识目录读取失败");return r.json()}).then(function(index){var categories=index.categories||[];nav.replaceChildren();categories.forEach(function(category,i){var categoryId=category.slug||String(category.index);var categoryName=category.nameZh||category.name||"电影知识";var categoryFile=String(category.index||i+1).padStart(2,"0")+"-category.json";var button=document.createElement("button");button.type="button";button.className="btn";button.textContent=categoryName+"（"+Number(category.count||40)+"）";button.dataset.file=categoryFile;button.dataset.category=categoryId;button.onclick=function(){nav.querySelectorAll("button").forEach(function(x){x.classList.toggle("on",x===button)});if(filmKnowledgeCache[categoryId]){renderFilmKnowledgeEntries(category,filmKnowledgeCache[categoryId]);return}results.innerHTML='<p class="library-note">正在读取词条…</p>';fetch("./data/film-knowledge/"+categoryFile,{cache:"default"}).then(function(r){if(!r.ok)throw new Error("词条文件读取失败："+categoryFile);return r.json()}).then(function(data){filmKnowledgeCache[categoryId]=data;renderFilmKnowledgeEntries(category,data)}).catch(function(error){results.innerHTML='<p class="library-note">'+esc(error.message)+'，请检查分类 JSON 文件。</p>'})};if(i===0)button.classList.add("on");nav.appendChild(button)});if(categories.length)nav.querySelector("button").click();else results.innerHTML='<p class="library-note">目录中暂时没有类别。</p>'}).catch(function(error){results.innerHTML='<p class="library-note">'+esc(error.message)+'，请检查 index.json。</p>'})}function renderFilmKnowledgeEntries(category,data){var results=filmKnowledgePanel.querySelector(".film-knowledge-results"),entries=Array.isArray(data)?data:(data.entries||[]);results.replaceChildren();var heading=document.createElement("div");heading.className="library-category-heading";heading.innerHTML='<h4>'+esc(category.nameZh||category.name||entries[0]?.category||"电影知识")+'</h4><small>'+entries.length+' 个词条</small>';results.appendChild(heading);entries.forEach(function(entry){var term=entry.termZh||entry.term||entry.name||"";var english=entry.termEn||"";var searchable=[term,english,entry.definition,entry.forms,entry.function,entry.example,entry.keywords||"",entry.related||""].join(" ").toLowerCase();var card=document.createElement("details");card.className="film-knowledge-entry";card.dataset.search=searchable;var summary=document.createElement("summary");summary.innerHTML='<span class="library-card-main"><b>'+esc(term)+'</b><small>'+esc(english)+'</small></span><span class="library-card-open">阅读</span>';card.appendChild(summary);var body=document.createElement("div");body.className="library-module-body";[["定义",entry.definition],["常见形式",entry.forms],["作用",entry.function],["案例",entry.example],["词条内容",entry.content]].forEach(function(item){if(!item[1])return;var paragraph=document.createElement("p");var label=document.createElement("b");label.textContent=item[0]+"：";paragraph.appendChild(label);paragraph.appendChild(document.createTextNode(item[1]));body.appendChild(paragraph)});if(entry.related&&entry.related.length){var related=document.createElement("small");related.className="library-note";related.textContent="相关词条："+entry.related.join("、");body.appendChild(related)}card.appendChild(body);results.appendChild(card)});applySearch()}var panels={policy:policyPanel,books:bookPanel,writers:writerPanel,filmKnowledge:filmKnowledgePanel};
 Object.keys(modulePanels).forEach(function(key){panels[key]=modulePanels[key]});
 var active="filmKnowledge";
 function applySearch(){
  var q=search.value.trim().toLowerCase(),panel=panels[active],items=panel.querySelectorAll("[data-search]"),shown=0;
  items.forEach(function(item){var match=!q||item.dataset.search.indexOf(q)>=0;item.hidden=!match;if(match&&item.matches(".library-policy-card,.library-book,.library-writer,.library-module-card,.film-knowledge-entry"))shown++});
  panel.querySelectorAll(".library-category-block,.library-writer-group").forEach(function(group){var visible=group.querySelectorAll(".library-policy-card:not([hidden]),.library-writer:not([hidden]),.library-module-card:not([hidden])").length;group.hidden=!!q&&!visible});
  resultCount.hidden=!q;resultCount.textContent=q?"找到 "+shown+" 项匹配资料":"";
  var empty=panel.querySelector(".library-empty");if(!shown){if(!empty){empty=document.createElement("p");empty.className="library-empty";empty.textContent="没有找到匹配资料，请调整关键词。";panel.appendChild(empty)}}else if(empty)empty.remove();
 }
 root.querySelector(".library-tabs").addEventListener("click",function(e){
  var button=e.target.closest("[data-library-tab]");if(!button)return;active=button.dataset.libraryTab;
  Object.keys(panels).forEach(function(key){panels[key].hidden=key!==active});if(active==="filmKnowledge")loadFilmKnowledge();
  this.querySelectorAll("[data-library-tab]").forEach(function(b){var on=b.dataset.libraryTab===active;b.classList.toggle("on",on);b.setAttribute("aria-selected",on?"true":"false")});
  search.value="";applySearch();search.placeholder=active==="policy"?"检索政策、审查、合同或权利条款":active==="books"?"检索剧作教材、著作或作者":active==="writers"?"检索编剧姓名、作品或创作方法":active==="filmKnowledge"?"检索电影知识词条、概念或关键词":"检索本模块标题、类型、字段或说明";
 });
 var search=root.querySelector("#library-search");search.addEventListener("input",applySearch);loadFilmKnowledge();applySearch();
}

function openResources(){
 go("s-resources");
 if(screenwritingLibraryData){renderScreenwritingLibrary(screenwritingLibraryData);return}
 $("resource-content").textContent="正在读取编剧资料库…";
 fetch("./data/screenwriting-library.json",{cache:"default"}).then(function(r){if(!r.ok)throw new Error("资料库数据读取失败");return r.json()}).then(function(data){screenwritingLibraryData=data;renderScreenwritingLibrary(data)}).catch(function(e){$("resource-content").textContent=e.message+"，请稍后重试。"});
}

/* ---------- 制片专区与创投专区 ---------- */
var wbData={production:{sheets:[],activeId:"",projectId:"",composerCategory:"电影",composerTemplateId:"",mode:"platform",customCategory:"电影",customProjectName:"",archiveSavedAt:"",archiveTitle:""},pitch:{target:"",track:"",projectTitle:"",fields:{},archiveSavedAt:"",archiveTitle:""}};
var wbLoaded={production:false,pitch:false},wbSaving={production:false,pitch:false},wbPersisted={production:false,pitch:false},wbSaveTimers={},wbSaveChains={production:Promise.resolve(),pitch:Promise.resolve()};

var WB_CONFIG_CACHE=Object.create(null),WB_CONFIG_PROMISES=Object.create(null);
async function wbLoadConfig(name,forceReload){
 if(!forceReload&&WB_CONFIG_CACHE[name])return WB_CONFIG_CACHE[name];
 if(!forceReload&&WB_CONFIG_PROMISES[name])return WB_CONFIG_PROMISES[name];
 var paths={production:"/data/production-templates.json",pitch:"/data/pitch-config.json"},path=paths[name];
 if(!path)throw new Error("未知的工作区配置："+name);
 var request=fetch(path,{cache:forceReload?"reload":"default",credentials:"same-origin"}).then(function(response){
  if(!response.ok)throw new Error("HTTP "+response.status);
  return response.json();
 }).catch(function(firstError){
  return fetch(path,{cache:"no-store",credentials:"same-origin"}).then(function(response){
   if(!response.ok)throw new Error("HTTP "+response.status);
   return response.json();
  }).catch(function(secondError){throw new Error("配置文件读取失败（"+(secondError.message||firstError.message)+"）")});
 }).then(function(data){
  if(!data||data.schemaVersion!==1)throw new Error("配置文件版本不兼容");
  if(name==="production"){
   if(!data.projectTemplates||typeof data.projectTemplates!=="object"||!Array.isArray(data.commonTemplates)||!data.commonTemplates.length)throw new Error("制片模板数据结构不完整");
   Object.keys(data.projectTemplates).forEach(function(key){if(!Array.isArray(data.projectTemplates[key]))throw new Error("制片项目类型模板无效："+key)});
   WB_PRODUCTION_TEMPLATES=data.projectTemplates;WB_COMMON_TEMPLATES=data.commonTemplates;
  }else{
   if(!Array.isArray(data.tracks)||!data.tracks.length||!Array.isArray(data.fields)||!data.fields.length||!data.organizations||typeof data.organizations!=="object")throw new Error("创投配置数据结构不完整");
   PITCH_TRACKS=data.tracks;PITCH_FIELDS=data.fields;PITCH_ORGS=data.organizations;
  }
  WB_CONFIG_CACHE[name]=data;return data;
 }).catch(function(error){delete WB_CONFIG_PROMISES[name];throw error});
 WB_CONFIG_PROMISES[name]=request;
 try{return await request}finally{delete WB_CONFIG_PROMISES[name]}
}
function wbRenderLoadError(root,message,retry){
 root.replaceChildren();var note=document.createElement("p");note.className="library-note";note.textContent=message;root.appendChild(note);
 var button=document.createElement("button");button.type="button";button.className="btn";button.textContent="重新加载";button.addEventListener("click",retry);root.appendChild(button);
}

var WB_PRODUCTION_TEMPLATES=null,WB_COMMON_TEMPLATES=null;
function wbId(){return"wb-"+Date.now().toString(36)+"-"+Math.random().toString(36).slice(2,7)}
var WB_PROJECT_CATEGORY={"电影":"电影","短片":"短片","电视剧":"电视剧","网络剧":"网络剧/微短剧","网络微短剧":"网络剧/微短剧","纪录片":"纪录片","动画":"动画","综艺":"综艺","Vlog":"短视频/Vlog","广告短片":"广告短片","话剧":"话剧/舞台剧","戏曲剧本":"戏曲","音乐剧":"音乐剧","广播剧":"广播剧","历史项目":"其他项目"};
function wbProjectCategory(project){return project?(WB_PROJECT_CATEGORY[project.type]||"其他项目"):""}
function wbDefaultRows(template){
 var budgets={
  "film-budget":["前期开发与剧本","前期筹备","导演及主创劳务","演员及演职人员","摄影灯光录音器材","美术置景道具服装化妆","场地及拍摄许可","交通与住宿","现场餐饮及后勤","保险与安全保障","后期剪辑声音调色","音乐版权与素材","宣传发行","不可预见费"],
  "doc-budget":["选题调研与田野开发","拍摄团队劳务","摄影录音与设备租赁","交通住宿与驻地","拍摄对象沟通与必要支出","档案资料与素材版权","保险与安全保障","素材整理与数据备份","剪辑与结构开发","声音设计与混录","调色与字幕","音乐版权","影展发行与传播","不可预见费"],
  "tv-budget":["剧本开发与版权","导演及主创劳务","演员劳务与档期","摄影灯光录音器材","美术置景道具服化","拍摄场地与许可","交通住宿餐饮","现场制片与安全","后期剪辑包装调色","声音音乐与版权","平台交付与审查修改","宣发发行","不可预见费"],
  "web-budget":["剧本开发与版权","主创及演员劳务","集中拍摄场地","摄影灯光录音设备","美术服化道与场景复用","交通住宿餐饮","现场执行与保险","后期剪辑包装字幕","音乐与素材版权","平台技术交付","宣发投流","不可预见费"],
  "animation-budget":["剧本与世界观开发","角色/场景/道具设定","分镜与动态分镜","模型/原画/资产制作","绑定/材质/动画制作","灯光渲染与合成","声音配乐与配音","软件算力与存储","外包制作与审片","字幕多语言与交付","宣发与影展","不可预见费"],
  "variety-budget":["前期策划与编导","主持人与嘉宾劳务","演职人员劳务","录制场地与舞美","摄影灯光录音设备","道具服装化妆","交通住宿与餐饮","现场执行与安保","后期剪辑包装调色","音乐及版权","宣发与平台交付","不可预见费"],
  "short-budget":["选题策划与脚本","出镜/采访劳务","摄影录音设备","场地交通与差旅","剪辑包装与字幕","音乐图片与素材版权","账号运营与审校","平台投放与传播","不可预见费"],
  "opera-budget":["剧目开发与改编","导演及主创劳务","演员劳务","乐队及音乐制作","排练场地与排练成本","舞美灯光音响","服装与砌末道具","演出场租及设备","交通住宿与巡演","宣传票务","保险与安全保障","不可预见费"],
  "stage-budget":["剧本开发与版权","导演及主创劳务","演员劳务","排练场地与排练期","舞美制作与装置","灯光音响视频设备","服装化妆道具","剧场租赁与装台拆台","演出运营与票务","巡演交通住宿","保险与安全保障","不可预见费"],
  "festival-budget":["场地租赁与搭建","影片放映版权","放映设备与技术","嘉宾交通住宿","评审劳务与接待","开闭幕式及论坛活动","映后交流与主持","宣传物料与媒体传播","翻译字幕与同传","工作人员与志愿者","安保医疗与保险","不可预见费"],
  "shortfilm-budget":["剧本开发与版权","导演及主创劳务","演员及临时演职人员","摄影录音与灯光器材","场地及拍摄许可","美术道具服装化妆","交通餐饮与保险","后期剪辑声音调色","音乐与素材授权","影展投递与宣传","不可预见费"],
  "ad-budget":["创意策划与脚本","客户提案与视觉开发","导演及制作团队劳务","演员/模特与肖像授权","场地、置景与道具","摄影灯光录音器材","产品与品牌美术执行","后期剪辑调色与包装","音乐字体图片及素材授权","多版本适配与平台交付","不可预见费"],
  "musical-budget":["剧本改编与音乐创作","导演/编舞/音乐指导劳务","演员与替补阵容劳务","乐手与乐队排练","排练场地与排练期","舞美灯光音响视频","服装化妆道具与乐器","剧场租赁与装台拆台","演出运营票务与宣传","巡演交通住宿","保险与安全保障","不可预见费"],
  "radio-budget":["剧本开发与改编版权","编剧/导演/制作统筹","配音演员与配音导演劳务","录音棚与录音设备","拟音与环境声采集","声音设计与剪辑","原创音乐与音乐授权","混音母带与降噪","平台适配与交付","不可预见费"],
  "common-cost-ledger":["人员劳务","设备与器材","场地与租赁","交通与差旅","餐饮与住宿","采购与制作","版权与授权","后期与交付","宣传与发行","保险与应急"]
 };
 var list=budgets[template.id];
 if(list)return list.map(function(category){var unit=/许可|交通.*住宿|交通.*餐饮|住宿.*餐饮/.test(category)?"项":/演员|劳务|工资|工作人员|嘉宾|主创/.test(category)?"人·天":/设备|器材/.test(category)?"台·天":/车辆/.test(category)?"辆·天":/住宿|酒店/.test(category)?"间·晚":/餐饮|餐/.test(category)?"人·餐":/场地租赁|排练场地|剧场租赁/.test(category)?"天":/交通/.test(category)?"趟":/集数|期数/.test(category)?"集":/镜头/.test(category)?"镜头":"项";return{category:category,unit:unit,quantity:1}});
 return Array.from({length:5},function(){return{}});
}
function wbTemplate(category,id){return(WB_PRODUCTION_TEMPLATES[category]||[]).concat(WB_COMMON_TEMPLATES).find(function(t){return t.id===id})}
function wbHasContent(key){
 if(key==="production"){
  var state=wbData.production;
  return state.sheets.some(function(sheet){
   if(String(sheet.preparedBy||"").trim())return true;
   var template=wbTemplate(sheet.category,sheet.templateId),defaults=template?wbDefaultRows(template):[];
   return(sheet.rows||[]).some(function(row,index){return Object.keys(row||{}).some(function(field){
    if(template&&template.cols.some(function(column){return column[0]===field&&column[2]==="calc"}))return false;
    var value=String(row[field]||"").trim();if(!value)return false;
    var initial=defaults[index]&&defaults[index][field];
    return value!==String(initial==null?"":initial).trim()
   })})
  })
 }
 var pitch=wbData.pitch;
 return !!(String(pitch.projectTitle||"").trim()||Object.keys(pitch.fields||{}).some(function(id){return String(pitch.fields[id]||"").trim()}))
}
function wbConfirmSave(key){
 var name=key==="production"?"制片专区":"创投专区";
 var message="保存历史备份：\n\n为您保存当前工作区，留存一份可下载的历史备份。\n\n每个专区保留最近1份备份，保存新备份时会替换上一份，保留30天。当前工作区内容不会因此改变。\n\n确认保存吗？";
 if(!confirm(message)){var status=document.querySelector('[data-wb-status="'+key+'"]');if(status)status.textContent="已取消保存";return false}
 return true
}
function wbArchiveTitle(key){if(key==="pitch")return String(wbData.pitch.projectTitle||"创投项目").trim();var state=wbData.production,sheet=state.sheets.find(function(item){return item.id===state.activeId})||state.sheets[0];if(sheet&&sheet.projectName)return String(sheet.projectName).trim();var project=(ST.ps||[]).find(function(item){return item.id===state.projectId});return String(project&&project.title||state.customProjectName||"制片工作表").trim()}
function wbDraftKey(key){return "sw_workbench_draft_"+(ST.user&&ST.user.id||"anonymous")+":"+key}
function wbSave(key,createRevision,options){
 options=options||{};
 clearTimeout(wbSaveTimers[key]);wbSaveTimers[key]=null;
 if(key==="production"){wbData.production.activeId=wbData.production.activeId||"";var tpl=document.querySelector("[data-wb-template]");if(tpl)wbData.production.composerTemplateId=tpl.value}
 var activeProductionSheet=key==="production"&&wbData.production.sheets.some(function(sheet){return sheet.id===wbData.production.activeId&&sheet.templateId});if(!wbHasContent(key)&&!wbPersisted[key]&&!(createRevision&&activeProductionSheet)){var emptyStatus=document.querySelector('[data-wb-status="'+key+'"]');if(emptyStatus)emptyStatus.textContent="尚无填写内容，不会保存空白工作区";return Promise.resolve(false)}
 if(createRevision&&!wbConfirmSave(key))return Promise.resolve(false)
 wbSaveChains[key]=wbSaveChains[key].then(async function(){
  wbSaving[key]=true;var status=document.querySelector('[data-wb-status="'+key+'"]');if(status)status.textContent="正在同步云端…";
  var snapshot;
  try{
   if(createRevision){wbData[key].archiveSavedAt=new Date().toISOString();wbData[key].archiveTitle=wbArchiveTitle(key)}
   snapshot=JSON.stringify(wbData[key]);
   await A().workbench.save(key,JSON.parse(snapshot),{keepalive:!!options.keepalive&&keepaliveSafe(snapshot)});
   if(createRevision)await A().workbench.createHistory(key);
   wbPersisted[key]=wbHasContent(key)||(key==="production"&&activeProductionSheet);
   if(JSON.stringify(wbData[key])===snapshot){
    SW_STORAGE.removeItem(wbDraftKey(key));
    if(status)status.textContent=wbPersisted[key]?(createRevision?"已保存，历史备份已更新":"已同步至云端"):"内容已清空，空白工作区不再计入使用量";
   }else{
    if(status)status.textContent="本机已保存，新内容等待云端同步";
    wbScheduleSave(key);
   }
  }catch(e){
   if(status)status.textContent="云端同步失败，本机草稿已保留";
   if(e&&e.message&&/PROJECT_LIMIT|项目名额已用完/.test(e.message))showQuotaNotice();else toast("暂时没有保存成功，请检查网络后重试。");
  }finally{wbSaving[key]=false}
 });return wbSaveChains[key]
}
function wbScheduleSave(key){
 clearTimeout(wbSaveTimers[key]);
 var status=document.querySelector('[data-wb-status="'+key+'"]');
 if(!wbHasContent(key)&&!wbPersisted[key]){if(status)status.textContent="尚无填写内容，不会保存空白工作区";return}
 try{SW_STORAGE.setItem(wbDraftKey(key),JSON.stringify({payload:wbData[key],at:Date.now()}))}catch(_){}
 if(status)status.textContent="已保存在本机，等待云端同步…";
 wbSaveTimers[key]=setTimeout(function(){wbSaveTimers[key]=null;wbSave(key)},CLOUD_SAVE_DEBOUNCE_MS)
}
async function wbLoad(key){
 if(wbLoaded[key])return wbData[key];
 var status=document.querySelector('[data-wb-status="'+key+'"]');if(status)status.textContent="正在读取云端资料…";
 var result=await A().workbench.get(key);var data=result.payload||{},localDraft=null,restoreLocalDraft=false;
 try{localDraft=JSON.parse(SW_STORAGE.getItem(wbDraftKey(key))||"null");if(localDraft&&localDraft.payload&&Number(localDraft.at||0)>(Date.parse(result.updatedAt||"")||0)){data=localDraft.payload;restoreLocalDraft=true}}catch(_){localDraft=null}
 if(key==="production"){var savedSheets=Array.isArray(data.sheets)?data.sheets:[],activeSheet=savedSheets.find(function(sh){return sh.id===data.activeId})||savedSheets[0],hasProjects=!!(ST.ps&&ST.ps.length),savedProjectId=data.projectId||activeSheet&&activeSheet.projectId||"",savedMode=data.mode||(savedProjectId?"platform":hasProjects?"platform":"custom");if(savedMode==="platform"&&!hasProjects)savedMode="custom";wbData.production={sheets:savedSheets,activeId:data.activeId||activeSheet&&activeSheet.id||"",projectId:savedProjectId||(hasProjects?ST.ps[0].id:""),mode:savedMode,customCategory:data.customCategory||data.composerCategory||activeSheet&&activeSheet.category||"电影",customProjectName:data.customProjectName||(!activeSheet?.projectId&&activeSheet?.projectName)||"",composerCategory:data.composerCategory||activeSheet&&activeSheet.category||"电影",composerTemplateId:data.composerTemplateId||activeSheet&&activeSheet.templateId||"",archiveSavedAt:data.archiveSavedAt||"",archiveTitle:data.archiveTitle||""};}
 else{wbData.pitch=Object.assign({target:"",track:"",projectTitle:"",fields:{},archiveSavedAt:"",archiveTitle:""},data,{fields:data.fields||{}});if(wbData.pitch.target==="综合对照")wbData.pitch.target="";if(!PITCH_TRACKS.some(function(t){return t.value===wbData.pitch.track&&t.target===wbData.pitch.target}))wbData.pitch.track="";}
 wbLoaded[key]=true;wbPersisted[key]=wbHasContent(key);if(restoreLocalDraft)wbScheduleSave(key);return wbData[key]
}
async function wbOpenHistory(key){try{var history=await A().workbench.history(key);if(!history.revision){toast('暂时还没有历史备份。保存工作区后，即可在这里下载。');return}var revision=history.revision,category=key==='production'?'制片':'创投',name=historyRecordName({version_number:revision.revision_number,created_at:revision.created_at,payload:revision.payload},category),at=new Date(revision.created_at).toLocaleString('zh-CN');modal('<div class="achievement-entry-kicker">WORKSPACE HISTORY</div><h3>历史备份</h3><p class="mute">'+esc(name)+'</p><p class="mute">保存于 '+esc(at)+' · 保留至 '+esc(new Date(revision.expires_at).toLocaleDateString('zh-CN'))+'</p><p>这份备份可下载查看，不会改变当前工作区。</p><div class="revision-preview-actions"><button class="btn" id="wb-history-close">关闭</button><button class="btn pri" id="wb-history-download">下载备份</button></div>');$('wb-history-close').onclick=closeM;$('wb-history-download').onclick=function(){downloadHistoryRecord(name,{recordName:name,category:category,createdAt:revision.created_at,expiresAt:revision.expires_at,payload:revision.payload});closeM()}}catch(e){toast('历史备份读取失败：'+e.message)}}
function wbDownloadFile(name,mime,data){var url=URL.createObjectURL(new Blob([data],{type:mime})),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},1500)}
function historyTimestamp(value){var d=new Date(value),parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d),o={};parts.forEach(function(p){o[p.type]=p.value});return o.year+'.'+o.month+'.'+o.day+'-'+o.hour+':'+o.minute}
function historySafeName(value){return String(value||'未命名内容').split(String.fromCharCode(92)).join('-').split('/').join('-').split('*').join('-').split('?').join('-').split('<').join('-').split('>').join('-').split('|').join('-').split(String.fromCharCode(34)).join('-').replace(/\s+/g,' ').trim()||'未命名内容'}
function historyRecordName(record,category,title){var number=Number(record.revision_number||record.version_number||record.n||1),at=record.created_at||record.at||new Date().toISOString(),payload=record.payload||{},name=title||record.material_title||record.archiveTitle||payload.archiveTitle||payload.projectTitle||(category==='制片'?'制片工作区':category==='创投'?'创投项目':'未命名材料');return'第'+number+'版('+historyTimestamp(at)+')'+historySafeName(name)+'-'+category}
function historyDownloadName(name){return historySafeName(name).replace(/(\d{4}\.\d{2}\.\d{2}-\d{2}):(\d{2})/,'$1_$2')}
function downloadHistoryRecord(name,payload){wbDownloadFile(historyDownloadName(name)+'.json','application/json;charset=utf-8',JSON.stringify(payload,null,2));toast('已为您准备好文件，正在下载。')}
function quotaIsFull(){return !!(ST.user&&Number(ST.user.project_limit)>0&&Array.isArray(ST.ps)&&ST.ps.length>=Number(ST.user.project_limit))}
function quotaCanInvite(){return !!(ST.user&&ST.user.role!=='admin'&&Number(ST.user.project_limit||0)<6&&Number(ST.user.referralRewardCount||0)<3)}
function showQuotaNotice(){var limit=Number(ST.user&&ST.user.project_limit||0),canInvite=quotaCanInvite();modal('<h3>项目名额已用完</h3><p class="mute">您当前已使用全部 '+limit+' 个项目名额，暂时无法创建新的创作内容。</p><p>'+(canInvite?'您可以先导出备份并删除已有项目，也可以邀请好友成功注册，获得额外项目名额。':'请先导出备份，再删除一个已有项目，之后就可以继续创作了。')+'</p><p class="mute">删除项目会同时删除其关联资料，且无法恢复。建议您先完成备份。</p><div class="revision-preview-actions"><button class="btn" id="quota-notice-close">知道了</button>'+(canInvite?'<button class="btn pri" id="quota-notice-account">查看邀请奖励</button>':'')+'</div>');$("quota-notice-close").onclick=closeM;var account=$("quota-notice-account");if(account)account.onclick=function(){closeM();openAccount()}}
function wbCsvCell(v){return'"'+String(v==null?"":v).replace(/"/g,'""')+'"'}
function wbExcelColumn(index){var n=index+1,out="";while(n){var r=(n-1)%26;out=String.fromCharCode(65+r)+out;n=Math.floor((n-1)/26)}return out}
function wbCalcValue(row,column){
 var formula=column&&column[3];
 if(formula==="actual-budget")return Number(row.actual||0)-Number(row.budget||0);
 if(formula==="hours*rate+overtime*overtimeRate")return Number(row.hours||0)*Number(row.rate||0)+Number(row.overtime||0)*Number(row.overtimeRate||0);
 if(formula==="opening+income-expense")return Number(row.opening||0)+Number(row.income||0)-Number(row.expense||0);
 if(formula==="opening+inflow-outflow")return Number(row.opening||0)+Number(row.inflow||0)-Number(row.outflow||0);
 return Number(row.quantity||0)*Number(row.unitPrice||0)
}
function wbColumnHint(column,template,category){
 var key=column[0],label=column[1],map={
  scene:"使用项目内部锁定的场次/段落编号，确保与剧本或执行稿一致",
  episode:"填写集数或期数，保持整季/系列编号连续",
  shot:"按场次或段落顺序编号，避免重复镜号",
  date:"填写实际发生日期；计划日期与实际日期不要混填",
  time:"使用24小时制，注明时段并与通告时间一致",
  quantity:"填写可核验数量，并与本列单位对应",
  unit:"使用统一计量单位，如人·天、台·天、场、次、件或项",
  unitPrice:"统一使用人民币元，明确含税/不含税口径",
  amount:"系统按本表数量和单价计算金额；无需手动填写",
  owner:"填写具体责任人或明确到岗位的负责人",
  status:"使用待处理、进行中、待审核、已完成、已取消等明确状态",
  note:"补充异常、限制条件、版本号或关联文件编号",
  rights:"核对权利主体、媒介、地域、期限及使用方式",
  tcIn:"填写准确时间码，并与最终锁定版本对应",
  tcOut:"填写准确出点时间码，时长以出点减入点核对",
  duration:"严格按表头单位填写，不要混用秒、分钟和小时",
  budget:"填写已批准预算金额，统一使用人民币元",
  actual:"填写已实际发生或已核销金额，统一使用人民币元",
  variance:"系统按实际支出减批准预算计算偏差"
 };
 if(map[key])return map[key];
 if(/金额|费用|报价|预算|成本|单价/.test(label))return"金额统一使用人民币元；备注注明税费口径、报价有效期或结算依据";
 if(/日期|期限|时间/.test(label))return"填写计划或实际时间，并与本表其他节点保持一致";
 if(/数量|人数|集数|页数|镜头|时长|容量/.test(label))return"按表头单位填写数值；无此项时留空，不用文字替代数字";
 if(/负责人|经办人|执行人|审批人|联系人/.test(label))return"填写可追溯的具体姓名/岗位，并明确责任归属";
 if(/状态|结果|验收/.test(label))return"填写当前可核验状态，并在备注记录未解决问题";
 if(/备注|说明/.test(label))return"补充必要口径、限制条件、异常情况或关联文件编号";
 if(category==="动画"&&/镜头|资产/.test(label))return"使用资产库/镜头表中的唯一编号，保持版本关联";
 if(category==="纪录片"&&/人物|对象|采访/.test(label))return"区分已确认事实、拍摄计划与待核实信息，注意知情同意";
 if(category==="综艺"&&/嘉宾|选手|主持/.test(label))return"按艺人统筹确认的名单和到场时间填写";
 if(category==="话剧/舞台剧"||category==="戏曲"||category==="音乐剧")return"按幕、场、排练或演出流程填写，确保与舞台监督提示本一致";
 return"填写具体、可执行、可核验的信息；必要时注明来源、版本和责任人"
}
function wbExportMatrix(sheet,template){
 var cols=template.cols||[],rows=[
  ["项目名称",sheet.projectName||sheet.name||"","项目类别",sheet.projectType||sheet.category||""],
  ["填表日期",sheet.date||"","编制人/部门",sheet.preparedBy||""],
  [],
  [],
  cols.map(function(column){return column[1]}),
  cols.map(function(column){return wbColumnHint(column,template,sheet.category)})
 ];
 var data=(sheet.rows||[]).filter(function(row){return cols.some(function(column){return column[2]==="calc"?wbCalcValue(row,column)!==0:String(row[column[0]]||"").trim()!==""})});
 data.forEach(function(row){rows.push(cols.map(function(column){return column[2]==="calc"?wbCalcValue(row,column):row[column[0]]==null?"":row[column[0]]}))});
 if(template.id.indexOf("budget")>=0){
  var total=data.reduce(function(sum,row){var col=cols.find(function(column){return column[2]==="calc"});return sum+(col?wbCalcValue(row,col):0)},0);
  rows.push(cols.map(function(column,index){return index===0?"预算合计":column[2]==="calc"?total:""}))
 }
 return{rows:rows,dataCount:data.length,headerIndex:4,guidanceIndex:5,dataStart:6}
}
function wbDownloadImage(sheet){
 var template=wbTemplate(sheet.category,sheet.templateId);if(!template)return;
 var matrix=wbExportMatrix(sheet,template),columns=template.cols||[],rows=matrix.rows,cellWidth=190,pad=20,wrapSize=15;
 var wrapped=rows.map(function(row){return columns.map(function(col,index){var chars=Array.from(String(row[index]==null?"":row[index])),lines=[];while(chars.length)lines.push(chars.splice(0,wrapSize).join(""));return lines.length?lines:[""]})});
 var heights=wrapped.map(function(row,ri){return ri<6?34:Math.max(42,Math.max.apply(null,row.map(function(lines){return lines.length}))*16+18)}),height=pad*2+78+heights.reduce(function(a,b){return a+b},0),width=columns.length*cellWidth+pad*2;
 var svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><rect width="100%" height="100%" fill="#111315"/><text x="'+pad+'" y="30" fill="#f0d48a" font-size="20" font-family="sans-serif">'+esc(sheet.name||template.name)+'</text><text x="'+pad+'" y="53" fill="#96958e" font-size="11" font-family="sans-serif">'+esc("填表日期："+(sheet.date||"未填写")+" · 编制人/部门："+(sheet.preparedBy||"未填写"))+'</text>';
 var y=pad+68;wrapped.forEach(function(row,ri){row.forEach(function(lines,ci){var x=pad+ci*cellWidth,head=ri===matrix.headerIndex,guide=ri===matrix.guidanceIndex,fill=head?"#2d3237":guide?"#23272b":"#191c1f",stroke="#41474d";svg+='<rect x="'+x+'" y="'+y+'" width="'+cellWidth+'" height="'+heights[ri]+'" fill="'+fill+'" stroke="'+stroke+'"/>';lines.forEach(function(line,li){svg+='<text x="'+(x+10)+'" y="'+(y+19+li*16)+'" fill="'+(head?"#f0d48a":guide?"#c7c5bd":"#faf9f5")+'" font-size="'+(guide?10:12)+'" font-family="sans-serif">'+esc(line)+'</text>'})});y+=heights[ri]});
 svg+='</svg>';wbDownloadFile((sheet.name||template.name)+".svg","image/svg+xml;charset=utf-8",svg)
}
function wbDownloadXlsx(sheet){
 var template=wbTemplate(sheet.category,sheet.templateId);if(!template)return;
 var matrix=wbExportMatrix(sheet,template),rows=matrix.rows,cols=template.cols;
 var sheetRows=rows.map(function(row,ri){var cells=row.map(function(value,ci){
  var ref=wbExcelColumn(ci)+(ri+1),column=cols[ci];
  if(ri>=matrix.dataStart&&ri<matrix.dataStart+matrix.dataCount&&column&&column[2]==="calc"){
   var formula=column[3],formulaText;
   if(formula==="actual-budget")formulaText=wbExcelColumn(cols.findIndex(function(c){return c[0]==="actual"}))+(ri+1)+"-"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="budget"}))+(ri+1);
   else if(formula==="hours*rate+overtime*overtimeRate")formulaText=wbExcelColumn(cols.findIndex(function(c){return c[0]==="hours"}))+(ri+1)+"*"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="rate"}))+(ri+1)+"+"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="overtime"}))+(ri+1)+"*"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="overtimeRate"}))+(ri+1);
   else if(formula==="opening+income-expense")formulaText=wbExcelColumn(cols.findIndex(function(c){return c[0]==="opening"}))+(ri+1)+"+"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="income"}))+(ri+1)+"-"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="expense"}))+(ri+1);
   else if(formula==="opening+inflow-outflow")formulaText=wbExcelColumn(cols.findIndex(function(c){return c[0]==="opening"}))+(ri+1)+"+"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="inflow"}))+(ri+1)+"-"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="outflow"}))+(ri+1);
   else formulaText=wbExcelColumn(cols.findIndex(function(c){return c[0]==="quantity"}))+(ri+1)+"*"+wbExcelColumn(cols.findIndex(function(c){return c[0]==="unitPrice"}))+(ri+1);
   return'<c r="'+ref+'"><f>'+formulaText+'</f><v>'+Number(value||0)+'</v></c>'
  }
  if(ri>=matrix.dataStart&&ri<matrix.dataStart+matrix.dataCount&&column&&(column[2]==="number"||["quantity","unitPrice","pages","duration","runtime","frameRate","progress","budget","cost","quote","capacity","likelihood","hours","breakHours","rate","overtimeRate","inflow","outflow","closing","income","expense","balance","mileage","distance","extraCost","crewCount","castCount","crowdCount","peopleCount"].indexOf(column[0])>=0)&&value!==""&&Number.isFinite(Number(value)))return'<c r="'+ref+'"><v>'+Number(value)+'</v></c>';
  if(typeof value==="number")return'<c r="'+ref+'"><v>'+value+'</v></c>';
  return'<c r="'+ref+'" t="inlineStr"><is><t xml:space="preserve">'+String(value==null?"":value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+'</t></is></c>'
 }).join("");return'<row r="'+(ri+1)+'">'+cells+'</row>'}).join("");
 var colCount=cols.length,last=wbExcelColumn(colCount-1)+rows.length;
 var xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><dimension ref="A1:'+last+'"/><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="20"/><sheetData>'+sheetRows+'</sheetData></worksheet>';
 var files={"[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',"_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',"xl/workbook.xml":'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="工作表" sheetId="1" r:id="rId1"/></sheets></workbook>',"xl/_rels/workbook.xml.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',"xl/worksheets/sheet1.xml":xml};
 wbDownloadFile((sheet.name||template.name)+".xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",wbDocxZip(files));toast("已导出 Excel 工作簿（含项目资料、表头和填写提示）")
}
function wbDownloadCsv(sheet){
 var template=wbTemplate(sheet.category,sheet.templateId);if(!template)return;
 var rows=wbExportMatrix(sheet,template).rows;
 var csv=String.fromCharCode(65279)+rows.map(function(row){return row.map(wbCsvCell).join(",")}).join(String.fromCharCode(13,10));
 wbDownloadFile((sheet.name||template.name)+".csv","text/csv;charset=utf-8",csv);toast("已导出 CSV（含项目资料、表头和填写提示）")
}
function wbPrintTable(sheet){
 var template=wbTemplate(sheet.category,sheet.templateId);if(!template)return;
 var matrix=wbExportMatrix(sheet,template),rows=matrix.rows,meta=rows.slice(0,matrix.headerIndex).filter(function(row){return row.some(function(value){return String(value==null?"":value).trim()})}),header=rows[matrix.headerIndex],guidance=rows[matrix.guidanceIndex],body=rows.slice(matrix.dataStart);
 var metaHtml=meta.map(function(row){return'<p>'+row.map(function(value){return'<span>'+esc(value)+'</span>'}).join("　")+'</p>'}).join("");
 var html='<section class="wb-print-page"><h1>'+esc(sheet.name||template.name)+'</h1><div class="wb-print-meta">'+metaHtml+'</div><table><thead><tr>'+header.map(function(value){return"<th>"+esc(value)+"</th>"}).join("")+'</tr></thead><tbody><tr class="wb-print-guidance">'+guidance.map(function(value){return"<td>"+esc(value)+"</td>"}).join("")+'</tr>'+body.map(function(row){return"<tr>"+template.cols.map(function(col,index){return"<td>"+esc(row[index]==null?"":row[index])+"</td>"}).join("")+"</tr>"}).join("")+'</tbody></table></section>';
 var box=document.createElement("div");box.className="wb-print-root";box.innerHTML=html;document.body.appendChild(box);window.print();box.remove()
}
function wbDateBounds(){var today=new Date(),max=new Date(today.getTime()),year=today.getFullYear(),month=today.getMonth();max.setFullYear(year+30);if(max.getMonth()!==month)max=new Date(year+30,month+1,0);function fmt(d){return d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0")}return{min:"1900-01-01",max:fmt(max)}}
function wbChooseExport(sheet){modal('<h3>导出工作表</h3><label for="wb-export-kind">导出类别</label><select class="in" id="wb-export-kind"><option value="image">图片（SVG）</option><option value="xlsx">Excel 工作簿</option><option value="csv">CSV 表格</option><option value="print">打印 / PDF</option></select><div class="revision-preview-actions"><button class="btn" id="wb-export-cancel">取消</button><button class="btn" id="wb-export-confirm">导出</button></div>');$("wb-export-cancel").onclick=closeM;$("wb-export-confirm").onclick=function(){var kind=$("wb-export-kind").value;closeM();if(kind==="image")wbDownloadImage(sheet);if(kind==="xlsx")wbDownloadXlsx(sheet);if(kind==="csv")wbDownloadCsv(sheet);if(kind==="print")wbPrintTable(sheet)}}
function renderProduction(){
 var root=$("production-content"),state=wbData.production;root.classList.add("production-workspace");root.replaceChildren();
 var projects=(ST.ps||[]).slice().sort(function(a,b){return String(a.title||"").localeCompare(String(b.title||""),"zh-CN")}),categories=Object.keys(WB_PRODUCTION_TEMPLATES);
 if(!state.mode)state.mode=projects.length?"platform":"custom";if(state.mode==="platform"&&!projects.length)state.mode="custom";if(state.mode==="platform"&&!projects.some(function(p){return p.id===state.projectId}))state.projectId=projects[0]?projects[0].id:"";
 if(state.mode==="custom"&&!categories.includes(state.customCategory))state.customCategory=state.composerCategory&&categories.includes(state.composerCategory)?state.composerCategory:categories[0]||"电影";
 var project=state.mode==="platform"?projects.find(function(p){return p.id===state.projectId})||null:null,category=project?wbProjectCategory(project):state.customCategory;state.composerCategory=category||"";
 var activeSheet=state.sheets.find(function(sh){return sh.id===state.activeId})||null;if(activeSheet&&(state.mode==="platform"?activeSheet.projectId!==state.projectId:!!activeSheet.projectId||activeSheet.category!==category))activeSheet=null;if(!activeSheet){state.activeId="";state.composerTemplateId=""}
 var top=document.createElement("div");top.className="wb-toolbar production-toolbar";
 top.innerHTML='<div class="production-mode-switch" role="group" aria-label="项目来源"><button type="button" class="btn '+(state.mode==="platform"?"pri":"")+'" data-production-mode="platform" '+(!projects.length?'disabled':'')+'>平台项目</button><button type="button" class="btn '+(state.mode==="custom"?"pri":"")+'" data-production-mode="custom">自定义项目</button></div><div class="production-toolbar-fields"><label data-production-platform '+(state.mode!=="platform"?'hidden':'')+'>选择平台项目<select class="in" data-wb-project><option value="">请选择平台项目</option>'+projects.map(function(item){return'<option value="'+esc(item.id)+'">'+esc(item.title||"未命名项目")+' · '+esc(item.type||"未分类")+'</option>'}).join("")+'</select></label><label data-production-custom-category '+(state.mode!=="custom"?'hidden':'')+'>自定义项目类别<select class="in" data-wb-category>'+categories.map(function(value){return'<option value="'+esc(value)+'">'+esc(value)+'</option>'}).join("")+'</select></label><label>工作表模版<select class="in" data-wb-template><option value="">请选择工作表模板</option></select></label></div>';root.appendChild(top);
 var projectSelect=top.querySelector("[data-wb-project]"),categorySelect=top.querySelector("[data-wb-category]"),templateSelect=top.querySelector("[data-wb-template]");
 if(projectSelect)projectSelect.value=state.projectId||"";if(categorySelect)categorySelect.value=category;
 function currentCategory(){var p=state.mode==="platform"?projects.find(function(x){return x.id===state.projectId}):null;return p?wbProjectCategory(p):state.customCategory}
 function fillTemplates(preferred){var cat=currentCategory(),local=WB_PRODUCTION_TEMPLATES[cat]||[],chosen=preferred||state.composerTemplateId||"";templateSelect.innerHTML='<option value="">请选择工作表模板</option>'+(local.length?'<optgroup label="项目专属表单">'+local.map(function(t){return'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>'}).join("")+'</optgroup>':'')+'<optgroup label="跨项目通用表单">'+WB_COMMON_TEMPLATES.map(function(t){return'<option value="'+esc(t.id)+'">'+esc(t.name)+'</option>'}).join("")+'</optgroup>';if(!local.concat(WB_COMMON_TEMPLATES).some(function(t){return t.id===chosen}))chosen="";templateSelect.value=chosen;state.composerCategory=cat;state.composerTemplateId=chosen}
 fillTemplates(activeSheet&&activeSheet.templateId||state.composerTemplateId);
 function setMode(mode){state.mode=mode==="platform"&&projects.length?"platform":"custom";if(state.mode==="platform"&&!projects.some(function(p){return p.id===state.projectId}))state.projectId=projects[0].id;state.activeId="";state.composerTemplateId="";if(state.mode==="custom"&&!categories.includes(state.customCategory))state.customCategory=categories[0]||"电影";wbScheduleSave("production");renderProduction()}
 top.querySelectorAll("[data-production-mode]").forEach(function(button){button.onclick=function(){if(!button.disabled)setMode(button.dataset.productionMode)}});
 if(projectSelect)projectSelect.onchange=function(){state.projectId=this.value;state.activeId="";state.composerTemplateId="";var existing=state.sheets.find(function(sh){return sh.projectId===state.projectId});if(existing){state.activeId=existing.id;state.composerTemplateId=existing.templateId}wbScheduleSave("production");renderProduction()};
 if(categorySelect)categorySelect.onchange=function(){state.customCategory=this.value;state.composerCategory=this.value;state.activeId="";state.composerTemplateId="";var existing=state.sheets.find(function(sh){return !sh.projectId&&sh.category===state.customCategory&&sh.projectName===(state.customProjectName||"")});if(existing){state.activeId=existing.id;state.composerTemplateId=existing.templateId}wbScheduleSave("production");renderProduction()};
 templateSelect.onchange=function(){var selected=wbTemplate(currentCategory(),this.value);state.composerTemplateId=this.value;if(!selected){state.activeId="";renderProduction();return}var existing=state.sheets.find(function(sh){return state.mode==="platform"?sh.projectId===state.projectId&&sh.templateId===selected.id:!sh.projectId&&sh.category===currentCategory()&&sh.projectName===(state.customProjectName||"")&&sh.templateId===selected.id});if(existing){state.activeId=existing.id;renderProduction();return}if(quotaIsFull()){showQuotaNotice();this.value="";state.composerTemplateId="";return}var now=new Date(),today=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0"),p=state.mode==="platform"?projects.find(function(x){return x.id===state.projectId}):null,projectName=p?p.title:(state.customProjectName||"");var created={id:wbId(),projectId:p?p.id:null,projectType:p?p.type:currentCategory(),category:currentCategory(),templateId:selected.id,name:projectName?projectName+"-"+selected.name:selected.name,projectName:projectName,date:today,preparedBy:"",rows:wbDefaultRows(selected)};state.sheets.push(created);state.activeId=created.id;wbScheduleSave("production");renderProduction()};
 var sheet=state.sheets.find(function(sh){return sh.id===state.activeId&&sh.templateId===templateSelect.value&&(state.mode==="platform"?sh.projectId===state.projectId:!sh.projectId&&sh.category===currentCategory())});
 if(sheet)renderProductionSheet(root,sheet);else{var empty=document.createElement("div");empty.className="wb-empty";empty.innerHTML=state.mode==="platform"?(project?'<b>请选择工作表模板</b><p>当前平台项目为“'+esc(project.title)+'”，可选择项目专属表单或跨项目通用表单。</p>':'<b>请选择平台项目</b><p>先选择一个平台项目，再载入对应类别的制片表单。</p>'):'<b>请选择工作表模板</b><p>自定义项目可选择项目类别；项目专属表单与跨项目通用表单会同时提供。</p>';root.appendChild(empty)}
 var chooser=document.createElement("section");chooser.className="production-sheet-switch";chooser.innerHTML='<div class="production-sheet-actions"><button class="btn" type="button" data-wb-action="add-row" '+(sheet?"":"disabled")+'>新增一行</button><button class="btn" type="button" data-wb-action="save">保存</button><button class="btn" type="button" data-wb-action="export" '+(sheet?"":"disabled")+'>导出</button><button class="btn" type="button" data-wb-action="history">历史备份</button><button class="btn danger" type="button" data-wb-action="clear" '+(sheet?"":"disabled")+'>清空当前表</button><span class="wb-save-status" data-wb-status="production">已同步至云端</span></div>';root.appendChild(chooser);
 chooser.onclick=function(event){var button=event.target.closest("[data-wb-action]");if(!button||button.disabled)return;var action=button.dataset.wbAction,selected=state.sheets.find(function(item){return item.id===state.activeId});if(action==="history"){wbOpenHistory("production");return}if(action==="add-row"&&selected){if(quotaIsFull()){showQuotaNotice();return}selected.rows.push({});wbScheduleSave("production");renderProductionSheet(root,selected);return}if(action==="save"){if(state.mode==="custom"&&selected){var existingName=String(state.customProjectName||selected.projectName||"");modal('<h3>保存自定义项目</h3><label for="production-project-name">项目名称</label><input class="in" id="production-project-name" maxlength="120" placeholder="输入项目名称" value="'+esc(existingName)+'"><div class="revision-preview-actions"><button class="btn" id="production-name-cancel">取消</button><button class="btn pri" id="production-name-confirm">确认并保存</button></div>');$("production-name-cancel").onclick=closeM;$("production-name-confirm").onclick=function(){var name=$("production-project-name").value.trim();if(!name){toast("请填写项目名称");return}var selectedTemplate=wbTemplate(selected.category,selected.templateId);state.customProjectName=name;selected.projectName=name;selected.projectType=state.customCategory;selected.category=state.customCategory;selected.name=name+"-"+(selectedTemplate?selectedTemplate.name:selected.name);closeM();renderProduction();wbSave("production",true)};return}wbSave("production",true);return}if(action==="export"&&selected){wbChooseExport(selected);return}if(action==="clear"&&selected&&confirm("确定清空当前工作表的填写内容？所属项目和工作表模板将保留，清空后可重新填写。")){var template=wbTemplate(selected.category,selected.templateId);selected.date="";selected.preparedBy="";selected.rows=wbDefaultRows(template);wbPersisted.production=true;renderProduction();wbSave("production")}}
}
function renderProductionSheet(root,sheet){
 var template=wbTemplate(sheet.category,sheet.templateId);if(!template)return;
 var old=root.querySelector(".wb-sheet-editor");if(old)old.remove();
 var box=document.createElement("section"),dateBounds=wbDateBounds();box.className="wb-sheet-editor";
 var hints=template.cols.map(function(column){return"<td>"+esc(wbColumnHint(column,template,sheet.category))+"</td>"}).join("");
 var headers=template.cols.map(function(column){return"<th>"+esc(column[1])+"</th>"}).join("");
 var rows=(sheet.rows||[]).map(function(row,index){
  var cells=template.cols.map(function(column){
   var value=column[2]==="calc"?wbCalcValue(row,column):row[column[0]]||"",key=column[0],dateKeys=["date","shootDay","planDate","shootDate","startDate","endDate","prep","shoot","edit","publish","delivery","dueDate","termStart","termEnd","checkout","returnDate","arrivalDate","actualDate","publishDate","deliveryDate"],timeKeys=["time","startTime","endTime","callTime","shootTime","arrivalTime","departureTime","mealStart","mealEnd","lunchStart","lunchEnd","recordingTime","warmup"],numberKeys=["quantity","unitPrice","pages","duration","runtime","frameRate","progress","budget","cost","quote","capacity","likelihood","hours","breakHours","rate","overtimeRate","inflow","outflow","closing","income","expense","balance","mileage","distance","extraCost","crewCount","castCount","crowdCount","peopleCount"],type=column[2]==="number"||numberKeys.indexOf(key)>=0?"number":column[2]==="date"||dateKeys.indexOf(key)>=0?"date":column[2]==="time"||timeKeys.indexOf(key)>=0?"time":"text";
   var control=column[2]==="calc"?'<output class="wb-amount">'+(value?Number(value).toLocaleString("zh-CN"):"—")+'</output>':'<input class="in" data-cell="'+column[0]+'" data-row="'+index+'" type="'+type+'" '+(type==="date"?'min="'+dateBounds.min+'" max="'+dateBounds.max+'"':type==="number"?'min="0" step="any"':"")+' value="'+esc(value)+'">';
   return'<td data-label="'+esc(column[1])+'">'+control+'</td>'
  }).join("");
  return'<tr data-row="'+index+'">'+cells+'<td data-label="操作"><button class="wb-remove-row" data-remove-row="'+index+'" title="删除本行">删除</button></td></tr>'
 }).join("");
 var hasCalc=template.cols.some(function(column){return column[2]==="calc"});
 box.innerHTML='<div class="wb-sheet-heading"><div><h2>'+esc(sheet.name)+'</h2><p>'+esc(template.desc)+'</p></div></div><div class="wb-meta-grid"><label>填表日期<input class="in" type="date" data-meta="date" min="'+dateBounds.min+'" max="'+dateBounds.max+'" value="'+esc(sheet.date)+'"></label><label>编制人/部门<input class="in" data-meta="preparedBy" value="'+esc(sheet.preparedBy)+'"></label></div><div class="wb-table-wrap"><table class="wb-data-table"><thead><tr>'+headers+'<th>操作</th></tr></thead><tbody><tr class="wb-guidance-row" aria-label="各列填写提示">'+hints+'<td>填写提示</td></tr>'+rows+'</tbody></table></div>'+(hasCalc?'<div class="wb-budget-total"><span>计算合计</span><b data-budget-total>¥0</b></div>':"");
 box.addEventListener("input",function(event){
  var meta=event.target.dataset.meta;
  if(meta){sheet[meta]=event.target.value;wbScheduleSave("production");return}
  var key=event.target.dataset.cell,row=Number(event.target.dataset.row);if(!key||!sheet.rows[row])return;
  sheet.rows[row][key]=event.target.value;
  var tr=event.target.closest("tr");
  if(tr&&hasCalc){var column=template.cols.find(function(item){return item[2]==="calc"}),amount=wbCalcValue(sheet.rows[row],column),output=tr.querySelector(".wb-amount");if(output)output.textContent=amount?amount.toLocaleString("zh-CN"):"—";var total=sheet.rows.reduce(function(sum,item){return sum+wbCalcValue(item,column)},0),totalNode=box.querySelector("[data-budget-total]");if(totalNode)totalNode.textContent="¥"+total.toLocaleString("zh-CN")}
  wbScheduleSave("production")
 });
 box.addEventListener("click",function(event){var button=event.target.closest("[data-remove-row]");if(!button)return;sheet.rows.splice(Number(button.dataset.removeRow),1);wbScheduleSave("production");renderProductionSheet(root,sheet)});
 root.appendChild(box);
 if(hasCalc){var column=template.cols.find(function(item){return item[2]==="calc"}),total=sheet.rows.reduce(function(sum,row){return sum+wbCalcValue(row,column)},0),totalNode=box.querySelector("[data-budget-total]");if(totalNode)totalNode.textContent="¥"+total.toLocaleString("zh-CN")}
}
var PITCH_FIELDS=null;
var PITCH_ORGS=null;
var PITCH_TRACKS=null;
var PITCH_GENERAL_TRACK={value:"",target:"",kind:"general",shared:["oneLine","storyIntro","synopsis","outline","scenes","screenplay","creative","productionStatement","writerBio","directorBio","producerBio","companyBio","rights","audience","comps","funding","marketPlan","projectPlan","budget","poster","teaser"],required:[],optional:[],note:"通用创作材料底稿，可先整理故事、剧本、主创与制作方案；不对应任何特定创投或征集项目，也不代表主办方必交材料。"};
function pitchTrack(){return PITCH_TRACKS.find(function(t){return t.value===wbData.pitch.track})||PITCH_GENERAL_TRACK}
function pitchVisibleFields(state){
 var current=state||wbData.pitch,track=PITCH_TRACKS.find(function(t){return t.value===current.track})||PITCH_GENERAL_TRACK;
 var ids=new Set(current.target?[].concat(track.required||[],track.optional||[]):track.shared||[]);
 return PITCH_FIELDS.filter(function(field){return ids.has(field.id)});
}
function pitchLimit(field,track){
 track=track||pitchTrack();
 if(field.id==="teaser"&&track.kind==="wip"){
  if(track.target==="SIFF")return"片段不少于20分钟；MP4、中文字幕，附可观看链接及密码";
  if(track.target==="GOLDEN")return"片段不少于20分钟；至少4个完整连续剪辑场景，MP4、中文字幕";
  if(track.target==="BJIFF")return"约15分钟片花（往届参考，2027当届待核验）";
 }
 if(field.id==="progress"&&track.kind==="wip"){
  if(track.target==="SIFF"||track.target==="GOLDEN")return"不超过300字";
  if(track.target==="BJIFF")return"不超过200字（往届参考，2027当届待核验）";
 }
 if(field.guidance&&field.guidance[track.target])return field.guidance[track.target];
 if(field.ranges&&field.ranges[track.target]){var range=field.ranges[track.target];return range.min.toLocaleString("zh-CN")+"—"+range.max.toLocaleString("zh-CN")+"字"}
 var n=field.limits&&field.limits[track.target];
 if(n==null)return"";
 if(field.measure==="lines")return"最多"+n+"项";
 return"不超过"+n+"字";
}
function pitchRequirement(field,track){
 track=track||pitchTrack();
 if((track.required||[]).indexOf(field.id)>=0)return track.provisional?"往届参考必备项 · 待当届核验":"必交材料";
 if((track.optional||[]).indexOf(field.id)>=0)return track.provisional?"往届参考选交项 · 待当届核验":"选交 / 建议准备";
 if((track.shared||[]).indexOf(field.id)>=0)return"通用底稿 · 非本类别硬性要求";
 return"";
}
function pitchCount(v){return Array.from(String(v||"").replace(/\s/g,"")).length}
function pitchMeasure(v,field){return field&&field.measure==="lines"?String(v||"").split(/\r?\n/).filter(function(x){return x.trim()}).length:pitchCount(v)}
function pitchMeasureUnit(field){return field&&field.measure==="lines"?"项":"字"}
function pitchAskProjectName(){
 modal('<h3>项目命名</h3><label for="pitch-project-name">项目名称</label><input class="in" id="pitch-project-name" maxlength="120" value="'+esc(wbData.pitch.projectTitle||"")+'"><div class="revision-preview-actions"><button class="btn" id="pitch-name-cancel">取消</button><button class="btn" id="pitch-name-confirm">确认并保存</button></div>');
 $("pitch-name-cancel").onclick=closeM;$("pitch-name-confirm").onclick=function(){var name=$("pitch-project-name").value.trim();if(!name){toast("请填写项目名称");return}wbData.pitch.projectTitle=name;closeM();wbSave("pitch",true)}
}
function renderPitch(){
 var root=$("pitch-content"),state=wbData.pitch;root.classList.add("pitch-workspace");root.replaceChildren();
 var top=document.createElement("div");top.className="wb-toolbar pitch-toolbar";
 top.innerHTML='<div class="pitch-toolbar-fields"><label>创投品牌<select class="in" data-pitch-target><option value="">通用</option>'+Object.keys(PITCH_ORGS).map(function(k){return'<option value="'+k+'">'+esc(PITCH_ORGS[k].name)+'</option>'}).join("")+'</select></label><label>申报类别<select class="in" data-pitch-track></select></label></div><div class="pitch-toolbar-actions"><div class="wb-actions"><button class="btn" data-pitch-action="save">保存材料</button><button class="btn" data-pitch-action="docx">导出 Word 材料包</button><button class="btn" data-pitch-action="print">打印 / PDF</button></div><button class="btn" type="button" data-pitch-history>历史备份</button><span class="wb-save-status" data-wb-status="pitch" hidden>已加载云端资料</span></div>';
 root.appendChild(top);
 var targetSelect=top.querySelector("[data-pitch-target]"),trackSelect=top.querySelector("[data-pitch-track]");
 if(!PITCH_ORGS[state.target])state.target="";
 targetSelect.value=state.target||"";
 function fillTracks(){var choices=state.target?PITCH_TRACKS.filter(function(t){return t.target===state.target}):[];trackSelect.innerHTML=state.target?choices.map(function(t){return'<option value="'+esc(t.value)+'">'+esc(t.value)+'</option>'}).join(""):'<option value="">通用</option>';trackSelect.disabled=!state.target;if(state.target&&!choices.some(function(t){return t.value===state.track}))state.track=choices.length?choices[0].value:"";trackSelect.value=state.track||""}
 fillTracks();
 targetSelect.onchange=function(){state.target=this.value;var first=PITCH_TRACKS.find(function(t){return t.target===state.target});state.track=first?first.value:"";wbScheduleSave("pitch");renderPitch()};
 trackSelect.onchange=function(){state.track=this.value;wbScheduleSave("pitch");renderPitch()};
 top.querySelector("[data-pitch-history]").onclick=function(){wbOpenHistory("pitch")};
 top.querySelector(".pitch-toolbar-actions").onclick=function(e){var button=e.target.closest("[data-pitch-action]");if(!button)return;var action=button.dataset.pitchAction;if(action==="save")pitchAskProjectName();if(action==="docx")pitchExportDocx();if(action==="print")pitchPrint()};
 var general=!state.target,selectedTrack=general?PITCH_GENERAL_TRACK:pitchTrack();
 if(!general&&!state.track){var noTrack=document.createElement("p");noTrack.className="pitch-empty-materials";noTrack.textContent="该创投品牌暂未配置创投类别。";root.appendChild(noTrack);return}
 var layout=document.createElement("div");layout.className="pitch-layout"+(general?" pitch-general-layout":"");
 var nav=document.createElement("aside");nav.className="pitch-material-nav";nav.setAttribute("aria-label","申报材料目录");
 var navTitle=document.createElement("h3");navTitle.textContent="材料目录";nav.appendChild(navTitle);
 var materialContent=document.createElement("div");materialContent.className="pitch-material-content";
 layout.appendChild(nav);layout.appendChild(materialContent);root.appendChild(layout);
 var visibleIds=general?(selectedTrack.shared||[]):[].concat(selectedTrack.required||[],selectedTrack.optional||[]);
 var visibleFields=PITCH_FIELDS.filter(function(field){return visibleIds.indexOf(field.id)>=0});
 function makeCard(field,status,index){
  var val=state.fields[field.id]||"",limit=pitchLimit(field,selectedTrack),count=pitchMeasure(val,field),isRequired=(selectedTrack.required||[]).indexOf(field.id)>=0,readOnly=["projectPlan","projectDeck","filing","studentProof","rights"].indexOf(field.id)>=0;
  var card=document.createElement("article");card.className="pitch-material-card";card.id="pitch-field-"+field.id;
  var content=readOnly?'<div class="pitch-readonly" aria-disabled="true">文件类材料展示项 · 当前不开放在线填写或上传</div>':'<textarea class="in" data-pitch-field="'+field.id+'" rows="'+(["outline","screenplay","projectPlan","projectDeck","documentaryStatement","shortFilmScript","longFeatureOutline","longFeatureScenes"].indexOf(field.id)>=0?8:4)+'" placeholder="在此撰写或粘贴文本…">'+esc(val)+'</textarea>';
  var hasCountLimit=!!(field.limits&&field.limits[selectedTrack.target])||!!(field.ranges&&field.ranges[selectedTrack.target])||!!(limit&&/不超过|不少于|至少|最多/.test(limit));
  card.innerHTML='<header><span class="pitch-index">'+String(index+1)+'</span><div><h3>'+esc(field.name)+'</h3><p>'+esc(field.about)+'</p></div><b class="pitch-flag '+(isRequired&&!selectedTrack.provisional?"required":"")+'">'+esc(general?"通用材料":pitchRequirement(field,selectedTrack))+'</b></header>'+content+'<footer>'+(limit?'<span>'+esc(limit)+'</span>':'')+(readOnly||!hasCountLimit?'':'<b data-pitch-count="'+field.id+'">'+count+' '+pitchMeasureUnit(field)+(field.limits&&field.limits[selectedTrack.target]?" / "+esc(limit):"")+(field.ranges&&field.ranges[selectedTrack.target]?" / "+esc(limit):"")+'</b>')+'</footer>';
  return card;
 }
 if(general){var commonHead=document.createElement("div");commonHead.className="pitch-section-heading";commonHead.innerHTML='<h3>通用材料</h3>';materialContent.appendChild(commonHead)}
 else{var specificHead=document.createElement("div");specificHead.className="pitch-section-heading";specificHead.innerHTML='<h3>'+esc(selectedTrack.value)+' · 申报材料</h3><small>'+visibleFields.length+' 项 · 按必交与选交口径排列</small>';materialContent.appendChild(specificHead)}
 var grid=document.createElement("div");grid.className="pitch-material-grid";visibleFields.forEach(function(field,index){grid.appendChild(makeCard(field,general?"通用材料":pitchRequirement(field,selectedTrack),index))});
 if(!visibleFields.length){var empty=document.createElement("div");empty.className="pitch-empty-materials";empty.textContent="该类别尚未列出材料项目。请以当届官方报名要求为准。";grid.appendChild(empty)}
 materialContent.appendChild(grid);
 visibleFields.forEach(function(field){var link=document.createElement("button");link.type="button";link.className="pitch-material-nav-item";link.textContent=field.name;link.dataset.pitchNav=field.id;nav.appendChild(link)});
 nav.addEventListener("click",function(e){var button=e.target.closest("[data-pitch-nav]");if(!button)return;var target=document.getElementById("pitch-field-"+button.dataset.pitchNav);if(target){target.scrollIntoView({behavior:"smooth",block:"start"});nav.querySelectorAll(".pitch-material-nav-item").forEach(function(item){item.classList.toggle("on",item===button)})}});
 root.oninput=function(e){var id=e.target.dataset.pitchField;if(!id)return;state.fields[id]=e.target.value;var field=PITCH_FIELDS.find(function(x){return x.id===id}),count=pitchMeasure(e.target.value,field),node=root.querySelector('[data-pitch-count="'+id+'"]');if(node){node.textContent=count+" "+pitchMeasureUnit(field);var limit=field&&field.limits&&field.limits[selectedTrack.target],range=field&&field.ranges&&field.ranges[selectedTrack.target];node.classList.toggle("over",!!limit&&count>limit||!!range&&count>range.max);node.classList.toggle("under",!!range&&count<range.min)}wbScheduleSave("pitch")}
}
function wbDocxZip(files){
 var enc=new TextEncoder(),locals=[],centrals=[],offset=0;
 function crc(bytes){var c=0xffffffff;for(var i=0;i<bytes.length;i++){c^=bytes[i];for(var j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^0xffffffff)>>>0}
 Object.keys(files).forEach(function(name){var n=enc.encode(name),d=enc.encode(files[name]),c=crc(d),lh=new Uint8Array(30+n.length+d.length),lv=new DataView(lh.buffer);lv.setUint32(0,0x04034b50,true);lv.setUint16(4,20,true);lv.setUint32(14,c,true);lv.setUint32(18,d.length,true);lv.setUint32(22,d.length,true);lv.setUint16(26,n.length,true);lh.set(n,30);lh.set(d,30+n.length);locals.push(lh);var ch=new Uint8Array(46+n.length),cv=new DataView(ch.buffer);cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint32(16,c,true);cv.setUint32(20,d.length,true);cv.setUint32(24,d.length,true);cv.setUint16(28,n.length,true);cv.setUint32(42,offset,true);ch.set(n,46);centrals.push(ch);offset+=lh.length});
 var cs=centrals.reduce(function(a,b){return a+b.length},0),end=new Uint8Array(22),ev=new DataView(end.buffer);ev.setUint32(0,0x06054b50,true);ev.setUint16(8,centrals.length,true);ev.setUint16(10,centrals.length,true);ev.setUint32(12,cs,true);ev.setUint32(16,offset,true);var all=locals.concat(centrals,[end]),out=new Uint8Array(all.reduce(function(a,b){return a+b.length},0)),p=0;all.forEach(function(x){out.set(x,p);p+=x.length});return out
}
function pitchExportDocx(){
 var state=wbData.pitch;if(state.target&&!state.track)return toast("请先选择申报类别");var track=pitchTrack(),filled=pitchVisibleFields(state).filter(function(f){return String(state.fields[f.id]||"").trim()});
 if(!filled.length)return toast("请先填写至少一项创投材料");
 var x=function(v){return String(v||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")};
 var p='<w:p><w:pPr><w:jc w:val="center"/><w:spacing w:after="480"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="36"/></w:rPr><w:t>'+x(state.projectTitle||"创投项目材料")+'</w:t></w:r></w:p><w:p><w:r><w:t>创投品牌：'+x(PITCH_ORGS[state.target]?PITCH_ORGS[state.target].name:"未指定 / 通用")+"　申报类别："+x(track.value||"通用材料整理")+'</w:t></w:r></w:p>';
 filled.forEach(function(f){p+='<w:p><w:pPr><w:spacing w:before="300" w:after="120"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="28"/></w:rPr><w:t>'+x(f.name)+'</w:t></w:r></w:p>';String(state.fields[f.id]).split(/\r?\n/).forEach(function(line){p+='<w:p><w:pPr><w:spacing w:line="360" w:lineRule="auto"/></w:pPr><w:r><w:rPr><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">'+x(line||" ")+'</w:t></w:r></w:p>'})});
 var doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>'+p+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440"/></w:sectPr></w:body></w:document>';
 var files={"[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',"_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',"word/document.xml":doc};
 wbDownloadFile((state.projectTitle||"创投项目")+"—材料包.docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",wbDocxZip(files));toast("已导出 Word 创投材料包")
}
function pitchPrint(){
 var state=wbData.pitch;if(state.target&&!state.track)return toast("请先选择申报类别");var filled=pitchVisibleFields(state).filter(function(f){return String(state.fields[f.id]||"").trim()});if(!filled.length)return toast("请先填写至少一项当前类别材料");
 var box=document.createElement("div");box.className="wb-print-root";box.innerHTML='<section class="wb-print-page"><h1>'+esc(state.projectTitle||"创投项目材料")+'</h1><p>创投品牌：'+esc(PITCH_ORGS[state.target]?PITCH_ORGS[state.target].name:"未指定 / 通用")+'　申报类别：'+esc(pitchTrack().value||"通用材料整理")+'</p>'+filled.map(function(f){return'<h2>'+esc(f.name)+'</h2><p>'+esc(state.fields[f.id]).replace(/\n/g,"<br>")+'</p>'}).join("")+'</section>';document.body.appendChild(box);window.print();box.remove()
}
async function openProduction(restoreSaved){go("s-production");$("production-content").textContent="正在读取制片模板与项目工作表…";try{await wbLoadConfig("production");ST.ps=await A().projects.list();await wbLoad("production");if(!restoreSaved){wbData.production.mode=ST.ps.length?"platform":"custom";if(ST.ps.length&&!ST.ps.some(function(p){return p.id===wbData.production.projectId}))wbData.production.projectId=ST.ps[0].id}renderProduction()}catch(e){wbRenderLoadError($("production-content"),"制片专区暂时无法加载："+e.message,function(){openProduction(!!restoreSaved)})}}
async function openPitch(restoreSaved){go("s-pitch");$("pitch-content").textContent="正在读取创投配置与材料…";try{await wbLoadConfig("pitch");await wbLoad("pitch");if(!restoreSaved){wbData.pitch.target="";wbData.pitch.track="";wbScheduleSave("pitch")}renderPitch()}catch(e){wbRenderLoadError($("pitch-content"),"创投专区暂时无法加载："+e.message,function(){openPitch(!!restoreSaved)})}}

// 投稿征集维护规则（长期规则）：
 // 1. 固定六类：电影、电视剧、网络剧、纪录片、动画、戏剧。
 // 2. 每类最多展示5条不同征集/项目公告，不是每类只展示1条。
 // 3. 同一赛事/计划/基金用 seriesKey 标识；同类同 seriesKey 若录入多届，只保留 publishedAt 最新的一届。
 // 4. 去重后按发布日期倒序排列，再截取前5条；不同赛事可以并列。
 // 5. 仅录入可核验的主办方/主管部门公告链接；不得把备案公示、获奖名单伪装成征集。
 // 6. 剧本征集、成片征集、项目申报/扶持须在标题中如实区分；不得编造公告或用往届旧公告凑数。
 // 7. 每条需填写 title、url、linkText、publishedAt（YYYY-MM-DD）、seriesKey。

var submissionWeeklyData=null,submissionWeeklyPromise=null;
var submissionImportant=[
 {category:"国家级剧本征集",title:"第二十一届夏衍杯优秀电影剧本征集活动（2026）",url:"https://www.chinafilm.gov.cn/xxgk/gztz/202605/t20260526_991272.html",deadline:"2026-07-06",statusLabel:"2026届已截止 · 下一届待公告",status:"closed",kind:"国家级电影剧本征集",description:"中宣部电影局、电影剧本规划策划中心与中国夏衍电影学会共同举办；面向完整电影剧本，设置优秀、创意、成长剧本扶持。"},
 {category:"国家级剧本征集",title:"2026全国青年剧作计划",url:"https://www.chinafilm.gov.cn/xxgk/gztz/202604/t20260421_985810.html",deadline:"2026-07-29",statusLabel:"2026届已截止 · 下一届待公告",status:"closed",kind:"青年编剧扶持计划",description:"中宣部电影局与电影剧本规划策划中心主办，面向全国高校在读学生及毕业两年内的本硕博毕业生。"},
 {category:"国家级剧本征集",title:"第二届“田汉杯”电影剧本征集评选活动（2026）",url:"https://www.hunantoday.cn/news/xhn/202603/31708350.html",deadline:"2026-07-31",statusLabel:"2026届已截止 · 下一届待公告",status:"closed",kind:"电影剧本征集评选",description:"以电影剧本征集、评选和创作扶持为核心；新一届报名时间及具体要求以主办方公告为准。"},
 {category:"电影节展创投",title:"第十七届北京国际电影节项目创投（2027）",url:"https://www.bjiff.com/shoujiapp/sydt/202611/t20261116_195857.html",deadline:"2027-02-10",statusLabel:"正在征集 · 2027年2月10日截止",status:"open",kind:"剧本项目 / 制作中项目 / 体育项目",description:"第十七届北影节已开放项目创投报名，设剧本项目、制作中项目及体育项目子单元。"},
 {category:"电影节展创投",title:"第28届上海国际电影节电影项目创投 SIFF PROJECT（2026）",url:"https://www.siff.com/content?aid=101251229113852775288281322491909240",deadline:"2026-04-05",statusLabel:"2026届已截止 · 下一届待公告",status:"closed",kind:"类型片 / 青年导演 / 国际合作 / 创作中 / 制作中",description:"设五个项目子单元，覆盖剧本开发、融资对接、国际合作与制作中项目支持。"},
 {category:"电影节展创投",title:"第二十届 FIRST 青年电影展电影市场·创投会（2026）",url:"https://first2-files.oss-cn-hangzhou.aliyuncs.com/edm/2026%E7%AB%A0%E7%A8%8B/20thFIRSTMARTfinancing-forum.pdf",deadline:"2026-03-31",statusLabel:"2026届已截止 · 下一届待公告",status:"closed",kind:"青年电影项目创投 / 编剧实验室",description:"面向青年电影长片计划，包含创投会、产业放映、导演实验室、编剧实验室和制片人实验室。"},
 {category:"电影节展创投",title:"2026年金鸡创投主单元",url:"https://www.cgrhfff.com/cgrhfff-venture-capital/36031/",deadline:"2026-07-10",statusLabel:"2026届已截止 · 下一届待公告",status:"closed",kind:"华语电影项目创投",description:"面向已完成剧本、尚未开拍且未完成融资的华语故事片项目；金鸡创投另设学子计划、科幻单元及制作中项目。"},
 {category:"电影节展创投",title:"第八届海南岛国际电影节“青椰计划”创投训练营（2026）",url:"https://www.hiiff.net/join/",deadline:"2026-09-20",statusLabel:"2026届已截止 · 下一届待公告",status:"closed",kind:"青年影人项目孵化",description:"面向青年影人项目开发与创投训练，提供产业交流、项目孵化及制作扶持；当届征集与报名状态以官网为准。"},
 {category:"区域剧本征集",title:"“新力量·剧本场”电影剧本征集评选活动（2026）",url:"https://www.bjnews.com.cn/detail/1775815551019855.html",statusLabel:"2026届公告已发布 · 后续安排待核验",status:"pending",kind:"电影剧本征集评选",description:"由北京市文联、北京电影家协会等组织，设置主题与类型赛道，推动剧本项目化、影像化和市场化。"},
 {category:"电影节展创投",title:"2026长三角国际青年电影周“青影创投计划”",url:"https://www.dyz.zjfilm.cn/Ct2026/Details",deadline:"2026-08-26",statusLabel:"2026届已截止 · 下一届待公告",status:"closed",kind:"华语长片项目创投 / 青年电影人扶持",description:"由中央广播电视总台、浙江省人民政府主办的青年电影项目创投，面向全球华语创作者征集90分钟及以上故事长片（含动画长片）；设项目评审、终审路演及项目扶持。"}
];
function submissionIsOpen(deadline){if(!deadline)return true;var today=new Intl.DateTimeFormat("en-CA",{timeZone:"Asia/Shanghai"}).format(new Date());return deadline>=today}
function submissionDateLabel(date){if(!date)return"截止时间见公告";return date.replace(/^(\d{4})-(\d{2})-(\d{2})$/,"$1年$2月$3日")}
function submissionCard(item,important){
 var card=document.createElement("article");card.className="submission-card"+(important?" submission-important":"");
 var top=document.createElement("div");top.className="submission-card-top";
 var title=document.createElement("h3");title.textContent=item.title||"未命名征集";top.appendChild(title);
 var badge=document.createElement("span"),open=submissionIsOpen(item.deadline);badge.className="submission-status "+(item.status==="pending"?"is-pending":open?"is-open":"is-closed");badge.textContent=item.statusLabel||(open?"正在征集":"已截止");top.appendChild(badge);card.appendChild(top);
 var meta=document.createElement("div");meta.className="submission-meta";
 var type=document.createElement("span");type.textContent=item.kind||item.type||"征集 / 项目申报";meta.appendChild(type);
 var date=document.createElement("span");date.textContent="截止日期："+submissionDateLabel(item.deadline);meta.appendChild(date);
 if(item.sourceLevel){var level=document.createElement("span");level.textContent=item.sourceLevel;meta.appendChild(level)}
 card.appendChild(meta);
 if(item.description){var desc=document.createElement("p");desc.className="submission-description";desc.textContent=item.description;card.appendChild(desc)}
 var link=document.createElement("a");link.href=item.url;link.target="_blank";link.rel="noopener noreferrer";link.textContent="查看官方征集公告 ↗";card.appendChild(link);
 return card;
}
function renderSubmissionPage(){
 var root=$("submission-content");root.replaceChildren();
 var important=document.createElement("div");important.className="submission-section";
 var ih=document.createElement("div");ih.className="submission-section-head";ih.innerHTML="<div><span class='submission-kicker'>IMPORTANT ANNUAL PROGRAMS</span><h2>重点赛事</h2><p>持续关注的年度赛事与创投项目，保留往届信息并明确标注当前状态。</p></div>";important.appendChild(ih);
 var grid=document.createElement("div");grid.className="submission-card-grid";submissionImportant.forEach(function(item){grid.appendChild(submissionCard(item,true))});important.appendChild(grid);root.appendChild(important);
 var weekly=document.createElement("div");weekly.className="submission-section submission-weekly";
 var wh=document.createElement("div");wh.className="submission-section-head";var update=submissionWeeklyData&&submissionWeeklyData.checkedAt?new Date(submissionWeeklyData.checkedAt).toLocaleDateString("zh-CN"):"等待本周首次更新";
 wh.innerHTML="<div><span class='submission-kicker'>WEEKLY OPEN CALLS</span><h2>本周征集</h2><p>每周一上午 08:00 自动检索更新；已截止项目自动移出本周列表。</p></div><span class='submission-updated'>更新于 "+update+"</span>";weekly.appendChild(wh);
 if(!submissionWeeklyData){var loading=document.createElement("p");loading.className="submission-empty";loading.textContent="正在读取本周征集清单…";weekly.appendChild(loading)}
 else{
  var groups=submissionWeeklyData.groups||[],visible=0;
  groups.forEach(function(group){
   var items=(group.items||[]).filter(function(item){return submissionIsOpen(item.deadline)});
   if(!items.length)return;visible+=items.length;
   var block=document.createElement("div");block.className="submission-category";
   var h=document.createElement("h3");h.textContent=group.category;var count=document.createElement("span");count.textContent=items.length+" 项";h.appendChild(count);block.appendChild(h);
   var cards=document.createElement("div");cards.className="submission-card-grid";items.forEach(function(item){cards.appendChild(submissionCard(item,false))});block.appendChild(cards);weekly.appendChild(block);
  });
  if(!visible){var empty=document.createElement("p");empty.className="submission-empty";empty.textContent="本周暂无仍在征集期内、且已通过来源核验的公告。";weekly.appendChild(empty)}
 }
 root.appendChild(weekly);
}
function loadSubmissionSnapshot(){
 if(submissionWeeklyData)return Promise.resolve(submissionWeeklyData);
 if(submissionWeeklyPromise)return submissionWeeklyPromise;
 submissionWeeklyPromise=fetch("./data/submissions-weekly.json",{cache:"default"}).then(function(r){if(!r.ok)throw new Error("周更清单尚未发布");return r.json()})
 .then(function(data){submissionWeeklyData=data;return data}).catch(function(error){console.warn("读取本周征集清单失败",error);submissionWeeklyData={groups:[],checkedAt:""};return submissionWeeklyData})
 .finally(function(){submissionWeeklyPromise=null});
 return submissionWeeklyPromise;
}
function openSubmissions(){go("s-submissions");renderSubmissionPage();loadSubmissionSnapshot().then(renderSubmissionPage)}
var festivalArchiveData=null,festivalDetailCache=Object.create(null),festivalDetailRequest=0,activeFestivalId="";
function festivalFilmsHtml(edition){
 var seen={};
 (edition.films||[]).forEach(function(f){
  var key=f.title;if(!seen[key])seen[key]={title:f.title,awards:[],country:f.country,director:f.director,writer:f.writer,synopsis:f.synopsis};
  (f.awards||[]).forEach(function(a){if(seen[key].awards.indexOf(a)<0)seen[key].awards.push(a)});
 });
 function visible(value){var text=String(value||"").trim();return text&&!/(待核验|待补录|官方未单列|官方未公开)/.test(text)?text:""}
 return Object.keys(seen).map(function(k){
  var f=seen[k],credits=[["制片国家/地区",f.country],["导演",f.director],["编剧",f.writer]].filter(function(x){return visible(x[1])});
  var synopsis=visible(f.synopsis);
  return'<article class="festival-film"><div class="festival-film-top"><h4>'+esc(f.title)+'</h4></div><div class="festival-award-tags">'+f.awards.map(function(a){return'<span>'+esc(a)+'</span>'}).join("")+'</div>'+(credits.length?'<dl class="festival-film-credits">'+credits.map(function(x){return'<div><dt>'+x[0]+'</dt><dd>'+esc(visible(x[1]))+'</dd></div>'}).join("")+'</dl>':"")+(synopsis?'<p class="festival-film-synopsis">'+esc(synopsis)+'</p>':"")+'</article>';
 }).join("");
}
function festivalWorksHtml(edition){
 function visible(value){var text=String(value||"").trim();return text&&!/(待核验|待补录|官方未单列|官方未公开|官方公告未提供)/.test(text)?text:""}
 return'<div class="festival-work-grid">'+(edition.works||[]).map(function(work){
  var author=visible(work.author),publisher=visible(work.publisher),summary=visible(work.summary);
  return'<article class="festival-work"><div class="festival-work-top"><span>'+esc(work.category||"获奖作品")+'</span><b>'+esc(work.title)+'</b></div>'+(author?'<p><span>作者 / 译者</span>'+esc(author)+'</p>':"")+(publisher?'<p><span>出版信息</span>'+esc(publisher)+'</p>':"")+(summary?'<p class="festival-work-summary">'+esc(summary)+'</p>':"")+'</article>';
 }).join("")+'</div>';
}
function festivalDefinition(item){
 var raw=String(item&&item.intro||"").replace(/\s+/g," ").trim();
 if(!raw)return"";
 var markers=["可结合奖项设置","可从竞赛单元","可关注电视剧","应区分文学","历届资料用于了解","参评前请以官网","具体要求可能随届次变化","正式报名时仍应","该类项目涉及多种视听形态"];
 var cut=raw.length;
 markers.forEach(function(marker){var index=raw.indexOf(marker);if(index>=0&&index<cut)cut=index});
 raw=raw.slice(0,cut).replace(/[；，。\s]+$/,"").trim();
 var id=item.id||"",section=item.section||"",kind=item.subcategory||item.category||"";
 var awardNotes={
  "golden-rooster":"评选以电影专业评价为基础，既关注影片整体完成度，也覆盖导演、编剧、表演及摄影、美术、剪辑、声音等幕后创作环节，体现电影工业各工种的年度专业评价。",
  "huabiao":"该奖项属于中国电影政府奖项体系，重点表彰优秀电影作品及电影创作、制作领域的代表性成果，体现国家层面对电影创作质量与行业建设的评价。",
  "hundred-flowers":"该奖项以观众投票为重要评选机制，强调电影作品与公众观影经验之间的联系，获奖结果呈现观众对年度影片及电影工作者的认可。",
  "golden-horse":"奖项面向华语电影作品及电影工作者，专业奖项覆盖影片、导演、编剧、表演与技术部门，是观察华语电影创作及跨地区交流的重要坐标。",
  "golden-panda":"奖项横跨电影、电视剧、纪录片和动画等视听门类，评选时需区分不同作品形态及其专业标准，体现综合影视评奖的跨媒介特征。",
  "white-magnolia":"奖项覆盖电视剧、纪录片、动画和综艺等电视内容，并设作品与专业创作类别，能够观察电视内容生产及导演、编剧、表演等工种的评价方向。",
  "golden-eagle":"奖项围绕电视艺术作品及电视工作者设置，兼顾作品质量、行业专业评价与观众影响力，体现中国电视艺术创作的综合评价体系。",
  "feitian":"奖项以电视剧创作为核心，关注电视剧作品的思想艺术质量及相关主创贡献，是中国电视剧专业评价体系的重要组成部分。",
  "lu-xun":"奖项按中短篇小说、报告文学、诗歌、散文杂文、文学理论评论及翻译等文学门类设置，重点评价一定时期内具有代表性的文学创作成果。",
  "maodun":"奖项以长篇小说为主要评选对象，关注作品的思想深度、艺术成就与现实表达，是中国当代长篇小说创作的重要专业评价。",
  "five-one-project":"奖项覆盖电影、电视剧、戏剧、歌曲和图书等多种文艺门类，强调作品的社会影响、思想内涵与艺术质量，属于综合性文艺评选。"
 };
 var awardExtensions={
  "golden-rooster":"在具体评奖中，影片整体奖项与导演、表演、编剧、摄影、录音、美术等单项奖分别对应不同创作贡献。它既记录年度作品成果，也可作为观察电影专业评价标准、创作工种分工及行业人才变化的参照。",
  "huabiao":"其奖项设置会随届次调整，通常兼顾不同作品门类和相关创作贡献。研究时应结合对应届次的正式评选办法，区分奖项名称、作品范围、推荐渠道和评选年份，避免把不同届次的设置视为固定不变。",
  "hundred-flowers":"观众奖的评选逻辑与专家评审型奖项不同，结果更直接反映公众观看、传播和口碑反馈。比较历届结果时，应同时关注候选作品范围、投票主体和当届规则，不能将观众选择等同于专业评审结论。",
  "golden-horse":"奖项设置兼顾影片整体与不同创作工种，具有跨地区华语电影交流属性。入围和获奖记录可用于观察华语电影的创作风格、产业结构及人才流动，也应注意作品地区归属、语言版本和制作主体的差异。",
  "golden-panda":"跨媒介评选需要区分电影、电视剧、纪录片和动画等单元，不能将同名奖项视为同一作品标准。资料整理时应标注作品形态、届次和具体奖项类别，避免把不同媒介的提名与获奖直接并列。",
  "white-magnolia":"其奖项覆盖电视内容的多个形态，作品奖与个人专业奖承担不同评价功能。整理历届资料时，可按电视剧、纪录片、动画和综艺等节目类型分组，再观察编剧、导演、表演及制作部门的年度表现。",
  "golden-eagle":"奖项既涉及电视作品，也涉及电视艺术工作者和观众评价。不同奖项的投票方式、专业评审环节和参评对象可能并不相同，研究时应将作品荣誉、个人荣誉与观众选择分别记录。",
  "feitian":"奖项的核心对象是电视剧作品及其创作团队，评选关注作品的艺术质量和现实表达。不同届次的奖项类别、申报方式和作品资格可能调整，不能以某一届的申报细则替代其他届次的规则。",
  "lu-xun":"不同门类对应不同的文学体裁和评价尺度，获奖作品通常需要结合出版、发表和评选周期理解。研究时宜区分作品奖、评论奖和翻译奖，避免只以获奖数量概括作家的创作面貌。",
  "maodun":"长篇小说的评选重视作品整体结构、人物塑造、思想内涵和艺术完成度。由于评选周期、作品出版时间和参评范围会随届次确定，历届获奖名单应与当届评选公告分别保存。",
  "five-one-project":"该项目以综合门类呈现文艺创作成果，不同艺术形态的作品不能使用同一套技术指标衡量。资料归档时应标注具体门类、作品名称、主创和届次，才能看出其对不同创作领域的评价侧重。"
 };
 if(awardNotes[id])return raw+" "+awardNotes[id]+" "+(awardExtensions[id]||"");
 var notes={
  "国际综合竞赛":"此类节展以国际竞赛和年度展映为重要组成，主竞赛荣誉由评审团从入围作品中评选；竞赛入围、展映入选与最终获奖是不同的档案记录。",
  "综合节展与创投":"除影片展映外，还通过项目创投、电影市场或行业活动连接开发、融资、制作与发行环节，因而同时具有文化展映和产业服务功能。",
  "作者电影专项":"策展重点在于具有鲜明作者意识和个人影像语言的作品，关注导演表达、叙事方法与形式探索，并为作者电影和新导演提供国际展示空间。",
  "青年电影专项":"以青年导演和新锐创作为主要关注对象，通过竞赛、展映或创投活动发现早期作品与创作者，部分活动还连接项目孵化和产业扶持。",
  "独立电影专项":"关注独立制作路径、创作自主性与新导演作品，常为非主流制作规模和独立电影生态提供展映、交流及产业连接。",
  "独立与实验电影":"重点呈现独立制作、实验影像与形式探索，评价视角通常关注影像语言、媒介创新和创作自主性。",
  "纪录片专项":"以非虚构影像为主要对象，关注现实题材、人物观察、社会议题和纪录片形式探索，并连接作品展映、行业交流与市场合作。",
  "类型电影专项":"围绕奇幻、恐怖、科幻、动作等类型电影展开策展与评选，关注类型叙事、视听完成度、类型创新及其观众文化。",
  "国际重要展映":"以策展选片和年度作品展示为主要方式，重点在于呈现具有代表性的国际电影作品；展映入选属于节目选择，不等同于竞赛获奖。",
  "地区综合节展":"以所在地区的电影文化生态为基础，兼顾本土创作与国际影片交流，节目结构、竞赛设置及产业活动随主办方定位而形成。",
  "国家级电影奖项":"此类荣誉在国家电影评价体系中具有明确的专业定位，通常从年度作品、创作贡献和行业建设等方面记录电影发展成果。",
  "华语电影奖项与展映":"将华语电影评奖与影展活动结合，既关注作品及主创的专业成就，也通过展映和交流呈现不同地区华语电影的创作面貌。",
  "国际影视综合奖项":"评选跨越电影、电视剧、纪录片或动画等视听门类，需按作品形态分别理解参评对象和专业评价标准。",
  "综合节展":"以影片展映、专题策展及影人交流构成年度活动，竞赛、非竞赛单元与产业项目各有不同功能。",
  "动画专项":"以动画长片、短片或动画创作人才为主要对象，关注动画叙事、视觉设计、技术实现和媒介表达。",
  "短片专项":"以短片作品为核心，关注有限片长内的叙事组织、影像表达与新锐创作者，具体片长和制作年份要求依单元章程而定。",
  "纪录片与动画":"同时关注非虚构影像和动画作品，两个门类的创作方法、素材来源与评价维度不同，档案记录应按具体单元区分。",
  "国际电影奖项":"以国际电影作品及电影工作者为评选对象，奖项类别和评审制度体现主办机构对年度电影创作的专业判断。",
  "国际综合展映":"以跨地区影片策展和展映为主，重点在于呈现多元电影文化与创作趋势，展映入选本身不等同于竞赛获奖。",
  "国际电影展映":"通过年度选片呈现不同国家和地区的电影作品，主要价值在于策展视野、作品交流及观众接触不同电影传统的机会。",
  "亚洲电影专项":"以亚洲地区电影创作为主要范围，关注区域电影文化、跨国合作和不同国家及地区的影像表达。",
  "电影奖项":"奖项通常从作品整体成就及导演、编剧、表演、摄影、美术、剪辑、声音等专业环节评价年度电影创作，具体奖项类别以主办方公布的评选办法为准。",
  "电视奖项":"评选对象涉及电视剧、电视节目及相关专业创作，既记录作品层面的年度成果，也反映编剧、导演、表演和制作部门的行业评价。",
  "文学奖项":"以文学作品及文学评论、翻译等门类为评选对象，评价重点随体裁而异，需结合具体奖项的作品类型和评选周期理解。",
  "综合文艺奖项":"覆盖多个文艺门类，作品形态和评价标准并不相同，理解其定位时应区分影视、舞台艺术、音乐及出版物等具体门类。",
  "影视综合奖项":"覆盖电影、电视剧、纪录片、动画等不同视听作品，评选时按作品形态区分专业门类，不能将不同媒介的评价尺度混为一谈。"
 };
 var details={
  "国际综合竞赛":"评审通常依据作品完成度、艺术表达和单元定位作出选择；同一节展可能并设主竞赛、短片、纪录片或新人单元，首映资格、片长和制作年份等条件不能互相套用。",
  "综合节展与创投":"创投项目处于开发或制作阶段，评估重点是项目方案、主创履历、预算和完成路径；入选创投不等于影片竞赛入围或获奖，三类结果应分别建档。",
  "作者电影专项":"此类单元常以导演作品的个人风格、形式探索与表达完整度为关注点，相关活动也可能包括导演对谈、工作坊或新片展映，体现节展对作者创作的策展倾向。",
  "青年电影专项":"其意义不仅是作品获奖，也在于发现职业早期的导演、编剧和制作团队；不同项目对导演年龄、首部长片、毕业作品或制作阶段的界定可能不同。",
  "独立电影专项":"作品可能采用非传统融资、制作和发行路径，评审与策展常关注创作自主性和资源限制下的完成质量；项目资料应区分独立制作身份与影片题材类型。",
  "独立与实验电影":"此类作品常挑战常规叙事、影像结构或放映形态，评价维度不完全等同于商业类型片；入选记录有助于追踪影像实验、媒介创新和边缘创作实践。",
  "纪录片专项":"选片通常重视现实观察、人物关系、资料来源、拍摄伦理与叙事方法；纪录片长片、短片、电视纪录片和专题作品的片长及制作要求应分开核对。",
  "类型电影专项":"类型节展往往围绕特定观众社群和类型传统建立策展体系，除竞赛外也可能有回顾展、主题单元、行业论坛和类型创投，体现类型文化生态。",
  "国际重要展映":"入选通常说明作品进入策展团队的年度选片视野，但不必然意味着作品参与竞赛或获得奖项；资料库应分别记录展映单元、竞赛单元和奖项结果。",
  "地区综合节展":"节展常兼顾地区影像创作扶持、城市文化传播和国际交流，地方竞赛与国际展映可能有不同选片标准；研究其定位需结合主办机构和年度活动结构。",
  "国家级电影奖项":"其奖项设置与评选主体具有明确制度背景，通常按年度或届次组织推荐、申报和评审；作品资格、推荐渠道和获奖名单应以正式文件为准。",
  "华语电影奖项与展映":"华语作品来自不同地区的制作体系和语言环境，参评资格、首映状态及发行范围并不完全相同；整理资料时需区分地域归属、语言版本和制作主体。",
  "国际影视综合奖项":"跨门类评选常设置电影、电视、纪录片和动画等分组，奖项名称相似但评选对象不同；查看结果时应核对作品媒介、制作年份和具体单元。",
  "综合节展":"通常将竞赛展映、专题回顾、行业交流和观众活动组合为年度节目，节展的文化定位不只体现在获奖名单，也体现在选片结构和公共活动。",
  "动画专项":"作品评估可能同时涉及故事、角色、视觉风格、动作表演、声音设计和技术完成度；动画长片、短片、学生作品与实验动画往往分属不同竞赛类别。",
  "短片专项":"短片竞赛通常设定片长上限、制作年份和首映要求，部分单元还区分剧情、纪录、动画及学生作品；短片获奖不能直接替代长片竞赛资历。",
  "纪录片与动画":"同一节展内的两个门类有不同的创作流程和评价标准，纪录片侧重现实材料与伦理关系，动画侧重视听构建和制作表达，资料需按门类标注。",
  "国际电影奖项":"不同国家和地区的奖项可能采用学院投票、专业评审、观众选择或行业组织推荐等机制，比较结果时应同时记录评选主体、作品资格与奖项门类。",
  "国际综合展映":"展映项目强调跨地区选片和文化交流，通常以主题策展、国家/地区焦点或导演专题组织节目；入选属于展映选择，不应自动标注为竞赛获奖。",
  "国际电影展映":"展映单元的价值在于让影片进入特定观众与行业视野，可能附带映后交流、导演对谈和专题活动；展映场次与奖项结果应分开记录。",
  "亚洲电影专项":"亚洲区域单元通常呈现不同国家及地区的电影生产条件、语言文化和审美传统，也可能关注跨境合作与新导演；作品地域资格需按具体节展规则核对。",
  "电影奖项":"奖项设置通常包含影片整体荣誉和单项专业奖，能够从不同层面反映创作成果；同一届次的提名、入围与获奖是不同状态，资料记录应保持区分。",
  "电视奖项":"电视类奖项往往按电视剧、纪录片、动画、综艺等节目形态分设门类，同时覆盖编剧、导演、表演及技术创作；比较时应按节目类型分组。",
  "文学奖项":"不同文学奖可能面向长篇小说、中短篇、诗歌、散文、报告文学、评论或翻译作品，评选周期和作品出版、发表要求也各不相同。",
  "综合文艺奖项":"该类奖项跨越不同艺术形态，作品评审标准需要结合戏剧、音乐、影视、出版等具体门类理解；奖项不能简单横向比较，需按专业类别归档。",
  "影视综合奖项":"综合影视评选会同时涉及不同制作周期、播出平台和作品长度，不能仅凭名称推断资格范围；应按具体门类整理作品、主创和获奖信息。"
 };
 var note=notes[kind]||notes[section]||"该条目属于影视文化评价或展映体系中的独立项目，应结合其作品范围、主办机构和年度节目结构理解";
 var detail=details[kind]||details[section]||"资料整理时应将作品入选、竞赛提名、最终获奖和产业活动分开记录，并以对应届次公布的正式目录核对作品类别与评审范围";
 return raw+" "+note+" "+detail
}
function renderFestivalCatalogue(){
 festivalDetailRequest++;activeFestivalId="";saveWorkspaceRoute("s-festivals");
 var root=$("festival-content");root.replaceChildren();var data=festivalArchiveData;if(!data){root.textContent="正在读取电影节展目录…";return}
 var festivals=data.festivals||[],regions=["中国","欧洲","北美","亚洲","大洋洲","拉丁美洲","非洲与中东"];
 var toolbar=document.createElement("div");toolbar.className="festival-toolbar festival-toolbar-compact";
 toolbar.innerHTML='<label class="festival-search-wrap"><input class="in festival-search" type="search" placeholder="输入名称、作品或年份" aria-label="检索电影节展与获奖档案"></label><nav class="festival-region-tabs" aria-label="按地区筛选"><button class="festival-region-tab is-active" type="button" data-region="">全部</button>'+regions.map(function(region){return'<button class="festival-region-tab" type="button" data-region="'+esc(region)+'">'+esc(region)+'</button>'}).join("")+'</nav>';
 root.appendChild(toolbar);var grid=document.createElement("div");grid.className="festival-directory-grid";root.appendChild(grid);
 var search=root.querySelector(".festival-search"),activeRegion="";
 function renderCards(){
  var q=search.value.trim().toLowerCase(),filtered=festivals.filter(function(f){var text=[f.searchTerms,f.name,f.region,f.section,f.subcategory,f.category,f.tier].join(" ").toLowerCase();return(!activeRegion||f.region===activeRegion)&&(!q||text.indexOf(q)>=0)});
  grid.replaceChildren();
  if(!filtered.length){var empty=document.createElement("p");empty.className="festival-empty";empty.textContent="没有找到符合条件的节展，请调整检索条件。";grid.appendChild(empty);return}
  (activeRegion?[activeRegion]:regions).forEach(function(regionName){
   var items=filtered.filter(function(f){return f.region===regionName}).sort(function(x,y){return(x.sortOrder??500)-(y.sortOrder??500)||x.name.localeCompare(y.name,"zh")});if(!items.length)return;
   var section=document.createElement("section");section.className="festival-region";var head=document.createElement("header");head.className="festival-region-heading";head.innerHTML='<span>'+esc(regionName)+'</span><small>'+items.length+' 项</small>';section.appendChild(head);
   var cards=document.createElement("div");cards.className="festival-card-grid";
   items.forEach(function(f){var latest=f.latestEdition||null,label=latest?latest.year+" 年度资料":f.latestVerifiedAwardYear?f.latestVerifiedAwardYear+" 年度获奖资料":"历届资料";var card=document.createElement("article");card.className="festival-card";card.dataset.search=(f.name+" "+f.region+" "+f.section+" "+f.subcategory+" "+f.category+" "+f.tier).toLowerCase();card.innerHTML='<div class="festival-card-meta"><span>'+esc(f.section||"电影节展")+'</span><span>'+esc(f.tier||f.subcategory||"")+'</span></div><button class="festival-name" type="button" data-festival-id="'+esc(f.id)+'">'+esc(f.name)+'</button><p>'+esc(festivalDefinition(f))+'</p><div class="festival-card-foot"><span>'+esc(f.region)+' · 创办 '+esc(f.startYear||"—")+'</span><span>'+esc(label)+'</span></div>';cards.appendChild(card)});
   section.appendChild(cards);grid.appendChild(section);
  });
 }
 toolbar.querySelector(".festival-region-tabs").addEventListener("click",function(event){var button=event.target.closest("[data-region]");if(!button)return;activeRegion=button.dataset.region||"";toolbar.querySelectorAll("[data-region]").forEach(function(item){var active=item===button;item.classList.toggle("is-active",active);item.setAttribute("aria-pressed",String(active))});renderCards()});
 search.addEventListener("input",renderCards);
 root.onclick=function(event){var button=event.target.closest("[data-festival-id]");if(button)renderFestivalDetail(button.dataset.festivalId)};
 renderCards();
}
function renderFestivalDetail(id){
 var root=$("festival-content"),summary=(festivalArchiveData.festivals||[]).find(function(x){return x.id===id});if(!summary)return;
 var request=++festivalDetailRequest;activeFestivalId=id;saveWorkspaceRoute("s-festivals");
 root.innerHTML='<p class="library-note">正在加载 '+esc(summary.name)+' 的独立档案…</p>';
 var cached=festivalDetailCache[id]?Promise.resolve(festivalDetailCache[id]):fetch("./data/film-festivals/"+encodeURIComponent(id)+".json",{cache:"default"}).then(function(response){if(!response.ok)throw new Error("该节展独立档案读取失败");return response.json()}).then(function(detail){if(detail.id!==id)throw new Error("档案编号与目录不一致");festivalDetailCache[id]=detail;return detail});
 cached.then(function(f){if(request!==festivalDetailRequest||activeFestivalId!==id)return;renderFestivalDetailContent(f)}).catch(function(error){if(request!==festivalDetailRequest)return;root.innerHTML='<section class="admin-load-error"><h3>节展详情暂时无法读取</h3><p>'+esc(error.message)+'</p><button class="btn pri" data-festival-retry>重试</button><button class="btn" data-festival-back>返回目录</button></section>';root.querySelector("[data-festival-retry]").onclick=function(){renderFestivalDetail(id)};root.querySelector("[data-festival-back]").onclick=renderFestivalCatalogue});
}
function renderFestivalDetailContent(f){
 var root=$("festival-content");root.replaceChildren();
 var back=document.createElement("button");back.className="btn festival-back";back.type="button";back.textContent="← 返回电影节展目录";back.onclick=renderFestivalCatalogue;root.appendChild(back);
 var editions=(f.awards||[]).slice().sort(function(a,b){return b.year-a.year}),latest=editions[0],latestInfo=f.latestEdition||null;var nonCompetitive=(f.subcategory||f.category||"").indexOf("非竞赛")>=0;
 var hero=document.createElement("section");hero.className="festival-detail-hero";
 hero.innerHTML='<div class="festival-detail-topline"><span>'+esc(f.region)+' / '+esc(f.section||'电影节展')+' / '+esc(f.subcategory||f.category||'')+' / '+esc(f.tier)+'</span><span>FESTIVAL ARCHIVE</span></div><h2>'+esc(f.name)+'</h2><p class="festival-detail-intro">'+esc(festivalDefinition(f))+'</p><div class="festival-detail-facts"><div><small>创办年份</small><b>'+esc(f.startYear||"—")+'</b></div><div><small>最新资料年份</small><b>'+esc(f.latestVerifiedAwardYear||latestInfo&&latestInfo.year||"—")+'</b></div><a class="festival-official-link" href="'+esc(f.officialUrl)+'" target="_blank" rel="noopener noreferrer">官方网站 ↗</a></div>';
 root.appendChild(hero);
 if(nonCompetitive){var curation=document.createElement("section");curation.className="festival-curation-note";curation.innerHTML='<span>CURATED NON-COMPETITIVE FESTIVAL</span><h3>策展型展映</h3><p>该节展以策展选片、专题展映及影人交流为主要机制，相关活动与节目资料以官方发布为准。</p>';root.appendChild(curation)}
 var heading=document.createElement("header");heading.className="festival-archive-heading";heading.innerHTML='<div><span>OFFICIAL AWARDS / ARCHIVE</span><h3>历届主要荣誉</h3><p>默认展示最新届次；选择年份后查看对应届次档案。</p></div>';root.appendChild(heading);
 if(!editions.length)return;
 var yearNav=document.createElement("nav");yearNav.className="festival-year-nav";yearNav.setAttribute("aria-label","按年份筛选届次");
 var editionHost=document.createElement("div");editionHost.className="festival-edition-host";root.appendChild(yearNav);root.appendChild(editionHost);
 function renderEdition(e){
  editionHost.replaceChildren();
  var card=document.createElement("section");card.className="festival-edition";card.id="festival-edition-"+e.year;
  card.innerHTML='<header class="festival-edition-head"><div><span>EDITION / '+esc(e.year)+'</span><h3>'+esc(e.edition||"届次")+'</h3></div><span class="library-policy-tag">VERIFIED ARCHIVE</span></header><div class="festival-edition-meta">'+(e.jury&&!/(待核验|待补录|官方未单列|官方未公开)/.test(e.jury)?'<div><b>评审信息 / 评选机制</b><p>'+esc(e.jury)+'</p></div>':"")+(e.theme&&!/(待核验|待补录|官方未单列|官方未公开)/.test(e.theme)?'<div><b>当届主题 / 档案范围</b><p>'+esc(e.theme)+'</p></div>':"")+'</div>'+(e.films&&e.films.length?'<div class="festival-film-grid">'+festivalFilmsHtml(e)+'</div>':"")+(e.works&&e.works.length?festivalWorksHtml(e):"")+(e.otherAwards&&e.otherAwards.length?'<section class="festival-other-awards"><h4>其他奖项与产业项目</h4>'+e.otherAwards.map(function(a){return '<article><b>'+esc(a.title)+'</b><span>'+esc(a.award)+'</span><small>'+esc([a.director,a.creator].filter(Boolean).join(" · "))+'</small></article>'}).join("")+'</section>':"");
  editionHost.appendChild(card);
 }
 editions.forEach(function(e){var b=document.createElement("button");b.type="button";b.textContent=String(e.year);b.dataset.year=String(e.year);b.setAttribute("aria-pressed","false");b.onclick=function(){yearNav.querySelectorAll("button").forEach(function(x){var active=x===b;x.classList.toggle("is-active",active);x.setAttribute("aria-pressed",active?"true":"false")});renderEdition(e)};yearNav.appendChild(b)});
 var initial=latest||editions[0],initialButton=yearNav.querySelector('[data-year="'+initial.year+'"]');if(initialButton){initialButton.classList.add("is-active");initialButton.setAttribute("aria-pressed","true")}renderEdition(initial);
}
function openFestivals(){
 var route=readWorkspaceRoute();
 go("s-festivals");
 function render(){var detail=route&&route.view==="s-festivals"&&route.festivalId&&(festivalArchiveData.festivals||[]).some(function(f){return f.id===route.festivalId});if(detail)renderFestivalDetail(route.festivalId);else renderFestivalCatalogue()}
 if(festivalArchiveData){render();return}
 $("festival-content").textContent="正在读取电影节展目录…";
 fetch("./data/film-festivals-index.json",{cache:"default"}).then(function(r){if(!r.ok)throw new Error("电影节展目录读取失败");return r.json()}).then(function(data){festivalArchiveData=data;render()}).catch(function(e){$("festival-content").textContent=e.message+"，请稍后重试。"});
}
var ACHIEVEMENT_AWARDS=[],ACHIEVEMENT_AWARDS_PROMISE=null;
function loadAchievementAwards(){
 if(ACHIEVEMENT_AWARDS.length)return Promise.resolve(ACHIEVEMENT_AWARDS);
 if(ACHIEVEMENT_AWARDS_PROMISE)return ACHIEVEMENT_AWARDS_PROMISE;
 ACHIEVEMENT_AWARDS_PROMISE=fetch("./data/achievement-awards.json",{cache:"default"}).then(function(response){
  if(!response.ok)throw new Error("成就奖项目录读取失败");
  return response.json();
 }).then(function(data){
  if(!data||data.schemaVersion!==1||!Array.isArray(data.awards)||data.awards.length!==24)throw new Error("成就奖项目录格式不正确");
  var ids=data.awards.map(function(item){return item&&item.id}),kinds=data.awards.map(function(item){return item&&item.kind});
  if(ids.some(function(id){return typeof id!=="string"||!id})||new Set(ids).size!==ids.length||new Set(kinds).size!==kinds.length)throw new Error("成就奖项目录存在重复或无效条目");
  ACHIEVEMENT_AWARDS=data.awards;return ACHIEVEMENT_AWARDS;
 }).catch(function(error){ACHIEVEMENT_AWARDS_PROMISE=null;throw error});
 return ACHIEVEMENT_AWARDS_PROMISE;
}
var ACHIEVEMENT_RECORDS_CACHE=null,ACHIEVEMENT_RECORDS_CACHE_USER=null;
function achievementStorageOwner(){return String(ST.user&&ST.user.id||"anonymous")}
function achievementStorageKey(){return"sw_achievement_cabinet_v1:"+achievementStorageOwner()}
function loadAchievementRecords(){var owner=achievementStorageOwner();if(ACHIEVEMENT_RECORDS_CACHE&&ACHIEVEMENT_RECORDS_CACHE_USER===owner)return ACHIEVEMENT_RECORDS_CACHE;ACHIEVEMENT_RECORDS_CACHE_USER=owner;try{ACHIEVEMENT_RECORDS_CACHE=JSON.parse(SW_STORAGE.getItem(achievementStorageKey())||"{}")||{}}catch(e){ACHIEVEMENT_RECORDS_CACHE={}}return ACHIEVEMENT_RECORDS_CACHE}
function saveAchievementRecords(records){ACHIEVEMENT_RECORDS_CACHE=records;ACHIEVEMENT_RECORDS_CACHE_USER=achievementStorageOwner();SW_STORAGE.setItem(achievementStorageKey(),JSON.stringify(records));return A().workbench.save("achievements",{records:records})}
function achievementTrophySvg(kind,symbol,isLit){
 achievementTrophySvg.uid=(achievementTrophySvg.uid||0)+1;
 var uid="award-metal-"+achievementTrophySvg.uid,state=isLit?"lit":"unlit";
 var forms={
  rooster:'<g class="metal-sculpture"><path class="metal-body" d="M55 94 C47 85 42 73 42 61 C42 50 47 41 56 35 C62 31 65 23 67 16 L73 23 L82 22 L77 31 C86 40 90 51 87 64 C84 78 75 87 65 94 L63 111 H56 Z"/><path class="metal-body" d="M55 72 C44 62 32 56 20 56 C13 56 10 50 15 43 C22 35 35 33 46 38 C55 42 61 50 65 60 L61 78 Z"/><path class="metal-relief" d="M16 43 C28 39 40 43 51 52 M18 50 C30 47 42 51 54 61 M23 57 C35 56 45 62 56 71 M53 74 C60 78 67 77 74 73 C70 82 63 86 56 84 Z"/><path class="metal-detail" d="M68 25 C73 28 78 28 83 25 M78 33 L89 35 L79 39 M73 42 C77 47 78 53 75 58 M62 92 C67 95 73 95 78 91 M57 106 L54 116 M68 105 L70 116"/><path class="metal-highlight" d="M68 20 C65 33 62 39 56 46 M17 44 C29 39 41 43 52 53 M19 52 C32 49 43 55 54 64 M75 34 C83 43 87 53 85 63 M60 92 C64 96 68 96 73 94"/></g>',
  huabiao:'<g class="metal-sculpture"><path class="metal-body" d="M52 29 H68 V36 H74 V45 H70 V91 H50 V45 H46 V36 H52 Z"/><path class="metal-relief" d="M50 50 C40 43 33 46 35 54 C37 61 45 61 51 55 C57 49 61 47 66 50 C73 54 78 60 85 55 C91 50 85 43 79 46 C73 49 71 56 66 61 C61 67 54 68 50 63 C46 59 45 54 50 50 Z M50 70 C42 65 38 70 42 75 C46 79 51 77 55 72 C60 66 66 66 71 71 C77 78 83 78 86 73 C89 68 83 64 77 68"/><path class="metal-detail" d="M47 34 H73 M49 42 H71 M50 51 H70 M50 62 H70 M50 74 H70 M50 85 H70 M54 29 V20 H66 V29 M57 20 V14 H63 V20 M35 53 C40 56 44 54 48 50 M79 49 C83 47 86 50 85 54"/><path class="metal-highlight" d="M54 31 V87 M65 31 V87 M39 50 C42 53 45 52 48 49 M80 51 C83 50 84 52 83 54"/></g>',
  flower:'<g class="metal-sculpture"><path class="metal-body" d="M57 45 C53 39 54 30 60 27 C66 30 67 39 63 45 L67 57 C72 65 75 78 76 94 H44 C46 78 49 65 54 57 Z"/><path class="metal-body" d="M56 46 C49 36 43 26 38 16 C35 11 30 15 34 21 L51 52 M64 46 C71 36 77 26 82 16 C85 11 90 15 86 21 L69 52"/><path class="metal-relief" d="M38 16 C31 10 26 16 32 22 C27 27 34 32 39 26 C45 32 50 25 44 21 C49 15 43 10 38 16 Z M82 16 C75 10 70 16 76 22 C71 27 78 32 83 26 C89 32 94 25 88 21 C93 15 87 10 82 16 Z M43 49 C36 43 29 44 26 52 C35 53 40 58 46 64 M77 49 C84 43 91 44 94 52 C85 53 80 58 74 64"/><path class="metal-detail" d="M60 45 V91 M53 60 C58 65 63 65 68 60 M49 77 H71 M45 94 H75 M55 31 C59 35 62 35 66 31"/><path class="metal-highlight" d="M60 30 C63 36 62 42 59 48 M36 17 C42 28 48 39 53 49 M84 17 C78 28 72 39 67 49"/></g>',
  goblet:'<g class="metal-sculpture"><path class="metal-body" d="M34 23 H86 L83 39 C81 52 73 61 64 65 H56 C47 61 39 52 37 39 Z"/><path class="metal-body" d="M38 25 C29 19 23 18 17 20 C22 28 29 31 38 32 M82 25 C91 19 97 18 103 20 C98 28 91 31 82 32"/><path class="metal-body" d="M56 64 H64 L67 86 H53 Z"/><path class="metal-relief" d="M39 29 C48 35 54 33 60 27 C66 33 72 35 81 29 M42 42 C49 48 55 46 60 41 C65 46 71 48 78 42 M47 54 C52 58 56 57 60 53 C64 57 68 58 73 54"/><path class="metal-detail" d="M34 23 H86 M38 29 L43 50 M82 29 L77 50 M53 86 L43 104 H77 L67 86 M56 70 H64"/><path class="metal-highlight" d="M36 24 H49 M39 31 C43 45 49 55 57 61 M63 66 V84"/></g>',
  tiantan:'<g class="metal-sculpture"><path class="metal-body" d="M56 54 C55 47 57 42 60 39 C64 42 65 47 64 54 L70 94 H50 Z"/><path class="metal-body" d="M57 45 C48 37 42 28 36 19 C33 15 29 19 33 24 L52 55 M63 45 C72 37 78 28 84 19 C87 15 91 19 87 24 L68 55"/><path class="metal-relief" d="M60 9 C54 16 48 18 41 17 C42 27 49 33 57 36 C48 36 39 39 34 47 C44 51 51 50 59 44 C56 55 57 63 60 70 C64 62 65 54 62 44 C70 50 78 51 88 47 C83 39 74 36 65 36 C73 33 80 27 81 17 C73 18 66 16 60 9 Z"/><path class="metal-detail" d="M60 14 C56 22 53 27 60 37 C67 27 64 22 60 14 M36 47 C44 46 51 45 58 40 M84 47 C76 46 69 45 62 40 M53 93 H67"/><path class="metal-highlight" d="M60 11 C54 18 49 20 43 19 C46 27 51 32 59 36 M60 11 C66 18 71 20 77 19 C74 27 69 32 61 36 M58 44 C60 53 60 61 60 68"/></g>',
  deer:'<g class="metal-sculpture"><path class="metal-body" d="M52 108 C54 89 56 71 58 55 C59 43 63 33 72 26 C80 20 91 17 102 15 C106 14 108 18 104 21 C93 25 84 29 78 36 C72 43 70 53 69 65 C67 81 67 96 71 108 Z"/><path class="metal-body" d="M59 52 C49 43 38 35 25 29 C20 27 17 31 22 34 C34 41 44 50 52 62"/><path class="metal-relief" d="M72 29 C68 19 70 12 77 7 C78 16 82 20 88 21 C86 28 80 32 72 34 Z"/><path class="metal-detail" d="M57 72 C61 68 65 67 69 67 M54 93 L50 108 M68 93 L72 108 M26 30 C35 35 43 41 49 48 M78 34 C86 27 94 23 103 20"/><path class="metal-highlight" d="M73 28 C82 22 92 19 102 17 M60 54 C56 45 45 37 31 31 M59 61 C60 78 59 91 57 103"/></g>',
  horse:'<g class="metal-sculpture"><path class="metal-body" d="M47 83 C40 74 41 63 49 56 C55 50 64 47 70 42 L75 27 L86 30 L82 44 C91 51 95 61 91 71 L82 77 L72 69 L62 78 L58 96 L48 96 L52 78 Z"/><path class="metal-body" d="M68 48 C62 40 57 31 60 23 C67 28 72 32 75 39 L82 42 C78 48 74 51 68 48 Z M52 59 C43 55 37 47 37 38 C46 43 52 49 57 56"/><path class="metal-relief" d="M73 31 C68 37 67 43 69 49 C75 45 79 40 82 34 M50 61 C58 57 65 57 72 61 M80 52 C85 57 88 62 87 68"/><path class="metal-detail" d="M60 27 L56 18 L63 23 M81 31 L90 25 M74 44 L83 46 M50 82 L43 103 M58 91 L57 105 M82 75 L90 97 M89 72 L99 89 M40 55 C34 50 31 44 32 37"/><path class="metal-highlight" d="M76 30 L83 33 M52 58 C58 53 64 52 70 54 M44 69 C46 76 50 80 56 82 M83 78 L90 94"/></g>',
  panda:'<g class="metal-sculpture"><path class="metal-body" d="M42 13 C35 17 34 28 39 37 C44 45 53 48 60 48 C67 48 76 45 81 37 C86 28 85 17 78 13 C71 10 66 16 63 21 C61 19 59 19 57 21 C54 16 49 10 42 13 Z"/><path class="metal-relief" d="M43 23 C46 17 53 19 54 26 C55 33 49 36 45 31 Z M77 23 C74 17 67 19 66 26 C65 33 71 36 75 31 Z M56 35 Q60 40 64 35"/><path class="metal-body" d="M49 48 H71 L78 116 H42 Z"/><path class="metal-detail" d="M60 53 V109 M50 64 C55 60 58 57 60 53 M60 78 C66 73 70 68 73 62 M47 91 C53 87 57 82 60 77 M60 101 C65 97 69 92 73 86 M49 71 L43 65 M71 78 L79 71 M49 96 L42 91 M70 102 L78 96"/><path class="metal-highlight" d="M45 20 C50 16 54 22 55 27 M75 20 C70 16 66 22 65 27 M52 51 L57 109 M64 51 L73 109"/></g>'
 };
 var pedestals={
  rooster:'<path class="metal-plinth" d="M56 109 H68 L76 126 H48 Z"/><path class="metal-plinth-dark" d="M33 128 C33 124 44 122 60 122 C76 122 87 124 87 128 V132 C87 135 76 136 60 136 C44 136 33 135 33 132 Z"/>',
  huabiao:'<path class="metal-plinth" d="M42 94 H78 V102 H42 Z M34 104 H86 V113 H34 Z"/><path class="metal-plinth-dark" d="M29 115 H91 V128 H29 Z"/>',
  flower:'<path class="metal-plinth" d="M42 94 H78 V103 H42 Z M34 105 H86 V114 H34 Z"/><path class="metal-plinth-dark" d="M29 116 H91 V129 H29 Z"/>',
  first:'<path class="metal-plinth-dark" d="M35 108 H85 V122 H35 Z"/>',
  pingtan:'<path class="metal-plinth-dark" d="M34 108 H86 V128 H34 Z"/>',
  phoenix:'<path class="metal-plinth-dark" d="M34 108 H86 V128 H34 Z"/>',
  crane:'<path class="metal-plinth-dark" d="M34 112 H86 V130 H34 Z"/>',
  jiangsu:'<path class="metal-plinth-dark" d="M34 108 H86 V128 H34 Z"/>',
  goblet:'<path class="metal-plinth" d="M45 92 H75 V100 H45 Z M35 102 H85 V113 H35 Z M29 115 H91 V126 H29 Z"/>',
  tiantan:'<path class="metal-plinth" d="M43 91 H77 V100 H43 Z"/><path class="metal-plinth-dark" d="M34 102 H86 V128 H34 Z"/>',
  deer:'<path class="metal-plinth" d="M45 108 H75 V115 H45 Z M34 117 H86 V126 H34 Z"/>',
  horse:'<path class="metal-plinth-dark" d="M34 112 H86 V130 H34 Z"/>',
  panda:'<path class="metal-plinth-dark" d="M34 120 H86 V132 H34 Z"/>'
 };
 var legacy={
  cannes:'<path class="metal-body" d="M60 91 C47 79 42 64 46 49 C50 58 55 62 60 64 C66 51 74 36 85 24 C83 49 94 65 82 82 C76 90 68 94 60 91 Z M54 63 C41 50 29 43 17 41 C27 58 39 72 53 80 M67 60 C80 48 95 44 107 47 C96 65 82 77 68 82 M60 30 L55 13 L64 22 L72 9 L68 36"/>',
  venice:'<path class="metal-body" d="M36 43 L23 24 L43 33 L52 19 L60 32 L70 19 L79 33 L98 24 L85 44 L82 68 C76 84 44 84 38 68 Z M36 48 L13 40 L28 62 L43 65 M84 48 L107 40 L92 62 L77 65 M51 52 L60 59 L69 52 M55 82 V101 H65 V82"/>',
  berlin:'<path class="metal-body" d="M44 39 L36 23 L51 30 Q60 25 69 30 L84 23 L76 40 Q87 52 78 70 Q72 84 60 84 Q48 84 42 70 Q33 52 44 39 Z M50 53 H54 M66 53 H70 M55 65 Q60 70 65 65 M50 81 L45 102 H75 L70 81"/>',
  oscar:'<path class="metal-body" d="M60 18 C49 18 45 32 52 41 L48 56 L54 63 L49 92 H71 L66 63 L72 56 L68 41 C75 32 71 18 60 18 Z M54 50 L42 58 L52 67 M66 50 L78 58 L68 67 M48 96 H72 V104 H48 Z"/>',
  pingyao:'<path class="metal-body" d="M60 18 C72 18 82 28 82 40 C82 52 72 62 60 62 C48 62 38 52 38 40 C38 28 48 18 60 18 Z M46 65 L74 65 L88 92 L72 105 H48 L32 92 Z"/>',
  first:'<path class="metal-body" d="M27 42 L35 29 L87 20 L96 29 L89 87 L37 98 Z"/><path class="metal-relief" d="M35 29 L89 20 L96 29 L42 39 Z M42 39 L89 31 L83 81 L37 91 Z"/><path class="metal-detail" d="M42 39 L48 88 M50 37 L56 86 M58 35 L64 84 M66 33 L72 82 M74 31 L80 80"/><path class="metal-highlight" d="M35 29 L87 20 M29 43 L36 34 M42 39 L89 31"/>',
  pingtan:'<path class="metal-body" d="M32 78 C37 66 45 59 57 57 L70 44 L83 47 L79 58 C90 58 98 66 96 76 L87 82 L81 74 L70 82 L62 96 L49 96 L51 83 L39 91 Z"/><path class="metal-body" d="M68 48 C66 38 69 30 78 25 L89 29 L83 39 L79 49 M52 61 C45 53 39 45 42 37 C50 41 56 48 60 57"/><path class="metal-relief" d="M77 28 L83 17 L88 28 M56 67 C64 63 72 63 81 67 M44 79 C48 84 54 85 60 82"/><path class="metal-detail" d="M57 78 L53 105 M68 80 L73 105 M82 72 L91 91 M88 62 L99 57 M79 49 L88 45 M47 69 C39 65 34 59 34 52"/><path class="metal-highlight" d="M77 29 L83 19 M70 48 C76 42 82 38 87 35 M48 64 C55 61 62 61 69 63"/>',
  phoenix:'<path class="metal-body" d="M60 92 C45 82 37 66 41 48 C49 57 55 61 61 65 C68 49 81 33 94 23 C91 48 101 65 87 82 C79 91 69 96 60 92 Z M52 65 C39 52 25 47 12 51 C27 66 39 80 55 96 M68 63 C82 50 97 47 108 51 C94 67 82 81 65 96"/><path class="metal-relief" d="M43 49 C52 56 57 61 61 68 C70 51 81 39 91 30 M16 53 C29 55 40 62 51 73 M104 53 C92 56 81 63 70 74"/><path class="metal-detail" d="M58 92 L51 108 M66 92 L73 108 M48 61 L38 55 M75 59 L85 48"/><path class="metal-highlight" d="M62 68 C72 49 82 36 92 28 M18 54 C30 57 40 65 50 76 M102 54 C90 57 80 65 70 76"/>',
  crane:'<path class="metal-body" d="M55 98 C46 87 45 73 55 64 C65 55 77 62 75 75 C73 86 64 94 55 91 M58 65 C58 46 69 29 87 25 L103 31 L87 39 L75 34 M53 67 L39 45 L45 69 M52 92 L45 111 M65 91 L72 111"/><path class="metal-relief" d="M57 68 C64 75 69 83 66 91 M61 55 C67 46 75 39 86 34"/><path class="metal-detail" d="M87 25 L94 15 L102 20 M87 39 L102 36 M45 111 H51 M70 111 H76"/><path class="metal-highlight" d="M59 67 C61 51 71 36 87 28 M41 47 L53 66 M57 96 L49 109"/>',
  jiangsu:'<path class="metal-body" d="M60 16 L84 34 L77 42 H43 L36 34 Z M43 45 H77 V83 H43 Z M51 53 H69 V76 H51 Z M33 89 H87 V101 H33 Z"/><path class="metal-relief" d="M39 34 C47 29 53 25 60 20 C67 25 73 29 81 34 M47 48 H73 V80 H47 Z"/><path class="metal-detail" d="M60 23 V42 M47 51 V78 M73 51 V78 M39 88 H81 M35 94 H85"/><path class="metal-highlight" d="M60 19 L79 34 M45 47 H75 M46 52 V77"/>',
  magnolia:'<path class="metal-body" d="M60 25 C45 13 35 28 49 45 C29 39 25 58 47 64 C34 81 49 92 60 73 C71 92 86 81 73 64 C95 58 91 39 71 45 C85 28 75 13 60 25 Z M44 99 H76 V107 H44 Z"/>',
  eagle:'<path class="metal-body" d="M60 39 C43 21 26 25 12 44 C31 41 42 54 60 73 C78 54 89 41 108 44 C94 25 77 21 60 39 Z M60 73 L48 96 L60 89 L72 96 Z M43 101 H77 V108 H43 Z"/>',
  feitian:'<path class="metal-body" d="M28 76 C48 70 40 49 59 39 C77 29 87 45 70 56 C54 67 59 82 91 71 C78 92 56 95 42 84 C36 80 31 78 28 76 Z M42 39 C32 27 37 17 49 14 C46 26 52 31 59 34"/>',
  'lu-xun':'<path class="metal-body" d="M60 18 L60 91 M49 40 L60 28 L71 40 M48 57 L60 44 L72 57 M43 98 H77 V107 H43 Z"/>',
  'mao-dun':'<path class="metal-body" d="M27 29 Q43 20 60 34 Q77 20 93 29 V84 Q76 78 60 92 Q44 78 27 84 Z M60 34 V92 M42 47 H53 M67 47 H78 M42 61 H53 M67 61 H78 M42 98 H78 V107 H42 Z"/>',
  star:'<path class="metal-body" d="M60 14 L72 43 L104 45 L79 65 L88 98 L60 79 L32 98 L41 65 L16 45 L48 43 Z M51 83 V104 H69 V83 Z"/>'
 };
 var chosen=forms[kind],base=pedestals[kind]||'<path class="metal-plinth" d="M42 105 H78 V114 H42 Z M33 116 H87 V126 H33 Z"/>';
 if(!chosen)chosen='<g class="metal-sculpture">'+(legacy[kind]||'<path class="metal-body" d="M40 32 H80 V68 C80 84 70 94 60 94 C50 94 40 84 40 68 Z"/>')+'</g>';
 return '<svg class="achievement-trophy-svg" data-state="'+state+'" viewBox="0 0 120 136" role="img" aria-label="'+String(symbol||"奖杯").replace(/&/g,"&amp;").replace(/"/g,"&quot;")+'"><defs><linearGradient id="'+uid+'-gold" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#68400f"/><stop offset=".07" stop-color="#b77b25"/><stop offset=".145" stop-color="#f7dda0"/><stop offset=".19" stop-color="#fff7d9"/><stop offset=".235" stop-color="#986019"/><stop offset=".34" stop-color="#d9a94e"/><stop offset=".425" stop-color="#fff0b7"/><stop offset=".47" stop-color="#a66a1b"/><stop offset=".61" stop-color="#e7c16f"/><stop offset=".72" stop-color="#80500f"/><stop offset=".84" stop-color="#f4d68d"/><stop offset=".93" stop-color="#a36a1b"/><stop offset="1" stop-color="#68400f"/></linearGradient><linearGradient id="'+uid+'-edge" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#5c360d"/><stop offset=".12" stop-color="#e4b75e"/><stop offset=".24" stop-color="#fffbe6"/><stop offset=".42" stop-color="#986018"/><stop offset=".58" stop-color="#fff2c0"/><stop offset=".76" stop-color="#b16d16"/><stop offset=".9" stop-color="#fff8d5"/><stop offset="1" stop-color="#5c350b"/></linearGradient><radialGradient id="'+uid+'-shine" cx=".32" cy=".18" r=".82"><stop offset="0" stop-color="#fffbe7" stop-opacity=".9"/><stop offset=".32" stop-color="#fff0b6" stop-opacity=".22"/><stop offset="1" stop-color="#6d410d" stop-opacity=".42"/></radialGradient><filter id="'+uid+'-texture" x="-38%" y="-28%" width="176%" height="176%" color-interpolation-filters="sRGB"><feTurbulence type="fractalNoise" baseFrequency=".82" numOctaves="2" seed="23" result="micrograin"/><feColorMatrix in="micrograin" type="saturate" values="0" result="grainmono"/><feComponentTransfer in="grainmono" result="grainalpha"><feFuncA type="table" tableValues="0 .022"/></feComponentTransfer><feComposite in="grainalpha" in2="SourceAlpha" operator="in" result="grain"/><feBlend in="SourceGraphic" in2="grain" mode="soft-light" result="brushed"/><feSpecularLighting in="SourceAlpha" surfaceScale="3.5" specularConstant="1.32" specularExponent="30" lighting-color="#fff8e4" result="specular"><feDistantLight azimuth="224" elevation="58"/></feSpecularLighting><feSpecularLighting in="SourceAlpha" surfaceScale="2.5" specularConstant=".68" specularExponent="19" lighting-color="#ffe9ad" result="pointSpecular"><fePointLight x="-36" y="-58" z="115"/></feSpecularLighting><feComposite in="specular" in2="SourceAlpha" operator="in" result="surfaceSpecular"/><feComposite in="pointSpecular" in2="SourceAlpha" operator="in" result="pointReflection"/><feBlend in="surfaceSpecular" in2="pointReflection" mode="screen" result="dualSpecular"/><feBlend in="brushed" in2="dualSpecular" mode="screen" result="polished"/><feGaussianBlur in="SourceAlpha" stdDeviation="1.8" result="blur"/><feOffset in="blur" dx="1.4" dy="2.5" result="shadow"/><feComponentTransfer in="shadow" result="shadowAlpha"><feFuncA type="linear" slope=".44"/></feComponentTransfer><feMerge><feMergeNode in="shadowAlpha"/><feMergeNode in="polished"/></feMerge></filter></defs><ellipse cx="60" cy="128" rx="39" ry="4" fill="#000" opacity=".35"/><g id="'+uid+'-sculpture" filter="url(#'+uid+'-texture)" fill="url(#'+uid+'-gold)" stroke="url(#'+uid+'-edge)" stroke-width="1.05" stroke-linejoin="round" stroke-linecap="round">'+chosen+'</g><g filter="url(#'+uid+'-texture)" fill="url(#'+uid+'-gold)" stroke="url(#'+uid+'-edge)" stroke-width="1.05" stroke-linejoin="round" stroke-linecap="round">'+base+'</g><use href="#'+uid+'-sculpture" fill="url(#'+uid+'-shine)" stroke="none" opacity=".2" style="mix-blend-mode:screen"/><use href="#'+uid+'-sculpture" fill="none" stroke="#fff2c4" stroke-width=".42" opacity=".22"/><g class="metal-polish" fill="none" stroke="#fff8dc" stroke-linecap="round" stroke-linejoin="round" opacity=".76">'+(kind==="huabiao"?'<path d="M54 32 V87 M66 32 V87 M37 52 C42 55 45 53 49 49 M79 49 C83 47 86 50 85 54" stroke-width="1.1"/>':kind==="flower"?'<path d="M60 29 C61 38 58 44 56 49 M39 18 C44 28 49 39 54 47 M81 18 C76 28 71 39 66 47 M52 62 L49 85 M68 62 L71 85" stroke-width="1.1"/>':kind==="tiantan"?'<path d="M25 20 C39 12 48 12 60 12 C72 12 81 12 95 20 M30 27 C42 23 50 22 60 22 C70 22 78 23 90 27 M58 43 V82" stroke-width="1.15"/>':kind==="deer"?'<path d="M41 25 C47 38 52 50 56 59 M79 25 C73 38 68 50 64 59 M55 69 C60 73 65 73 69 69" stroke-width="1.1"/>':kind==="goblet"?'<path d="M46 25 H74 M48 41 C53 45 56 44 60 40 C64 44 67 45 72 41 M58 72 V89" stroke-width="1.1"/>':kind==="horse"?'<path d="M73 29 L80 22 M48 55 C47 66 50 76 57 83" stroke-width="1.2"/>':kind==="rooster"?'<path d="M62 32 C59 43 61 52 67 58 M47 73 C53 68 58 66 64 66 M73 65 C81 68 86 74 85 81" stroke-width="1.2"/>':'<path d="M46 35 L74 35 M48 52 L72 52" stroke-width="1.1"/>')+'</g></svg>';
}
function openAchievementEditor(award,records){
 var current=records[award.id],entries=Array.isArray(current)?current:(current?[current]:[]);
 modal('<form id="achievement-entry-form" class="achievement-entry-form"><div class="achievement-entry-kicker">PERSONAL AWARD RECORD</div><h3>'+esc(award.name)+'</h3><p class="mute">该奖项可累计记录多次获奖；每次保存都会新增一条记录。</p><label>届次 / 年份<input class="in" name="edition" required maxlength="60" placeholder="例如：第三十九届 / 2026年"></label><label>具体奖项<input class="in" name="category" required maxlength="100" placeholder="例如：最佳导演、最佳故事片"></label><label>获奖作品<input class="in" name="work" required maxlength="160" placeholder="例如：《作品名称》"></label><label>主创 / 作者<input class="in" name="creator" maxlength="120" placeholder="例如：导演—影片名 / 作者姓名"></label><p class="mute">已记录 '+entries.length+' 次获奖</p><div class="achievement-entry-actions"><button class="btn" type="button" data-ach-close>取消</button>'+(entries.length?'<button class="btn" type="button" data-ach-extinguish>清空该奖项记录</button>':"")+'<button class="btn pri" type="submit">新增获奖记录</button></div></form>');
 var form=$("achievement-entry-form");form.querySelector("[data-ach-close]").onclick=closeM;
 var extinguish=form.querySelector("[data-ach-extinguish]");if(extinguish)extinguish.onclick=function(){delete records[award.id];saveAchievementRecords(records).then(function(){toast("该奖项记录已清空")}).catch(function(){toast("本机已清空，云端同步失败，请重试")});closeM();renderAchievementCabinet()};
 form.onsubmit=function(e){e.preventDefault();var data=new FormData(form),entry={edition:String(data.get("edition")||"").trim(),category:String(data.get("category")||"").trim(),work:String(data.get("work")||"").trim(),creator:String(data.get("creator")||"").trim()};if(!entry.edition||!entry.category||!entry.work)return;var list=Array.isArray(records[award.id])?records[award.id]:(records[award.id]?[records[award.id]]:[]);list.push(entry);records[award.id]=list;var submit=form.querySelector('[type="submit"]');submit.disabled=true;saveAchievementRecords(records).then(function(){closeM();renderAchievementCabinet();toast("获奖记录已保存至云端")}).catch(function(error){closeM();renderAchievementCabinet();toast("已保存在本机，云端同步失败："+error.message)})};
}
function renderAchievementCabinet(){
 var root=$("achievement-content"),records=loadAchievementRecords();root.replaceChildren();
 var intro=document.createElement("div");intro.className="achievement-cabinet-intro";intro.innerHTML='<p>把每一次抵达，留在这里。</p><small>选择奖杯，录入对应届次、奖项与作品。已获得的奖项将持续点亮。</small>';root.appendChild(intro);
 var groups=[{title:"国际电影奖项",ids:["cannes","venice","berlin","oscars"]},{title:"华语电影节展与电影奖项",ids:["golden-rooster","huabiao","hundred-flowers","golden-horse","golden-goblet","tiantan","golden-deer","pingyao","first","pingtan","golden-panda"]},{title:"电视奖项",ids:["magnolia","golden-eagle","feitian"]},{title:"文学与综合文艺奖项",ids:["lu-xun","mao-dun","five-one"]},{title:"省级电影奖项",ids:["zhejiang-phoenix","hubei-golden-crane","jiangsu-arts-film"]}];
 groups.forEach(function(group){var section=document.createElement("section");section.className="achievement-group";var heading=document.createElement("header");heading.innerHTML='<h2>'+group.title+'</h2>';section.appendChild(heading);var grid=document.createElement("div");grid.className="achievement-trophy-grid";group.ids.forEach(function(id){var award=ACHIEVEMENT_AWARDS.find(function(x){return x.id===id}),raw=records[id],entries=Array.isArray(raw)?raw:(raw?[raw]:[]);function makeTrophy(entry,index){var button=document.createElement("button");button.type="button";button.className="achievement-trophy "+(entry?"is-lit":"is-unlit");button.dataset.award=id;if(entry)button.dataset.awardRecord=String(index);button.setAttribute("aria-label",award.name+(entry?"，已点亮，"+entry.edition+"，"+entry.category:"，未点亮，尚未录入获奖记录"));button.innerHTML='<span class="achievement-trophy-art">'+achievementTrophySvg(award.kind,award.symbol,!!entry)+'</span><b>'+award.name+'</b><span class="achievement-state">'+(entry?"已点亮":"未点亮")+'</span>'+(entry?'<span class="achievement-record">'+esc(entry.edition)+' · '+esc(entry.category)+'<br>'+esc(entry.work)+(entry.creator?'<br>'+esc(entry.creator):"")+'</span>':'<span class="achievement-unlit">点击录入获奖记录</span>');button.onclick=function(){openAchievementEditor(award,records)};grid.appendChild(button)}if(entries.length)entries.forEach(makeTrophy);else makeTrophy(null,0)});section.appendChild(grid);root.appendChild(section)});
 var lit=ACHIEVEMENT_AWARDS.reduce(function(total,award){var raw=records[award.id];return total+(Array.isArray(raw)?raw.length:(raw?1:0))},0);var foot=document.createElement("p");foot.className="achievement-cabinet-foot";foot.textContent="已记录 "+lit+" 项获奖成果";root.appendChild(foot);
}
function openAchievements(){
 var owner=achievementStorageOwner(),root=$("achievement-content");go("s-achievements");
 if(root)root.textContent="正在读取成就奖项目录…";
 loadAchievementAwards().then(function(){
  if(owner!==achievementStorageOwner())return;
  renderAchievementCabinet();
  return A().workbench.get("achievements").then(function(response){
   if(owner!==achievementStorageOwner())return;
   var remote=response&&response.payload&&response.payload.records;
   if(remote&&typeof remote==="object"&&!Array.isArray(remote)){ACHIEVEMENT_RECORDS_CACHE=remote;ACHIEVEMENT_RECORDS_CACHE_USER=owner;SW_STORAGE.setItem(achievementStorageKey(),JSON.stringify(remote));renderAchievementCabinet()}
  }).catch(function(error){if(owner!==achievementStorageOwner())return;console.warn("Achievement cloud sync unavailable",error);toast("奖项展柜暂时使用本机记录，云端读取失败")});
 }).catch(function(error){
  if(owner!==achievementStorageOwner()||!root)return;
  root.replaceChildren();var note=document.createElement("p");note.className="library-note";note.textContent=error.message+"，请检查网络后重试。";root.appendChild(note);
  var retry=document.createElement("button");retry.type="button";retry.className="btn";retry.textContent="重新加载奖项目录";retry.onclick=openAchievements;root.appendChild(retry);
 });
}
window.addEventListener("sw-session-invalid",function(){
 if(!ST.user)return;
 ST.user=null;ST.proj=null;ST.docs=[];ST.cur=null;ST.ps=[];
 updateAdminEntry();showAuthentication();
 toast("此账号已在其他设备或浏览器登录，当前设备已自动退出。");
});
function isDesktopAdminViewport(){
 return typeof window!=="undefined"&&(typeof window.matchMedia==="function"?window.matchMedia("(min-width:1001px)").matches:window.innerWidth>1000);
}
function updateAdminEntry(){
 var b=$("admin-nav");if(!b)return;
 var authorized=!!(ST.user&&ST.user.role==="admin"&&String(ST.user.email||"").toLowerCase()==="2301659986@qq.com");
 var visible=authorized&&isDesktopAdminViewport();
 b.hidden=!visible;
 b.dataset.authorized=authorized?"true":"false";
 b.dataset.desktop=visible?"true":"false";
 if(!visible){b.removeAttribute("title");return}
 b.innerHTML='<svg class="nav-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3 20 6v5c0 5-3.5 8-8 10-4.5-2-8-5-8-10V6zM9 12l2 2 4-4"/></svg><span>管理者控制台</span>';
 b.title="进入平台管理者控制台";
}
window.addEventListener("resize",updateAdminEntry,{passive:true});
function openAdminAccessHelp(){
 var email=ST.user&&ST.user.email?ST.user.email:"当前登录账号";
 modal('<h3>管理者权限尚未开通</h3><p class="mute">平台仅有一个固定管理者账号。当前登录账号 <b>'+esc(email)+'</b> 尚未获得管理权限。</p><p class="library-note">管理员身份由服务端固定身份与数据库迁移共同控制，不需要配置仓库 Secret，也不能通过前端修改角色。</p>');
}
function formatBytes(value){
 var n=Number(value||0);if(!Number.isFinite(n)||n<0)return"—";
 var units=["B","KB","MB","GB","TB"],i=0;while(n>=1024&&i<units.length-1){n/=1024;i++}
 return(n>=100?Math.round(n):n>=10?n.toFixed(1):n.toFixed(2))+" "+units[i];
}
function adminDetailValue(value,key){
 if(value===null||value===undefined||value==="")return"—";
 if(key==="role")return value==="admin"?"平台管理员":"普通账户";
 if(key==="status")return value==="active"?"正常":"已停用";
 if(key==="tool_key")return value==="production"?"制片工作区":value==="pitch"?"创投工作区":"成就专区";
 if(["last_seen_at","created_at","updated_at","expires_at"].includes(key))return new Date(value).toLocaleString("zh-CN");
 if(key.endsWith("_bytes"))return formatBytes(value);
 return String(value);
}
function openAdminMetricDetail(section){
 if(!ST.user||ST.user.role!=="admin"||String(ST.user.email||"").toLowerCase()!=="2301659986@qq.com")return;
 var definitions={
  online:{title:"近10分钟登录账户",unit:"人",fields:[["登录邮箱","email"],["专业身份","professional_identity"],["账户类型","role"],["最近登录","last_login_at"]]},
  users:{title:"注册账户明细",unit:"人",fields:[["登录邮箱","email"],["专业身份","professional_identity"],["账户类型","role"],["账户状态","status"],["注册时间","created_at"]]},
  projects:{title:"项目明细",unit:"个",fields:[["项目名称","title"],["项目类型","project_type"],["项目状态","status"],["所属账户","owner_email"],["最近更新","updated_at"]]},
  materials:{title:"创作材料明细",unit:"份",fields:[["材料名称","title"],["材料类型","material_type"],["所属项目","project_title"],["所属账户","owner_email"],["最近更新","updated_at"]]},
  revisions:{title:"历史版本明细",unit:"份",fields:[["版本名称","version_label"],["版本序号","revision_number"],["材料名称","material_title"],["所属项目","project_title"],["账户邮箱","owner_email"],["保存时间","created_at"]]},
  workbench:{title:"工作区数据明细",unit:"份",fields:[["工作区","tool_key"],["账户邮箱","owner_email"],["数据大小","payload_bytes"],["最近更新","updated_at"]]},
  snapshots:{title:"工作区历史快照明细",unit:"份",fields:[["工作区","tool_key"],["账户邮箱","owner_email"],["版本序号","revision_number"],["数据大小","payload_bytes"],["保存时间","created_at"],["到期时间","expires_at"]]},
  database:{title:"数据库占用明细",unit:"张表",fields:[["数据表","table_name"],["估算行数","estimated_rows"],["数据表大小","table_bytes"],["索引大小","index_bytes"],["合计占用","total_bytes"]]}
 };
 var definition=definitions[section];if(!definition)return;
 modal('<h3>'+definition.title+'</h3><p class="library-note">只读数据明细。为控制查询与页面负担，最多展示最近100条记录；此处不提供编辑、删除或账户操作。</p><div id="admin-detail-content" class="admin-detail-content">正在读取数据…</div>');
 A().admin.details(section).then(function(data){
  var root=$("admin-detail-content");if(!root)return;
  var items=Array.isArray(data.items)?data.items:[];
  if(!items.length){root.innerHTML='<p class="library-note">当前没有可展示的记录。</p>';return}
  root.innerHTML='<p class="admin-detail-total">共 '+Number(data.total||items.length).toLocaleString("zh-CN")+' '+definition.unit+(data.hasMore?'，以下为最近100条':'')+'</p>'+
   items.map(function(item){return'<article class="admin-detail-row">'+definition.fields.map(function(field){return'<div><span>'+field[0]+'</span><b>'+esc(adminDetailValue(item[field[1]],field[1]))+'</b></div>'}).join("")+'</article>'}).join("");
 }).catch(function(error){var root=$("admin-detail-content");if(root)root.textContent="读取失败："+error.message+"。请关闭后重试。"});
}
var ADMIN_DASHBOARD_SEQUENCE=0;
function renderAdminDashboardError(root,error,sequence){
 if(sequence!==ADMIN_DASHBOARD_SEQUENCE)return;
 root.innerHTML='<section class="admin-load-error"><h3>平台统计暂时无法读取</h3><p>'+esc(error&&error.message||"服务暂时不可用")+'</p><p>控制台没有退出登录；可以重新请求统计数据。若持续失败，请检查 Worker API 与数据库连接。</p><button class="btn pri" id="admin-retry">重新加载统计</button></section>';
 var retry=$("admin-retry");if(retry)retry.onclick=openAdminDashboard;
}
function openAdminDashboard(){
 if(!ST.user||ST.user.role!=="admin"||String(ST.user.email||"").toLowerCase()!=="2301659986@qq.com"){toast("需要唯一平台管理员权限");return}
 if(!isDesktopAdminViewport()){toast("管理者控制台仅支持桌面端");toHome();return}
 var sequence=++ADMIN_DASHBOARD_SEQUENCE;
 go("s-admin",function(){
  if(sequence!==ADMIN_DASHBOARD_SEQUENCE)return;
  var root=$("admin-dashboard");
  if(!root){toast("管理员控制台容器未加载，请刷新页面后重试。");return}
  root.innerHTML='<div class="admin-load-error"><b>正在读取平台数据…</b><p>正在统计账户、项目配额、创作内容与数据库占用。</p></div>';
  var timeoutId;
  var timeout=new Promise(function(_,reject){timeoutId=setTimeout(function(){reject(new Error("统计请求超过15秒，已停止等待。请检查 Worker 与数据库连接后重试。"))},15000)});
  Promise.race([Promise.resolve().then(function(){return A().admin.metrics()}),timeout]).then(function(m){
   if(sequence!==ADMIN_DASHBOARD_SEQUENCE||!root.isConnected)return;
   var projects=Number(m.totalProjects||0);
   var registrationLimit=m.estimatedMaxUsers===null?null:Number(m.estimatedMaxUsers||0),registrationUsed=Number(m.totalUsers||0),registrationRemaining=m.estimatedRemainingUsers===null?null:Number(m.estimatedRemainingUsers||0),registrationUse=m.registrationUsePercent===null?0:Number(m.registrationUsePercent||0);
   var storage=m.storageBreakdown||{},typeRows=Object.entries(m.projectTypeBreakdown||{}).sort(function(a,b){return b[1]-a[1]});
   var storageLimitMode=m.storageLimitMode||(m.storageLimitBytes>0?'fixed':'unconfigured');
   var storageUse=(storageLimitMode==='fixed'||storageLimitMode==='provider_default')&&Number(m.storageLimitBytes)>0?Math.min(100,Math.round(Number(m.databaseUsedBytes||0)/Number(m.storageLimitBytes)*100)):null;
   var capacity=storageLimitMode==='unlimited'
    ?'<div class="admin-capacity"><div><span>数据库实际占用</span><b>'+formatBytes(m.databaseUsedBytes)+'</b></div><div><span>套餐存储策略</span><b>无固定容量上限</b><small>按实际使用量计费，并非无限免费</small></div><div><span>剩余容量</span><b>不设固定上限</b><small>请持续关注存储用量与账单</small></div></div>'
    :(storageLimitMode==='fixed'||storageLimitMode==='provider_default')
     ?'<div class="admin-capacity"><div><span>数据库已用</span><b>'+formatBytes(m.databaseUsedBytes)+'</b></div><div><span>'+(storageLimitMode==='provider_default'?'Neon Free 套餐上限':'套餐容量上限')+'</span><b>'+formatBytes(m.storageLimitBytes)+'</b></div><div><span>剩余数据库容量</span><b>'+formatBytes(m.remainingBytes)+'</b></div><div><span>保守字数估算</span><b>'+Number(m.estimatedRemainingChars||0).toLocaleString("zh-CN")+' 字</b><small>约 '+Number(m.estimatedRemainingScripts||0).toLocaleString("zh-CN")+' 本三万字剧本</small></div></div>'
     :'<div class="admin-capacity-note">数据库实际占用已正常读取，但套餐容量策略尚未配置。请根据 Neon 套餐，将 Worker 变量 ADMIN_STORAGE_LIMIT_BYTES 设置为固定容量字节数，或设置为 unlimited（适用于无固定存储上限的付费套餐）。系统不会自行猜测套餐额度。</div>';
   var storageRows=[
    ["项目表（含索引）",storage.projectsTableBytes],["创作材料表（含索引）",storage.materialsTableBytes],["场次表（含索引）",storage.scenesTableBytes],
    ["制片 / 创投工作区表",storage.workbenchTableBytes],["工作区历史快照表",storage.workbenchRevisionsTableBytes],
    ["材料正文净估算",storage.materialContentBytes],["场次正文净估算",storage.sceneContentBytes],["制片 / 创投 JSON 内容",storage.workbenchPayloadBytes]
   ];
   root.innerHTML='<header class="admin-dashboard-heading"><div><span>PLATFORM CONTROL / LIVE METRICS</span><h2>平台运行总览</h2><p>统计时间：'+new Date().toLocaleString("zh-CN")+'</p></div><span class="admin-status-live">服务端实时统计</span></header>'+
   '<div class="admin-metric-grid">'+[
    {key:"online",label:"近10分钟登录用户",value:Number(m.recentLoginUsers||0)+" 人",desc:"最近10分钟内成功登录的账户，不代表实时在线"},
    {key:"users",label:"注册账户",value:Number(m.totalUsers||0)+" 人",desc:"正常账户 "+Number(m.activeUsers||0)+" 人"},
    {key:"projects",label:"项目总量",value:projects+" 个",desc:"当前未删除项目"},
    {key:"materials",label:"创作材料",value:Number(m.totalMaterials||0)+" 份",desc:"当前未删除材料"},
    {key:"revisions",label:"历史版本",value:Number(m.totalRevisions||0)+" 份",desc:"项目历史版本记录"},
    {key:"workbench",label:"工作区数据",value:Number(m.workbenchCount||0)+" 份",desc:"制片、创投与成就专区的云端记录"},
    {key:"snapshots",label:"工作区历史快照",value:Number(m.workbenchHistoryCount||0)+" 份",desc:"最多一份 / 工作区，保留30天"},
    {key:"database",label:"数据库实际占用",value:formatBytes(m.databaseUsedBytes),desc:"PostgreSQL 当前数据库真实占用"}
   ].map(function(x){return'<button class="admin-metric" type="button" data-admin-detail="'+x.key+'"><span>'+x.label+'</span><b>'+x.value+'</b><small>'+x.desc+'</small><small class="admin-metric-hint">查看详情 →</small></button>'}).join("")+'</div>'+
   '<section class="admin-storage-panel"><header><div><span>REGISTRATION CAPACITY</span><h2>注册人数余量（存储估算）</h2></div><small>'+registrationUsed+' / '+(registrationLimit!==null?registrationLimit.toLocaleString("zh-CN")+' 人':'暂不可估算')+'</small></header>'+(registrationRemaining!==null?'<div class="admin-quota-track"><i style="width:'+registrationUse+'%"></i></div><div class="admin-quota-foot"><b>预计还可注册约 '+registrationRemaining.toLocaleString("zh-CN")+' 人</b><span>按当前账户数据增长情况保守推算</span></div><p class="library-note">'+esc(m.registrationCapacityBasis||"容量为存储估算，不是固定人数承诺。")+'</p>':'<p class="library-note">当前套餐未提供可计算的固定存储上限，暂不能估算注册人数。</p>')+'</section>'+
   '<section class="admin-storage-panel"><header><div><span>DATABASE CAPACITY</span><h2>云端存储余量</h2></div><small>统计时间：'+new Date().toLocaleString("zh-CN")+'</small></header><div class="admin-capacity-current"><div><span>数据库实际占用</span><b>'+formatBytes(m.databaseUsedBytes)+'</b></div></div>'+(storageUse===null?'<p class="library-note">套餐容量未配置，暂不能计算余量。</p>':'<div class="admin-quota-track"><i style="width:'+storageUse+'%"></i></div><div class="admin-quota-foot"><b>剩余 '+formatBytes(m.remainingBytes)+'</b><span>已使用 '+storageUse+'%</span></div>')+capacity+'<p class="library-note">'+esc(m.storageEstimateBasis||"数据库字数估算仅作容量参考，不代表可写入字数承诺。")+'</p></section>'+
   '<section class="admin-storage-panel"><header><div><span>STORAGE BREAKDOWN</span><h2>数据分项占用</h2></div><small>表占用含索引；正文净估算为字段内容体积，不应与表占用重复相加</small></header><div class="admin-breakdown-grid">'+storageRows.map(function(x){return'<div><span>'+x[0]+'</span><b>'+formatBytes(x[1])+'</b></div>'}).join("")+'</div></section>'+
   '<section class="admin-storage-panel"><header><div><span>PROJECT TYPES</span><h2>项目类型分布</h2></div></header><div class="admin-type-breakdown">'+(typeRows.length?typeRows.map(function(x){return'<div><span>'+esc(x[0])+'</span><b>'+Number(x[1]).toLocaleString("zh-CN")+' 个</b></div>'}).join(""):'<p class="library-note">尚无项目数据。</p>')+'</div></section>'+
   '<div class="admin-dashboard-actions"><button class="btn pri" id="admin-manage-users">账户与配额管理</button><button class="btn" id="admin-refresh">刷新统计</button></div>'+
   '<p class="library-note">近期登录人数按最近10分钟内成功登录的账户统计，不代表实时在线。平台不再持续发送在线心跳；注册人数余量按当前账户数据占用和1GB数据库容量口径估算，仅作保守参考，并非注册硬性限制。Cloudflare Workers 的请求额度另行受每日调用量影响。表占用含索引，正文净估算与表占用有包含关系，不可直接求和。</p>';
   root.querySelectorAll("[data-admin-detail]").forEach(function(button){button.addEventListener("click",function(){openAdminMetricDetail(button.dataset.adminDetail)})});
   $("admin-manage-users").onclick=openAdmin;$("admin-refresh").onclick=openAdminDashboard;
  }).catch(function(error){renderAdminDashboardError(root,error,sequence)}).finally(function(){clearTimeout(timeoutId)});
 })
}
function openAdmin(){
 if(!ST.user||ST.user.role!=="admin"||String(ST.user.email||"").toLowerCase()!=="2301659986@qq.com"||!isDesktopAdminViewport()){toast("账户管理仅对唯一管理员桌面端开放");return}
 modal('<h3>账户与配额管理</h3><p class="mute">按邮箱、账户状态或项目配额检索账户；可调整配额、停用账户或撤销登录会话。</p><label class="admin-user-search">检索账户<input class="in" id="admin-user-search" type="search" placeholder="输入邮箱、状态或项目数量"></label><div id="admin-users" class="admin-users">正在读取账户与配额…</div>');
 A().admin.users().then(function(users){
  var root=$("admin-users");if(!root)return;
  root.innerHTML=users.map(function(u){
   var used=Number(u.project_count||0),limit=Number(u.project_limit||0),remaining=Number(u.remaining_project_slots||Math.max(0,limit-used));
   var createdAt=u.created_at?new Date(u.created_at).toLocaleString("zh-CN"):"时间未知",updatedAt=u.updated_at?new Date(u.updated_at).toLocaleString("zh-CN"):"暂无更新记录";
   return'<article class="admin-user" data-user="'+esc(u.id)+'"><header><b>'+esc(u.email)+'</b><span class="admin-account-identity">'+esc(u.professional_identity||"历史账户 / 未填写身份")+'</span><span class="admin-account-status '+(u.status==="active"?"active":"disabled")+'">'+(u.status==="active"?"正常":"已停用")+'</span></header><small class="admin-account-meta">账户类型：'+(u.role==="admin"?"平台管理员":"普通账户")+' · 注册：'+esc(createdAt)+' · 最近更新：'+esc(updatedAt)+'</small><div class="admin-user-usage"><span>项目配额 <b>'+used+' / '+limit+'</b></span><span>剩余项目名额 <b>'+remaining+'</b></span><span>材料正文 <b>'+formatBytes(u.material_content_bytes)+'</b></span><span>制片 / 创投数据 <b>'+formatBytes(u.workbench_bytes)+'</b></span></div><small class="admin-account-meta">邀请奖励：+'+Number(u.referral_reward_count||0)+' · 管理员调整：+'+Number(u.admin_bonus||0)+'</small>'+(u.role==="admin"?'<p class="admin-account-meta">管理员固定额度：6个项目</p>':'<label>调整项目上限（普通账户 3–10；已获得的邀请额度不可扣减）<input class="in" data-limit type="number" min="'+Math.max(3,3+Number(u.referral_reward_count||0))+'" max="10" value="'+limit+'"></label>')+'<label>调整身份<select class="in" data-identity><option value="">选择身份</option><option value="在职编剧" '+(u.professional_identity==="在职编剧"?"selected":"")+' >在职编剧</option><option value="老师" '+(u.professional_identity==="老师"?"selected":"")+' >老师</option><option value="学生" '+(u.professional_identity==="学生"?"selected":"")+' >学生</option></select></label><div class="admin-actions"><button class="btn" data-act="limit">保存配额</button><button class="btn" data-act="identity">保存身份</button><button class="btn" data-act="kick">踢出登录</button><button class="btn" data-act="status">'+(u.status==="active"?"停用账户":"恢复账户")+'</button></div></article>'
  }).join("")||'<p class="mute">暂无账户。</p>';
  var searchInput=$("admin-user-search");if(searchInput)searchInput.oninput=function(){var q=this.value.trim().toLowerCase();root.querySelectorAll(".admin-user").forEach(function(card){card.hidden=!!q&&!card.textContent.toLowerCase().includes(q)})};
  root.onclick=function(e){var b=e.target.closest("[data-act]");if(!b)return;var row=b.closest(".admin-user"),u=users.find(function(x){return x.id===row.dataset.user}),body={};
   if(b.dataset.act==="limit")body.projectLimit=Number(row.querySelector("[data-limit]").value);
   if(b.dataset.act==="identity"){body.professionalIdentity=row.querySelector("[data-identity]").value;if(!body.professionalIdentity){toast("请选择要保存的身份");return}}
   if(b.dataset.act==="kick")body.revokeSessions=true;
   if(b.dataset.act==="status")body.status=u.status==="active"?"disabled":"active";
   b.disabled=true;A().admin.update(u.id,body).then(function(){toast("账户设置已更新");openAdmin()}).catch(function(x){toast("操作失败："+x.message);b.disabled=false})
  }
 }).catch(function(e){var root=$("admin-users");if(root)root.innerHTML='<div class="admin-load-error">账户列表读取失败：'+esc(e.message)+'<button class="btn" id="admin-users-retry">重试</button></div>';var retry=$("admin-users-retry");if(retry)retry.onclick=openAdmin})
}
/* ---------- 项目 ---------- */
function openAccount(){
 go("s-account");
 var root=$("account-content"),user=ST.user||{};
 if(!root)return;
 root.innerHTML='<p class="library-note">正在读取账户与项目额度…</p>';
 A().projects.list().then(function(projects){
  if(!ST.user||ST.user.id!==user.id)return;
  ST.ps=projects;
  var limit=Math.max(0,Number(user.project_limit||0)),used=projects.length,role=user.role==="admin"?"平台管理员":"普通账户",identity=user.professionalIdentity||"未设置",status=user.status==="active"?"正常":"已停用";
  var referralCount=Math.min(3,Math.max(0,Number(user.referralRewardCount||0))),inviteUrl=user.referralCode?location.origin+"/?invite="+encodeURIComponent(user.referralCode):"";
  var progress=Array.from({length:3},function(_,i){return'<span class="account-reward-step '+(i<referralCount?'is-complete':'')+'"><i>'+(i<referralCount?'✓':String(i+1))+'</i><small>'+(i<referralCount?'已完成':'邀请成功')+'</small></span>'}).join('');
  var referral=user.role==="user"?'<section class="account-panel account-referral"><div class="account-panel-heading"><div><span>INVITATION REWARDS</span><h2>邀请奖励</h2></div><b class="account-progress-count">'+referralCount+' <small>/ 3</small></b></div><p>每成功邀请一位新用户完成注册，你将获得 <b>1 个项目额度</b>；最多奖励 3 次。</p><div class="account-reward-progress" aria-label="已完成 '+referralCount+' 次邀请奖励">'+progress+'</div><div class="account-invite-code"><span>我的邀请码</span><strong>'+esc(user.referralCode||'暂不可用')+'</strong></div><label class="account-link-label" for="account-invite-link">专属邀请链接</label><div class="account-link-row"><input id="account-invite-link" class="in" type="text" readonly value="'+esc(inviteUrl)+'"><button class="btn pri" id="account-copy-invite" type="button" '+(inviteUrl?'':'disabled')+'>复制邀请链接</button></div><small class="account-note">邀请奖励在新用户成功注册后计入；最多累计 3 次。</small></section>':'<section class="account-panel account-referral"><div class="account-panel-heading"><div><span>ACCOUNT PRIVILEGES</span><h2>账户权限</h2></div></div><p>平台管理员账户项目额度固定为 6 个，不参与普通账户邀请奖励。</p></section>';
  root.innerHTML='<div class="account-grid"><section class="account-panel account-profile"><div class="account-panel-heading"><div><span>ACCOUNT PROFILE</span><h2>账户信息</h2></div><b class="account-status">'+status+'</b></div><dl class="account-details"><div><dt>登录邮箱</dt><dd>'+esc(user.email||'—')+'</dd></div><div><dt>专业身份</dt><dd>'+esc(identity)+'</dd></div><div><dt>账户类型</dt><dd>'+role+'</dd></div></dl></section><section class="account-panel account-quota"><div class="account-panel-heading"><div><span>PROJECT CAPACITY</span><h2>项目额度</h2></div></div><div class="account-quota-number"><strong>'+used+'</strong><span>/ '+limit+' 个</span></div><div class="account-quota-track"><i style="width:'+Math.min(100,limit?used/limit*100:0)+'%"></i></div><p>当前已创建 '+used+' 个项目，可用额度 '+Math.max(0,limit-used)+' 个。</p>'+(user.role==="user"?'<small class="account-note">普通账户总额度上限为 10 个；邀请奖励最多增加 3 个。</small>':'<small class="account-note">管理员账户额度固定为 6 个。</small>')+'</section>'+referral+'</div><section class="account-panel account-delete-panel"><div class="account-panel-heading"><div><span>ACCOUNT MANAGEMENT</span><h2>账户注销</h2></div></div><p>注销后，账户下的项目、剧本、分镜头、制片与创投资料将被永久删除，无法恢复。</p><button class="btn account-delete-button" id="account-delete" type="button">注销账户</button></section><p class="account-footer-note">如您有对平台的建议或内容合作，请联系 <a href="mailto:shanshifilm@163.com">shanshifilm@163.com</a>。</p>';
  var deleteButton=$("account-delete");
  if(user.role!=="user"&&deleteButton)deleteButton.hidden=true;
  if(deleteButton&&user.role==="user")deleteButton.onclick=async function(){
   var warning="请您检查并导出所有项目内容，本邮箱在注销后仍旧可以重新注册，但当下内容无法恢复，祝您工作顺利！";
   if(!confirm(warning+"\n\n确定注销账户吗？"))return;
   deleteButton.disabled=true;deleteButton.textContent="正在注销…";
   try{
    await A().auth.deleteAccount();
    SW_STORAGE.keys().filter(function(key){return key.indexOf("sw_draft_")===0||key.indexOf("sw_storyboard_draft_")===0}).forEach(function(key){SW_STORAGE.removeItem(key)});
    ST.user=null;ST.ps=[];try{sessionStorage.removeItem(WORKSPACE_ROUTE_KEY)}catch(_){}showAuthentication("账户已注销。欢迎您日后使用原邮箱重新注册。");
   }catch(error){deleteButton.disabled=false;deleteButton.textContent="注销账户";toast("账户注销失败："+error.message)}
  };
  var copy=$("account-copy-invite");
  if(copy)copy.onclick=function(){
   var field=$("account-invite-link"),value=field&&field.value;
   if(!value)return;
   if(navigator.clipboard&&navigator.clipboard.writeText){navigator.clipboard.writeText(value).then(function(){toast("邀请链接已复制，可以分享给朋友了")}).catch(function(){field.focus();field.select();toast("已选中邀请链接，请复制")})}
   else{field.focus();field.select();try{document.execCommand("copy");toast("邀请链接已复制，可以分享给朋友了")}catch(error){toast("已选中邀请链接，请手动复制")}}
  };
 }).catch(function(error){root.innerHTML='<div class="account-panel"><p class="mute">账户信息读取失败：'+esc(error.message)+'</p><button class="btn" id="account-retry" type="button">重试</button></div>';var retry=$("account-retry");if(retry)retry.onclick=openAccount});
}
function toHome(){go("s-home",loadHome)}
function loadHome(){
 $("pg").innerHTML='<div class="sk"></div><div class="sk"></div><div class="sk"></div>';
 A().projects.list().then(async function(ps){
  ST.ps=ps;$("hc").textContent=ps.length+" 个项目 · 云端空间"+(ST.user&&ST.user.project_limit?" · 上限 "+ST.user.project_limit+" 个":"");
  var order=["电影","电视剧","网络剧","网络微短剧","纪录片","短片","动画","综艺","Vlog","广告短片","话剧","戏曲剧本","音乐剧","广播剧","分镜头创作","制片表单","创投项目","历史项目"];
  $("pg").innerHTML='<div class="project-archive-shell"><header class="archive-summary"><div><span>PROJECT ARCHIVE / PERSONAL WORKSPACE</span><h2>项目档案</h2></div></header><div class="project-archive-groups" id="project-archive-groups"></div></div>';
  var groupsRoot=$("project-archive-groups");
  function displayType(p){var type=String(p&&p.type||"").trim();return type||"其他项目"}
  var workspaces=await Promise.all(["production","pitch"].map(async function(key){try{var result=await A().workbench.get(key),payload=result.payload||{};if(!payload.archiveSavedAt)return null;if(key==="production"){var sheet=(payload.sheets||[]).find(function(item){return item.id===payload.activeId})||(payload.sheets||[])[0];if(!sheet)return null;return{id:"__workbench_production__",title:payload.archiveTitle||sheet.projectName||sheet.name||"制片工作表",type:"制片表单",updatedAt:payload.archiveSavedAt,special:"production"}}if(!payload.archiveSavedAt)return null;return{id:"__workbench_pitch__",title:payload.archiveTitle||payload.projectTitle||"创投项目",type:"创投项目",updatedAt:payload.archiveSavedAt,special:"pitch"}}catch(error){console.warn("读取"+key+"项目档案入口失败",error);return null}}));
  var archiveItems=ps.slice().concat(workspaces.filter(Boolean));
  if(!archiveItems.length){groupsRoot.innerHTML='<div class="archive-empty"><span>YOUR STORY STARTS HERE</span><h3>还没有项目档案</h3><p>新建一个项目，开始保存你的创作材料。</p></div>'}
  else{
   var groups=[];
   archiveItems.sort(function(x,y){var xi=order.indexOf(displayType(x)),yi=order.indexOf(displayType(y));return(xi<0?99:xi)-(yi<0?99:yi)||new Date(y.updatedAt)-new Date(x.updatedAt)}).forEach(function(p){var type=displayType(p),group=groups.find(function(item){return item.type===type});if(!group){group={type:type,items:[]};groups.push(group)}group.items.push(p)});
   var output="";
   groups.forEach(function(group,index){output+='<section class="project-group" data-kind="'+esc(group.type)+'"><div class="project-group-head"><span class="group-index">'+("0"+(index+1)).slice(-2)+'</span><b>'+esc(group.type)+'</b><span class="group-count">'+group.items.length+' 个项目</span></div><div class="project-group-grid">';group.items.forEach(function(project){var kind=project.type||"其他视听项目",special=project.special||"";output+='<article class="project-card" data-kind="'+esc(kind)+'"><button class="pj" data-type="'+esc(kind)+'" data-special="'+esc(special)+'" data-g="'+esc((project.title||"项目").charAt(0))+'" data-o="'+esc(project.id)+'"><span class="tag">'+esc(project.status||"已保存")+'</span><b>'+esc(project.title||"未命名项目")+'</b><span class="mute">更新于 '+fmt(project.updatedAt)+'</span></button>'+(special?'':'<button class="project-delete" data-delete="'+esc(project.id)+'" title="删除项目" aria-label="删除项目">×</button>')+'</article>'});output+='</div></section>'});
   groupsRoot.innerHTML=output;
  }
 }).catch(function(error){$("pg").innerHTML='<div class="mute">项目加载失败：'+esc(error.message)+'　<button class="btn" id="retry-home">重试</button></div>';var retry=$("retry-home");if(retry)retry.onclick=loadHome})
}
async function openProjectVersionArchive(){
 var trigger=$("home-history");if(trigger)trigger.disabled=true;
 modal('<h3>历史版本</h3><p class="mute">这里保存着您近期的剧本创作记录，可以下载查看不同阶段的正文。</p><div id="project-version-list" class="revision-list"></div>');
 try{
  var projects=ST.ps&&ST.ps.length?ST.ps:await A().projects.list();ST.ps=projects;
  var materials=(await Promise.all(projects.map(async function(project){try{return(await A().docs.list(project.id)).map(function(doc){return{project:project,doc:doc}})}catch(error){return[]}}))).flat();
  var entries=(await Promise.all(materials.map(async function(item){try{return(await A().versions.listForMaterial(item.doc.id)).map(function(version){return Object.assign({projectTitle:item.project.title,materialTitle:item.doc.name,materialType:item.doc.materialType},version)})}catch(error){return[]}}))).flat().sort(function(x,y){return new Date(y.created_at||y.at)-new Date(x.created_at||x.at)});
  var list=$("project-version-list");if(!list)return;
  if(!entries.length){list.innerHTML='<p class="mute">暂时还没有历史版本。保存正文后，就可以在这里下载查看。</p>';return}
  list.innerHTML=entries.map(function(version){var category=version.materialType==='分镜头创作'?'分镜头':'剧本',name=version.version_label&&/^第\d+版\(/.test(version.version_label)?version.version_label:historyRecordName(version,category,version.materialTitle);return'<article class="revision-item"><b>'+esc(name)+'</b><small>'+esc(version.projectTitle)+' · '+esc(fmt(version.created_at||version.at))+' · 保留至 '+esc(fmt(version.expires_at||version.expiresAt))+'</small><div class="revision-actions"><button class="btn" type="button" data-version-download="'+esc(version.id)+'">下载版本</button></div></article>'}).join('');
  list.onclick=async function(event){var button=event.target.closest('[data-version-download]');if(!button)return;var selected=entries.find(function(item){return item.id===button.dataset.versionDownload});if(!selected)return;button.disabled=true;try{var full=await A().versions.get(selected.id),category=full.material_type==='分镜头创作'?'分镜头':'剧本',name=full.version_label&&/^第\d+版\(/.test(full.version_label)?full.version_label:historyRecordName(full,category,full.material_title);downloadHistoryRecord(name,{recordName:name,projectTitle:full.project_title,category:category,createdAt:full.created_at,expiresAt:full.expires_at,content:full.content_json,plainText:full.plain_text})}catch(error){toast('文件暂时无法下载，请稍后再试。')}finally{button.disabled=false}};
 }catch(error){var list=$("project-version-list");if(list)list.textContent='历史版本读取失败：'+error.message}
 finally{if(trigger)trigger.disabled=false}
}
$("home-history").onclick=openProjectVersionArchive;
$("hn").onclick=newP;
$("s-home").onclick=function(e){
 var del=e.target.closest("[data-delete]");
 if(del){e.preventDefault();e.stopPropagation();var id=del.dataset.delete;var p=ST.ps.filter(function(x){return x.id===id})[0],name=p&&p.title?p.title:"这个项目";if(confirm("删除后，该项目及其关联的剧本正文、分镜头、剧集、人物资料和历史版本都会一并删除，且无法恢复。\n\n如果还有需要留存的内容，建议您先导出备份。\n\n确定删除“"+name+"”吗？"))A().projects.delete(id).then(loadHome).catch(function(x){toast("删除失败："+x.message)});return}
 var o=e.target.closest("[data-o]");if(o){if(o.dataset.special==="production"){openProduction(true);return}if(o.dataset.special==="pitch"){openPitch(true);return}var p=ST.ps.filter(function(x){return x.id===o.dataset.o})[0];if(p){if(p.type==="分镜头创作")openStoryboardProject(p);else openP(p)}}
 var t=e.target.closest("[data-t]");if(t)toast(t.dataset.t)
};
$("dm").onclick=function(){if(!ST.proj||!ST.cur)return;var d=ST.docs.find(function(x){return x.id===ST.cur});if(confirm("清空材料“"+(d?d.name:"")+"”中的全部填写内容？模板结构和材料类型会保留。")){var id=ST.cur;A().docs.delete(id).then(function(){SW_STORAGE.removeItem("sw_draft_"+ST.proj.id+":"+id);toast("材料内容已清空，模板已保留");openP(ST.proj)}).catch(function(e){toast("删除材料失败："+e.message)})}};
$("lo").onclick=function(){if(!confirm("离开前，请确认您的内容已完成同步，并按需导出备份。\n\n退出不会自动导出文件，建议您检查一下。\n\n确定离开吗？"))return;var pending=A().auth.logout();ST.user=null;ST.proj=null;ST.docs=[];ST.cur=null;ST.ps=[];updateAdminEntry();showAuthentication();Promise.resolve(pending).catch(function(e){toast("本地已退出；会话清理失败："+e.message)})};
/* ---------- 独立分镜头工作区：与项目编辑器状态隔离 ---------- */
var SB={projectId:"",docId:"",rev:0,updatedAt:null,shots:[],mode:"normal",modeExplicit:false,saving:false,dirty:false,inflight:null,timer:0,virtual:false,hasPersistedContent:false};
var SB_SCENE_FIELDS=["场次","内外景","地点","时间","画幅","帧率"];
var SB_NORMAL_FIELDS=["场号","镜号","景别","运动方式","角度","画面内容","光线","声音","备注"];
var SB_INDUSTRIAL_FIELDS=["场号","镜号","画面草图","景别","机位","角度","视点","焦段","景深/焦点","运镜方式","辅助器材","时长","帧率","画面","动作与走位","对白/人声","音乐属性与进出点","环境音/拟音","主光与色调","剪辑","转场","导演意图","制片/服化道/VFX备注"];
function sbShotFields(){return SB.mode==="industrial"?SB_INDUSTRIAL_FIELDS:SB_NORMAL_FIELDS}
function sbConvertMode(next){
 if(next!=="normal"&&next!=="industrial"||next===SB.mode)return;
 var oldFields=sbShotFields(),newFields=next==="industrial"?SB_INDUSTRIAL_FIELDS:SB_NORMAL_FIELDS;
 var aliases=next==="industrial"?{"运镜方式":"运动方式","画面":"画面内容","主光与色调":"光线","环境音/拟音":"声音","制片/服化道/VFX备注":"备注"}:{"运动方式":"运镜方式","画面内容":"画面","光线":"主光与色调","声音":"环境音/拟音","备注":"制片/服化道/VFX备注"};
 SB.shots.forEach(function(entry){if(entry.type!=="shot")return;var old=entry.values||[],map={};oldFields.forEach(function(field,i){map[field]=old[i]||""});entry.values=newFields.map(function(field,i){if(i===0)return old[0]||"1";if(i===1)return old[1]||"01";return map[field]||map[aliases[field]]||""})});
 SB.mode=next;sbRenumberShots();sbRender();if(sbHasContent())sbQueueSave()
}
$("sb-layout-mode").onchange=function(){SB.modeExplicit=true};
function sbNormalizeShots(model){
 var rows=model&&model.l&&model.l[0]?model.l[0]:[],mode=model&&model.v>=4?(model.mode==="industrial"?"industrial":"normal"):(model?"normal":SB.mode);SB.mode=mode;
 if(model&&model.v>=4&&rows.some(function(x){return x&&typeof x==="object"&&!Array.isArray(x)}))return rows.map(function(x){return{type:x.type==="scene"?"scene":"shot",values:Array.isArray(x.values)?x.values.map(function(v){return String(v||"")}):[]}});
 var entries=[{type:"scene",values:["1","","","","",""]}];
 rows.forEach(function(row){row=row||[];var old=row.map(function(v){return String(v||"")}),v=mode==="industrial"?new Array(SB_INDUSTRIAL_FIELDS.length).fill(""):["1","",old[1]||"",old[2]||"",old[3]||"",old[4]||"",old[5]||"",old[6]||"",old[7]||""];if(mode==="industrial"){v[3]=old[1]||"";v[9]=old[2]||"";v[5]=old[3]||"";v[13]=old[4]||"";v[18]=old[5]||"";v[17]=old[6]||"";v[22]=old[7]||""}entries.push({type:"shot",values:v})});
 return entries
}
function sbProject(){return(ST.ps||[]).find(function(p){return p.id===$("sb-project").value})}
function sbStatus(t){$("sb-status").textContent=t}
function sbRenumberShots(){if(SB.shots.length&&SB.shots[0].type!=="scene")SB.shots.unshift({type:"scene",values:["1","","","","",""]});var scene=0,shot=0;SB.shots.forEach(function(x){x.values=x.values||[];if(x.type==="scene"){scene++;shot=0;x.values[0]=String(scene);while(x.values.length<6)x.values.push("")}else{if(!scene)scene=1;shot++;x.values[0]=String(scene);x.values[1]=String(shot).padStart(2,"0");while(x.values.length<sbShotFields().length)x.values.push("")}})}
function sbRender(){
 var root=$("sb-rows");root.textContent="";root.className="sb-strip-list sb-mode-"+SB.mode;if(!SB.shots.length){root.innerHTML='<div class="sb-empty">尚未添加场次。点击“添加新场”开始，再添加镜头。</div>';return}
 sbRenumberShots();
 SB.shots.forEach(function(entry,i){var scene=entry.type==="scene",values=entry.values||[],row=document.createElement("article");row.className="sb-row "+(scene?"sb-scene":"sb-shot-entry");row.dataset.index=i;row.dataset.kind=scene?"scene":"shot";
  var handle=document.createElement("button");handle.type="button";handle.className="sb-drag-handle";handle.textContent="⠿";handle.title=scene?"按住拖动调整场次顺序":"按住拖动调整镜头顺序";handle.setAttribute("aria-label",handle.title);row.appendChild(handle);
  var fields=document.createElement("div");fields.className="sb-strip-fields";var labels=scene?SB_SCENE_FIELDS:sbShotFields();labels.forEach(function(label,j){var cell=document.createElement("label");cell.className="sb-cell sb-cell-"+j;var multi=/画面内容|画面草图|画面$|动作与走位|对白\/人声|音乐属性|环境音|导演意图|备注|制片\//.test(label),el;if(scene&&label==="内外景"){el=document.createElement("input");el.setAttribute("list","sb-interiors")}else if(label==="帧率"){el=document.createElement("input");el.setAttribute("list","sb-frame-rates")}else el=multi?document.createElement("textarea"):document.createElement("input");el.setAttribute("aria-label",label);el.placeholder=(scene||!SB.shots.slice(0,i).some(function(x){return x.type==="shot"}))?label:"";el.value=scene&&j===0?"第"+(values[j]||"1")+"场":values[j]||"";el.dataset.fieldIndex=String(j);if((scene&&j===0)||(!scene&&j<2)){el.readOnly=true;el.tabIndex=-1;el.classList.add("sb-auto-number")}if(!scene&&label==="画面草图"&&SB.mode==="industrial"){el.readOnly=true;el.tabIndex=-1;el.value="";el.placeholder="画面草图，可导出后上传";el.classList.add("sb-sketch-placeholder")}if(label==="景别")el.setAttribute("list","sb-sizes");if(label==="运动方式"||label==="运镜方式")el.setAttribute("list","sb-moves");if(label==="光线"||label==="主光与色调")el.setAttribute("list","sb-lights");if(label==="声音"||label==="环境音/拟音")el.setAttribute("list","sb-sounds");cell.appendChild(el);fields.appendChild(cell)});row.appendChild(fields);
  var del=document.createElement("button");del.type="button";del.className="sb-delete";del.textContent="删除";del.title=scene?"删除场次":"删除镜头";del.onclick=function(){if(!confirm("确定删除"+(scene?"第"+values[0]+"场":"镜头"+values[1])+"？"))return;SB.shots.splice(i,1);if(scene&&!SB.shots.some(function(x){return x.type==="scene"}))SB.shots.unshift({type:"scene",values:["1","","","","",""]});sbRenumberShots();sbRender();sbQueueSave()};row.appendChild(del);root.appendChild(row)
 })
}
function sbModel(){return{v:4,k:"storyboard",mode:SB.mode,f:[],l:[SB.shots.map(function(x){return{type:x.type,values:(x.values||[]).map(function(v){return String(v||"")})}})]}}
function sbDraftKey(){return "sw_storyboard_draft_"+SB.projectId+":"+SB.docId}
function sbHasContent(){return SB.shots.some(function(x){return(x.values||[]).slice(x.type==="scene"?1:2).some(function(v){return String(v||"").trim().length>0})})}
function sbQueueSave(){
 clearTimeout(SB.timer);
 if(!sbHasContent()&&!SB.hasPersistedContent){SB.dirty=false;SW_STORAGE.removeItem(sbDraftKey());sbStatus("尚无填写内容，不保存空白分镜头");return}
 SB.dirty=true;try{SW_STORAGE.setItem(sbDraftKey(),JSON.stringify({content:sbModel(),at:Date.now()}))}catch(_){}sbStatus("已保存在本机，等待云端同步");SB.timer=setTimeout(sbSave,CLOUD_SAVE_DEBOUNCE_MS)
}
function sbSave(options){
 options=options||{};
 if(!SB.projectId||!SB.docId||!SB.dirty)return Promise.resolve(true);
 if(SB.virtual&&quotaIsFull()){showQuotaNotice();return Promise.resolve(false)}
 if(!sbHasContent()&&!SB.hasPersistedContent){SB.dirty=false;SW_STORAGE.removeItem(sbDraftKey());sbStatus("尚无填写内容，不保存空白分镜头");return Promise.resolve(true)}
 if(SB.saving)return SB.inflight||Promise.resolve(false);
 SB.saving=true;SB.dirty=false;sbStatus("正在同步…");
 var current=sbModel(),virtualId=SB.docId;
 var keepalive=!!options.keepalive&&keepaliveSafe(JSON.stringify(current));
 var request=SB.virtual?A().docs.create(SB.projectId,{materialType:"分镜头创作",title:"分镜头",content:current},{keepalive:keepalive}).then(function(doc){
  SB.docId=doc.id;SB.virtual=false;SB.hasPersistedContent=true;SB.updatedAt=doc.updatedAt;SB.rev=Date.parse(doc.updatedAt)||Date.now();SW_STORAGE.removeItem("sw_storyboard_draft_"+SB.projectId+":"+virtualId);saveWorkspaceRoute("s-storyboard");return{rev:SB.rev,updatedAt:SB.updatedAt}
 }):A().docs.save(SB.projectId,SB.docId,{content:current,rev:SB.rev},{keepalive:keepalive});
 SB.inflight=request.then(function(r){SB.rev=r.rev||SB.rev;SB.updatedAt=r.updatedAt||SB.updatedAt;SB.hasPersistedContent=sbHasContent();try{var draft=JSON.parse(SW_STORAGE.getItem(sbDraftKey())||"null");if(draft&&JSON.stringify(draft.content)===JSON.stringify(current))SW_STORAGE.removeItem(sbDraftKey())}catch(_){}sbStatus("已同步");return true}).catch(function(e){SB.dirty=true;sbStatus("同步失败，本地草稿已保留");toast("分镜头同步失败："+e.message);return false}).then(function(ok){SB.saving=false;SB.inflight=null;if(ok&&SB.dirty)return sbSave();return ok});
 return SB.inflight;
}
function sbLoad(project,doc){
 SB.customNeedsName=project.title==="未命名分镜头项目";SB.projectId=project.id;SB.docId=doc.id;SB.rev=0;SB.dirty=false;SB.virtual=!!doc.virtual;SB.hasPersistedContent=false;saveWorkspaceRoute("s-storyboard");sbStatus("正在读取…");
 var load=doc.virtual?Promise.resolve({rev:0,updatedAt:null,content:null}):A().docs.get(project.id,doc.id);
 return load.then(function(r){
  SB.rev=r.rev||0;SB.updatedAt=r.updatedAt||null;var m=r.content?sane("storyboard",r.content):null;SB.hasPersistedContent=!!(!doc.virtual&&m&&m.l&&m.l[0]&&m.l[0].some(function(x){return(x.values||[]).slice(x.type==="scene"?1:2).some(function(v){return String(v||"").trim()})}));
  try{var draft=JSON.parse(SW_STORAGE.getItem(sbDraftKey())||"null");if(draft&&draft.content&&draft.at>Date.parse(r.updatedAt||0)){m=sane("storyboard",draft.content);SB.dirty=true}}catch(_){}
  SB.shots=sbNormalizeShots(m);sbRenumberShots();SB.hasPersistedContent=SB.hasPersistedContent||sbHasContent();$("sb-layout-mode").value=SB.mode;$("sb-layout-mode").disabled=true;
  $("sb-doc-title").textContent=doc.name;$("sb-project-title").textContent=project.title;
  $("sb-work").hidden=false;sbRender();if(SB.dirty){sbStatus("已恢复本地草稿");sbQueueSave()}else sbStatus("已同步");
 }).catch(function(e){if(/PROJECT_LIMIT|项目数量上限|项目额度上限/.test(String(e&&e.message||e))){sbStatus("已达到项目额度上限");showQuotaNotice();return}sbStatus("读取失败");toast("分镜头读取失败："+e.message)})
}
function openStoryboardHome(restore,route){
 clearTimeout(SB.timer);
 if(!restore){SB.projectId="";SB.docId="";SB.rev=0;SB.updatedAt=null;SB.shots=[];SB.mode="normal";SB.modeExplicit=false;SB.saving=false;SB.dirty=false;SB.inflight=null}
 var select=$("sb-project");select.innerHTML='<option value="">选择/自定义项目</option><option value="__custom__">＋ 新建自定义项目 · 保存后命名</option>';
 (ST.ps||[]).forEach(function(p){var o=document.createElement("option");o.value=p.id;o.textContent=p.title+" · "+p.type;select.insertBefore(o,select.querySelector('option[value="__custom__"]'))});
 $("sb-work").hidden=true;$("sb-layout-mode").value="normal";$("sb-layout-mode").disabled=false;SB.modeExplicit=false;sbStatus("选择项目与版本后，点击开始创作");
 go("s-storyboard");
 if(restore&&route&&route.storyboardProjectId&&route.storyboardDocId){
  var project=(ST.ps||[]).find(function(p){return p.id===route.storyboardProjectId});
  if(!project){sbStatus("原项目已不存在，请重新选择");return}
  select.value=project.id;sbStatus("正在恢复上次的分镜头…");
  A().docs.list(project.id).then(function(docs){
   var doc=docs.find(function(d){return d.id===route.storyboardDocId});
   if(!doc&&route.storyboardDocId==="virtual-storyboard")doc={id:"virtual-storyboard",name:"分镜头",materialType:"分镜头创作",kind:"storyboard",virtual:true};
   if(!doc)throw new Error("原分镜头资料已不存在");
   $("sb-work").hidden=false;return sbLoad(project,doc)
  }).catch(function(e){sbStatus("恢复失败："+e.message);toast("分镜头页面恢复失败："+e.message)})
 }
}
function openStoryboardProject(project){if(!project)return;openStoryboardHome();var select=$("sb-project");select.value=project.id;$("sb-work").hidden=true;sbStatus("正在读取项目分镜头…");A().docs.list(project.id).then(function(docs){var doc=docs.filter(isStoryboardDoc).sort(function(a,b){return Date.parse(b.updatedAt||0)-Date.parse(a.updatedAt||0)})[0]||{id:"virtual-storyboard",name:"分镜头",materialType:"分镜头创作",kind:"storyboard",virtual:true};$("sb-work").hidden=false;return sbLoad(project,doc)}).catch(function(error){if(/PROJECT_LIMIT|项目数量上限|项目额度上限/.test(String(error&&error.message||error))){sbStatus("已达到项目额度上限");toast("已达到项目额度上限，需要删除旧项目后才能继续。");return}sbStatus("读取失败："+error.message);toast("项目分镜头打开失败："+error.message)})}
$("sb-project").onchange=function(){if(this.value==="__custom__")sbStatus("开始创作后可先填写分镜头，点击保存时再为项目命名")};
$("workspace-rail").addEventListener("click",function(e){var b=e.target.closest("[data-view]");if(!b)return;var v=b.dataset.view;if(v==="s-home")toHome();else if(v==="s-storyboard")openStoryboardHome();else if(v==="s-resources")openResources();else if(v==="s-production")openProduction();else if(v==="s-pitch")openPitch();else if(v==="s-submissions")openSubmissions();else if(v==="s-festivals")openFestivals();else if(v==="s-achievements")openAchievements();else if(v==="s-account")openAccount();else if(v==="s-admin"){if(ST.user&&ST.user.role==="admin")openAdminDashboard();else openAdminAccessHelp()}});

$("sb-open").onclick=function(){
 var b=$("sb-open"),project=sbProject(),custom=$("sb-project").value==="__custom__",requestedMode=$("sb-layout-mode").value==="industrial"?"industrial":"normal",explicitMode=SB.modeExplicit;
 if(custom&&quotaIsFull()){showQuotaNotice();return}
 if(!custom&&!project){sbStatus("请先选择一个项目");$("sb-project").focus();return}
 b.disabled=true;clearTimeout(SB.timer);SB.mode=requestedMode;sbStatus("正在准备分镜头…");
 var prepare=custom?A().projects.create({title:"未命名分镜头项目",type:"分镜头创作"}):Promise.resolve(project);
 prepare.then(function(p){project=p;return A().docs.list(project.id)}).then(function(ds){
  var existing=ds.filter(isStoryboardDoc).sort(function(a,b){return Date.parse(b.updatedAt||b.createdAt||0)-Date.parse(a.updatedAt||a.createdAt||0)})[0];
  if(existing)return existing;
  return{id:"virtual-storyboard",name:"分镜头",materialType:"分镜头创作",kind:"storyboard",virtual:true};
 }).then(function(doc){return sbLoad(project,doc)}).then(function(){if(custom){var option=document.createElement("option");option.value=project.id;option.textContent=project.title+" · "+project.type;$("sb-project").insertBefore(option,$("sb-project").querySelector('option[value="__custom__"]'));$("sb-project").value=project.id;SB.customNeedsName=true}if(explicitMode&&SB.mode!==requestedMode)sbConvertMode(requestedMode);if(!SB.shots.length)SB.shots=[{type:"scene",values:["1","","","","",""]}];sbRenumberShots();sbRender();$("sb-layout-mode").value=SB.mode;$("sb-layout-mode").disabled=true;b.disabled=false}).catch(function(e){b.disabled=false;if(/PROJECT_LIMIT|项目数量上限|项目额度上限/.test(String(e&&e.message||e))){sbStatus("已达到项目额度上限");showQuotaNotice();return}sbStatus("准备失败");toast("无法开始分镜头创作："+e.message)})
};
$("sb-version").onclick=async function(){
 if(!SB.docId||!sbHasContent()){toast("请先填写分镜头内容");return}
 if(SB.customNeedsName){
  var customName=prompt("请为这个自定义分镜头项目命名：","");if(customName===null)return;customName=customName.trim();
  if(!customName){toast("项目名称不能为空");return}if(customName.length>120){toast("项目名称不能超过120个字符");return}
  try{var renamed=await A().projects.update(SB.projectId,{title:customName});SB.customNeedsName=false;$("sb-project-title").textContent=renamed.title;Array.from($("sb-project").options).forEach(function(option){if(option.value===renamed.id)option.textContent=renamed.title+" · "+renamed.type});ST.ps=(ST.ps||[]).map(function(item){return item.id===renamed.id?renamed:item});saveWorkspaceRoute("s-storyboard")}catch(error){toast("项目命名失败："+error.message);return}
 }
 if(!confirm("保存分镜头版本：\n\n保存当前分镜头，为您留存一份可下载的历史记录。\n\n系统保留最近1个版本，保存新版本时会替换上一版本，保存期限为30天。当前分镜头内容不会受到影响。\n\n确认保存吗？"))return;
 var ok=await sbSave();if(!ok)return;try{await A().versions.createForMaterial(SB.docId,"分镜头");toast("已保存，历史版本已更新")}catch(e){toast("暂时没有保存成功，请稍后重试。")}
};
$("sb-history").onclick=async function(){if(!SB.docId||SB.virtual){toast("暂时还没有历史版本。保存分镜头后，即可在这里下载查看。");return}try{var list=await A().versions.listForMaterial(SB.docId);if(!list.length){toast("暂时还没有历史版本。保存分镜头后，即可在这里下载查看。");return}var v=list[0],name=v.version_label&&/^第\d+版\(/.test(v.version_label)?v.version_label:historyRecordName(v,"分镜头",v.material_title||"分镜头");modal('<div class="achievement-entry-kicker">STORYBOARD HISTORY</div><h3>历史版本</h3><p class="mute">'+esc(name)+'</p><p>这份记录可下载查看，不会改变当前分镜头。</p><div class="revision-preview-actions"><button class="btn" id="sb-history-close">关闭</button><button class="btn pri" id="sb-history-download">下载版本</button></div>');$("sb-history-close").onclick=closeM;$("sb-history-download").onclick=async function(){try{var full=await A().versions.get(v.id),filename=full.version_label&&/^第\d+版\(/.test(full.version_label)?full.version_label:historyRecordName(full,"分镜头",full.material_title||"分镜头");downloadHistoryRecord(filename,{recordName:filename,projectTitle:full.project_title,category:"分镜头",createdAt:full.created_at,expiresAt:full.expires_at,content:full.content_json,plainText:full.plain_text});closeM()}catch(e){toast("文件暂时无法下载，请稍后再试。")}}}catch(e){toast("历史版本读取失败："+e.message)}};
$("sb-add-scene").onclick=function(){if(quotaIsFull()){showQuotaNotice();return}SB.shots.push({type:"scene",values:["","","","","",""]});sbRenumberShots();sbRender();sbQueueSave()};
$("sb-add").onclick=function(){if(quotaIsFull()){showQuotaNotice();return}if(!SB.shots.some(function(x){return x.type==="scene"}))SB.shots.unshift({type:"scene",values:["1","","","","",""]});SB.shots.push({type:"shot",values:new Array(sbShotFields().length).fill("")});sbRenumberShots();sbRender();sbQueueSave()};
function sbExportRows(){sbRenumberShots();var sf=sbShotFields(),rows=[["条目类型","场号","内外景","地点","时间","画幅","帧率"].concat(sf.slice(1))];SB.shots.forEach(function(x){var v=x.values||[];rows.push(x.type==="scene"?["场条","第"+v[0]+"场"].concat(v.slice(1,6),new Array(sf.length-1).fill("")):["镜头","第"+v[0]+"场"].concat(new Array(5).fill(""),v.slice(1)))});return rows}
function sbExportXlsx(rows,name){
 function esc(v){return String(v==null?"":v).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}
 function col(n){var out="";while(n){var r=(n-1)%26;out=String.fromCharCode(65+r)+out;n=Math.floor((n-1)/26)}return out}
 var sheet='<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"/></sheetViews><sheetFormatPr defaultRowHeight="24"/><sheetData>';
 rows.forEach(function(row,i){var scene=row[0]==="场条",style=i===0?2:scene?1:0;sheet+='<row r="'+(i+1)+'"'+(scene?' ht="28" customHeight="1"':'')+'>';row.forEach(function(value,j){sheet+='<c r="'+col(j+1)+(i+1)+'" t="inlineStr"'+(style?' s="'+style+'"':'')+'><is><t xml:space="preserve">'+esc(value)+'</t></is></c>'});sheet+='</row>'});sheet+='</sheetData></worksheet>';
 var files={
 "[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
 "_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
 "xl/workbook.xml":'<?xml version="1.0" encoding="UTF-8"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="分镜头表" sheetId="1" r:id="rId1"/></sheets></workbook>',
 "xl/_rels/workbook.xml.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>',
 "xl/styles.xml":'<?xml version="1.0" encoding="UTF-8"?>'+'<'+'styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="10"/><name val="Arial"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFF2E5E3"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE9ECE8"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFill="1"/><xf numFmtId="0" fontId="1" fillId="3" borderId="0" xfId="0" applyFill="1"/></cellXfs></styleSheet>',
 "xl/worksheets/sheet1.xml":sheet
 };
 download(name+"_分镜头表.xlsx","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",zipStore(files))
}
function sbExportPrint(rows,name){var root=document.createElement("section");root.id="sb-print-root";var h=document.createElement("h1");h.textContent=name+" · 分镜头表";var sub=document.createElement("p");sub.textContent=SB.mode==="industrial"?"工业版分镜表":"常规版分镜表";var table=document.createElement("table"),thead=document.createElement("thead"),tbody=document.createElement("tbody"),tr=document.createElement("tr");rows[0].forEach(function(v){var th=document.createElement("th");th.textContent=v;tr.appendChild(th)});thead.appendChild(tr);rows.slice(1).forEach(function(r){var tr=document.createElement("tr");if(r[0]==="场条"){var td=document.createElement("td");td.colSpan=r.length;td.textContent=r.slice(1,7).map(function(v,i){return v?["场次","内外景","地点","时间","画幅","帧率"][i]+"："+v:""}).filter(Boolean).join("　｜　");tr.className="sb-print-scene";tr.appendChild(td)}else r.forEach(function(v){var td=document.createElement("td");td.textContent=v;tr.appendChild(td)});tbody.appendChild(tr)});table.append(thead,tbody);root.append(h,sub,table);document.body.appendChild(root);var cleaned=false;function cleanup(){if(cleaned)return;cleaned=true;root.remove();window.removeEventListener("afterprint",cleanup)}window.addEventListener("afterprint",cleanup,{once:true});try{window.print()}catch(error){cleanup();throw error}setTimeout(cleanup,60000)}
function sbExportDocx(rows,name){function x(v){return String(v==null?"":v).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}function run(v,b){return'<w:r><w:rPr><w:rFonts w:eastAsia="宋体"/>'+(b?'<w:b/>':'')+'<w:sz w:val="11"/></w:rPr><w:t xml:space="preserve">'+x(v)+'</w:t></w:r>'}var cw=Math.max(340,Math.floor(15000/rows[0].length));function cell(v,b){return'<w:tc><w:tcPr><w:tcW w:w="'+cw+'" w:type="dxa"/></w:tcPr><w:p>'+run(v,b)+'</w:p></w:tc>'}var tbl='<w:tbl><w:tblPr><w:tblW w:w="15000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="888888"/><w:left w:val="single" w:sz="4" w:color="888888"/><w:bottom w:val="single" w:sz="4" w:color="888888"/><w:right w:val="single" w:sz="4" w:color="888888"/><w:insideH w:val="single" w:sz="3" w:color="AAAAAA"/><w:insideV w:val="single" w:sz="3" w:color="AAAAAA"/></w:tblBorders></w:tblPr><w:tblGrid>'+rows[0].map(function(){return'<w:gridCol w:w="'+cw+'"/>'}).join("")+'</w:tblGrid>';rows.forEach(function(r,i){tbl+='<w:tr><w:trPr><w:cantSplit/>'+(i===0?'<w:tblHeader/>':'')+'</w:trPr>'+(r[0]==="场条"?'<w:tc><w:tcPr><w:gridSpan w:val="'+r.length+'"/><w:shd w:fill="F2E5E3"/></w:tcPr><w:p>'+run(r.slice(1,7).map(function(v,j){return v?["场次","内外景","地点","时间","画幅","帧率"][j]+"："+v:""}).filter(Boolean).join("　｜　"),true)+'</w:p></w:tc>':r.map(function(v){return cell(v,i===0)}).join(""))+'</w:tr>'});tbl+='</w:tbl>';var doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+run(name+" · 分镜头表",true)+'</w:p>'+tbl+'<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="360" w:right="360" w:bottom="360" w:left="360" w:header="180" w:footer="180"/></w:sectPr></w:body></w:document>';var files={"[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',"_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',"word/document.xml":doc};download(name+"_分镜头表.docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",zipStore(files))}
function sbRunExport(format){if(!SB.shots.length){toast("当前没有可导出的分镜头内容");return}var rows=sbExportRows(),name=($("sb-project-title").textContent||"分镜头").replace(/[\\/:*?"<>|]/g,"_").trim()||"分镜头";try{if(format==="xlsx")sbExportXlsx(rows,name);else if(format==="pdf")sbExportPrint(rows,name);else if(format==="docx")sbExportDocx(rows,name);toast(format==="pdf"?"已打开 PDF 打印窗口，请选择“另存为 PDF”":"分镜头文件已导出")}catch(error){toast("导出失败："+(error&&error.message||"请稍后重试"))}}
$("sb-export").onclick=function(){if(!SB.shots.length){toast("当前没有可导出的分镜头内容");return}modal('<div class="achievement-entry-kicker">STORYBOARD EXPORT</div><h3>选择导出格式</h3><p class="mute">导出当前分镜头的全部场次与镜头信息。</p><div class="sb-export-options"><button class="btn" id="sb-export-xlsx">表格（Excel）</button><button class="btn" id="sb-export-docx">Word 文档</button><button class="btn" id="sb-export-pdf">PDF / 打印</button></div><div class="revision-preview-actions"><button class="btn" id="sb-export-cancel">取消</button></div>');$("sb-export-cancel").onclick=closeM;[["xlsx","sb-export-xlsx"],["docx","sb-export-docx"],["pdf","sb-export-pdf"]].forEach(function(pair){$(pair[1]).onclick=function(){closeM();sbRunExport(pair[0])}})};
function sbHandleFieldEdit(e){var row=e.target.closest(".sb-row"),cell=e.target.closest(".sb-cell");if(!row||!cell)return;var field=cell.querySelector("[data-field-index]");if(!field)return;var i=+row.dataset.index,j=+field.dataset.fieldIndex;if(SB.shots[i]&&SB.shots[i].values){SB.shots[i].values[j]=e.target.value;sbQueueSave()}}
$("sb-rows").addEventListener("input",sbHandleFieldEdit);$("sb-rows").addEventListener("change",sbHandleFieldEdit);
function newP(){if(quotaIsFull()){showQuotaNotice();return}modal('<h3>开启一个新故事</h3><label for="nt">项目名称</label><input class="in" id="nt" maxlength="120"><label>类型</label><div class="opt" id="ot"><button class="on">电影</button><button>电视剧</button><button>网络剧</button><button>网络微短剧</button><button>纪录片</button><button>短片</button><button>动画</button><button>综艺</button><button>Vlog</button><button>广告短片</button><button>话剧</button><button>戏曲剧本</button><button>音乐剧</button><button>广播剧</button></div><div class="err" id="ne"></div><button class="btn pri" id="nc">创建并进入</button>');
 $("ot").onclick=function(e){if(e.target.tagName=="BUTTON"){[].forEach.call(this.children,function(b){b.classList.toggle("on",b==e.target)})}};
 $("nc").onclick=function(){if(quotaIsFull()){closeM();showQuotaNotice();return}var t=$("nt").value.trim();if(!t){$("ne").textContent="请填写项目名称";return}var ty=$("ot").querySelector(".on").textContent;this.disabled=true;A().projects.create({title:t,type:ty}).then(function(p){closeM();openP(p)}).catch(function(e){$("ne").textContent=e.message;$("nc").disabled=false})}}
/* ---------- 编辑器 ---------- */
var T=[["动作",""],["场景","s"],["人物","c"],["对白","d"],["括号","b"],["转场","t"]],NEXT={s:"",c:"d",d:"",b:"d",t:"s","":""},pa=$("pa"),tb=$("tb");
T.forEach(function(t,i){var b=document.createElement("button");b.dataset.k=t[1];b.innerHTML=t[0]+'<span class="k">'+(i+1)+"</span>";b.onmousedown=function(e){e.preventDefault()};b.onclick=function(){tbClick(t[1])};tb.appendChild(b)});
(function(){var s=document.createElement("span");s.className="v";tb.appendChild(s);
 [["＋ 新场次","⌘↵",function(){newScene()},"在当前行之后新开一场　⌘/Ctrl + Enter"],["＋ 分页","⌘⇧↵",function(){insertBreak()},"在光标处分页　⌘/Ctrl + Shift + Enter"]].forEach(function(x){var b=document.createElement("button");b.className="ac";b.title=x[3];b.innerHTML=x[0]+'<span class="k">'+x[1]+"</span>";b.onmousedown=function(e){e.preventDefault()};b.onclick=x[2];tb.appendChild(b)})})();
/* ---------- 文档模型 v2 / 净化 / 历史 / 输入（P0） ---------- */
var composing=false,docGen=0,HS={};
var TYPES={s:1,c:1,d:1,b:1,t:1,pb:1},PH={pb:"","":"动作与环境描写",s:"场景标题，例如：内景 · 老屋 · 夜",c:"人物",d:"对白",b:"括号 · 表演提示",t:"转场"};
var SCRIPT_FORMATS={
 "电影":{unitKey:"s",fieldKeys:["","s","c","d","b","t"],segmentLabel:"场景",paged:true,labels:["动作","场景","人物","对白","括号","转场"],hints:["动作与环境描写","场景标题：内/外景 · 地点 · 日/夜","人物姓名","人物对白","括号内表演提示","转场方式"],note:"电影文学剧本：场景标题、动作描写、人物、对白、表演提示与转场。以可拍摄的行动和场景冲突推进。"},
 "短片":{unitKey:"q",fieldKeys:["","q","c","d","b","t"],segmentLabel:"场景",paged:true,labels:["动作","场景","人物","对白","括号","转场"],hints:["动作与环境描写","场景标题：内/外景 · 地点 · 日/夜","人物姓名","人物对白","括号内表演提示","转场方式"],note:"短片文学剧本：围绕单一核心事件压缩人物、场景与冲突，正文仍采用场景—行动—对白格式。"},
 "电视剧":{unitKey:"e",fieldKeys:["","e","c","d","b","t"],segmentLabel:"场景",paged:true,labels:["动作","场景","人物","对白","括号","转场"],hints:["动作与环境描写","场景标题：内/外景 · 地点 · 日/夜","人物姓名","人物对白","括号内表演提示","转场方式"],note:"电视剧单集正文：场景标题、动作描写、人物、对白、表演提示与转场；注意本集任务、人物关系推进和集尾钩子。"},
 "网络剧":{unitKey:"n",fieldKeys:["","n","c","d","b","t"],segmentLabel:"场景",paged:true,labels:["动作","场景","人物","对白","括号","转场"],hints:["动作与环境描写","场景标题：内/外景 · 地点 · 日/夜","人物姓名","人物对白","括号内表演提示","转场方式"],note:"网络剧单集正文：以场景行动和人物关系推进，兼顾单集叙事闭合、连续主线与段落节奏。"},
 "网络微短剧":{unitKey:"i",fieldKeys:["","i","c","d","b","t"],segmentLabel:"场景",paged:true,labels:["动作","场景","人物","对白","括号","转场"],hints:["动作与环境描写","场景标题：内/外景 · 地点 · 日/夜","人物姓名","人物对白","括号内表演提示","转场方式"],note:"网络微短剧单集正文：场景、行动、人物和对白格式；强化开场抓力、信息差、反转和集尾钩子，避免只有口号式冲突。"},
 "动画":{unitKey:"g",fieldKeys:["","g","c","d","b","t"],segmentLabel:"场景",paged:true,labels:["动作","场景","人物","对白","括号","转场"],hints:["可视化动作与角色表演","场景标题：内/外景 · 地点 · 日/夜","角色名称","角色对白","表演、情绪与声音提示","转场方式"],note:"动画剧本正文：以可视化动作、角色表演、空间规则和声音节奏为核心；避免写无法转化为画面的抽象心理说明。"},
 "纪录片":{unitKey:"r",fieldKeys:["","r","c","d","b","t"],segmentLabel:"段落",paged:true,labels:["现场画面","段落/单元","采访对象","同期声/采访","解说/旁白","资料/声音提示"],hints:["可观察的现场行动、环境变化与镜头信息","段落标题、时间地点或叙事单元","采访对象姓名、身份或关系","同期声/采访原话，保留语境与原意","解说词/旁白：提供必要信息，不重复画面","档案、资料画面、字幕、环境声及段落衔接提示"],note:"纪录片拍摄脚本：按观察段落组织现场行动、采访对象、同期声、解说、资料影像与声音提示。区分已发生事实、拍摄计划和待核实信息，不使用虚构场景对白格式。"},
 "综艺":{unitKey:"h",fieldKeys:["","h","c","d","b","t"],segmentLabel:"节目环节",paged:true,labels:["流程/调度","节目环节","主持/嘉宾","现场台词/指令","字幕/屏幕包装","音乐/转场"],hints:["现场流程、走位、执行动作和时间控制","环节名称、时长、地点与本环节任务","主持人、嘉宾、选手或参与者","主持串词、嘉宾任务、规则说明或现场指令","字幕、图文包装、计分板和屏幕提示","音乐起落、环节衔接、音效与转场提示"],note:"综艺节目台本：按节目流程和环节组织，明确主持/嘉宾任务、规则、串词、现场调度、屏幕包装与时间节点；不是电影场景对白稿。"},
 "Vlog":{unitKey:"v",fieldKeys:["","v","c","d","b","t"],segmentLabel:"镜头段落",paged:true,labels:["画面/行动","镜头段落","出镜人物","口播/同期声","字幕/屏显","转场/音乐"],hints:["画面内容、人物行动、环境与镜头观察","镜头段落、地点、时间及段落目的","出镜者、拍摄对象或声音主体","口播、旁白、同期声或现场对话","字幕、地点信息、屏显文字与必要注释","转场、配乐、环境声和剪辑节奏提示"],note:"Vlog正文：以镜头段落组织真实行动和个人视角，区分画面、口播/旁白、同期声、字幕及剪辑提示；不套用内外景—人物—对白的电影场次模板。"},
 "广告短片":{unitKey:"m",fieldKeys:["","m","c","d","b","t"],segmentLabel:"镜头段落",paged:true,labels:["画面/动作","镜头段落","人物/主体","对白/口播","字幕/品牌信息","声音/转场"],hints:["构图、动作、产品展示和视觉重点","镜头/段落编号、时长及叙事任务","演员、产品、品牌主体或声音主体","对白、口播、旁白或声音表演","品牌露出、产品卖点、字幕及法务信息","音乐、音效、转场与产品露出节点"],note:"广告短片脚本：以镜头和传播任务组织画面、产品/品牌露出、对白/口播、字幕与声音；每个镜头应服务创意主张和传播目标。"},
 "话剧":{unitKey:"a",fieldKeys:["","a","c","d","b","t"],segmentLabel:"幕场",paged:true,labels:["舞台行动","幕/场","人物","对白","舞台提示","转场/音乐"],hints:["人物行动、舞台调度与可见变化","幕/场标题及时间地点","人物姓名与出入场","舞台对白","灯光、音响、布景、道具及表演提示","幕间、音乐、场景转换与节奏提示"],note:"话剧正文：以幕、场和舞台行动组织；舞台提示需可执行，明确人物出入场、空间调度、灯光音响与对白，不使用影视内外景格式。"},
 "戏曲剧本":{unitKey:"o",fieldKeys:["","o","c","d","b","t"],segmentLabel:"折场",paged:true,labels:["程式行动","折/场","行当人物","唱词/念白","科介/锣鼓","上下场/过门"],hints:["身段、程式动作和舞台行动","折次、场次、地点与时辰","角色姓名及行当","唱词、念白与韵律","科介、身段、锣鼓点、曲牌和表演提示","上下场、换场、锣鼓/音乐过门"],note:"戏曲剧本正文：按折、场和传统舞台程式组织，区分唱、念、做、打；唱词念白、行当、科介、锣鼓与上下场提示须对应剧种规范。"},
 "音乐剧":{unitKey:"u",fieldKeys:["","u","c","d","b","t"],segmentLabel:"幕场",paged:true,labels:["舞台行动","幕/场","角色","对白","歌曲/唱段","音乐/转场"],hints:["人物行动、舞台调度与情境变化","幕/场标题","角色姓名","戏剧对白","歌曲名称、演唱者、唱段正文与戏剧任务","音乐动机、伴奏、转场和舞台变化"],note:"音乐剧正文：明确对白与歌曲/唱段的进入关系；每首歌须承担人物行动或戏剧情境变化，并标注演唱者、音乐风格和舞台调度。"},
 "广播剧":{unitKey:"z",fieldKeys:["","z","c","d","b","t"],segmentLabel:"声音段落",paged:true,labels:["声音事件","场景/声音段落","人物声部","对白","旁白/内心声","音效/音乐转场"],hints:["拟音、声音事件、空间变化和听觉动作","场景或声音段落标题","人物姓名及声音身份","人物对白与可听见的现场语言","旁白、内心声、广播信息或叙述声音","音乐、音效、声场变化与声音转场"],note:"广播剧正文：以听觉叙事为中心，区分对白、旁白、内心声、环境声、拟音和音乐；用声音事件交代空间、动作与人物关系。"}
};
var SCRIPT_ACTIVE=SCRIPT_FORMATS["电影"];
function configureScriptFormat(type){
 var cfg=SCRIPT_FORMATS[type]||SCRIPT_FORMATS["电影"];SCRIPT_ACTIVE=cfg;pa.dataset.format=type;
 if(!Array.isArray(cfg.fieldKeys)||cfg.fieldKeys.length!==cfg.labels.length||cfg.hints.length!==cfg.labels.length||new Set(cfg.fieldKeys).size!==cfg.fieldKeys.length)throw new Error("正文格式字段定义不完整："+type);
 T=cfg.labels.map(function(label,i){return[label,cfg.fieldKeys[i]]});
 PH={pb:""};cfg.fieldKeys.forEach(function(key,i){PH[key]=cfg.hints[i]});
 TYPES={};T.forEach(function(item){if(item[1])TYPES[item[1]]=1});TYPES.pb=1;
 NEXT={};NEXT[cfg.unitKey||"s"]="";NEXT.c="d";NEXT.d="";NEXT.b="d";NEXT.t=cfg.unitKey||"s";NEXT[""]="";
 tb.textContent="";tb.setAttribute("aria-label",type+"正文格式");
 T.forEach(function(item,i){var button=document.createElement("button");button.dataset.k=item[1];button.innerHTML=item[0]+'<span class="k">'+(i+1)+"</span>";button.onmousedown=function(e){e.preventDefault()};button.onclick=function(){tbClick(item[1])};tb.appendChild(button)});
 var spacer=document.createElement("span");spacer.className="v";tb.appendChild(spacer);
 var actions=[["＋ 新"+cfg.segmentLabel,"⌘↵",function(){newScene()},"在当前光标后新建"+cfg.segmentLabel+"　⌘/Ctrl + Enter"]];
 if(cfg.paged)actions.push(["＋ 分页","⌘⇧↵",function(){insertBreak()},"在光标处分页　⌘/Ctrl + Shift + Enter"]);
 actions.forEach(function(item){var button=document.createElement("button");button.className="ac";button.title=item[3];button.innerHTML=item[0]+'<span class="k">'+item[1]+"</span>";button.onmousedown=function(e){e.preventDefault()};button.onclick=item[2];tb.appendChild(button)});
 var tab=$("pt").querySelector('[data-p="scn"]');if(tab)tab.textContent=cfg.segmentLabel+"列表";
 var pageTab=$("pt").querySelector('[data-p="pgs"]');if(pageTab)pageTab.hidden=!cfg.paged;
 $("addpg").hidden=!cfg.paged;
 $("pgs").hidden=!cfg.paged;
 $("ft").textContent=cfg.note;
}
var BAD=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\ufeff]/;
function clean(x){x=String(x);return BAD.test(x)?x.replace(new RegExp(BAD.source,"g"),""):x}
function S(x){return clean(typeof x=="string"?x:"").slice(0,200000)}
var SKIP={SCRIPT:1,STYLE:1,NOSCRIPT:1,TEMPLATE:1,IFRAME:1,OBJECT:1,EMBED:1,TEXTAREA:1,SELECT:1,BUTTON:1};
function rd(el){if(!el.firstElementChild)return clean(el.textContent).replace(/\n+$/,"");var o="";(function w(n){for(var c=n.firstChild;c;c=c.nextSibling){if(c.nodeType==3)o+=c.data;else if(c.nodeType==1){if(c.tagName=="BR")o+="\n";else if(SKIP[c.tagName]);else{if(/^(DIV|P)$/.test(c.tagName)&&o&&o.slice(-1)!="\n")o+="\n";w(c)}}}})(el);return clean(o).replace(/\n+$/,"")}
function ced(root){return[].slice.call(root.querySelectorAll('[contenteditable="true"]'))}
function readModel(k,root){
 if(k=="script"){var b=[];[].forEach.call(root.children,function(p){if(p.tagName!="P"&&p.tagName!="DIV")return;var t=p.getAttribute("data-t")||"";if(t==="s"&&(SCRIPT_ACTIVE.unitKey||"s")!=="s")t=SCRIPT_ACTIVE.unitKey;b.push([TYPES[t]?t:"",rd(p).replace(/\n/g," ")])});return{v:2,k:k,b:b}}
 var f=[].slice.call(root.querySelectorAll("[data-field], [contenteditable='true']")).filter(function(e){return!e.closest(".it")}).map(function(e){return e.matches("select,input,textarea")?e.value:rd(e)});
 var l=[].map.call(root.querySelectorAll(".lst"),function(ls){return[].filter.call(ls.children,function(c){return c.classList.contains("it")&&!c.hasAttribute("data-del")}).map(function(it){return[].slice.call(it.querySelectorAll("[data-field], [contenteditable='true']")).map(function(e){return e.matches("input,select,textarea")?e.value:rd(e)})})});
 var current=curDoc();return{v:2,k:k,f:f,l:l,templateId:current&&current.templateId||""}}
function sane(k,c){if(!c||typeof c!="object")return null;
 if(k=="script"){var b=Array.isArray(c.b)?c.b.slice(0,20000):[];return{v:2,k:k,b:b.map(function(x){x=Array.isArray(x)?x:["",""];var t=S(x[0]);if(t==="s"&&(SCRIPT_ACTIVE.unitKey||"s")!=="s")t=SCRIPT_ACTIVE.unitKey;return[TYPES[t]?t:"",S(x[1])]})}}
 if(k==="storyboard"&&Number(c.v)>=4){var rows=Array.isArray(c.l)&&Array.isArray(c.l[0])?c.l[0].slice(0,2000).map(function(entry){if(entry&&typeof entry==="object"&&!Array.isArray(entry))return{type:entry.type==="scene"?"scene":"shot",values:Array.isArray(entry.values)?entry.values.slice(0,24).map(S):[]};return(Array.isArray(entry)?entry:[]).slice(0,24).map(S)}):[];return{v:4,k:k,mode:c.mode==="industrial"?"industrial":"normal",f:[],l:[rows],templateId:""}}
 var f=Array.isArray(c.f)?c.f.slice(0,100).map(S):[],l=Array.isArray(c.l)?c.l.slice(0,20).map(function(a){return(Array.isArray(a)?a:[]).slice(0,500).map(function(v){return(Array.isArray(v)?v:[]).slice(0,24).map(S)})}):null;
 return{v:k==="storyboard"&&Number(c.v)>=3?3:2,k:k,f:f,l:l,templateId:typeof c.templateId==="string"?S(c.templateId):""}}
function legacy(k,html){var d=new DOMParser().parseFromString(String(html),"text/html");return sane(k,readModel(k,d.body))}
function mkP(t,x){var p=document.createElement("p");if(t)p.dataset.t=t;p.dataset.ph=PH[t||""];if(t=="pb")p.setAttribute("contenteditable","false");if(x)p.textContent=x;return p}
function put(e,x){e.textContent="";String(x||"").split("\n").forEach(function(ln,i){if(i)e.appendChild(document.createElement("br"));if(ln)e.appendChild(document.createTextNode(ln))})}
function materialRenderer(d,k){return d&&d.renderer||k||"notes"}
function buildDoc(k,m,d){pa.textContent="";
 if(k=="script"){(m&&m.b&&m.b.length?m.b:[[SCRIPT_ACTIVE.unitKey||"s",""],["",""]]).forEach(function(x){pa.appendChild(mkP(x[0],x[1]))});return}
 var h=document.createElement("h2");h.textContent=d.name;var sb=document.createElement("div");sb.className="sub";sb.setAttribute("contenteditable","false");sb.textContent=d.hint;pa.appendChild(h);pa.appendChild(sb);
 var renderer=materialRenderer(d,k);
 if(m&&Array.isArray(m.f)&&!m.templateId){
  var old=m.f.slice(),f=old;
  if(renderer==="vlogTheme"&&old.length===4)f=[""].concat(old);
  else if(renderer==="vlogAccount"&&old.length===6)f=[old[0],"",old[2],old[1],[old[3],old[4]].filter(Boolean).join("\\n"),old[5]];
  else if(renderer==="vlogTopic"&&old.length===6)f=[old[2],old[0],old[1],old[3],old[4],old[5]];
  else if(renderer==="projectIdea"&&old.length===6)f=[old[0],[old[1],old[2],old[3]].filter(Boolean).join("\\n"),old[4],old[5]];
  else if(renderer==="programPosition"&&old.length===6)f=[old[0],"",[old[1],old[2]].filter(Boolean).join("\\n"),[old[3],old[4]].filter(Boolean).join("\\n"),old[5]];
  else if(renderer==="programConcept"&&old.length===6)f=[[old[0],old[1]].filter(Boolean).join("\\n"),old[2],old[3],old[4],old[5]];
  else if(renderer==="adAudience"&&old.length===6)f=[old[1],old[3],[old[0],old[4]].filter(Boolean).join("\\n"),old[2],old[5]];
  else if(renderer==="adConcept"&&old.length===6)f=[[old[0],old[2]].filter(Boolean).join("\\n"),old[1],old[3],old[4],old[5]];
  m={v:3,k:renderer,f:f,l:m.l||null,templateId:d&&d.templateId||d&&d.name||""};
 }
 var box=document.createElement("div");box.innerHTML=(KIND[renderer]||KIND.notes)();while(box.firstChild)pa.appendChild(box.firstChild);
 if(!m)return;
 [].slice.call(pa.querySelectorAll("[data-field], [contenteditable='true']")).filter(function(e){return!e.closest(".it")}).forEach(function(e,i){if(m.f&&i<m.f.length){if(e.matches("select,input,textarea"))e.value=m.f[i];else put(e,m.f[i])}});
 [].forEach.call(pa.querySelectorAll(".lst"),function(ls,i){var items=m.l&&m.l[i];if(!items)return;var ad=ls.parentNode.querySelector("[data-add]"),t=ad&&ad.dataset.add;if(!t||!TP[t])return;ls.textContent="";
  items.forEach(function(vals){ls.insertAdjacentHTML("beforeend",TP[t]());var it=ls.lastElementChild;[].slice.call(it.querySelectorAll("[data-field], [contenteditable='true']")).forEach(function(e,j){if(e.matches("input,select,textarea"))e.value=vals[j]||"";else put(e,vals[j])})})})}
function still(){pa.querySelectorAll(".it,.fd,.sy,h2").forEach(function(e){e.style.animation="none"})}
function curDoc(){return ST.docs.filter(function(x){return x.id==ST.cur})[0]}
function unitOf(n){var e=n&&(n.nodeType==3?n.parentNode:n);if(!e||e===pa||!pa.contains(e))return null;return ST.kind=="script"?e.closest("p"):e.closest('[contenteditable="true"]')}
function units(){return ST.kind=="script"?[].slice.call(pa.children):ced(pa)}
function caret(){var s=getSelection();if(!s.rangeCount||!pa.contains(s.anchorNode))return null;var u=unitOf(s.anchorNode);if(!u)return null;var r=document.createRange();r.selectNodeContents(u);r.setEnd(s.anchorNode,s.anchorOffset);return{i:units().indexOf(u),o:r.toString().length}}
function setCaret(c){var u=units()[c.i];if(!u)return;var w=document.createTreeWalker(u,NodeFilter.SHOW_TEXT),n,left=c.o,r=document.createRange(),done=false;
 while((n=w.nextNode())){if(left<=n.data.length){r.setStart(n,left);done=true;break}left-=n.data.length}
 if(!done)r.setStart(u,u.childNodes.length&&c.o?u.childNodes.length:0);r.collapse(true);(ST.kind=="script"?pa:u).focus({preventScroll:true});var s=getSelection();s.removeAllRanges();s.addRange(r)}
function snap(){return{j:JSON.stringify(readModel(ST.kind,pa)),c:caret()}}
function hs(){var k=(ST.proj?ST.proj.id:"")+":"+ST.cur;return HS[k]||(HS[k]={u:[],r:[],cur:null,g:0})}
function record(group){var h=hs(),s=snap();if(h.cur&&h.cur.j==s.j){h.cur.c=s.c;return}
 if(!(group&&h.g)){if(h.cur){h.u.push(h.cur);if(h.u.length>300)h.u.shift()}h.r.length=0}
 h.cur=s;h.g=group?1:0;clearTimeout(h.gt);if(group)h.gt=setTimeout(function(){h.g=0},900)}
function hist(dir){if(composing||!ST.cur)return;var h=hs(),from=dir<0?h.u:h.r,to=dir<0?h.r:h.u;if(!from.length){toast(dir<0?"没有可撤销的操作":"没有可重做的操作");return}
 var s=from.pop();to.push(h.cur);h.cur=s;h.g=0;var sc=$("sc"),top=sc.scrollTop;buildDoc(ST.kind,JSON.parse(s.j),curDoc());docGen++;still();fixDoc();sc.scrollTop=top;if(s.c)setCaret(s.c);mark(curP());dirty()}
/* 保证每个块都是干净的 <p data-t data-ph>：去掉浏览器擅自生成的 div/br/span/行内样式，空行保留占位 */
function fixDoc(){if(ST.kind!="script")return;var sel=getSelection(),an=sel.anchorNode,ao=sel.anchorOffset,had=an&&pa.contains(an);
 [].slice.call(pa.childNodes).forEach(function(n){
  if(n.nodeType==1&&n.tagName=="P")return;
  if(n.nodeType==1&&n.tagName=="DIV"){var p=document.createElement("p");while(n.firstChild)p.appendChild(n.firstChild);pa.replaceChild(p,n);return}
  if(n.nodeType==3&&n.data.trim()){var q=document.createElement("p");pa.replaceChild(q,n);q.appendChild(n);return}
  n.remove()});
 [].forEach.call(pa.children,function(p){var el;while((el=p.querySelector("*:not(br)"))){while(el.firstChild)el.parentNode.insertBefore(el.firstChild,el);el.remove()}
  [].forEach.call(p.querySelectorAll("br"),function(b){b.remove()});
  [].slice.call(p.attributes).forEach(function(a){if(!/^(data-t|data-ph|data-n|style|contenteditable)$/.test(a.name))p.removeAttribute(a.name)});
  var t=p.dataset.t||"";if(!TYPES[t]){delete p.dataset.t;t=""}if(p.dataset.ph!=PH[t])p.dataset.ph=PH[t];
  if(t=="pb"){if(p.firstChild)p.textContent="";if(p.getAttribute("contenteditable")!="false")p.setAttribute("contenteditable","false")}else if(p.hasAttribute("contenteditable"))p.removeAttribute("contenteditable")});
 if(!pa.children.length){var np=mkP("","");pa.appendChild(np);setCaret({i:0,o:0});return}
 if(had&&an.nodeType==3&&pa.contains(an)&&(sel.anchorNode!==an||sel.anchorOffset!==ao)){var r=document.createRange();r.setStart(an,Math.min(ao,an.data.length));r.collapse(true);sel.removeAllRanges();sel.addRange(r)}}
/* 替代 execCommand("insertText")：Range 实现；撤销由上面的快照历史接管 */
function delSel(){var s=getSelection();if(!s.rangeCount)return;var r=s.getRangeAt(0);if(r.collapsed)return;var a=unitOf(r.startContainer),b=unitOf(r.endContainer);r.deleteContents();
 if(ST.kind=="script"&&a&&b&&a!==b&&a.isConnected&&b.isConnected){while(b.firstChild)a.appendChild(b.firstChild);b.remove()}}
function insText(text){var s=getSelection();if(!s.rangeCount)return false;var r=s.getRangeAt(0);if(!pa.contains(r.commonAncestorContainer))return false;
 var u=unitOf(r.startContainer),board=ST.kind!="script";if(!u||(board&&u!==unitOf(r.endContainer)))return false;
 text=clean(text).replace(/\r\n?/g,"\n");if(!board)text=text.replace(/\n/g," ");
 delSel();r=s.getRangeAt(0);r.collapse(true);
 text.split("\n").forEach(function(ln,i){if(i){var br=document.createElement("br");r.insertNode(br);r.setStartAfter(br);r.collapse(true)}if(ln){var n=document.createTextNode(ln);r.insertNode(n);r.setStartAfter(n);r.collapse(true)}});
 s.removeAllRanges();s.addRange(r);return true}
function split(p,k){var s=getSelection(),r=s.getRangeAt(0);if(!r.collapsed)delSel(),r=s.getRangeAt(0);
 var tl=document.createRange();tl.setStart(r.endContainer,r.endOffset);tl.setEnd(p,p.childNodes.length);var fr=tl.extractContents(),has=fr.textContent.length>0,t=p.dataset.t||"";
 var n=mkP(k===undefined?(has?t:NEXT[t]):k,"");if(has)n.appendChild(fr);p.after(n);var c=document.createRange();c.setStart(n,0);c.collapse(true);s.removeAllRanges();s.addRange(c);return n}
function doEnter(p,shift){if(ST.kind!="script")return;var n=split(p,shift?(p.dataset.t||""):undefined);fixDoc();reflow(true);mark(n);cen(n);record(false);dirty()}
function pasteScript(text){var ls=text.split("\n");ls.forEach(function(l,i){if(i){var cur=curP();if(!cur)return;split(cur,(cur.dataset.t||"")=="d"?"d":"")}insText(l)});fixDoc()}
function afterInput(group){if(composing)return;fixDoc();record(group!==false);dirty()}
var ime=function(e){return composing||e.isComposing||e.keyCode===229};
pa.addEventListener("compositionstart",function(){composing=true});
pa.addEventListener("compositionend",function(){composing=false;afterInput(true)});
pa.addEventListener("input",function(e){if(composing||e.isComposing)return;afterInput(true)});
pa.addEventListener("beforeinput",function(e){var t=e.inputType||"";
 if(/^format/.test(t)||t=="insertFromDrop"||t=="insertFromYank"){e.preventDefault();return}
 if(t=="historyUndo"||t=="historyRedo"){e.preventDefault();hist(t=="historyUndo"?-1:1);return}
 if(ST.kind!="script"){var s=getSelection();if(s.rangeCount&&!s.isCollapsed&&/^(insert|delete)/.test(t)){var r=s.getRangeAt(0);if(unitOf(r.startContainer)!==unitOf(r.endContainer)){e.preventDefault();return}}}
 else if((t=="insertParagraph"||t=="insertLineBreak")&&!composing&&!e.isComposing){e.preventDefault();var p=curP();if(p)doEnter(p,t=="insertLineBreak")}});
pa.addEventListener("drop",function(e){e.preventDefault()});
function syncMobileEditorHeadings(){var editor=$("pa");if(!editor)return;var mobile=window.matchMedia&&window.matchMedia("(max-width: 760px)").matches;editor.querySelectorAll("h1,h2,h3,h4,[data-section-heading],.material-section-title").forEach(function(node){if(mobile){if(node.getAttribute("data-mobile-heading-lock")!=="1")node.setAttribute("data-mobile-heading-original",node.hasAttribute("contenteditable")?node.getAttribute("contenteditable"):"__unset");node.setAttribute("contenteditable","false");node.setAttribute("data-mobile-heading-lock","1")}else if(node.getAttribute("data-mobile-heading-lock")==="1"){var original=node.getAttribute("data-mobile-heading-original");if(original==="__unset")node.removeAttribute("contenteditable");else if(original!==null)node.setAttribute("contenteditable",original);node.removeAttribute("data-mobile-heading-original");node.removeAttribute("data-mobile-heading-lock")}})}
syncMobileEditorHeadings();window.addEventListener("resize",syncMobileEditorHeadings,{passive:true});if(window.MutationObserver){new MutationObserver(syncMobileEditorHeadings).observe($("pa"),{childList:true,subtree:true})}
pa.addEventListener("paste",function(e){e.preventDefault();var t=clean((e.clipboardData||window.clipboardData).getData("text/plain")).replace(/\r\n?/g,"\n");if(!t)return;
 if(ST.kind=="script")pasteScript(t);else insText(t);afterInput(false)});
function curP(){var s=getSelection();if(!s.anchorNode||!pa.contains(s.anchorNode))return null;var n=s.anchorNode.nodeType==3?s.anchorNode.parentNode:s.anchorNode;return n.closest("p")}
function setT(p,k){if(!p||p.dataset.t=="pb")return;if(k)p.dataset.t=k;else delete p.dataset.t;p.dataset.ph=PH[k||""];mark(p);record(false);dirty()}
function mark(p){if(ST.kind!="script"){$("ft").textContent="结构化材料";return}if(!p)return;var k=p.dataset.t||"";[].forEach.call(tb.children,function(b){if(b.dataset.k!=null)b.classList.toggle("on",b.dataset.k==k)});
 var s=p;while(s&&!s.dataset.n)s=s.previousElementSibling;var n=s?s.dataset.n:"",m=[].indexOf.call(pa.children,p)+1,pg=pageOf(p);
 $("ft").textContent=(T.filter(function(t){return t[1]==k})[0]||["动作"])[0]+" · "+(n?SCRIPT_ACTIVE.segmentLabel+" "+n+" · ":"")+(SCRIPT_ACTIVE.paged?"第 "+pg+" / "+(ST.pages||1)+" 页 · ":"")+"第 "+m+" 行";hiPane(n,pg);asst(p)}
document.addEventListener("selectionchange",function(){mark(curP())});
function isStoryboardDoc(d){return d.kind==="storyboard"||d.materialType==="分镜头创作"||d.name.indexOf("分镜头创作")>=0||d.name.indexOf("分镜头脚本")>=0}
function openP(p,preferredId){
 ST.proj=p;ST.cur=null;$("et").textContent=p.title;$("ec").textContent=p.type+" · "+p.status;$("s-edit").classList.remove("noside","panel-open");
 A().docs.list(p.id).then(function(ds){
  var persisted=ds.slice(),templates=(ds.availableTemplates||[]),virtual=templates.filter(function(template){return!persisted.some(function(d){return d.materialType===template.name||d.name===template.name})}).map(function(template){return{id:"template:"+encodeURIComponent(template.name),name:template.name,hint:template.hint,group:A().materialGroup(template.name),kind:template.renderer,renderer:template.renderer,templateId:template.name,status:0,materialType:template.name,virtual:true}});
  ST.docs=persisted.concat(virtual);
  var visible=p.type==="纪录片"?ST.docs:ST.docs.filter(function(d){return!isStoryboardDoc(d)}),g="",h="";
  if(!visible.length)h='<div class="mute" style="padding:18px 10px">暂无其他创作材料</div>';
  visible.forEach(function(d){if(d.group!==g){g=d.group;h+='<div class="gp">'+esc(g)+'</div>'}h+='<button class="mt" data-st="'+d.status+'" data-id="'+esc(d.id)+'" '+(d.virtual?'data-virtual="true"':'')+'><b>'+esc(d.name)+'</b><small>'+esc(d.hint)+'</small></button>'});
  $("mats").innerHTML='<i class="hl" id="hl"></i>'+h;
  go("s-edit",function(){if(visible.length)loadDoc((preferredId&&visible.some(function(d){return d.id===preferredId})?preferredId:visible[0].id),true);else{ST.cur=null;ST.kind="";pa.contentEditable="false";pa.className="paper board";pa.innerHTML="<h2>暂无创作材料</h2><p>该项目当前没有可编辑材料。</p>"}});tabP("scn")
 }).catch(function(e){toast("材料目录加载失败："+e.message)})
}
$("mats").onclick=function(e){var m=e.target.closest(".mt");if(m&&m.dataset.id&&m.dataset.id!=ST.cur){if(m.dataset.virtual==="true"&&quotaIsFull()){showQuotaNotice();return}flush().then(function(){loadDoc(m.dataset.id)}).catch(function(){toast("当前材料尚未同步成功，已保留本地草稿")})}};
function loadDoc(id,first){
 var d=ST.docs.filter(function(x){return x.id==id})[0];if(!d)return;
 ST.cur=id;ST.materialVirtual=!!d.virtual;ST.hasPersistedContent=false;saveWorkspaceRoute("s-edit");ST.kind=d.kind||id;$("pgs").classList.add("cut");[].forEach.call($("mats").querySelectorAll(".mt"),function(b){b.classList.toggle("on",b.dataset.id==id)});var hb=$("mats").querySelector(".mt.on"),hh=$("hl");if(hb&&hh){hh.style.height=hb.offsetHeight+"px";hh.style.transform="translateY("+hb.offsetTop+"px)"}
 var done=function(r){
  var k=d.kind||id;ST.kind=k;ST.rev=r.rev||0;if(k==="script")configureScriptFormat(ST.proj.type);pa.className="paper"+(k==="script"?" script":" board");pa.contentEditable="true";tb.hidden=k!=="script";
  var m=null;try{m=r.content?sane(k,r.content):(r.html?legacy(k,r.html):null)}catch(x){m=null}
  ST.hasPersistedContent=!!(!d.virtual&&m&&modelHasContent(m));
  buildDoc(k,m,d);docGen++;fixDoc();pa.style.minHeight="";var isS=k==="script",paged=isS&&SCRIPT_ACTIVE.paged;$("pgs").hidden=!paged;$("addpg").hidden=!paged;if(isS&&paged)reflow(true);else{ST.pages=1;$("fp").textContent="";}
  $("pgs").classList.remove("cut");$("sc").scrollTop=0;pa.querySelectorAll(".it,.fd,.sy").forEach(function(e,i){e.style.setProperty("--i",Math.min(i,14))});ST.ap=0;stats();scenes();asst(null);mark(null);var h=hs();h.cur=snap();h.g=0;
  var draft=SW_STORAGE.getItem("sw_draft_"+ST.proj.id+":"+ST.cur);
  if(draft){try{var saved=JSON.parse(draft);if(saved&&saved.content&&saved.at>Date.parse(r.updatedAt||0)){buildDoc(ST.kind,sane(ST.kind,saved.content),d);fixDoc();h.cur=snap();dirty();toast("已恢复上次未同步的本地草稿")}}catch(_){}}
 };
 var fetchDoc=function(){if(d.virtual){done({rev:0,updatedAt:null,content:null});return}A().docs.get(ST.proj.id,id).then(done).catch(function(e){pa.classList.remove("cut");setS("error","材料读取失败");toast("材料读取失败："+e.message)})};
 if(first){pa.classList.add("cut");fetchDoc()}else{pa.classList.add("cut");setTimeout(fetchDoc,300)}
}
function body(){return readModel(ST.kind,pa)}
var tl,ts,flushPromise=null;function setS(s,t){var e=$("st");e.dataset.s=s;e.lastChild.textContent=t;document.dispatchEvent(new CustomEvent("sw:sync",{detail:{state:s}}))}
function modelHasContent(model){
 if(!model||typeof model!=="object")return false;
 if(model.k==="script"&&Array.isArray(model.b))return model.b.some(function(block){return Array.isArray(block)&&String(block[1]||"").trim().length>0});
 function hasValue(value){if(typeof value==="string")return value.trim().length>0;if(Array.isArray(value))return value.some(hasValue);if(value&&typeof value==="object")return Object.keys(value).some(function(key){return hasValue(value[key])});return false}
 return hasValue(model.f||[])||hasValue(model.l||[])
}
function dirty(){
 if(ST.proj&&ST.cur){
  var current=body(),key="sw_draft_"+ST.proj.id+":"+ST.cur;
  if(!modelHasContent(current)&&!ST.hasPersistedContent){SW_STORAGE.removeItem(key);clearTimeout(ts);setS("synced","尚无填写内容，不保存空白模板");stats();return}
  try{SW_STORAGE.setItem(key,JSON.stringify({content:current,at:Date.now()}))}catch(_){}
 }
 setS("local","已保存在本机，等待云端同步");stats();clearTimeout(ts);ts=setTimeout(flush,CLOUD_SAVE_DEBOUNCE_MS)
}
function flush(options){
 options=options||{};
 clearTimeout(ts);ts=null;
 if(!ST.proj||!ST.cur)return Promise.resolve();
 if(flushPromise)return flushPromise;
 if($("st").dataset.s!=="local")return Promise.resolve();
 var projectId=ST.proj.id,materialId=ST.cur,current=body(),currentJson=JSON.stringify(current),virtualId=ST.cur,isVirtual=!!ST.materialVirtual;
 if(!modelHasContent(current)&&!ST.hasPersistedContent){SW_STORAGE.removeItem("sw_draft_"+projectId+":"+materialId);setS("synced","尚无填写内容，不保存空白模板");return Promise.resolve(false)}
 setS("syncing","正在同步云端…");
 if(isVirtual&&quotaIsFull()){showQuotaNotice();setS("error","项目名额已用完");return Promise.resolve(false)}
 var keepalive=!!options.keepalive&&keepaliveSafe(currentJson);
 var persist=isVirtual?A().docs.create(projectId,{materialType:curDoc().materialType,title:curDoc().name,content:current},{keepalive:keepalive}).then(function(created){
  var doc=curDoc(),oldKey="sw_draft_"+projectId+":"+virtualId;
  if(doc){doc.id=created.id;doc.virtual=false;doc.updatedAt=created.updatedAt;doc.status=1}
  ST.cur=created.id;ST.materialVirtual=false;ST.hasPersistedContent=true;ST.rev=Date.parse(created.updatedAt)||Date.now();
  var pendingDraft=SW_STORAGE.getItem(oldKey);if(pendingDraft)SW_STORAGE.setItem("sw_draft_"+projectId+":"+created.id,pendingDraft);SW_STORAGE.removeItem(oldKey);saveWorkspaceRoute("s-edit");
  var button=$("mats").querySelector('[data-id="'+virtualId+'"]');if(button){button.dataset.id=created.id;button.dataset.st=1;button.removeAttribute("data-virtual")}
  return{id:created.id,rev:ST.rev,updatedAt:created.updatedAt}
 }):A().docs.save(projectId,materialId,{content:current,rev:ST.rev},{keepalive:keepalive});
 flushPromise=persist.then(function(r){
  if(!ST.proj||ST.proj.id!==projectId||(!isVirtual&&ST.cur!==materialId))return;
  ST.rev=r.rev||ST.rev;
  if(JSON.stringify(body())!==currentJson){
   ST.hasPersistedContent=modelHasContent(current);
   setS("local","本机已保存，新内容等待云端同步");
   return;
  }
  ST.hasPersistedContent=modelHasContent(current);setS("synced",ST.hasPersistedContent?"已同步至云端":"内容已清空");
  var key="sw_draft_"+projectId+":"+ST.cur;
  try{var saved=JSON.parse(SW_STORAGE.getItem(key)||"null");if(saved&&JSON.stringify(saved.content)===currentJson)SW_STORAGE.removeItem(key)}catch(_){}
  var m=ST.docs.filter(function(x){return x.id===ST.cur})[0];if(m){m.status=ST.hasPersistedContent?1:0;m.updatedAt=r.updatedAt||m.updatedAt}
  var button=$("mats").querySelector('[data-id="'+ST.cur+'"]');if(button)button.dataset.st=ST.hasPersistedContent?1:0
 }).catch(function(x){
  if(ST.proj&&ST.proj.id===projectId&&(ST.cur===materialId||isVirtual)){if(x.conflict)setS("conflict","版本冲突，本机草稿已保留");else setS("error","云端同步失败，本机草稿已保留")}
  throw x
 }).then(function(result){
  flushPromise=null;
  if($("st").dataset.s==="local"&&!ts)ts=setTimeout(flush,CLOUD_SAVE_DEBOUNCE_MS);
  return result
 },function(error){flushPromise=null;throw error});
 return flushPromise
}
$("st").onclick=function(){
 var state=this.dataset.s;
 if(state==="error"){setS("local","已保存在本机，等待云端同步");flush().catch(function(){})}
 if(state==="conflict"){
  modal('<h3>检测到版本冲突</h3><p class="mute">服务器上的材料已被其他位置更新。本地草稿仍保存在当前浏览器中，平台不会自动覆盖服务器版本。</p><button class="btn" id="keep-local">导出本地草稿</button><button class="btn pri" id="load-cloud" style="margin-left:8px">放弃本地草稿并载入云端版本</button>');
  $("keep-local").onclick=function(){var v=SW_STORAGE.getItem("sw_draft_"+ST.proj.id+":"+ST.cur);if(v){var a=document.createElement("a"),u=URL.createObjectURL(new Blob([v],{type:"application/json"}));a.href=u;a.download="本地草稿.json";a.click();URL.revokeObjectURL(u)}};
  $("load-cloud").onclick=function(){SW_STORAGE.removeItem("sw_draft_"+ST.proj.id+":"+ST.cur);closeM();setS("synced","读取云端版本");loadDoc(ST.cur,true)}
 }
};
pa.addEventListener("keydown",function(e){if(ime(e))return;var mod=e.metaKey||e.ctrlKey,k=e.key;
 if(mod&&!e.altKey&&(k=="z"||k=="Z")){e.preventDefault();hist(e.shiftKey?1:-1);return}
 if(mod&&(k=="y"||k=="Y")){e.preventDefault();hist(1);return}
 if(mod&&(k=="s"||k=="S")){e.preventDefault();flush();return}
 if(mod&&/^[bBiIuU]$/.test(k)){e.preventDefault();return}
 if(mod&&k=="Enter"){e.preventDefault();e.shiftKey?insertBreak():newScene();return}
 if((k=="Backspace"||k=="Delete")&&!mod&&!e.shiftKey&&getSelection().isCollapsed){var q=curP(),qc=q&&caret();if(qc){var ql=q.textContent.length,pv=q.previousElementSibling,nx=q.nextElementSibling;
  if(k=="Backspace"&&qc.o==0&&pv&&pv.dataset.t=="pb"){e.preventDefault();pv.remove();afterInput(false);return}
  if(k=="Delete"&&qc.o>=ql&&nx&&nx.dataset.t=="pb"){e.preventDefault();nx.remove();afterInput(false);return}}}
 var p=curP();if(!p)return;
 if(k=="Tab"){e.preventDefault();var ks=T.map(function(t){return t[1]}),i=ks.indexOf(p.dataset.t||"");setT(p,ks[(i+(e.shiftKey?ks.length-1:1))%ks.length])}
 else if(k=="Enter"){e.preventDefault();doEnter(p,e.shiftKey)}
 else if(mod&&/^[1-6]$/.test(k)){e.preventDefault();setT(p,T[+k-1][1])}});
function stats(){var c;if(ST.kind==="script")c=Math.max(0,pa.innerText.replace(/\s/g,"").length-hl2());else{c=0;pa.querySelectorAll('[contenteditable="true"],input[data-field],textarea[data-field],select[data-field]').forEach(function(e){var v=e.matches("input,select,textarea")?e.value:e.textContent;c+=String(v||"").replace(/\s/g,"").length})}$("fw").textContent=c+" 字";meter();if(ST.kind=="script"&&SCRIPT_ACTIVE.paged)reflow();else $("fp").textContent=""}
/* 右侧面板 */
function tabP(k){ST.pane=k;[].forEach.call($("pt").children,function(b){b.classList.toggle("on",b.dataset.p==k)});({scn:scenes,pgs:pagesPane,ast:assist,ver:vers})[k]()}
$("pt").onclick=function(e){if(e.target.dataset.p)tabP(e.target.dataset.p)};
function refreshPane(){if(ST.pane=="scn")scenes();else if(ST.pane=="pgs")pagesPane()}
function scenes(){if(ST.pane!="scn")return;var pb=$("pb");if(ST.kind!="script"){pb.innerHTML='<div class="mute">正文单元列表只在“剧本正文”中使用。这份材料按字段填写，内容自动保存。</div>';return}
 var L=sceneList(),g=GEO,n=ST.pages||1,cp=curP(),cs=cp;while(cs&&!cs.dataset.n)cs=cs.previousElementSibling;var cn=cs?cs.dataset.n:"",words=$("fw").textContent.replace(" 字","");
 var h='<div class="kpi"><div><b>'+L.length+'</b>'+SCRIPT_ACTIVE.segmentLabel+'</div>'+(SCRIPT_ACTIVE.paged?'<div><b>'+n+'</b>页</div><div title="按行业惯例 1 页约 1 分钟估算"><b>'+n+'</b>分钟</div>':'<div><b>'+words+'</b>字</div>')+'<div><b>'+words+'</b>字</div></div><div class="acts"><button class="btn" data-sa="end">＋ 在末尾新增'+SCRIPT_ACTIVE.segmentLabel+'</button></div>';
 L.forEach(function(s,i){var fr=Math.max(.1,s.h/g.cw);h+='<div class="scn'+(String(s.n)==cn?" cur":"")+'" data-n="'+s.n+'"><button class="li" data-k="'+i+'"><span class="sn">'+(s.n<10?"0":"")+s.n+'</span><span class="tt">'+esc(s.p.textContent.trim())+'</span><small>第 '+pageOf(s.p)+' 页 · 约 '+fr.toFixed(1)+' 页 · '+s.w+' 字</small></button><button class="scene-add" data-sa="after" data-k="'+i+'" title="在其后新增"+SCRIPT_ACTIVE.segmentLabel>＋</button></div>'});
 if(!L.length)h+='<div class="mute" style="margin-top:14px">还没有'+SCRIPT_ACTIVE.segmentLabel+'。将正文中的一行设为“'+SCRIPT_ACTIVE.segmentLabel+'”（Tab 切换格式），或按 ⌘/Ctrl+Enter 新建一个单元。</div>';
 pb.innerHTML=h}
$("pb").onclick=function(e){var t=e.target,openMaterial=t.closest("[data-open-material]");if(openMaterial&&openMaterial.dataset.openMaterial!==ST.cur){flush().then(function(){loadDoc(openMaterial.dataset.openMaterial)}).catch(function(){toast("当前材料尚未同步成功，已保留本地草稿")});return}var sa=t.closest("[data-sa]");if(sa){newScene(sa.dataset.sa,sa.dataset.k);return}var l=t.closest(".li[data-k]");if(l){var scene=sceneList()[+l.dataset.k];if(scene)focusP(scene.p);return}var pg=t.closest("[data-pg]");if(pg){goPage(+pg.dataset.pg);return}if(t.closest("#pgadd")){addPageEnd();return}if(t.closest("#pgbrk")){insertBreak();return}var download=t.closest("[data-vdownload]");if(download){var id=download.dataset.vdownload;download.disabled=true;A().versions.get(id).then(function(full){var category=full.material_type==="分镜头创作"?"分镜头":"剧本",name=full.version_label&&/^第\d+版\(/.test(full.version_label)?full.version_label:historyRecordName(full,category,full.material_title||"剧本");downloadHistoryRecord(name,{recordName:name,projectTitle:full.project_title,category:category,createdAt:full.created_at,expiresAt:full.expires_at,content:full.content_json,plainText:full.plain_text})}).catch(function(){toast("文件暂时无法下载，请稍后再试。")}).finally(function(){download.disabled=false})}};
function assist(){
 $("pb").innerHTML='<div class="resource-panel-head"><span>WRITING NOTES</span><b>辅助资料</b><p>当前编辑类别的创作提示与结构辅助显示于此。分镜头创作已固定在项目编辑器侧边导航，不再混入各类模板。</p></div>';
 }
function vers(){if(!Array.isArray(ST.docs)||!ST.docs.some(function(doc){return Number(doc.status)>0})){$("pb").innerHTML='<div class="mute">暂时还没有历史版本。保存正文后，就可以在这里下载查看。</div>';return}$("pb").innerHTML='<div class="mute">加载中…</div>';A().versions.list(ST.proj.id).then(function(vs){if(ST.pane!=="ver")return;var doc=ST.docs.find(function(d){return d.id===ST.cur}),title=doc&&doc.name||"剧本";$("pb").innerHTML=vs.length?vs.map(function(v){var name=v.label&&/^第\d+版\(/.test(v.label)?v.label:historyRecordName({revision_number:v.n,created_at:v.at},"剧本",title);return '<div class="li revision-item"><b>'+esc(name)+'</b><small>'+esc(v.note||"历史记录")+'</small><small>保留至 '+(v.expiresAt?fmt(v.expiresAt):"30天")+'</small><div class="revision-actions"><button class="btn" data-vdownload="'+esc(v.id)+'">下载版本</button></div></div>'}).join(""):'<div class="mute">暂时还没有历史版本。保存正文后，就可以在这里下载查看。</div>'}).catch(function(e){$("pb").textContent="历史版本读取失败："+e.message})}
$("hv").onclick=function(){if(matchMedia("(max-width:1000px)").matches)$("s-edit").classList.add("panel-open");else $("s-edit").classList.remove("noside");tabP("ver")};
$("tp").onclick=function(){if(matchMedia("(max-width:1000px)").matches){var opening=!$("s-edit").classList.contains("panel-open");$("s-edit").classList.toggle("panel-open");if(opening)tabP("ast")}else $("s-edit").classList.toggle("noside")};
$("bk").onclick=function(){flush().then(function(){go("s-home",loadHome)}).catch(function(){toast("云端保存失败，已保留本地草稿；请先处理同步状态")})};
$("sv").onclick=function(){
 var message="保存当前版本：\n\n保存当前正文，并为您留存一个可下载的历史版本。\n\n系统最多保留最近2个版本，每个版本保存30天。历史版本可下载查看，不会影响当前正文。\n\n确认保存吗？";
 if(!confirm(message))return;
 flush().then(function(){return A().versions.create(ST.proj.id,{note:ST.docs.filter(function(x){return x.id==ST.cur})[0].name})}).then(function(v){$("cn").textContent=v.label||"历史版本已保存";var c=$("clap");c.classList.remove("go");void c.offsetWidth;c.classList.add("go");setTimeout(function(){c.classList.remove("go")},1900);if(ST.pane=="ver")vers()}).catch(function(e){toast("保存版本失败："+e.message)})
};
$("ex").onclick=function(){
 var choices=ST.kind==="storyboard"?'<button class="on" data-f="csv">CSV 分镜头表（Excel）</button><button data-f="docx">Word（DOCX）</button><button data-f="pdf">PDF 打印稿</button><button data-f="txt">纯文本（TXT）</button>':ST.kind==="script"?'<button class="on" data-f="docx">Word（DOCX）</button><button data-f="pdf">PDF 打印稿</button>'+(['电影','短片','电视剧','网络剧','网络微短剧','动画'].indexOf(ST.proj.type)>=0?'<button data-f="fdx">Final Draft（FDX）</button>':'')+'<button data-f="txt">纯文本（TXT）</button>':'<button class="on" data-f="docx">Word（DOCX）</button><button data-f="pdf">PDF 打印稿</button><button data-f="txt">纯文本（TXT）</button>';
 modal('<h3>导出</h3><label>格式</label><div class="opt" id="of">'+choices+'</div><p class="mute">'+(ST.kind==="script"?esc(ST.proj.type)+"正文按对应类型的单元结构导出；不同项目类型的字段标签与正文提示会保留。":"电影文学剧本采用 A4、宋体正文、小四号、1.5 倍行距、场景标题加粗、页脚居中页码。")+'投稿前请按实际交付要求核对格式。</p><div class="err" id="xe"></div><button class="btn pri" id="xg" style="margin-top:14px">开始导出</button>');
 $("of").onclick=function(e){if(e.target.dataset.f)[].forEach.call(this.children,function(b){b.classList.toggle("on",b===e.target)})};
 $("xg").onclick=function(){var format=$("of").querySelector(".on").dataset.f;this.disabled=true;this.textContent="正在生成…";flush().then(function(){return A().export(ST.proj.id,{format:format})}).then(function(r){closeM();toast(r.printed?"已打开打印窗口，请选择“另存为 PDF”":"文件已生成并开始下载")}).catch(function(x){$("xe").textContent=x.message;$("xg").disabled=false;$("xg").textContent="重试"})}
};
/* ---------- 剧本导入：TXT / FDX / DOCX ---------- */
async function unzipEntry(buffer,wanted){
 var v=new DataView(buffer),end=-1;
 for(var i=buffer.byteLength-22;i>=Math.max(0,buffer.byteLength-65558);i--){if(v.getUint32(i,true)===0x06054b50){end=i;break}}
 if(end<0)throw new Error("文件不是有效的 DOCX 压缩包");
 var count=v.getUint16(end+10,true),p=v.getUint32(end+16,true);
 for(var n=0;n<count;n++){
  if(v.getUint32(p,true)!==0x02014b50)throw new Error("DOCX 文件目录损坏");
  var method=v.getUint16(p+10,true),size=v.getUint32(p+20,true),nl=v.getUint16(p+28,true),el=v.getUint16(p+30,true),cl=v.getUint16(p+32,true),local=v.getUint32(p+42,true);
  var name=new TextDecoder().decode(new Uint8Array(buffer,p+46,nl));
  if(name===wanted){
   var ln=v.getUint16(local+26,true),le=v.getUint16(local+28,true),data=new Uint8Array(buffer,local+30+ln+le,size);
   if(method===0)return new TextDecoder().decode(data);
   if(method===8){if(!window.DecompressionStream)throw new Error("当前浏览器不支持 DOCX 解压，请先另存为 TXT 或 FDX");return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text()}
   throw new Error("DOCX 使用了暂不支持的压缩方式")
  }
  p+=46+nl+el+cl
 }
 throw new Error("DOCX 中没有找到正文内容")
}
function parsePlainScript(text,formatType){
 var cfg=SCRIPT_FORMATS[formatType]||SCRIPT_FORMATS["电影"],unit=cfg.unitKey||"s",type=String(formatType||"电影"),lines=String(text||"").replace(/\r/g,"").split("\n"),out=[],last="",unmapped=0;
 var screenplay=["电影","短片","电视剧","网络剧","网络微短剧","动画"].indexOf(type)>=0;
 var stage=["话剧","戏曲剧本","音乐剧"].indexOf(type)>=0;
 function add(key,value){if(value&&value.trim()){out.push([key,value.trim()]);last=key}}
 function classify(line){
  var m=line.match(/^(动作|现场画面|画面\/行动|画面\/动作|流程\/调度|舞台行动|程式行动|声音事件)\s*[：:]\s*(.*)$/);if(m)return["",m[2]];
  m=line.match(/^(场景|段落|段落\/单元|节目环节|镜头段落|幕\/场|折\/场|场景\/声音段落)\s*[：:]\s*(.*)$/);if(m)return[unit,m[2]];
  m=line.match(/^(人物|角色|采访对象|主持\/嘉宾|出镜人物|人物\/主体|行当人物|角色声部|人物声部)\s*[：:]\s*(.*)$/);if(m)return["c",m[2]];
  m=line.match(/^(对白|同期声\/采访|同期声|采访|现场台词\/指令|口播\/同期声|对白\/口播|唱词\/念白)\s*[：:]\s*(.*)$/);if(m)return["d",m[2]];
  m=line.match(/^(解说\/旁白|解说|旁白|旁白\/内心声|字幕\/屏显|字幕\/屏幕包装|字幕\/品牌信息|歌曲\/唱段|科介\/锣鼓|舞台提示|表演提示)\s*[：:]\s*(.*)$/);if(m)return["b",m[2]];
  m=line.match(/^(资料\/声音提示|音乐\/转场|转场\/音乐|转场\/音乐|声音\/转场|音效\/音乐转场|上下场\/过门|音乐\/转场|转场)\s*[：:]\s*(.*)$/);if(m)return["t",m[2]];
  return null;
 }
 lines.forEach(function(raw){
  var line=raw.trim();if(!line){last="";return}
  var explicit=classify(line);if(explicit){add(explicit[0],explicit[1]);return}
  if(screenplay){
   if(/^(内景|外景|内外景)\s*[·.。]/.test(line)||/^第[一二三四五六七八九十百0-9]+场/.test(line)||/^(INT\.|EXT\.|INT\/EXT\.)/i.test(line)){add(unit,line);return}
   if(/^（.*）$/.test(line)||/^\(.*\)$/.test(line)){add("b",line.replace(/^[（(]|[）)]$/g,""));return}
   if(/^(切至|淡入|淡出|叠化|黑场|转场)/.test(line)){add("t",line);return}
   var speaker=line.match(/^([\u4e00-\u9fa5A-Z][\u4e00-\u9fa5A-Za-z0-9·]{0,11})(?:（(?:画外音|内心|OS|VO)）|\((?:OS|VO)\))?$/),actionLike=/(走|跑|看|转身|推开|拿起|放下|坐下|站起|沉默|突然|此时|镜头|画面|随后|然后|正在|开始|继续|来到|离开|进入|走进|回头|抬头|低头|点头|摇头|微笑|哭|笑|说|问|答|喊|叫)/.test(line);
   if(speaker&&!actionLike&&line.length<=16&&!/[，。！？；：,.!?;:]/.test(line)){add("c",line);return}
   if(last==="c"||last==="b")add("d",line);else add("",line);
   return;
  }
  if(stage){
   if(/^第[一二三四五六七八九十百0-9]+[幕场折]/.test(line)||/^(第一幕|第二幕|第三幕|序幕|尾声|幕间|第.{1,6}场)$/.test(line)){add(unit,line);return}
   if(/^（.*）$/.test(line)||/^\(.*\)$/.test(line)){add("b",line);return}
   if(/^(上场|下场|同上|众人|合唱|[一二三四五六七八九十]+人上)$/.test(line)){add("c",line);return}
   var speaker=line.match(/^([\u4e00-\u9fa5A-Z][\u4e00-\u9fa5A-Za-z0-9·]{0,11})[：:]$/);
   if(speaker){add("c",speaker[1]);return}
   if(last==="c"||last==="b")add("d",line);else unmapped++;
   return;
  }
  /* Documentary, variety, Vlog and commercial scripts are deliberately label-led:
     an unclassified paragraph is not silently dumped into the first field. */
  unmapped++;
 });
 while(out.length&&out[out.length-1][1]==="")out.pop();
 var model={v:2,k:"script",b:out.length?out:[[unit,""]]};
 model.unmappedLines=unmapped;
 return model
}
function docxHasNonTextParts(buffer){
 var view=new DataView(buffer),end=-1;for(var i=buffer.byteLength-22;i>=Math.max(0,buffer.byteLength-65558);i--){if(view.getUint32(i,true)===0x06054b50){end=i;break}}
 if(end<0)throw new Error("文件不是有效的 DOCX 压缩包");
 var count=view.getUint16(end+10,true),offset=view.getUint32(end+16,true),blocked=/^(word\/(media|embeddings|drawings|charts|diagrams|activeX|oleObjects)\/|customXml\/)/i;
 for(var n=0;n<count;n++){if(offset+46>buffer.byteLength||view.getUint32(offset,true)!==0x02014b50)throw new Error("DOCX 文件目录损坏");var nameLength=view.getUint16(offset+28,true),extraLength=view.getUint16(offset+30,true),commentLength=view.getUint16(offset+32,true),name=new TextDecoder().decode(new Uint8Array(buffer,offset+46,nameLength));if(blocked.test(name))return true;offset+=46+nameLength+extraLength+commentLength}
 return false
}
async function parseScriptFile(file){
 var ext=String(file.name||"").split(".").pop().toLowerCase();
 if(ext==="txt"){var plainText=await file.text();if(plainText.indexOf("\u0000")>=0)throw new Error("TXT 文件包含二进制内容，不是纯文本");return parsePlainScript(plainText,ST.proj&&ST.proj.type)}
 if(ext!=="docx")throw new Error("仅支持 Word（DOCX）和纯文本（TXT）文件");
 var buffer=await file.arrayBuffer();if(docxHasNonTextParts(buffer))throw new Error("DOCX 含图片、绘图、嵌入对象或其他非文本资源，请移除后重新导入");
 var xml=await unzipEntry(buffer,"word/document.xml"),doc=new DOMParser().parseFromString(xml,"application/xml");
 if(doc.querySelector("parsererror"))throw new Error("DOCX 正文 XML 无法解析");
 var ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
 for(var forbidden of ["drawing","pict","object","altChunk"]){if(doc.getElementsByTagNameNS(ns,forbidden).length)throw new Error("DOCX 正文含图片或嵌入对象，不支持导入，请先转换为纯文字")}
 var paragraphs=[].slice.call(doc.getElementsByTagNameNS(ns,"p"));
 var texts=paragraphs.map(function(p){return[].slice.call(p.getElementsByTagNameNS(ns,"t")).map(function(t){return t.textContent}).join("")});
 if(texts[1]==="电影文学剧本"){var marker=texts.findIndex(function(t,i){return i>1&&t.trim()==="电影剧本"});if(marker>=0)texts=texts.slice(marker+1)}
 return parsePlainScript(texts.join("\n"),ST.proj&&ST.proj.type)
}
$("im").onclick=function(){$("script-file").click()};
$("script-file").onchange=async function(){
 var file=this.files&&this.files[0];this.value="";if(!file||!ST.proj)return;
 try{
  toast("正在解析剧本…");var model=await parseScriptFile(file),doc=ST.docs.find(function(x){return x.kind==="script"});
  if(!doc){doc=await A().docs.create(ST.proj.id,{materialType:"文学剧本",title:"文学剧本",content:model});ST.docs.push(doc);var b=document.createElement("button");b.className="mt";b.dataset.id=doc.id;b.dataset.st="1";b.innerHTML="<b>文学剧本</b><small>导入的剧本正文</small>";$("mats").appendChild(b)}
  else await A().docs.save(ST.proj.id,doc.id,{content:model,rev:0});
  doc.status=1;doc.virtual=false;toast(model.unmappedLines?"已导入可识别内容；另有 "+model.unmappedLines+" 行无法可靠归类，已留空，请人工核对":"剧本已解析并保存为平台正文格式");
  if(ST.cur!==doc.id)loadDoc(doc.id,true);else{buildDoc("script",model,doc);ST.kind="script";pa.className="paper script";pa.contentEditable="true";tb.hidden=false;fixDoc();reflow(true)}
 }catch(e){toast("导入失败："+e.message)}
};

/* ---------- v3：分材料视图 / 格式辅助 / 质感交互 ---------- */
function hl2(){var a=pa.querySelector("h2"),b=pa.querySelector(".sub");return(a?a.innerText.replace(/\s/g,"").length:0)+(b?b.innerText.replace(/\s/g,"").length:0)}
function F(l,ph,c){return'<div class="fd '+(c||"")+'"><label contenteditable="false" spellcheck="false">'+l+'</label><div contenteditable="true" data-field data-ph="'+ph+'"></div></div>'}
function E(ph,c){return'<div contenteditable="true" data-field class="'+(c||"")+'" data-ph="'+ph+'"></div>'}
function I(l,ph,list,type){return'<div class="fd"><label contenteditable="false" spellcheck="false">'+l+'</label><input class="in" data-field type="'+(type||"text")+'" list="'+list+'" placeholder="'+ph+'"></div>'}
var X='<button class="x" data-x aria-label="删除" title="删除">×</button>';
var TP={song:function(){return '<div class="it song-row">'+X+F("歌曲编号 / 名称","S01 · 歌曲标题")+F("演唱者","独唱 / 重唱 / 合唱及人物")+F("戏剧情境","歌曲发生的事件与人物关系","w")+F("戏剧任务","歌曲带来什么信息、选择或关系变化","w")+F("音乐风格 / 主题","速度、情绪、主题动机与变奏")+F("进入与退出","前奏、尾奏、接入对白或转场")+"</div>"},editsegment:function(){return '<div class="it edit-segment">'+X+F("段落 / 时间码","段落编号或素材时间码")+F("画面内容","本段主要画面与人物行动","w")+F("叙事功能","信息、情绪或人物变化")+F("声音处理","同期声、旁白、音乐与静默")+F("剪辑方式","顺序、交叉、跳切、匹配或转场")+F("预计时长","秒 / 分钟")+"</div>"},thread:function(){return '<div class="it thread-row">'+X+F("线索名称","线索或伏笔")+F("首次出现","集数、场次及具体信息")+F("后续发展","如何被重复、误读或强化","w")+F("关联人物 / 事件","影响哪些人物关系与行动")+F("回收位置","在哪一集、场次揭示或解决")+F("观众认知","观众此时知道什么、误以为什么")+"</div>"},episode:function(){return '<div class="it episode-row">'+X+F("集数","第 01 集")+F("集标题","本集标题")+F("核心事件","本集主要事件与人物行动","w")+F("人物变化","本集结束时人物处境或关系的变化")+F("集尾钩子","悬念、危机或下一集的行动目标")+"</div>"},relation:function(){return '<div class="it relation-row">'+X+F("人物 A","人物姓名")+F("人物 B","人物姓名")+F("关系性质","亲属、利益、情感、敌对、师徒等")+F("关系中的矛盾","双方诉求或认知差异")+F("关系变化","从何种状态走向何种状态")+"</div>"},source:function(){return '<div class="it source-row">'+X+F("资料名称","书名、档案、报道、影像等")+F("作者 / 发布机构","责任者")+F("出处与链接","出版信息、档案号或 URL")+F("时间与版本","形成时间、访问日期、版本")+F("可信度与使用说明","交叉验证、版权与引用边界")+"</div>"},question:function(){return '<div class="it question-row">'+X+F("采访对象 / 主题","对应人物或议题")+F("核心问题","开放式提问，避免诱导")+F("追问方向","事实、细节、时间、因果")+F("需要获得的信息","这组问题要解决什么")+F("现场备注","回应、回避及后续核实")+"</div>"},fact:function(){return '<div class="it fact-row">'+X+F("待核实表述","需要核实的具体事实")+F("当前证据","现有材料与来源")+F("交叉验证","第二来源及核验方式")+F("核查结论","已证实、部分证实、存疑、无法证实")+F("处理记录","修改、删去或保留的理由")+"</div>"},shot:function(){return'<div class="it shot-row"><button class="shot-drag" type="button" aria-label="按住拖动调整镜头顺序" title="按住拖动调整顺序">☰</button><button class="x" data-x aria-label="删除镜头">×</button>'+F("镜号","01-01")+I("时长","秒","shot-durations","number")+I("景别","选择或自填","shot-sizes")+I("运动方式","选择或自填","shot-moves")+F("画面内容","人物动作、构图与画面信息")+I("光线","选择或自填","shot-lights")+I("声音","选择或自填","shot-sounds")+F("备注","")+"</div>"},char:function(){return'<div class="it">'+X+F("姓名 / 身份","人物姓名、年龄、职业及社会身份")+F("外在目标","人物明确想得到或完成什么")+F("内在需求","人物真正需要面对的心理课题")+F("性格与行为习惯","通过行动、语言和选择呈现")+F("经历与秘密","塑造人物的关键往事、隐瞒或创伤")+F("主要阻力","人物自身缺陷、关系压力与外部障碍")+F("人物弧光","开场状态、关键选择与最终变化")+"</div>"},beat:function(){return'<div class="it bt">'+X+E("这个节点发生了什么")+"</div>"},rule:function(){return'<div class="it bt">'+X+E("一条规则")+"</div>"},scene:function(){return'<div class="it sr">'+X+'<span class="no"></span>'+E("场景")+E("人物")+E("事件")+"</div>"},log:function(){var d=new Date();return'<div class="it lg">'+X+'<time contenteditable="true">'+(d.getMonth()+1)+"月"+d.getDate()+"日</time>"+F("这一稿的意图","")+F("结果","")+"</div>"},note:function(){return'<div class="it nt">'+X+E("标签","tg")+E("记点什么：参考片、采风、素材……")+"</div>"},
characterBio:function(){return '<div class="it">'+X+F("姓名 / 身份","人物姓名、年龄、职业及社会身份")+F("成长经历","影响人物性格与选择的关键经历")+F("性格成因与行为习惯","通过具体行为、语言和生活细节呈现")+F("现实处境","人物当前的家庭、职业、关系与社会处境","w")+F("人物欲望与行动目标","人物想得到什么，为此采取什么行动")+F("关键秘密与主要阻力","隐瞒、矛盾、关系压力及现实障碍")+F("人物弧光与命运变化","关键选择如何改变人物及其最终处境")+"</div>"},
coreCharacter:function(){return '<div class="it">'+X+F("身份与现实处境","人物身份、职业、社会位置及当前困境")+F("核心欲望与外在目标","人物明确追求的目标及其迫切性")+F("内在需求","人物需要面对但可能尚未意识到的问题")+F("秘密与关键经历","影响人物选择的往事、隐瞒或创伤")+F("行动策略","人物如何争取目标，惯用什么方法")+F("主要阻力","自身局限、关系压力与外部障碍")+F("人物弧光","从开场状态到最终选择的变化")+"</div>"},
characterDesign:function(){return '<div class="it">'+X+F("角色身份与外形","年龄、身份、体态、服饰及外形特征")+F("性格与行为动机","性格特点如何转化为具体行动")+F("能力与限制","角色能做什么，不能突破什么边界")+F("行为习惯与动作特征","具有辨识度的动作、语言和生活习惯")+F("视觉识别","轮廓、色彩、道具及关键视觉符号")+F("关系与戏剧功能","角色与其他人物的关系及叙事作用")+F("角色变化","故事中角色的选择、成长或命运变化")+"</div>"},
vlogAppearance:function(){return '<div class="it">'+X+F("出镜身份与背景","出镜者身份、职业、经历及与主题的关系")+F("出镜目标与行动","本期出镜者要完成什么，正在做什么")+F("人物关系","与创作者、拍摄对象及其他出镜者的关系")+F("表达方式与行为习惯","语言风格、动作特点及镜头前的自然状态")+F("经历与可呈现细节","能够通过现场行动或讲述呈现的真实经历")+F("拍摄授权与隐私边界","肖像、场地、未成年人及敏感信息的授权边界")+F("出镜风险与变化","可能的拍摄风险，以及人物在本期中的变化")+"</div>"},
sceneOutline:function(){return '<div class="it">'+X+F("场景时空","内外景、地点、时间及空间特征")+F("出场人物","本场出现的人物及其关系")+F("场景任务","本场需要完成的信息、冲突或情节任务")+F("人物行动","人物具体做什么，如何推进场面","w")+F("戏剧变化","场面结束时关系、信息或人物处境发生什么变化")+"</div>"},
musicalScene:function(){return '<div class="it">'+X+F("场次与戏剧情境","场次编号、地点、时间及人物关系")+F("人物行动","本场人物的目标、行动与冲突")+F("歌曲位置","歌曲进入点、演唱人物及前后情境")+F("音乐与戏剧任务","歌曲如何改变信息、关系或人物选择")+F("场次转折","本场结束时发生的戏剧变化及下一场承接")+"</div>"},
seriesBeat:function(){return '<div class="it">'+X+F("阶段 / 集数范围","对应的阶段、集数或主要结构单元")+F("主线事件","主线人物在本阶段的目标与关键行动","w")+F("副线推进","副线人物、关系或并行事件如何发展")+F("人物变化","主要人物的处境、关系与选择发生什么变化")+F("阶段高潮 / 转折","本阶段的关键冲突、高潮及对下一阶段的影响")+"</div>"},
vlogSegment:function(){return '<div class="it">'+X+F("段落名称 / 时长","段落标题、预计时长或时间码")+F("段落任务","本段要交代的信息、行动或情绪","w")+F("画面与行动","人物、地点、动作及现场变化")+F("声音与信息","口播、同期声、环境声及必要字幕")+F("节奏与衔接","剪辑节奏、段落转折及下一段进入")+"</div>"},
varietyGuest:function(){return '<div class="it">'+X+F("嘉宾类型与身份","常驻 / 飞行嘉宾、职业身份及节目定位")+F("关系基础","嘉宾之间既有关系、合作经历或认知差异")+F("互动功能","在节目中承担的任务、关系作用与内容功能")+F("出场安排","参与期数、环节位置及与其他嘉宾的搭配")+F("合作与授权边界","档期、内容边界、肖像及宣传授权")+"</div>"},
adshot:function(){return '<div class="it">'+X+F("镜头编号","镜号及段落编号")+F("时长","镜头时长 / 节奏")+F("景别与运动","景别、机位及运动方式")+F("画面内容与动作","人物动作、构图、产品使用及画面信息","w")+F("产品露出","产品出现时点、方式及信息准确性")+F("光线与色彩","光线、色彩及材质呈现")+F("声音与音乐","对白、口播、音乐、音效及环境声")+F("字幕与执行备注","字幕、屏显、法务信息及拍摄备注")+"</div>"}};
function LS(t,n,lb,ex){var h='<div class="wrap"><div class="lst '+(ex||"")+'">';for(var i=0;i<n;i++)h+=TP[t]();return h+'</div><button class="add" data-add="'+t+'">'+lb+"</button></div>"}
var KIND={pitch:function(){
 var type=ST.proj&&ST.proj.type;
 if(type==="纪录片")return '<div class="g2">'+F("现实议题","具体、可调查、具有现实关联的核心问题","w")+F("观察视角","从谁的经验、行动或处境进入议题")+F("拍摄对象","可持续接触并能呈现议题的人物或群体")+F("现场与事件","能够被观察、记录的行动和现实场景","w")+F("资料与核实路径","档案、数据、采访及交叉验证来源")+F("伦理与拍摄边界","隐私、授权、风险及创作者立场","w")+'</div>';
 if(type==="动画")return '<div class="g2">'+F("核心概念","一句话说明作品最独特的设定与表达","w")+F("世界与规则","故事空间、运行规则及其限制")+F("角色与视觉潜力","角色识别度、动作特征与视觉记忆点")+F("类型与情感体验","观众获得的类型体验和情绪路径")+F("影像形式","二维、三维、定格或混合媒介及理由")+F("制作可行性","美术、技术、周期与制作规模","w")+'</div>';
 if(type==="话剧"||type==="戏曲剧本"||type==="音乐剧")return '<div class="g2">'+F("戏剧命题","作品要追问的核心问题","w")+F("戏剧情境","人物被置于怎样无法回避的处境")+F("核心冲突","人物之间或人物与制度、命运的对抗","w")+F("舞台呈现可能","空间、行动、程式或音乐如何参与叙事")+F("观众体验","现场观看的情绪路径与审美期待")+F("演出条件","演员规模、场地、制作资源及可行性","w")+'</div>';
 if(type==="广播剧")return '<div class="g2">'+F("声音创意","作品最独特的声音叙事设定","w")+F("听觉视角","听众从谁的听觉经验进入故事")+F("人物与声音关系","人物声音特征、关系及辨识方式")+F("声音驱动事件","必须通过声音才能成立的关键事件","w")+F("类型与受众","类型承诺、收听场景及目标听众")+F("制作可行性","演员、场景、拟音、音乐及录音规模")+'</div>';
 if(type==="网络微短剧")return '<div class="g2">'+F("核心设定与类型","一句话说明故事设定及类型吸引力","w")+F("主角目标","主角迫切想要什么，为什么必须现在行动")+F("持续性冲突机制","什么矛盾能够持续推动多集剧情","w")+F("单集钩子机制","如何形成开场抓力、过程反转与集尾悬念")+F("人物关系与反转","关系变化、秘密及信息差")+F("集数与节奏","计划集数、单集时长及阶段高潮")+'</div>';
 if(type==="综艺")return '<div class="g2">'+F("节目定位","节目类型、播出场景与核心受众","w")+F("核心机制","节目如何持续产生内容与变化","w")+F("单期结构","每期主题、环节顺序与节奏")+F("主持与嘉宾关系","主持功能、嘉宾特质及互动关系")+F("观众看点","参与感、悬念、情绪价值与记忆点")+F("制作可行性","场地、嘉宾资源、拍摄周期与预算边界")+'</div>';
 if(type==="Vlog")return '<div class="g2">'+F("栏目定位","账号/栏目主题与目标受众","w")+F("个人视角","创作者从何种经验进入本期主题")+F("本期内容","可真实拍摄的行动、地点与事件","w")+F("叙事路径","开场、行动过程、变化与收束")+F("视听风格","镜头距离、现场声、口播和剪辑节奏")+F("发布策略","时长、平台、标题与封面方向")+'</div>';
 if(type==="广告短片")return '<div class="g2">'+F("品牌与产品","品牌定位、产品事实与核心卖点","w")+F("传播目标","希望目标受众理解、记住或采取什么行动","w")+F("核心创意","以何种故事/视觉概念表达传播主张","w")+F("受众洞察","目标人群、使用场景与真实需求")+F("产品露出","产品出现方式、时点与信息边界")+F("制作交付","片长、平台版本、画幅及审核要求")+'</div>';
 return '<div class="g2">'+F("题材与类型","明确类型、亚类型及作品气质")+F("核心议题","作品真正要讨论的问题")+F("主人公与目标","主角是谁，主动追求什么","w")+F("核心冲突","人物与何种力量持续对抗","w")+F("类型承诺与观众","观众为何观看，期待获得何种体验")+F("独特卖点与可行性","作品差异、制作体量及实现条件","w")+'</div>';
 },
vlogTheme:function(){return '<div class="g2">'+F("本期主题","明确本期要呈现的主题、问题或具体内容","w")+F("进入方式","从人物、事件、地点或一个具体动作切入")+F("观察视角","本期持续跟随谁或什么，从什么位置观察")+F("情绪线","开场到结尾，情绪或认知如何发生变化")+F("结尾落点","最终停留在哪个画面、事实或问题","w")+"</div>"},
projectIdea:function(){return '<div class="g2">'+F("创意来源","从何种观察、经历、素材或问题产生")+F("核心表达","作品最希望传达或追问的内容","w")+F("形式特色","叙事结构、影像形式或表现手法的独特之处")+F("实现路径","人物、场景、素材、制作条件及下一步验证","w")+'</div>'},
programPosition:function(){return '<div class="g2">'+F("节目类型与定位","节目属于何种类型，以什么内容机制形成辨识度")+F("目标观众与观看场景","核心观众是谁，在什么平台、时段和场景观看")+F("核心机制与单期结构","节目如何产生内容变化，每期如何组织环节","w")+F("主持嘉宾关系与核心看点","参与者如何互动，观众持续观看的主要理由","w")+F("制作可行性与差异化定位","与同类节目的区隔，以及资源、周期和制作条件")+'</div>'},
programConcept:function(){return '<div class="g2">'+F("核心创意","用一句话说明节目最独特的创意概念","w")+F("节目机制","节目如何持续产生事件、关系与内容变化","w")+F("参与方式","主持人、嘉宾、选手或观众如何参与")+F("情绪体验","观众在每期获得怎样的情绪起伏与观看体验")+F("可持续性","机制如何支撑多期内容，如何迭代而不重复")+'</div>'},
vlogAccount:function(){return '<div class="g2">'+F("账号 / 栏目主题","账号长期关注的领域、主题与核心内容","w")+F("目标受众","主要面向谁，他们为什么持续观看")+F("内容边界与长期选题范围","选题范围、表达尺度及不涉及的内容")+F("个人视角与辨识度","创作者凭借何种经验、观察或表达形成个人特色","w")+F("内容形态与视听风格","常用内容形态、镜头语言、声音及视觉识别")+F("更新节奏与发布策略","更新频率、单期时长、平台与长期内容来源")+'</div>'},
vlogTopic:function(){return '<div class="g2">'+F("本期选题与具体内容","本期具体要拍摄、记录或讨论什么","w")+F("选题与栏目关联","本期内容如何延续账号主题，同时形成独立看点")+F("创作者视角与选题缘起","选题来自什么现实触发、个人经验或待回答的问题")+F("可拍摄行动与叙事路径","能够实际发生、跟随和记录的行动、场景与变化","w")+F("视听呈现方式","镜头距离、现场声、口播、字幕与剪辑节奏")+F("发布策略与观众看点","平台、标题、封面及观众看完后留下的信息")+'</div>'},
adAudience:function(){return '<div class="g2">'+F("传播目标","本次传播希望实现的具体目标","w")+F("目标人群","核心受众及其真实需求、认知和态度")+F("使用场景","产品 / 服务出现的实际场景与触发时机")+F("行为期待","希望受众看完后理解、记住或采取什么行动","w")+F("衡量指标","播放、互动、转化或认知指标及评估方式")+'</div>'},
adConcept:function(){return '<div class="g2">'+F("创意概念","以何种故事、人物或视觉概念承载传播内容","w")+F("核心主张","整支短片最重要、可被清楚复述的一句话","w")+F("情绪价值","希望受众获得的情绪感受与品牌联想")+F("记忆点","最具辨识度的画面、动作、声音或叙事设计")+F("传播语","片中 / 片尾的核心文案及不同平台表达")+'</div>'},
characterBio:function(){return LS("characterBio",1,"＋ 添加人物小传","cg")},
coreCharacter:function(){return LS("coreCharacter",1,"＋ 添加核心人物","cg")},
characterDesign:function(){return LS("characterDesign",1,"＋ 添加角色","cg")},
vlogAppearance:function(){return LS("vlogAppearance",1,"＋ 添加出镜人物","cg")},
adStoryboard:function(){return LS("adshot",3,"＋ 添加广告镜头","rows")},
programFlow:function(){return '<div class="g2">'+F("环节顺序","按实际录制顺序排列环节及时间码","w")+F("环节时长","单环节时长与总时长")+F("主持人与参与者","主持人、嘉宾、选手及现场关系")+F("规则与任务","目标、规则、胜负/计分判定","w")+F("现场动作与调度","走位、道具、机位、导播提示","w")+F("屏幕包装与声音","字幕、图文包装、音乐、音效及衔接")+'</div>'+LS("beat",2,"＋ 添加流程节点","rows")},
synopsis:function(){var h="";[["起","人物与故事如何开始"],["承","主要矛盾如何持续发展"],["转","关键转折如何改变人物处境"],["合","结局与人物命运如何落定"]].forEach(function(x){h+='<div class="sy"><i contenteditable="false">'+x[0]+"</i>"+E(x[1])+"</div>"});return h+'<div class="meter"><b>0</b> / 300—1500 字<div class="b"><span></span></div></div>'},
logline:function(){return'<div class="g2">'+F("一句话故事","建议 80—120 字，交代主角、目标与核心阻碍","w")+'</div><div class="meter"><b>0</b> / 120 字<div class="b"><span></span></div></div>'},
submission:function(){return'<div class="g2">'+F("投稿梗概（300—500字）","用于投稿材料，交代完整故事与结局","w")+'</div><div class="meter"><b>0</b> / 500 字<div class="b"><span></span></div></div>'},
episodes:function(){var opts="";for(var i=1;i<=100;i++)opts+='<option value="第'+i+'集">第'+i+'集</option>';return'<div class="g2"><div class="fd"><label>集数</label><select data-field class="in">'+opts+'</select></div>'+F("本集标题","本集标题")+F("分集梗概","本集完整故事推进与结尾","w")+F("核心冲突","本集主要矛盾")+F("结尾钩子","推动下一集的悬念")+'</div>'},
storyboard:function(){return'<div class="mute">每行对应一个镜头。景别、运动方式、光线与声音可从常用选项中选择，也可直接输入自定义内容。</div><datalist id="shot-durations"><option value="2"><option value="3"><option value="5"><option value="8"><option value="10"><option value="15"></datalist><datalist id="shot-sizes"><option value="大远景"><option value="远景"><option value="全景"><option value="中景"><option value="近景"><option value="特写"><option value="大特写"></datalist><datalist id="shot-moves"><option value="固定"><option value="推镜头"><option value="拉镜头"><option value="摇镜头"><option value="移镜头"><option value="跟镜头"><option value="升降镜头"><option value="手持"><option value="航拍"></datalist><datalist id="shot-lights"><option value="自然光"><option value="顺光"><option value="逆光"><option value="侧光"><option value="顶光"><option value="底光"><option value="硬光"><option value="柔光"></datalist><datalist id="shot-sounds"><option value="同期对白"><option value="环境声"><option value="音效"><option value="配乐"><option value="画外音"><option value="静默"></datalist>'+LS("shot",3,"＋ 添加镜头","rows")},
chars:function(){return LS("char",1,"＋ 添加人物","cg")},world:function(){return'<div class="g2">'+F("时代与时间规则","年代、历史阶段、时间跨度及时间运行方式")+F("地理与空间","地域、城市、空间层级及关键地点")+F("社会结构","制度、阶层、组织、权力与资源分配","w")+F("文化与日常","语言、习俗、信仰、生活方式与禁忌","w")+F("技术 / 特殊规则","科技水平、超自然规则或行业运行逻辑")+F("规则边界","设定不能突破的限制及其对人物的影响","w")+"</div>"+LS("rule",2,"＋ 添加世界规则")},
outline:function(){var h='<div class="g3">';["第一幕 · 建置","第二幕 · 对抗","第三幕 · 解决"].forEach(function(a){h+='<div class="act"><h4>'+a+"</h4>"+LS("beat",2,"＋ 添加节点")+"</div>"});return h+"</div>"},
beats:function(){return'<div class="syncbar"><button class="btn" data-sync>从剧本正文同步场次</button><span>按场景标题生成分场表，已有同名场景不会重复。</span></div><div class="rh"><span></span><span>场景</span><span>人物</span><span>事件</span></div>'+LS("scene",3,"＋ 添加一场","rows")},
script:function(){return"<p data-t='s' data-ph='场景标题，例如：内景 · 老屋 · 夜'></p><p data-ph='动作与环境描写'></p>"},
relations:function(){return LS("relation",2,"＋ 添加人物关系","cg")},
issue:function(){return '<div class="g2">'+F("核心追问","用一个可被调查、观察或论证的问题表达","w")+F("现实语境","议题发生的社会、历史或行业背景","w")+F("不同立场","相关群体的利益、经验与分歧")+F("创作边界","不预设结论，明确尚待验证之处")+'</div>'+LS("note",1,"＋ 添加关键问题")},
subject:function(){return '<div class="g2">'+F("对象身份与背景","姓名/群体、职业、年龄段及相关经历")+F("入选理由","与核心议题和叙事主线的关系")+F("可拍摄行动","日常工作、关键事件与可观察场景","w")+F("接触与授权","联络方式、拍摄意愿、隐私边界")+F("潜在风险","安全、伦理、利益冲突及保护措施","w")+'</div>'+LS("note",1,"＋ 添加拍摄对象")},
interview:function(){return '<div class="fd"><label>采访目标</label>'+E("本次采访要确认的事实、经历或观点","w")+'</div>'+LS("question",4,"＋ 添加采访问题","cg")},
sources:function(){return '<div class="fd"><label>资料使用原则</label>'+E("说明本项目的史料范围、版本选择与引用规则","w")+'</div>'+LS("source",3,"＋ 添加史料来源","cg")},
factcheck:function(){return LS("fact",3,"＋ 添加核查事项","cg")},
sceneplan:function(){return '<div class="g2">'+F("场景 / 地点","具体地点及空间特征")+F("叙事功能","该场景承担的信息、人物或情绪任务")+F("人物与行动","谁在场、做什么、发生何种变化","w")+F("现场条件","时间、光线、声音、人流及可进入性")+F("拍摄限制","授权、安全、天气、设备及备选方案","w")+'</div>'+LS("note",1,"＋ 添加场景勘察记录")},
shootplan:function(){return '<div class="g2">'+F("拍摄阶段","前期 / 主拍 / 补拍 / 后期补录")+F("计划日期与地点","日期、时段、具体位置")+F("拍摄对象","人物、事件、空间或资料")+F("本次拍摄目标","必须获得的画面、声音和信息","w")+F("人员与资源","导演、摄影、录音、交通、设备")+F("风险与预案","授权、天气、行程、安全及替代方案","w")+'</div>'+LS("note",1,"＋ 添加拍摄任务")},
visual:function(){return '<div class="g2">'+F("整体影像基调","写实、观察式、主观化等及其理由","w")+F("画幅与构图","画幅比例、景别倾向、空间组织")+F("摄影机运动","固定、手持、跟拍、运动镜头的使用原则")+F("光线与色彩","自然光/人工光、色彩关系与变化")+F("视觉参照","影片、摄影作品及具体段落")+F("禁用倾向","明确避免的视觉套路与风格")+'</div>'},
editing:function(){return '<div class="fd"><label>整体剪辑原则</label>'+E("说明叙事视角、时空组织、信息释放与节奏原则","w")+"</div>"+LS("editsegment",3,"＋ 添加剪辑段落","cg")},
operaGenre:function(){return '<div class="g2">'+F("剧种与流派","剧种、地域流派及版本依据")+F("声腔体系","主要声腔、板式及适用场景","w")+F("音乐语言","伴奏编制、节奏特点与锣鼓经")+F("本剧使用原则","传统程式的保留、调整与创新")+'</div>'},
operaSource:function(){return '<div class="g2">'+F("原始题材出处","史籍、民间传说、旧剧目或口述来源","w")+F("历史语境","时代背景、制度、风俗与地域")+F("版本差异","不同记载、剧本或口述版本")+F("改编依据","取舍、虚构及需要注明的边界","w")+'</div>'+LS("source",2,"＋ 添加史料")},
operaRole:function(){return '<div class="g2">'+F("人物姓名与身份","人物身份、社会位置及与主线关系")+F("行当","生旦净丑及具体行当要求")+F("性格与声口","人物气质、语言习惯、唱念特点")+F("身段与程式","适用程式、动作特点与变化")+F("人物弧光","人物在全剧中的选择与转变","w")+'</div>'+LS("char",1,"＋ 添加人物")},
operaStructure:function(){return '<div class="g2">'+F("结构单位","幕 / 折 / 场的划分原则")+F("开端与关目","起势、悬念、误会或核心事件","w")+F("关键转折","人物关系与情节如何变化")+F("高潮与收束","冲突集中点、结局及余韵")+'</div>'+LS("beat",3,"＋ 添加结构节点")},
operaText:function(){return '<div class="g2">'+F("人物 / 行当","演唱或念白的人物")+F("场次 / 情境","发生地点、人物关系与戏剧情境")+F("板式 / 韵律","唱腔板式、押韵与节奏提示")+F("唱词 / 念白正文","保留人物行动、潜台词和戏剧推进","w")+F("表演提示","情绪、气口、动作与衔接","w")+'</div>'},
operaStage:function(){return '<div class="g2">'+F("场次与人物","对应场次、出入场人物")+F("身段程式","程式动作及其戏剧目的","w")+F("舞台调度","走位、上下场、对位和空间关系","w")+F("提示与衔接","锣鼓点、道具、换景及转换提示")+'</div>'+LS("note",1,"＋ 添加舞台提示")},
operaMusic:function(){return '<div class="g2">'+F("唱段位置","对应折 / 场及人物")+F("板式与声腔","采用的板式、声腔及转换")+F("情绪走向","唱段内部的情绪变化")+F("伴奏与锣鼓","配器、锣鼓经及进入退出提示")+F("音乐动机","主题旋律及重复、变奏位置","w")+'</div>'},
stagePlan:function(){return '<div class="g2">'+F("空间与布景","舞台空间、景片、装置与层次","w")+F("人物走位","出入场、站位、移动路线","w")+F("群戏组织","群体行动、视觉焦点与节奏")+F("场面转换","换景、灯光、道具及转场")+F("技术需求","灯光、音响、机械、投影及安全")+'</div>'+LS("note",1,"＋ 添加调度段落")},
musicalConcept:function(){return '<div class="g2">'+F("核心概念","一句话说明作品的独特戏剧构想","w")+F("主题命题","作品真正追问的问题")+F("音乐化理由","哪些情绪或行动必须通过歌曲完成","w")+F("风格参照","音乐类型、时代气质与参考作品")+F("观众体验","希望观众经历的情绪路径")+'</div>'},
songlist:function(){return '<div class="fd"><label>全剧音乐结构</label>'+E("说明主题旋律、重复与变奏如何关联人物和戏剧情境","w")+"</div>"+LS("song",3,"＋ 添加歌曲","cg")},
musicalText:function(){return '<div class="g2">'+F("歌曲名称 / 编号","歌曲标题及顺序")+F("演唱人物","独唱、重唱或合唱")+F("戏剧情境","歌曲发生的具体事件与人物关系","w")+F("歌曲任务","揭示信息、作出选择、改变关系或推进情节","w")+F("歌词正文","按主歌、副歌、桥段等组织歌词文本","w")+F("音乐提示","速度、情绪、节奏与段落提示")+'</div>'},
soundworld:function(){return '<div class="g2">'+F("主要声场","故事空间及其声音特征","w")+F("声音视角","主观听觉、客观环境声及视点变化")+F("声音母题","反复出现并具有叙事意义的声音")+F("静默设计","静默出现的位置及其戏剧作用")+F("空间与距离","远近、遮挡、混响和方位感")+'</div>'},
audioText:function(){return '<div class="g2">'+F("说话者 / 声音来源","人物、旁白、广播或其他声源")+F("声音位置","现场、电话、录音、画外或主观声音")+F("对白 / 旁白正文","口语化、可听性与信息密度","w")+F("表演与节奏","语气、停顿、重音、呼吸和潜台词","w")+F("衔接提示","与音效、音乐及下一段的衔接")+'</div>'},
sounddesign:function(){return '<div class="g2">'+F("声音元素","环境声、动作音效、拟音或音乐")+F("出现位置","对应场次、段落或台词")+F("声音层次","前景、背景、远景及空间位置","w")+F("进入 / 退出","起止点、渐变、切断及转场")+F("叙事功能","交代空间、提示线索或塑造情绪")+'</div>'+LS("note",2,"＋ 添加声音设计项")},
recording:function(){return '<div class="g2">'+F("场景与录音对象","对应地点、人物及录音内容")+F("收音重点","对白、环境底噪、动作声或特殊声源","w")+F("设备与方式","话筒、录音机、备份及监听")+F("现场干扰","噪声、混响、风声及规避方式")+F("文件与备注","命名、格式、备份位置和补录事项","w")+'</div>'},
statement:function(){return '<div class="g2">'+F("创作缘起","选题来源、现实触发点与创作必要性","w")+F("主题表达","希望讨论的问题及表达立场","w")+F("人物与叙事选择","为何采用这些人物、视角和结构")+F("视听 / 舞台形式","形式选择如何服务内容")+F("现实意义与边界","价值指向、伦理考虑及不作出的断言","w")+'</div>'},
seriesPlan:function(){return '<div class="g2">'+F("计划总集数","预计集数及每集时长")+F("单集基本结构","每集开场、推进、转折与结尾的基本规律")+F("全季主线","贯穿全季的核心目标与主要阻碍","w")+F("阶段划分","起步、升级、转折、高潮与收束","w")+F("人物阶段变化","主要人物在不同阶段的关系和处境")+"</div>"+LS("episode",4,"＋ 添加集数规划","cg")},
episodeOutline:function(){return '<div class="fd"><label>全季主线与阶段目标</label>'+E("说明本季核心矛盾、阶段推进及集间承接","w")+"</div>"+LS("episode",4,"＋ 添加分集大纲","cg")},
crossline:function(){return '<div class="fd"><label>全剧线索管理原则</label>'+E("说明伏笔投放、观众认知管理及线索回收原则","w")+"</div>"+LS("thread",3,"＋ 添加跨集线索","cg")},
docOutline:function(){return '<div class="g2">'+F("叙事主线","以人物、行动或问题组织全片","w")+F("开篇进入方式","从何种现场、人物或事件切入")+F("主要段落","按人物行动、事件发展或议题层次组织","w")+F("关键变化","事实、人物处境或观众认知发生何种变化")+F("结尾方向","问题如何落点，保留何种开放性")+F("待补充现场","仍需拍摄、采访或核实的内容","w")+"</div>"+LS("beat",3,"＋ 添加叙事段落")},
audioOutline:function(){return '<div class="g2">'+F("集数 / 场次范围","本段覆盖的集数或场次")+F("声音叙事主线","听众通过什么信息理解故事","w")+F("主要声音事件","对白、旁白、音效、音乐及声音转场","w")+F("悬念与信息释放","何时揭示、隐藏或反转关键信息")+F("段落结尾","本段收束方式及下一段承接")+"</div>"+LS("beat",3,"＋ 添加声音叙事段落")},
stageOutline:function(){return '<div class="g2">'+F("结构单位与划分原则","按序幕、幕、折、场、尾声等实际结构组织，不预设三幕制","w")+F("开端与建置","人物、关系、情境及主要矛盾如何进入","w")+F("各结构单元推进","逐幕 / 折记录事件、人物目标与行动变化","w")+F("关键转折与幕尾","每个结构单元如何改变人物处境") + F("高潮与收束","冲突集中点、结局及余韵","w")+F("人物与主题回响","结构如何承载人物变化与主题表达","w")+'</div>'+LS("beat",3,"＋ 添加结构节点")},
captureList:function(){return '<div class="g2">'+F("采集主题与目标","本次采集要获得的事实、人物经验或叙事信息","w")+F("必拍画面","不可缺少的现场、行动、细节与环境变化","w")+F("现场声 / 同期声","环境声、人物原话、动作声及必要静默")+F("采访 / 口播","对象、问题、口播信息与追问方向")+F("补拍与备选","无法拍摄时的替代素材或后续补拍计划")+F("授权与备份","肖像 / 场地 / 素材授权及文件备份位置","w")+'</div>'+LS("note",2,"＋ 添加采集事项")},
gameDesign:function(){return '<div class="g2">'+F("环节目标","本环节要产生的内容、信息或情绪结果","w")+F("参与者与分组","主持人、嘉宾、选手及分组方式")+F("任务与规则","任务说明、步骤、限制条件及例外情况","w")+F("道具与场地","所需道具、空间、机位及执行条件")+F("判定与反馈","计分、胜负、淘汰或其他结果判定")+F("风险与备选","安全、冷场、超时及规则争议的处理方案","w")+'</div>'+LS("beat",2,"＋ 添加环节节点")},
programEpisode:function(){return '<div class="g2">'+F("单期主题","本期议题、人物或事件及其切入角度","w")+F("内容目标","本期希望观众获得的信息、体验或情绪")+F("主持人与嘉宾","参与者构成、功能分工及互动关系")+F("环节顺序与时长","环节安排、时间分配及衔接方式","w")+F("主要看点","本期最具辨识度的行动、冲突或现场反应")+F("情绪曲线与收束","开场抓力、过程变化及结尾落点","w")+'</div>'},
hostGuest:function(){return '<div class="g2">'+F("角色定位","主持 / 常驻嘉宾 / 飞行嘉宾及节目功能")+F("表达与专业特征","语言风格、知识经验、行动能力及辨识度","w")+F("参与任务","在节目中的职责、任务与边界")+F("互动关系","与主持人、其他嘉宾及参与者的关系","w")+F("现场反应与应变","面对意外、分歧、冷场或突发事件的反应")+F("合作与授权边界","档期、内容边界、肖像及宣传授权")+'</div>'},
adScene:function(){return '<div class="g2">'+F("人物 / 产品主体","出镜人物、产品或品牌主体及其功能")+F("场景与使用情境","产品出现的空间、时间与真实使用场景","w")+F("人物行动与产品关系","动作、使用方式及产品如何进入故事")+F("视觉重点","构图、材质、色彩、细节及记忆点","w")+F("品牌识别与露出","标识、包装、露出时点及画面占比")+F("拍摄条件与限制","场地、演员、产品版本、合规及授权")+'</div>'},
brandInfo:function(){return '<div class="g2">'+F("品牌名称与定位","品牌全称、定位、核心价值及目标人群")+F("产品名称与版本","产品 / 型号 / 规格，确认本次拍摄版本")+F("功能与卖点","经核实的功能、优势及使用方法","w")+F("使用场景与用户需求","真实场景、用户痛点及适用边界")+F("事实依据与禁用表述","检测报告、官方资料、不可使用的绝对化表述","w")+F("素材与权利来源","商标、包装、图片、音乐及授权文件")+'</div>'},
brandPlacement:function(){return '<div class="g2">'+F("露出位置与时点","出现于哪一段 / 镜头，持续多长时间")+F("产品信息","必须准确呈现的型号、功能与关键事实","w")+F("视觉识别","商标、包装、产品外观及清晰度要求")+F("人物使用动作","产品如何被使用，避免不真实或误导性展示")+F("字幕与法务信息","必要说明、限制条件、免责声明及审核要求","w")+F("露出边界","不得出现的场景、表述及竞品信息")+'</div>'},
deliveryPlan:function(){return '<div class="g2">'+F("交付版本与平台","主版、短版、竖版及各平台规格","w")+F("片长与画面规格","时长、画幅、分辨率、帧率及编码")+F("声音与字幕","音轨、响度、字幕语言及文件格式")+F("品牌与版权审核","品牌审核、音乐 / 字体 / 素材及肖像授权","w")+F("交付文件清单","母版、工程文件、字幕、海报及宣传素材")+F("验收节点与责任人","提交时间、验收标准、反馈轮次及负责人","w")+'</div>'+LS("note",2,"＋ 添加交付事项")},revlog:function(){return LS("log",1,"＋ 记录一次改稿","tl")},notes:function(){return'<div class="g2">'+F("采风记录","时间、地点、访谈对象与现场细节","w")+F("参考影片","片名、导演、年份及可借鉴之处")+F("创作资料","史料、图片、链接来源与版权说明","w")+F("待核实事项","需要进一步查证的事实","w")+"</div>"+LS("note",2,"＋ 添加资料卡","mas")},
projectSynopsis:function(){return '<div class="g2">'+F("核心设定","用简洁语言说明故事的基本设定与独特前提","w")+F("主要人物","主要人物的身份、目标及彼此关系")+F("核心矛盾","推动故事发展的主要冲突及其现实阻碍","w")+F("故事走向","故事如何展开、发生何种关键变化并走向结局","w")+'</div>'},
seriesOutline:function(){return '<div class="g2">'+F("全剧主线","贯穿全剧的人物目标、核心行动与主要阻碍","w")+F("副线与关系线","副线人物、关系变化及其与主线的交汇")+F("阶段划分","各阶段的主要事件、推进任务与承接关系","w")+F("人物成长","主要人物在各阶段的处境、选择与变化")+F("终局与主题回响","主线如何收束，人物命运及主题如何落定","w")+'</div>'+LS("seriesBeat",2,"＋ 添加阶段节点","cg")},
sceneOutline:function(){return '<div class="mute">按场次逐项记录时空、出场人物、场景任务、人物行动和戏剧变化。</div>'+LS("sceneOutline",3,"＋ 添加分场","cg")},
musicalSceneOutline:function(){return '<div class="mute">按音乐剧场次组织人物行动、歌曲进入点及场次转折。</div>'+LS("musicalScene",3,"＋ 添加场次","cg")},
varietyGuestRelation:function(){return '<div class="mute">逐组记录常驻与飞行嘉宾之间的关系及节目中的互动功能。</div>'+LS("varietyGuest",2,"＋ 添加嘉宾关系","cg")},
varietyStageVisual:function(){return '<div class="g2">'+F("舞台空间与动线","舞台区域、观众区、出入口及嘉宾行动路线","w")+F("视觉主题与包装","节目主视觉、色彩、字体、屏幕及图文包装")+F("灯光方案","舞台灯光、人物光、氛围光及变化节点")+F("屏幕与图文系统","大屏、字幕条、信息图、计分及现场提示","w")+F("音乐与音效","主题音乐、环节音乐、音效及声音标识")+F("转场与技术需求","场面转换、设备、导播配合及执行限制","w")+'</div>'},
varietyProductionPlan:function(){return '<div class="g2">'+F("机位规划","机位数量、位置、景别分工及运动路线","w")+F("拍摄流程","录制顺序、环节衔接、时间码及现场调度")+F("素材管理","素材分类、备份、命名及交接规则")+F("剪辑结构","正片结构、节奏、重点段落及备用素材","w")+F("包装与交付","字幕、图文、音乐、宣传版及平台规格")+F("执行与风险预案","人员分工、时间控制、突发情况及备选方案","w")+"</div>"+LS("note",1,"＋ 添加执行记录")},
vlogRoute:function(){return '<div class="g2">'+F("地点与空间","具体地点、空间关系及进入条件")+F("行动路线","从哪里出发，依次经过哪些位置","w")+F("时间安排","到达时间、停留时长、光线及拍摄时段")+F("沿途可拍事件","能够观察、跟随或等待的具体行动与变化","w")+F("现场限制与备选","交通、天气、授权、人流及替代路线")+'</div>'+LS("note",1,"＋ 添加路线勘察记录")},
vlogStructure:function(){return '<div class="mute">按视频实际观看顺序安排段落，记录每段的任务、画面、声音和衔接。</div>'+LS("vlogSegment",3,"＋ 添加视频段落","cg")},
vlogPublishing:function(){return '<div class="g2">'+F("标题方向","准确、具体并能体现本期内容的标题","w")+F("发布文案","说明本期内容、人物及观看价值")+F("封面主体","封面人物、地点、动作或关键物件")+F("核心信息","封面和标题需要传达的关键信息","w")+F("平台适配","不同平台的比例、时长、标题及文案调整")+'</div>'},
adStatement:function(){return '<div class="g2">'+F("受众洞察","目标人群的真实需求、态度或行为矛盾","w")+F("创意策略","如何将洞察转化为可执行的传播主张","w")+F("叙事形式","采用何种人物、情节、结构或表达形式")+F("视听表达","画面、声音、节奏及视觉识别如何服务创意")+F("品牌关联","品牌 / 产品如何自然进入故事并建立关联")+'</div>'},
adVisual:function(){return '<div class="g2">'+F("构图与景别","画面构图、景别、主体位置及视觉焦点")+F("人物 / 产品动作","人物行为、产品使用动作及动作逻辑","w")+F("产品细节","材质、功能、细节特写及需要准确呈现的信息")+F("色彩关系","品牌色、场景色及画面色彩层次")+F("光线设计","光线方向、质感、明暗关系及变化")+F("视觉记忆点","最值得观众记住的画面及需要避免的表达")+'</div>'},
adSound:function(){return '<div class="g2">'+F("音乐方向","音乐类型、情绪、节奏及使用位置")+F("声音标识","品牌声音、声音 Logo 或具有辨识度的听觉元素")+F("音效设计","动作音效、环境声及产品使用声音","w")+F("对白与旁白","人物对白、口播、旁白及信息重点")+F("混音与交付","声音层次、响度、音轨及交付规格")+"</div>"+LS("note",2,"＋ 添加声音设计项")}};
function meter(){
 if(!["synopsis","logline","submission"].includes(ST.kind))return;
 var n=0;if(ST.kind==="synopsis")pa.querySelectorAll('.sy [contenteditable="true"]').forEach(function(e){n+=e.textContent.replace(/\s/g,"").length});
 else pa.querySelectorAll('.fd [contenteditable="true"]').forEach(function(e){n+=e.textContent.replace(/\s/g,"").length});
 var m=pa.querySelector(".meter");if(m){m.querySelector("b").textContent=n;var max=ST.kind==="logline"?120:ST.kind==="submission"?500:1500;m.style.setProperty("--w",Math.min(100,n/max*100)+"%")}
}
pa.addEventListener("click",function(e){
 var pbk=e.target.closest("p[data-t=pb]");if(pbk&&ST.kind=="script"){pbk.remove();afterInput(false);toast("已移除分页",{label:"撤销",fn:function(){hist(-1)}});return}
 var syb=e.target.closest("[data-sync]");if(syb){syncScenes(syb);return}
 var b=e.target.closest("[data-add]"),x=e.target.closest("[data-x]");
 if(b){var l=b.parentNode.querySelector(".lst");l.insertAdjacentHTML("beforeend",TP[b.dataset.add]());var n=l.lastElementChild;n.style.setProperty("--i",0);var f=n.querySelector("[contenteditable]");if(f)f.focus();record(false);dirty()}
 if(x){var it=x.closest(".it"),par=it.parentNode,nx=it.nextSibling,g=docGen;it.setAttribute("data-del","");it.style.opacity=0;it.style.transform="scale(.95)";record(false);dirty();
  setTimeout(function(){if(it.hasAttribute("data-del")&&it.parentNode)it.remove()},350);
  toast("已删除一项",{label:"撤销",fn:function(){if(g!==docGen)return;it.removeAttribute("data-del");it.style.opacity="";it.style.transform="";it.style.animation="none";if(!it.isConnected){if(nx&&nx.parentNode===par)par.insertBefore(it,nx);else par.appendChild(it)}record(false);dirty()}})}});
/* 分镜头排序：拖动范围锁定在现有镜头列表内，最多放到当前最后一行之后 */
(function(){
 var active=null,root=$("sb-rows");
 function orderedRows(){return[].slice.call(root.querySelectorAll(".sb-row:not(.sb-dragging)"))}
 function placeAt(y,a){
  var rows=orderedRows();if(!rows.length)return;
  var before=null;
  for(var i=0;i<rows.length;i++){var r=rows[i].getBoundingClientRect();if(y<r.top+r.height/2){before=rows[i];break}}
  if(before){if(a.placeholder!==before.previousElementSibling){before.before(a.placeholder);a.changed=true}}
  else{var last=rows[rows.length-1];if(a.placeholder!==last.nextElementSibling){last.after(a.placeholder);a.changed=true}}
  a.placeholder.classList.add("sb-drop-active");
 }
 function cleanup(a){
  a.row.classList.remove("sb-dragging");a.row.style.left="";a.row.style.top="";a.row.style.width="";a.row.style.height="";a.row.style.transform="";
  a.placeholder.classList.remove("sb-drop-active");
 }
 function finish(e){
  if(!active||e.pointerId!==active.id)return;
  var a=active;active=null;
  if(e.type==="pointercancel"){
   var current=orderedRows();
   if(a.originalIndex>=current.length)root.appendChild(a.placeholder);else root.insertBefore(a.placeholder,current[a.originalIndex]);
   a.changed=false;
  }
  if(a.placeholder.parentNode)a.placeholder.replaceWith(a.row);
  cleanup(a);
  if(a.handle.hasPointerCapture&&a.handle.hasPointerCapture(e.pointerId))try{a.handle.releasePointerCapture(e.pointerId)}catch(_){}
  if(a.changed){
   SB.shots=[].slice.call(root.querySelectorAll(".sb-row")).map(function(row){return{type:row.dataset.kind,values:[].slice.call(row.querySelectorAll("input,textarea")).map(function(el){return el.value})}});
   sbRenumberShots();sbRender();sbQueueSave();sbStatus("场次与镜头顺序已更新，正在保存…");
  }
 }
 root.addEventListener("pointerdown",function(e){
  var handle=e.target.closest(".sb-drag-handle");if(!handle||active)return;
  var row=handle.closest(".sb-row");if(!row)return;
  var rows=[].slice.call(root.querySelectorAll(".sb-row")),originalIndex=rows.indexOf(row),rect=row.getBoundingClientRect();
  var ph=document.createElement("div");ph.className="sb-drop-placeholder";ph.style.height=rect.height+"px";ph.style.width=rect.width+"px";
  row.parentNode.insertBefore(ph,row);
  active={row:row,handle:handle,placeholder:ph,id:e.pointerId,offsetY:e.clientY-rect.top,offsetX:e.clientX-rect.left,width:rect.width,height:rect.height,originalIndex:originalIndex,changed:false};
  row.classList.add("sb-dragging");row.style.left=rect.left+"px";row.style.top=rect.top+"px";row.style.width=rect.width+"px";row.style.height=rect.height+"px";
  try{handle.setPointerCapture(e.pointerId)}catch(_){}
  e.preventDefault();
 });
 document.addEventListener("pointermove",function(e){
  if(!active||e.pointerId!==active.id)return;
  var a=active,rows=orderedRows();if(!rows.length)return;
  var first=rows[0].getBoundingClientRect(),last=rows[rows.length-1].getBoundingClientRect(),rootRect=root.getBoundingClientRect();
  var minTop=first.top,maxTop=Math.max(minTop,last.bottom-a.height);
  var top=Math.max(minTop,Math.min(maxTop,e.clientY-a.offsetY));
  var minLeft=rootRect.left,maxLeft=Math.max(minLeft,rootRect.right-a.width);
  var left=Math.max(minLeft,Math.min(maxLeft,e.clientX-a.offsetX));
  a.row.style.top=top+"px";a.row.style.left=left+"px";
  placeAt(Math.max(first.top,Math.min(last.bottom,e.clientY)),a);
 });
 document.addEventListener("pointerup",finish);document.addEventListener("pointercancel",finish);
})();
function parts(t){var o={0:0,1:0,2:0};t.split("·").map(function(x){return x.trim()}).filter(Boolean).forEach(function(x){if(/^(内景|外景|内外景)$/.test(x))o[0]=x;else if(/^(日|夜|晨|黄昏|清晨|傍晚|凌晨)$/.test(x))o[2]=x;else o[1]=x});return o}
function scn(p,i,v){var o=parts(p.textContent);o[i]=v;p.textContent=[o[0],o[1],o[2]].filter(Boolean).join(" · ")}
function cen(p){var c=$("sc"),a=p.getBoundingClientRect(),b=c.getBoundingClientRect();c.scrollBy({top:a.top-b.top-b.height/2+a.height/2,behavior:"smooth"})}
function focusP(p){reflow(true);var r=document.createRange();r.selectNodeContents(p);r.collapse(false);var s=getSelection();pa.focus();s.removeAllRanges();s.addRange(r);mark(p);cen(p);p.classList.remove("pls");void p.offsetWidth;p.classList.add("pls")}
function tbClick(k){if(ST.kind!="script")return;var p=curP()||[].filter.call(pa.children,function(x){return x.dataset.t!="pb"}).pop();if(!p)return;if(p.textContent.trim()&&(p.dataset.t||"")!=k){var n=mkP(k,"");p.after(n);p=n;record(false);dirty()}else setT(p,k);ST.ap=0;focusP(p)}
function asst(p){
 var a=$("asl");if(ST.kind!=="script"){a.innerHTML="";a.style.display="none";ST.ap=null;return}
 a.style.display="flex";var t=p?p.dataset.t||"":"";
 if(SCRIPT_ACTIVE!==SCRIPT_FORMATS["电影"]&&SCRIPT_ACTIVE!==SCRIPT_FORMATS["短片"]&&SCRIPT_ACTIVE!==SCRIPT_FORMATS["电视剧"]&&SCRIPT_ACTIVE!==SCRIPT_FORMATS["网络剧"]&&SCRIPT_ACTIVE!==SCRIPT_FORMATS["网络微短剧"]&&SCRIPT_ACTIVE!==SCRIPT_FORMATS["动画"]){
  if(ST.ap===p&&a.dataset.k===t)return;ST.ap=p;a.dataset.k=t;
  var index=t===(SCRIPT_ACTIVE.unitKey||"s")?1:{"":0,c:2,d:3,b:4,t:5}[t],hint=SCRIPT_ACTIVE.hints[index==null?0:index],examples={
   "纪录片":["观察现场","人物行动","采访提问","同期声原话","解说信息","档案出处"],
   "综艺":["流程节点","环节任务","主持串词","嘉宾指令","屏幕字幕","音乐起落"],
   "Vlog":["画面细节","镜头段落","出镜者","口播句子","地点字幕","环境声"],
   "广告短片":["产品特写","镜头任务","出镜主体","核心口播","品牌信息","音效强调"],
   "话剧":["舞台行动","幕场任务","人物出入","对白节奏","灯光/音响","音乐转场"],
   "戏曲剧本":["程式动作","折场提示","行当声口","唱念节奏","科介锣鼓","上下场过门"],
   "音乐剧":["舞台行动","幕场结构","角色行动","对白","唱段进入","音乐动机"],
   "广播剧":["声音事件","声音段落","人物声部","对白","旁白","声场转场"]
  }[ST.proj.type]||[];
  var s="<span>"+hint+"</span>";(examples[index==null?0:index]?[examples[index==null?0:index]]:[]).forEach(function(v){s+='<button class="chip" data-k="a" data-v="'+esc(v)+'">'+v+"</button>"});a.innerHTML=s;return;
 }
 if(ST.ap===p&&a.dataset.k===t)return;ST.ap=p;a.dataset.k=t;var g=[],h;
 if(t===(SCRIPT_ACTIVE.unitKey||"s")){h=SCRIPT_ACTIVE.segmentLabel+" · 点选即可组合";var L=[];pa.querySelectorAll("p[data-t="+(SCRIPT_ACTIVE.unitKey||"s")+"]").forEach(function(x){var l=parts(x.textContent)[1];if(l&&L.indexOf(l)<0)L.push(l)});g=[["io",["内景","外景","内外景"]],["tm",["日","夜","晨","黄昏"]],["lc",L.slice(0,6)]]}
 else if(t==="c"){var N=[];pa.querySelectorAll("p[data-t=c]").forEach(function(x){var n=x.textContent.trim();if(n&&N.indexOf(n)<0&&x!==p)N.push(n)});g=[["c",N.slice(0,8)]];h=N.length?"人物 · 点选已出场人物，Enter 后接对白":"人物 · 直接输入姓名，Enter 后接对白"}
 else if(t==="d"){var w="",q=p&&p.previousElementSibling;while(q&&!w){if(q.dataset.t==="c")w=q.textContent.trim();q=q.previousElementSibling}h="对白 · "+(w||"未指定人物")+" 说";g=[["a",["……","——","？","！"]]]}
 else if(t==="b"){h="括号 · 表演提示";g=[["b",["低声","冷笑","迟疑","画外音","对自己","看向别处"]]]}
 else if(t==="t"){h="转场";g=[["t",["切至","淡入","淡出","叠化","闪回","黑场"]]]}
 else{h="动作 · 常用起笔";g=[["a",["沉默片刻","转身","走向","看向","推开门","点燃一支烟"]]]}
 var out="<span>"+h+"</span>",i=0;g.forEach(function(x){x[1].forEach(function(v){out+='<button class="chip" style="--i:'+i+++'" data-k="'+x[0]+'" data-v="'+v+'">'+v+"</button>"});out+='<span class="vs"></span>'});a.innerHTML=out
}
$("asl").onmousedown=function(e){if(e.target.closest(".chip"))e.preventDefault()};
$("asl").onclick=function(e){var c=e.target.closest(".chip");if(!c)return;var p=ST.ap||curP();if(!p)return;var k=c.dataset.k,v=c.dataset.v;
 if(k=="io")scn(p,0,v);else if(k=="tm")scn(p,2,v);else if(k=="lc")scn(p,1,v);else if(k=="c"||k=="t")p.textContent=v;else if(k=="b")p.textContent="（"+v+"）";
 else{if(curP()!==p)focusP(p);insText(v)}
 var ap=ST.ap;fixDoc();if(k!="a")focusP(p);else mark(p);ST.ap=ap;record(false);dirty();clearTimeout(tl);tl=setTimeout(scenes,300)};
document.addEventListener("pointermove",function(e){var c=e.target.closest&&e.target.closest(".it,.pj");if(c){var r=c.getBoundingClientRect();c.style.setProperty("--mx",e.clientX-r.left+"px");c.style.setProperty("--my",e.clientY-r.top+"px")}document.documentElement.style.setProperty("--px",(e.clientX/innerWidth-.5).toFixed(3))});
/* ---------- v4：场次编号 / 真分页 / 页面管理 ----------
   场次号与页码都由排版实时计算，不写入存储；只有“手动分页”是文档内容（类型 pb）。
   页面按 A4 比例排版，整块下推：场景标题/人物/括号不会孤悬在页底，且各设备页数一致（整页等比缩放）。 */
var GEO={PH:976,PT:82,PB:76,G:30,step:1006,cw:818},KWN={s:1,q:1,e:1,n:1,i:1,g:1,r:1,h:1,v:1,m:1,a:1,o:1,u:1,z:1,c:1,b:1},rf=0;
function esc(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function fit(){var sc=$("sc"),mobile=matchMedia("(max-width:1000px)").matches,w=sc.clientWidth-(mobile?24:40),fs=mobile?Math.max(13,Math.min(16.5,w/25)):Math.max(7,Math.min(16.5,w/41.82));if(Math.abs(fs-(fit.v||0))>.005){fit.v=fs;sc.style.setProperty("--fs",fs.toFixed(3)+"px")}}
function geo(){var cs=getComputedStyle(pa),fs=parseFloat(cs.fontSize),W=pa.getBoundingClientRect().width,PH=W*297/210,PT=parseFloat(cs.paddingTop),PB=parseFloat(cs.paddingBottom),G=fs*1.8;GEO={PH:PH,PT:PT,PB:PB,G:G,step:PH+G,cw:PH-PT-PB};return GEO}
function pageOf(p){return Math.max(1,Math.min(ST.pages||1,Math.floor((p.offsetTop+2)/GEO.step)+1))}
function renumber(){var n=0,unit=SCRIPT_ACTIVE.unitKey||"s";[].forEach.call(pa.children,function(p){var v=p.dataset.t==unit&&p.textContent.trim()?String(++n):null;if(v){if(p.getAttribute("data-n")!==v)p.setAttribute("data-n",v)}else if(p.hasAttribute("data-n"))p.removeAttribute("data-n")});return n}
function paginate(){var ps=[].slice.call(pa.children),N=ps.length,g=geo();if(!N)return 1;
 ps.forEach(function(p){if(p.style.marginTop)p.style.marginTop=""});
 var y0=pa.getBoundingClientRect().top,T=[],H=[],ty=[];ps.forEach(function(p,i){var r=p.getBoundingClientRect();T[i]=r.top-y0;H[i]=r.height;ty[i]=p.dataset.t||""});
 var mt=[],cumAt=[],pgAt=[],cum=0,page=0,st=0,force=false,i=0,guard=0,lim=function(k){return k*g.step+g.PH-g.PB};
 while(i<N){if(++guard>N*6+60)break;
  cumAt[i]=cum;pgAt[i]=page;mt[i]=0;
  var t=T[i]+cum,h=H[i],pb=ty[i]=="pb",top0=page*g.step+g.PT,pv=i?T[i-1]+H[i-1]+cum:g.PT,go=false;
  if(force){go=true;force=false}
  else if(!pb&&i>st&&t+h>lim(page)+.5){var j=i;while(j-1>st&&KWN[ty[j-1]])j--;if(j<i){i=j;cum=cumAt[j];page=pgAt[j];force=true;continue}go=true}
  if(go){var nt=(page+1)*g.step+g.PT;mt[i]=nt-pv;cum+=nt-t;t=nt;page++;st=i}
  else if(!pb&&t<top0-.5){mt[i]=top0-pv;cum+=top0-t;t=top0;st=i}
  var b=t+h;while(h>0&&b>page*g.step+g.PH+.5)page++;
  if(pb)force=true;
  i++}
 ps.forEach(function(p,k){if(mt[k]>.5)p.style.marginTop=mt[k].toFixed(2)+"px"});
 return page+1}
function sheets(n){var pg=$("pgs"),g=GEO,Ht=n*g.PH+(n-1)*g.G,ti=ST.proj?ST.proj.title+" · 剧本":"";
 pg.hidden=false;pg.style.left=pa.offsetLeft+"px";pg.style.top=pa.offsetTop+"px";pg.style.width=pa.getBoundingClientRect().width+"px";pg.style.height=Ht+"px";pa.style.minHeight=Ht+"px";
 while(pg.children.length>n)pg.lastChild.remove();
 while(pg.children.length<n){var s=document.createElement("div");s.className="sheet";s.innerHTML='<span class="ph"></span><span class="pn"></span>';pg.appendChild(s)}
 [].forEach.call(pg.children,function(s,k){s.style.top=k*g.step+"px";s.style.height=g.PH+"px";var a=s.firstChild,b=s.lastChild,v=String(k+1);if(a.textContent!==ti)a.textContent=ti;if(b.textContent!==v)b.textContent=v})}
function doReflow(){rf=0;if(ST.kind!="script"||!ST.cur||$("s-edit").hidden)return;fit();var cp=curP(),act=document.activeElement===pa;renumber();var n=paginate();ST.pages=n;sheets(n);
 var estimateRuntime=["s","q","e","n","i","g"].indexOf(SCRIPT_ACTIVE.unitKey||"s")>=0;$("fp").textContent=estimateRuntime?"共 "+n+" 页 · 约 "+n+" 分钟（剧本页数估算）":"共 "+n+" 页 · A4版式";
 if(cp&&act&&!composing){var r=cp.getBoundingClientRect(),sr=$("sc").getBoundingClientRect();if(r.bottom>sr.bottom-24||r.top<sr.top+8)cp.scrollIntoView({block:"nearest"})}
 mark(cp);clearTimeout(tl);tl=setTimeout(refreshPane,250)}
function reflow(now){if(now){cancelAnimationFrame(rf);doReflow();return}if(!rf)rf=requestAnimationFrame(doReflow)}
function hiPane(n,pg){var b=$("pb");[].forEach.call(b.querySelectorAll(".scn"),function(e){e.classList.toggle("cur",e.dataset.n==n)});[].forEach.call(b.querySelectorAll(".pgr"),function(e){e.classList.toggle("cur",+e.dataset.pg==pg-1)})}
function sceneList(){var out=[],c=null,unit=SCRIPT_ACTIVE.unitKey||"s";[].forEach.call(pa.children,function(p){if(p.dataset.t==unit&&p.textContent.trim()){c={p:p,n:out.length+1,h:p.offsetHeight,w:0};out.push(c)}else if(c&&p.dataset.t!="pb"){c.h+=p.offsetHeight+6;c.w+=p.textContent.replace(/\s/g,"").length}});return out}
function newPb(){var b=mkP("pb","");b.setAttribute("contenteditable","false");return b}
function newScene(mode,k){if(ST.kind!="script")return;if(quotaIsFull()){showQuotaNotice();return}var n,p;
 if(mode=="end"||mode=="after"){var at=pa.lastElementChild;
  if(mode=="after"){var s=sceneList()[+k];if(s){at=s.p;while(at.nextElementSibling&&!(at.nextElementSibling.dataset.t==(SCRIPT_ACTIVE.unitKey||"s")&&at.nextElementSibling.textContent.trim()))at=at.nextElementSibling}}
  n=mkP(SCRIPT_ACTIVE.unitKey||"s","");if(at)at.after(n);else pa.appendChild(n);n.after(mkP("",""))}
 else{p=curP()||pa.lastElementChild;if(!p)return;
  if(p.dataset.t!="pb"&&p.dataset.t!=(SCRIPT_ACTIVE.unitKey||"s")&&!p.textContent.trim()){setT(p,SCRIPT_ACTIVE.unitKey||"s");n=p;if(!p.nextElementSibling)p.after(mkP("",""))}
  else{n=mkP(SCRIPT_ACTIVE.unitKey||"s","");p.after(n);n.after(mkP("",""))}}
 fixDoc();record(false);dirty();focusP(n)}
function insertBreak(){if(ST.kind!="script")return;var p=curP()||pa.lastElementChild;if(!p||p.dataset.t=="pb")return;
 var c=caret(),L=p.textContent.length,o=c?c.o:L,n,b=newPb();
 if(!L){p.replaceWith(b);n=mkP("","");b.after(n)}
 else if(o<=0){p.before(b);n=p}
 else if(o>=L){p.after(b);n=mkP("","");b.after(n)}
 else{n=split(p,p.dataset.t||"");n.before(b)}
 fixDoc();record(false);dirty();focusP(n);toast("已在此处分页")}
function addPageEnd(){if(ST.kind!="script")return;var last=pa.lastElementChild,prev=last&&last.previousElementSibling,n,b;
 if(last&&last.dataset.t!="pb"&&!last.textContent.trim()&&prev&&prev.dataset.t=="pb"){n=last;toast("末尾已经有一页空白页")}
 else{b=newPb();n=mkP("","");if(last&&last.dataset.t!="pb"&&!last.textContent.trim())last.replaceWith(b);else if(last)last.after(b);else pa.appendChild(b);b.after(n)}
 fixDoc();record(false);dirty();focusP(n)}
function goPage(k){var g=GEO,idx=-1;[].some.call(pa.children,function(p,i){if(p.dataset.t!="pb"&&Math.floor((p.offsetTop+2)/g.step)==k){idx=i;return true}});
 $("sc").scrollTo({top:pa.offsetTop+k*g.step-16,behavior:"smooth"});if(idx>=0)setCaret({i:idx,o:0})}
function pagesPane(){if(ST.pane!="pgs")return;var pb=$("pb");if(ST.kind!="script"){pb.innerHTML='<div class="mute">页面只在“剧本正文”中使用。</div>';return}
 var g=GEO,n=ST.pages||1,pg=[],cp=curP(),cur=cp?pageOf(cp)-1:-1,i;for(i=0;i<n;i++)pg.push({t:"",s:[],f:0});
 [].forEach.call(pa.children,function(p){if(p.dataset.t=="pb")return;var k=Math.min(n-1,Math.max(0,Math.floor((p.offsetTop+2)/g.step))),o=pg[k],tx=p.textContent.trim();if(!o.t&&tx)o.t=tx;if(p.dataset.n)o.s.push(+p.dataset.n);var b=p.offsetTop+p.offsetHeight-k*g.step-g.PT;if(b>o.f)o.f=b});
 var estimate=["电影","短片","电视剧","网络剧","网络微短剧","动画"].indexOf(ST.proj.type)>=0?"按行业惯例 1 页 ≈ 1 分钟估算。":"分页用于整理稿件版式，不代表固定时长。";var h='<div class="acts"><button class="btn pri" id="pgadd">＋ 末尾添加新页</button><button class="btn" id="pgbrk" title="⌘/Ctrl+Shift+Enter">在光标处分页</button></div><div class="mute" style="font-size:12px;margin:0 0 12px">页面按 A4 排版自动计算，'+estimate+'需要强制换页时插入分页符。</div>';
 pg.forEach(function(o,k){var f=Math.round(Math.max(0,Math.min(1,o.f/g.cw))*100),sc=o.s.length?SCRIPT_ACTIVE.segmentLabel+" "+o.s[0]+(o.s.length>1?"–"+o.s[o.s.length-1]:""):"续";h+='<button class="pgr'+(k==cur?" cur":"")+'" data-pg="'+k+'"><i>'+(k+1)+'</i><span><b>'+(esc(o.t.slice(0,26))||"空白页")+'</b><small>'+sc+' · 已用 '+f+'%</small></span><em style="--f:'+f+'%"></em></button>'});
 pb.innerHTML=h}
function syncScenes(btn){var lb="从剧本正文同步"+SCRIPT_ACTIVE.segmentLabel;btn.disabled=true;btn.textContent="读取中…";
 flush().then(function(){return A().docs.get(ST.proj.id,"script")}).then(function(r){var m=null;try{m=r.content?sane("script",r.content):(r.html?legacy("script",r.html):null)}catch(x){}
  var sc=[],cur=null,unit=SCRIPT_ACTIVE.unitKey||"s";((m&&m.b)||[]).forEach(function(x){var t=x[0],tx=x[1].trim();if(t==unit){cur=tx?{h:tx,c:[]}:null;if(cur)sc.push(cur)}else if(t=="c"&&cur&&tx&&cur.c.indexOf(tx)<0)cur.c.push(tx)});
  var ls=pa.querySelector(".lst"),have={},add=0;
  [].slice.call(ls.children).forEach(function(it){if(!it.classList.contains("it")||it.hasAttribute("data-del"))return;var f=ced(it);if(!f.some(function(e){return e.textContent.trim()}))it.remove();else if(f[0]&&f[0].textContent.trim())have[f[0].textContent.trim()]=1});
  sc.forEach(function(s){if(have[s.h])return;ls.insertAdjacentHTML("beforeend",TP.scene());var it=ls.lastElementChild,f=ced(it);put(f[0],s.h);put(f[1],s.c.join("、"));have[s.h]=1;add++});
  btn.disabled=false;btn.textContent=lb;if(add){record(false);dirty()}
  toast(sc.length?(add?"已同步 "+add+" 个"+SCRIPT_ACTIVE.segmentLabel:SCRIPT_ACTIVE.segmentLabel+"列表已是最新"):"剧本正文里还没有"+SCRIPT_ACTIVE.segmentLabel)})
 .catch(function(x){btn.disabled=false;btn.textContent=lb;toast("同步失败："+x.message)})}
$("addpg").onclick=addPageEnd;
if(window.ResizeObserver)new ResizeObserver(function(){reflow()}).observe($("sc"));
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener("loadingdone",function(){reflow()});
/* 生产环境不提供绕过认证的页面入口。 */
/* ---------- 页面与会话恢复 ---------- */
function showAuthentication(message){
 NAVIGATION_SEQUENCE++;var wipe=$("wipe");if(wipe)wipe.className="out";
 syncLoginRegistrationHint();document.body.classList.remove("app-boot","workspace-open");$("app-boot").hidden=true;$("workspace-rail").hidden=true;
 document.querySelectorAll("body > section").forEach(function(s){s.hidden=true});
 var auth=$("s-auth"),panel=$("login-auth-panel"),credit=document.querySelector(".global-credit");
 document.body.classList.add("auth-open");auth.hidden=false;panel.hidden=false;$("ae").textContent=message||"";if(credit)credit.hidden=true;startLoginScene()
}

function showAuthenticatedWorkspace(){
 var credit=document.querySelector(".global-credit");if(credit)credit.hidden=false;document.body.classList.remove("auth-open","app-boot");$("app-boot").hidden=true;
 document.querySelectorAll("body > section").forEach(function(s){s.hidden=s.id!=="s-home"});
 document.body.classList.add("workspace-open");$("workspace-rail").hidden=false;
 [].forEach.call($("workspace-rail").querySelectorAll("[data-view]"),function(b){b.classList.toggle("on",b.dataset.view==="s-home")});
 loadHome();
}
async function restoreWorkspaceRoute(){
 var route=readWorkspaceRoute(),view=route&&route.view||"s-home";
 if(["s-home","s-storyboard","s-resources","s-production","s-pitch","s-submissions","s-festivals","s-achievements","s-account","s-admin","s-edit"].indexOf(view)<0)view="s-home";
 if(view==="s-edit"||view==="s-storyboard"){
  try{ST.ps=await A().projects.list()}catch(e){if(e.status===401){ST.user=null;showAuthentication("登录状态已过期，请重新登录。");return}toHome();toast("页面恢复时项目列表读取失败："+e.message);return}
 }
 if(view==="s-edit"){
  var project=(ST.ps||[]).find(function(p){return p.id===route.projectId});
  if(project){openP(project,route.materialId||null);return}
  toHome();return;
 }
 if(view==="s-storyboard"){openStoryboardHome(true,route);return}
 if(view==="s-resources"){openResources();return}
 if(view==="s-production"){openProduction();return}
 if(view==="s-pitch"){openPitch();return}
 if(view==="s-submissions"){openSubmissions();return}
 if(view==="s-festivals"){openFestivals();return}
 if(view==="s-achievements"){openAchievements();return}
 if(view==="s-account"){openAccount();return}
 if(view==="s-admin"&&ST.user&&ST.user.role==="admin"&&isDesktopAdminViewport()){openAdminDashboard();return}
 toHome();
}
function bootWorkspace(){
 var retry=$("boot-retry"),status=$("boot-status"),boot=$("app-boot");
 async function connect(){
  retry.hidden=true;status.textContent="正在验证登录状态…";
  try{
   var user=await A().auth.me();
   if(!user){showAuthentication();return}
   ST.user=user;updateAdminEntry();
   document.body.classList.remove("app-boot");boot.hidden=true;
   await restoreWorkspaceRoute();
  }catch(e){
   status.textContent="暂时无法连接创作服务，页面状态已保留。";
   retry.hidden=false;
  }
 }
 retry.onclick=connect;connect();
}

function flushPendingSaves(options){
 options=options||{};
 if(ST.cur)flush(options).catch(function(){});
 if(typeof SB!=="undefined"&&SB&&SB.dirty&&typeof sbSave==="function")sbSave(options);
 ["production","pitch"].forEach(function(key){
  if(typeof wbLoaded!=="undefined"&&wbLoaded[key]&&(wbSaveTimers[key]||SW_STORAGE.getItem(wbDraftKey(key))))wbSave(key,false,options);
 });
}
document.addEventListener("visibilitychange",function(){if(document.visibilityState==="hidden")flushPendingSaves({keepalive:true})});
window.addEventListener("pagehide",function(){flushPendingSaves({keepalive:true})});
/* ---------- 全站皮肤状态：单一持久化入口 ---------- */
(function initSkinSwitcher(){
 var root=document.documentElement,key="sw_skin_preference_v1",button=document.getElementById("skin-switch"),label=document.getElementById("skin-switch-label");
 function applySkin(value,persist){
  var skin=value==="paper"?"paper":"dark";
  root.setAttribute("data-skin",skin);
  if(label)label.textContent=skin==="paper"?"深色":"纸本";
  if(button){button.setAttribute("aria-label",skin==="paper"?"切换到深色皮肤":"切换到纸本皮肤");button.setAttribute("aria-pressed",skin==="paper"?"true":"false");button.title=skin==="paper"?"切换到深色皮肤":"切换到纸本皮肤"}
  if(persist)SW_STORAGE.setItem(key,skin);
 }
 applySkin(SW_STORAGE.getItem(key)||"dark",false);
 if(button)button.addEventListener("click",function(){applySkin(root.getAttribute("data-skin")==="paper"?"dark":"paper",true)});
})();

/* ---------- 启动 ---------- */
addEventListener("resize",function(){tabTo(tabs.querySelector(".on"));reflow()});
document.fonts.ready.then(function(){tabTo(tabs.querySelector(".on"));reflow()});tabTo(tabs.querySelector(".on"));
setTimeout(function(){$("l1").classList.add("o");$("l2").classList.add("o")},120);
bootWorkspace();
