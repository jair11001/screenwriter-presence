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
function sbStatus(t){var state=/冲突/.test(t)?"conflict":/失败/.test(t)?"error":/正在同步/.test(t)?"syncing":/已保存在本机|等待云端/.test(t)?"local":/已同步/.test(t)?"synced":/读取/.test(t)?"loading":"idle";A().ui.saveStatus($("sb-status"),state,t)}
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
 SB.dirty=true;try{SW_STORAGE.setItem(sbDraftKey(),JSON.stringify({content:sbModel(),at:Date.now()}))}catch(_){}sbStatus("已保存在本机，等待云端同步");SB.timer=A().saveQueue.schedule("storyboard",function(){return sbSave()},CLOUD_SAVE_DEBOUNCE_MS)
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
 var ok=await sbSave();if(!ok)return;try{await A().history.material.create(SB.docId,"分镜头");toast("已保存，历史版本已更新")}catch(e){toast("暂时没有保存成功，请稍后重试。")}
};
$("sb-history").onclick=async function(){if(!SB.docId||SB.virtual){toast("暂时还没有历史版本。保存分镜头后，即可在这里下载查看。");return}try{var list=await A().history.material.list(SB.docId);if(!list.length){toast("暂时还没有历史版本。保存分镜头后，即可在这里下载查看。");return}var v=list[0],name=v.version_label&&/^第\d+版\(/.test(v.version_label)?v.version_label:historyRecordName(v,"分镜头",v.material_title||"分镜头");modal('<div class="achievement-entry-kicker">STORYBOARD HISTORY</div><h3>历史版本</h3><p class="mute">'+esc(name)+'</p><p>这份记录可下载查看，不会改变当前分镜头。</p><div class="revision-preview-actions"><button class="btn" id="sb-history-close">关闭</button><button class="btn pri" id="sb-history-download">下载版本</button></div>');$("sb-history-close").onclick=closeM;$("sb-history-download").onclick=async function(){try{var full=await A().history.material.get(v.id),filename=full.version_label&&/^第\d+版\(/.test(full.version_label)?full.version_label:historyRecordName(full,"分镜头",full.material_title||"分镜头");downloadHistoryRecord(filename,{recordName:filename,projectTitle:full.project_title,category:"分镜头",createdAt:full.created_at,expiresAt:full.expires_at,content:full.content_json,plainText:full.plain_text});closeM()}catch(e){toast("文件暂时无法下载，请稍后再试。")}}}catch(e){toast("历史版本读取失败："+e.message)}};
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
function sbExportDocx(rows,name){function x(v){return String(v==null?"":v).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})}function run(v,b){return'<w:r><w:rPr><w:rFonts w:eastAsia="宋体"/>'+(b?'<w:b/>':'')+'<w:sz w:val="11"/></w:rPr><w:t xml:space="preserve">'+x(v)+'</w:t></w:r>'}var cw=Math.max(340,Math.floor(15000/rows[0].length));function cell(v,b){return'<w:tc><w:tcPr><w:tcW w:w="'+cw+'" w:type="dxa"/></w:tcPr><w:p>'+run(v,b)+'</w:p></w:tc>'}var tbl='<w:tbl><w:tblPr><w:tblW w:w="15000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="888888"/><w:left w:val="single" w:sz="4" w:color="888888"/><w:bottom w:val="single" w:sz="4" w:color="888888"/><w:right w:val="single" w:sz="4" w:color="888888"/><w:insideH w:val="single" w:sz="3" w:color="AAAAAA"/><w:insideV w:val="single" w:sz="3" w:color="AAAAAA"/></w:tblBorders></w:tblPr><w:tblGrid>'+rows[0].map(function(){return'<w:gridCol w:w="'+cw+'"/>'}).join("")+'</w:tblGrid>';rows.forEach(function(r,i){tbl+='<w:tr><w:trPr><w:cantSplit/>'+(i===0?'<w:tblHeader/>':'')+'</w:trPr>'+(r[0]==="场条"?'<w:tc><w:tcPr><w:gridSpan w:val="'+r.length+'"/><w:shd w:fill="F2E5E3"/></w:tcPr><w:p>'+run(r.slice(1,7).map(function(v,j){return v?["场次","内外景","地点","时间","画幅","帧率"][j]+"："+v:""}).filter(Boolean).join("　｜　"),true)+'</w:p></w:tc>':r.map(function(v){return cell(v,i===0)}).join(""))+'</w:tr>'});tbl+='</w:tbl>';var doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:jc w:val="center"/></w:pPr>'+run(name+" · 分镜头表",true)+'</w:p>'+tbl+'<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="360" w:right="360" w:bottom="360" w:left="360" w:header="180" w:footer="180"/></w:sectPr></w:body></w:document>';var files={"[Content_Types].xml":'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',"_rels/.rels":'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>',"word/document.xml":doc};download(name+"_分镜头表.docx","application/vnd.openxmlformats-officedocument.wordprocessingml.document",A().exportCore.zipStore(files))}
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
