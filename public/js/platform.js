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
 function stableJson(value){if(Array.isArray(value))return "["+value.map(stableJson).join(",")+"]";if(value&&typeof value==="object")return "{"+Object.keys(value).sort().map(function(key){return JSON.stringify(key)+":"+stableJson(value[key])}).join(",")+"}";return JSON.stringify(value)}
 var saveChains=Object.create(null),saveTimers=Object.create(null),saveTasks=Object.create(null);
 function retryableSaveError(error){var status=Number(error&&error.status||0);return status===408||status===425||status===429||status>=500||(!status&&error instanceof TypeError)}
 function runSave(key,task,options){
  options=options||{};var previous=saveChains[key]||Promise.resolve();
  var current=previous.catch(function(){}).then(async function(){
   var attempts=options.retry===true?Math.max(0,Math.min(2,Number(options.retries==null?2:options.retries))):0;
   for(var attempt=0;;attempt++){try{return await task()}catch(error){if(attempt>=attempts||!retryableSaveError(error))throw error;await new Promise(function(resolve){setTimeout(resolve,250*Math.pow(2,attempt))})}}
  });
  saveChains[key]=current.catch(function(){});return current
 }
 function scheduleSave(key,task,delay){
  clearTimeout(saveTimers[key]);saveTasks[key]=task;var timer=setTimeout(function(){delete saveTimers[key];var pending=saveTasks[key];delete saveTasks[key];if(pending)Promise.resolve().then(pending).catch(function(error){console.warn("Scheduled save failed",key,error)})},Math.max(0,Number(delay)||0));saveTimers[key]=timer;return timer
 }
 function cancelScheduledSave(key){if(saveTimers[key])clearTimeout(saveTimers[key]);delete saveTimers[key];delete saveTasks[key]}
 function flushScheduledSave(key){var timer=saveTimers[key],task=saveTasks[key];if(timer)clearTimeout(timer);delete saveTimers[key];delete saveTasks[key];return task?Promise.resolve().then(task):Promise.resolve(false)}
 function configLoad(key,path,validate,options){
  options=options||{};configLoad.cache=configLoad.cache||Object.create(null);configLoad.pending=configLoad.pending||Object.create(null);
  if(!options.force&&Object.prototype.hasOwnProperty.call(configLoad.cache,key))return Promise.resolve(configLoad.cache[key]);
  if(!options.force&&configLoad.pending[key])return configLoad.pending[key];
  var request=fetch(path,{cache:options.force?"reload":"default",credentials:"same-origin"}).then(function(response){if(!response.ok)throw new Error("HTTP "+response.status);return response.json()}).catch(function(first){return fetch(path,{cache:"no-store",credentials:"same-origin"}).then(function(response){if(!response.ok)throw new Error("HTTP "+response.status);return response.json()}).catch(function(second){throw new Error("配置文件读取失败（"+(second.message||first.message)+"）")})}).then(function(data){if(typeof validate==="function")validate(data);configLoad.cache[key]=data;return data}).catch(function(error){delete configLoad.pending[key];throw error});
  configLoad.pending[key]=request;return request.finally(function(){delete configLoad.pending[key]})
 }
 function validateForm(form,requiredNames){
  var missing=(requiredNames||[]).map(function(name){var field=form&&form.elements&&form.elements.namedItem(name);return field&&!String(field.value||"").trim()?field:null}).filter(Boolean);
  if(missing.length){missing[0].focus();missing[0].setAttribute("aria-invalid","true");return{valid:false,missing:missing}}
  (requiredNames||[]).forEach(function(name){var field=form&&form.elements&&form.elements.namedItem(name);if(field)field.removeAttribute("aria-invalid")});
  return{valid:true,missing:[]}
 }
 function withFormSubmit(button,task,busyText){
  if(!button||button.disabled)return Promise.resolve(false);var original=button.textContent;button.disabled=true;button.setAttribute("aria-busy","true");if(busyText)button.textContent=busyText;
  return Promise.resolve().then(task).finally(function(){button.disabled=false;button.removeAttribute("aria-busy");button.textContent=original})
 }
 function renderError(root,message,retry,options){
  options=options||{};if(!root)return;root.replaceChildren();var note=document.createElement("p");note.className=options.className||"library-note";note.setAttribute("role","alert");note.textContent=message;root.appendChild(note);
  if(typeof retry==="function"){var button=document.createElement("button");button.type="button";button.className=options.buttonClass||"btn";button.textContent=options.buttonText||"重新加载";button.addEventListener("click",retry);root.appendChild(button)}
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
   save:async function(key,payload,options){options=options||{};var body=JSON.stringify(Object.assign({payload:payload},options.expectedUpdatedAt===undefined?{}:{expectedUpdatedAt:options.expectedUpdatedAt}));return runSave("workbench:"+key,function(){return req("/api/workbench-tools/"+encodeURIComponent(key),{method:"PUT",body:body,keepalive:!!options.keepalive&&keepaliveSafe(body)}).catch(async function(error){if(error.status!==409)throw error;var latest=await req("/api/workbench-tools/"+encodeURIComponent(key));if(stableJson(latest.payload||{})===stableJson(payload))return latest;throw error})},{retry:true})},
   history:async function(key){return req("/api/workbench-tools/"+encodeURIComponent(key)+"/history")},
   createHistory:async function(key){return req("/api/workbench-tools/"+encodeURIComponent(key)+"/history",{method:"POST",body:"{}"})},
  },
  docs:{
   list:async function(id){var response=await req("/api/projects/"+encodeURIComponent(id)+"/materials"),rows=response.materials||[],templates=Array.isArray(response.templates)?response.templates:[];times.clear();var docs=rows.map(function(m){times.set(m.id,m.updated_at);var meta=materialTemplate(m.material_type||m.title,templates);return{id:m.id,name:m.title,hint:meta&&meta.hint||"核心内容 · 关键细节 · 依据来源 · 待解决问题",group:group(m.title),kind:meta&&meta.renderer||"notes",renderer:meta&&meta.renderer||"notes",templateId:m.material_type||m.title,status:m.plain_text?1:0,materialType:m.material_type,updatedAt:m.updated_at}});docs.availableTemplates=templates;return docs},
   get:async function(projectId,id){var m=(await req("/api/materials/"+encodeURIComponent(id))).material;times.set(id,m.updated_at);return{content:m.content_json&&Object.keys(m.content_json).length?m.content_json:null,rev:Date.parse(m.updated_at)||0,updatedAt:m.updated_at}},
   create:async function(projectId,v,options){var payload={materialType:v.materialType,title:v.title};if(v.content){payload.contentJson=v.content;payload.plainText=plain(v.content)}var body=JSON.stringify(payload);var m=(await req("/api/projects/"+encodeURIComponent(projectId)+"/materials",{method:"POST",body:body,keepalive:!!(options&&options.keepalive)&&keepaliveSafe(body)})).material;times.set(m.id,m.updated_at);var meta=materialTemplate(m.material_type||m.title,ST.docs&&ST.docs.availableTemplates);return{id:m.id,name:m.title,hint:meta&&meta.hint||"核心内容 · 关键细节 · 依据来源 · 待解决问题",group:group(m.title),kind:meta&&meta.renderer||"notes",renderer:meta&&meta.renderer||"notes",templateId:m.material_type||m.title,materialType:m.material_type,updatedAt:m.updated_at,status:m.plain_text?1:0}},
   save:async function(projectId,id,v,options){options=options||{};var body=JSON.stringify({contentJson:v.content,plainText:plain(v.content),expectedUpdatedAt:times.get(id)||null});return runSave("material:"+projectId+":"+id,async function(){try{var m=(await req("/api/materials/"+encodeURIComponent(id),{method:"PATCH",body:body,keepalive:!!options.keepalive&&keepaliveSafe(body)})).material;times.set(id,m.updated_at);return{rev:Date.parse(m.updated_at)||Date.now(),updatedAt:m.updated_at}}catch(error){if(error.status!==409)throw error;var latest=(await req("/api/materials/"+encodeURIComponent(id))).material;if(stableJson(latest.content_json||{})===stableJson(v.content||{})){times.set(id,latest.updated_at);return{rev:Date.parse(latest.updated_at)||Date.now(),updatedAt:latest.updated_at}}throw error}},{retry:true})},
   delete:async function(id){return req("/api/materials/"+encodeURIComponent(id),{method:"DELETE"})}
  },
  versions:{
   list:async function(){return(await req("/api/materials/"+encodeURIComponent(ST.cur)+"/revisions")).revisions.map(function(v){return{id:v.id,n:v.revision_number,note:v.change_note||v.version_label,label:v.version_label,plainText:v.plain_text||"",at:v.created_at,expiresAt:v.expires_at}})},
   create:async function(id,v){var x=(await req("/api/materials/"+encodeURIComponent(ST.cur)+"/revisions",{method:"POST",body:JSON.stringify({label:v.note||"手动版本",changeNote:v.note||""})})).revision;return{id:x.id,n:x.revision_number,note:x.change_note,label:x.version_label,at:x.created_at}},
   listForMaterial:async function(id){return(await req("/api/materials/"+encodeURIComponent(id)+"/revisions")).revisions},
   createForMaterial:async function(id,note){return(await req("/api/materials/"+encodeURIComponent(id)+"/revisions",{method:"POST",body:JSON.stringify({label:note||"分镜头历史版本",changeNote:note||"分镜头历史版本"})})).revision},
   get:async function(revision){return(await req("/api/revisions/"+encodeURIComponent(revision))).revision}
  },
  saveQueue:{run:runSave,schedule:scheduleSave,cancel:cancelScheduledSave,flush:flushScheduledSave},
  config:{load:configLoad},
  forms:{validate:validateForm,submit:withFormSubmit},
  ui:{renderError:renderError},
  exportCore:{zipStore:zipStore,crc32:crc32,xml:xml,download:download,csvCell:function(value){return '"'+String(value==null?"":value).replace(/"/g,'""')+'"'}},
  history:{
   material:{
    listCurrent:async function(){return(await req("/api/materials/"+encodeURIComponent(ST.cur)+"/revisions")).revisions.map(function(v){return{id:v.id,n:v.revision_number,note:v.change_note||v.version_label,label:v.version_label,plainText:v.plain_text||"",at:v.created_at,expiresAt:v.expires_at}})},
    createCurrent:async function(id,value){var x=(await req("/api/materials/"+encodeURIComponent(ST.cur)+"/revisions",{method:"POST",body:JSON.stringify({label:value.note||"手动版本",changeNote:value.note||""})})).revision;return{id:x.id,n:x.revision_number,note:x.change_note,label:x.version_label,at:x.created_at}},
    list:async function(id){return(await req("/api/materials/"+encodeURIComponent(id)+"/revisions")).revisions},
    create:async function(id,note){return(await req("/api/materials/"+encodeURIComponent(id)+"/revisions",{method:"POST",body:JSON.stringify({label:note||"历史版本",changeNote:note||"历史版本"})})).revision},
    get:async function(revision){return(await req("/api/revisions/"+encodeURIComponent(revision))).revision}
   },
   workbench:{
    get:async function(key){return req("/api/workbench-tools/"+encodeURIComponent(key)+"/history")},
    create:async function(key){return req("/api/workbench-tools/"+encodeURIComponent(key)+"/history",{method:"POST",body:"{}"})}
   }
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
