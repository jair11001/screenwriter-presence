
/* ---------- Production API adapter ---------- */
(function(){
  if(window.ScreenwriterAPI)return;
  var BASE="https://screenwriter-presence-api.shanshifilm.workers.dev";
  var TOKEN="screenwriter-presence-token";
  var updatedAt={},currentDoc={},kindById={};
  function request(path,options){
    options=options||{};
    var headers={};
    if(options.body!==undefined)headers["Content-Type"]="application/json";
    var token=localStorage.getItem(TOKEN);
    if(token)headers.Authorization="Bearer "+token;
    return fetch(BASE+"/api"+path,{method:options.method||"GET",headers:headers,body:options.body?JSON.stringify(options.body):undefined})
      .then(function(r){return r.json().catch(function(){return {error:"服务器响应格式错误"}}).then(function(data){
        if(!r.ok){var e=new Error(data.error||("请求失败："+r.status));e.status=r.status;e.conflict=r.status===409;throw e}
        return data;
      })});
  }
  function project(p){return {id:p.id,title:p.title,type:p.project_type,status:p.status,updatedAt:p.updated_at||p.updatedAt||Date.now()}}
var materialMeta={
"选题策划":["pitch","前期策划","明确题材价值、现实基础、核心议题与可拍性"],
"项目创意":["projectIdea","前期策划","提炼核心创意、类型定位、叙事方式与视听辨识度"],
"一句话故事":["logline","前期策划","用一句话呈现主人公、目标、阻碍与独特情境"],
"故事梗概":["storySynopsis","前期策划","完整讲清故事开端、转折、高潮与结局"],
"项目梗概":["projectSynopsis","前期策划","说明项目设定、核心人物、持续冲突与故事引擎"],
"人物小传":["characterBio","人物塑造","梳理人物经历、欲望、缺陷、关系与人物弧光"],
"全剧人物小传":["seriesCharacterBio","人物塑造","从全剧视角梳理人物前史、目标、秘密与阶段变化"],
"核心人物设定":["coreCharacter","人物塑造","建立微短剧核心人物的辨识度、动机、反差与反转空间"],
"角色设定":["roleSetting","人物塑造","建立角色戏剧功能、行为逻辑、视觉特征与变化"],
"人物关系表":["relations","人物塑造","逐组记录人物关系、形成原因、利益连接、潜在矛盾与变化节点"],
"故事大纲":["outline","结构搭建","按因果关系组织主要事件、转折、危机与高潮"],
"全剧故事大纲":["seriesOutline","结构搭建","组织全剧主线、支线、阶段转折与人物终局"],
"分集梗概":["episodeSynopsis","分集开发","按集讲清主要事件、人物行动、转折与结尾状态"],
"分集大纲":["episodeOutline","分集开发","拆解单集段落功能、冲突升级、信息揭示与结尾钩子"],
"分场大纲":["beats","结构搭建","逐场明确时空、人物目标、行动冲突与场尾结果"],
"文学剧本":["script","正文写作","按场景标题、动作、人物、对白与转场撰写文学剧本"],
"单集剧本":["script","正文写作","按单集场次组织动作、人物、对白与转场"],
"创作阐述":["statement","项目阐述","说明创作立场、主题理解、叙事策略与视听表达"],
"项目简介":["projectIntro","项目阐述","面向合作方准确介绍项目类型、故事、人物与开发阶段"],
"修改说明":["revisionNote","修改与复盘","逐项说明本轮修改目标、具体改动、原因与遗留问题"],
"修改记录":["revlog","修改与复盘","记录每轮修改的意图、具体结果与待解决问题"],
"集数规划":["episodePlan","分集开发","规划总集数、阶段任务、逐集事件、钩子与伏笔回收"],
"跨集情节线索":["thread","分集开发","记录线索埋设、关联人物、预期回收与实际回收"],
"核心议题":["issue","纪录片开发","把抽象主题转化为可观察、可调查、可验证的现实问题"],
"拍摄对象":["subject","纪录片开发","建立拍摄对象档案，评估处境、行动变化与拍摄伦理"],
"采访提纲":["interview","纪录片开发","按采访对象与议题组织开放式问题及追问"],
"资料与史料":["research","纪录片开发","记录资料来源、作者、时间、关键内容与使用权限"],
"事实核查记录":["factcheck","纪录片开发","记录待核事实、证据来源、交叉验证与核查结论"],
"叙事大纲":["docOutline","纪录片开发","组织纪录片人物线、事件线、观察段落与结构转折"],
"场景规划":["scenePlan","纪录片开发","规划拍摄场景、对象行动、画面内容与声音线索"],
"解说词":["narration","纪录片制作","撰写解说段落、对应画面、事实依据与来源标注"],
"拍摄脚本":["shooting","纪录片制作","按拍摄场景记录对象行动、景别、声音与现场执行"],
"剪辑结构":["editing","纪录片制作","按素材与时间码组织段落、信息顺序、声音及结构调整"],
"世界观设定":["world","动画开发","明确时代背景、世界规则、空间秩序与特殊机制"],
"视觉风格设定":["visual","动画开发","统一色彩、构图、材质、光线、镜头与动画节奏"]
};
var kindMap={};Object.keys(materialMeta).forEach(function(name){kindMap[name]=materialMeta[name][0]});
function groupFor(kind,type){return materialMeta[type]?materialMeta[type][1]:"创作材料"}
function hintFor(kind,type){return materialMeta[type]?materialMeta[type][2]:"请先选择明确的创作材料类型"}
  function plain(value){
    var out=[];
    function walk(v){if(typeof v==="string"){if(v.trim())out.push(v.trim())}else if(Array.isArray(v))v.forEach(walk);else if(v&&typeof v==="object")Object.keys(v).forEach(function(k){walk(v[k])})}
    walk(value);return out.join("\n");
  }
  function materialFor(projectId,docId){
    return request("/projects/"+encodeURIComponent(projectId)+"/materials").then(function(r){
      var m=r.materials.find(function(x){return x.id===docId});
      if(!m)throw new Error("创作材料不存在或已被删除");
      updatedAt[m.id]=m.updated_at;currentDoc[projectId]=m.id;return m;
    });
  }
  window.ScreenwriterAPI={
    auth:{
      me:function(){var token=localStorage.getItem(TOKEN);if(!token)return Promise.resolve(null);return request("/auth/me").then(function(r){return r.user}).catch(function(e){if(e.status===401){if(localStorage.getItem(TOKEN)===token)localStorage.removeItem(TOKEN);return null}throw e})},
      login:function(a){return request("/auth/login",{method:"POST",body:{email:a.email,password:a.password}}).then(function(r){localStorage.setItem(TOKEN,r.token);return r.user})},
      register:function(a){return request("/auth/register",{method:"POST",body:{email:a.email,password:a.password}}).then(function(r){localStorage.setItem(TOKEN,r.token);return r.user})},
      forgot:function(){return Promise.reject(new Error("密码重置功能尚未接入，请联系平台管理员"))},
      logout:function(){localStorage.removeItem(TOKEN);return Promise.resolve(true)}
    },
    projects:{
      list:function(){return request("/projects").then(function(r){return r.projects.map(project)})},
      create:function(a){return request("/projects",{method:"POST",body:{title:a.title,projectType:a.type,targetWords:0}}).then(function(r){return project(r.project)})}
    },
    docs:{
      list:function(projectId){return request("/projects/"+encodeURIComponent(projectId)+"/materials").then(function(r){
        return r.materials.map(function(m){var kind=kindMap[m.material_type]||("custom_"+m.id);kindById[m.id]=kind;return {id:m.id,kind:kind,name:m.title||m.material_type,hint:hintFor(kind,m.material_type),group:groupFor(kind,m.material_type),status:m.plain_text?1:0,materialType:m.material_type}})
          .filter(function(m){return !!m.id});
      })},
      get:function(projectId,docId){return materialFor(projectId,docId).then(function(m){var content=m.content_json||null;if(content&&typeof content.html==="string")content=legacy(kindById[docId]||"notes",content.html);return {content:content,rev:Date.parse(m.updated_at)||0}})},
      save:function(projectId,docId,b){return request("/materials/"+encodeURIComponent(docId),{method:"PATCH",body:{contentJson:b.content,plainText:plain(b.content),expectedUpdatedAt:updatedAt[docId]||null}})
        .then(function(r){updatedAt[docId]=r.material.updated_at;return {rev:Date.parse(r.material.updated_at)||Date.now()}})}
    },
    versions:{
      list:function(projectId){var id=currentDoc[projectId];if(!id)return Promise.resolve([]);return request("/materials/"+encodeURIComponent(id)+"/revisions").then(function(r){return r.revisions.map(function(v){return {id:v.id,n:v.revision_number,note:v.version_label+(v.change_note?" · "+v.change_note:""),at:v.created_at}})})},
      create:function(projectId,a){var id=currentDoc[projectId];if(!id)return Promise.reject(new Error("请先打开一份材料"));return request("/materials/"+encodeURIComponent(id)+"/revisions",{method:"POST",body:{label:a.note||"手动版本",changeNote:"从独立工作台创建"}}).then(function(r){return {id:r.revision.id,n:r.revision.revision_number,note:r.revision.version_label,at:r.revision.created_at}})},
      restore:function(projectId,revisionId){var id=currentDoc[projectId];if(!id)return Promise.reject(new Error("请先打开一份材料"));return request("/revisions/"+encodeURIComponent(revisionId)).then(function(r){var rev=r.revision;return request("/revisions/"+encodeURIComponent(revisionId)+"/restore",{method:"POST",body:{expectedUpdatedAt:updatedAt[id]}}).then(function(){return materialFor(projectId,id)})})}
    },
    export:function(projectId,options){return Promise.resolve(exportCurrentDocument(options&&options.format,options&&options.printWindow))},
    assist:{
      suggest:function(){return Promise.reject(new Error("AI 辅助服务尚未接入正式 API"))},
      decide:function(){return Promise.reject(new Error("AI 辅助服务尚未接入正式 API"))}
    }
  };
})();
var A=function(){return window.ScreenwriterAPI},$=function(i){return document.getElementById(i)},ST={proj:null,docs:[],cur:null,rev:0};
/* ---------- 通用 ---------- */
function toast(t,act){var e=$("toast");e.textContent=t;e.classList.toggle("act",!!act);if(act){var b=document.createElement("button");b.textContent=act.label;b.onclick=function(){e.classList.remove("on");act.fn()};e.appendChild(b)}e.classList.add("on");clearTimeout(toast._t);toast._t=setTimeout(function(){e.classList.remove("on")},act?6000:2400)}
function go(id,cb){var w=$("wipe");w.className="in";setTimeout(function(){document.querySelectorAll("section").forEach(function(s){s.hidden=s.id!=id});cb&&cb();w.className="out"},450)}
function modal(h){$("mc").innerHTML=h;$("md").classList.add("on")}function closeM(){$("md").classList.remove("on")}$("md").onclick=function(e){if(e.target==this)closeM()};
var fmt=function(t){var d=new Date(t);return (d.getMonth()+1)+"月"+d.getDate()+"日 "+("0"+d.getHours()).slice(-2)+":"+("0"+d.getMinutes()).slice(-2)};
/* ---------- 登录 ---------- */
var mode="login",tabs=$("tabs"),ink=tabs.querySelector("i");
function tabTo(b){mode=b.dataset.m;[].forEach.call(tabs.querySelectorAll("button"),function(x){x.classList.toggle("on",x==b)});ink.style.transform="translateX("+b.offsetLeft+"px)";ink.style.width=b.offsetWidth+"px";$("ab").textContent=mode=="login"?"登录并进入创作空间":"创建账号并进入";$("at").textContent=mode=="login"?"继续你的创作":"开始你的创作";$("pw").autocomplete=mode=="login"?"current-password":"new-password";$("ae").textContent=""}
tabs.onclick=function(e){if(e.target.dataset.m)tabTo(e.target)};
$("sp").onclick=function(){var p=$("pw"),s=p.type=="password";p.type=s?"text":"password";this.textContent=s?"隐藏":"显示"};

$("af").onsubmit=function(e){e.preventDefault();var b=$("ab"),er=$("ae");er.textContent="";b.disabled=true;b.textContent="请稍候…";
 A().auth[mode]({email:$("em").value.trim(),password:$("pw").value}).then(function(){return A().auth.me()}).then(function(u){if(!u)throw new Error("登录请求已成功，但登录状态校验未通过，请重试");b.disabled=false;toHome()}).catch(function(x){er.textContent=x.message;$("af").parentNode.classList.remove("shake");void $("af").offsetWidth;$("af").parentNode.classList.add("shake");b.disabled=false;tabTo(tabs.querySelector(".on"));er.textContent=x.message})};
var lines=[["sh","内景 · 老屋 · 夜"],["","雨水顺着窗框渗进来。桌上的录音机还亮着红灯。"],["ch","陈默"],["dl","如果还有下一页，我想把没说完的话写下来。"]];
(function type(){var box=$("typ"),li=0,ci=0,el;box.innerHTML="";function nx(){if(li>=lines.length){setTimeout(function(){box.innerHTML="";li=0;ci=0;nx()},4200);return}if(!ci){el=document.createElement("div");el.className=lines[li][0];box.appendChild(el)}
 el.innerHTML=lines[li][1].slice(0,++ci)+'<span class="caret"></span>';if(ci>=lines[li][1].length){el.textContent=lines[li][1];li++;ci=0;setTimeout(nx,500)}else setTimeout(nx,70)}setTimeout(nx,2200)})();
function exportBlocks(){
 var out=[];
 if(ST.kind==="script"){[].forEach.call(pa.children,function(p){var t=p.dataset.t||"";out.push({type:t==="pb"?"pagebreak":t,text:p.textContent||""})});return out}
 pa.querySelectorAll(".fd").forEach(function(f){var l=f.querySelector("label"),v=f.querySelector('[contenteditable="true"]');if(l||v)out.push({type:"",label:l?l.textContent.trim():"",text:v?v.innerText.trim():""})});
 pa.querySelectorAll(".sy").forEach(function(f){var l=f.querySelector("i"),v=f.querySelector('[contenteditable="true"]');out.push({type:"",label:l?l.textContent.trim():"",text:v?v.innerText.trim():""})});
 pa.querySelectorAll(".it").forEach(function(it){if(it.hasAttribute("data-del"))return;it.querySelectorAll(".fd").forEach(function(f){var l=f.querySelector("label"),v=f.querySelector('[contenteditable="true"]');if(l||v)out.push({type:"",label:l?l.textContent.trim():"",text:v?v.innerText.trim():""})})});
 if(!out.length)out.push({type:"",text:pa.innerText.trim()});return out
}
function exportPlainText(){var lines=[ST.proj?ST.proj.title:"创作项目",curDoc()?curDoc().name:"创作材料",""];exportBlocks().forEach(function(b){if(b.type==="pagebreak"){lines.push("—— 分页 ——");return}var p={s:"场景：",c:"人物：",d:"对白：",b:"括号：",t:"转场："}[b.type]||"";if(b.label)lines.push(b.label);if(b.text)lines.push(p+b.text);if(b.label||b.text)lines.push("")});return lines.join("\n").trim()+"\n"}
function xmlEscape(v){return String(v||"").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&apos;")}
function downloadBlob(blob,name){var url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},1500)}
function crc32(bytes){var c=-1;for(var i=0;i<bytes.length;i++){c^=bytes[i];for(var j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return(c^-1)>>>0}
function zipStore(files){var enc=new TextEncoder(),locals=[],centrals=[],offset=0;files.forEach(function(f){var name=enc.encode(f.name),data=enc.encode(f.data),crc=crc32(data),lh=new Uint8Array(30+name.length+data.length),v=new DataView(lh.buffer);v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x0800,true);v.setUint16(8,0,true);v.setUint32(14,crc,true);v.setUint32(18,data.length,true);v.setUint32(22,data.length,true);v.setUint16(26,name.length,true);lh.set(name,30);lh.set(data,30+name.length);locals.push(lh);var ch=new Uint8Array(46+name.length),c=new DataView(ch.buffer);c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(10,0,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,name.length,true);c.setUint32(42,offset,true);ch.set(name,46);centrals.push(ch);offset+=lh.length});var size=centrals.reduce(function(a,b){return a+b.length},0),end=new Uint8Array(22),e=new DataView(end.buffer);e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,size,true);e.setUint32(16,offset,true);return new Blob(locals.concat(centrals,[end]),{type:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"})}
function makeDocx(blocks){var ps=blocks.map(function(b){if(b.type==="pagebreak")return"<w:p><w:r><w:br w:type=\"page\"/></w:r></w:p>";var p="",t=b.type;if(t==="s")p="<w:keepNext/><w:spacing w:before=\"240\" w:after=\"120\"/>";else if(t==="c")p="<w:jc w:val=\"center\"/><w:keepNext/>";else if(t==="d")p="<w:ind w:left=\"1800\" w:right=\"1200\"/>";else if(t==="b")p="<w:jc w:val=\"center\"/><w:ind w:left=\"1200\" w:right=\"1200\"/>";else if(t==="t")p="<w:jc w:val=\"right\"/>";return"<w:p><w:pPr>"+p+"</w:pPr>"+(b.label?'<w:r><w:rPr><w:b/></w:rPr><w:t>'+xmlEscape(b.label)+'</w:t></w:r>':"")+'<w:r><w:rPr><w:rFonts w:ascii="宋体" w:eastAsia="宋体"/><w:sz w:val="24"/></w:rPr><w:t xml:space="preserve">'+xmlEscape(b.text)+'</w:t></w:r></w:p>'}).join("");var doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:pPr><w:jc w:val="center"/></w:pPr><w:r><w:rPr><w:b/><w:sz w:val="32"/></w:rPr><w:t>'+xmlEscape(curDoc()?curDoc().name:"创作稿")+'</w:t></w:r></w:p>'+ps+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1700"/></w:sectPr></w:body></w:document>';return zipStore([{name:"[Content_Types].xml",data:'<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'},{name:"_rels/.rels",data:'<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>'},{name:"word/document.xml",data:doc}])}
function exportCurrentDocument(format,printWindow){var blocks=exportBlocks(),base=(ST.proj?ST.proj.title:"创作项目")+"-"+(curDoc()?curDoc().name:"创作稿");if(!blocks.some(function(b){return b.text&&b.text.trim()}))throw new Error("当前材料没有可导出的正文内容");if(format==="txt"){downloadBlob(new Blob(["\ufeff"+exportPlainText()],{type:"text/plain;charset=utf-8"}),base+".txt");return true}if(format==="docx"){downloadBlob(makeDocx(blocks),base+".docx");return true}if(format==="fdx"){var c=blocks.map(function(b){var t={s:"Scene Heading",c:"Character",d:"Dialogue",b:"Parenthetical",t:"Transition"}[b.type]||"Action";return'<Paragraph Type="'+t+'"><Text>'+xmlEscape((b.label?b.label+"：":"")+b.text)+'</Text></Paragraph>'}).join("");downloadBlob(new Blob(['<?xml version="1.0" encoding="UTF-8"?><FinalDraft DocumentType="Script" Template="No" Version="1"><Content>'+c+'</Content></FinalDraft>'],{type:"application/xml;charset=utf-8"}),base+".fdx");return true}if(format==="pdf"){var w=printWindow||window.open("","_blank","width=1000,height=800");if(!w)throw new Error("浏览器阻止了打印窗口，请允许本站打开弹窗后重试。");var rows=blocks.map(function(b){if(b.type==="pagebreak")return'<div style="break-before:page"></div>';var cls={s:"scene",c:"character",d:"dialogue",b:"parenthetical",t:"transition"}[b.type]||"action";return'<p class="'+cls+'">'+(b.label?'<b>'+xmlEscape(b.label)+'</b>　':"")+xmlEscape(b.text).replace(/\n/g,"<br>")+'</p>'}).join("");w.document.open();w.document.write('<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><title>'+xmlEscape(base)+'</title><style>@page{size:A4;margin:25mm 25mm 23mm 30mm}body{font:12pt/1.8 "Songti SC","SimSun",serif;color:#111}.scene{font-weight:bold;break-after:avoid}.character,.parenthetical{text-align:center}.dialogue{margin:0 18% 8pt}.transition{text-align:right}@media screen{body{max-width:210mm;margin:20px auto;padding:20mm;box-shadow:0 2px 18px #0002}}</style></head><body>'+rows+'</body></html>');w.document.close();setTimeout(function(){w.focus();w.print()},350);return true}throw new Error("不支持的导出格式")}
/* ---------- 项目 ---------- */
function toHome(){go("s-home",loadHome)}
function loadHome(){$("pg").innerHTML='<div class="sk"></div><div class="sk"></div><div class="sk"></div>';$("lastw").innerHTML="";
 A().projects.list().then(function(ps){$("hc").textContent=ps.length+" 个项目 · 云端空间";var p=ps[0],h="";
  if(p)$("lastw").innerHTML='<div class="last"><div class="beam"></div><div><span class="tag">最近在场 · '+esc(p.type)+'</span><h2>'+esc(p.title)+'</h2><span class="mute">最近更新于 '+fmt(p.updatedAt)+'</span></div><button class="btn pri" data-o="'+esc(p.id)+'">继续创作</button></div>';
  ps.forEach(function(p){h+='<button class="pj" data-g="'+esc(p.title.charAt(0))+'" data-o="'+esc(p.id)+'"><span class="tag">'+esc(p.type)+' / '+esc(p.status)+'</span><b>'+esc(p.title)+'</b><span class="mute">更新于 '+fmt(p.updatedAt)+'</span></button>'});
  $("pg").innerHTML=h+'<button class="pj new" id="np">＋　开启一个新故事</button>';$("np").onclick=newP;ST.ps=ps}).catch(function(x){$("pg").innerHTML='<div class="mute">项目加载失败：'+esc(x.message)+'　<button class="btn" data-retry-home>重试</button></div>'})}
$("pg").onclick=function(e){if(e.target.closest("[data-retry-home]"))loadHome()};
$("hr").onclick=loadHome;$("hn").onclick=newP;
$("s-home").onclick=function(e){var o=e.target.closest("[data-o]");if(o){var p=ST.ps.filter(function(x){return x.id==o.dataset.o})[0];openP(p)}var t=e.target.closest("[data-t]");if(t)toast(t.dataset.t)};
$("lo").onclick=function(){A().auth.logout().then(function(){$("pw").value="";$("ae").textContent="";var b=$("ab");b.disabled=false;b.textContent="登录并进入创作空间";tabTo(tabs.querySelector('[data-m="login"]'));go("s-auth")})};
function newP(){modal('<h3>开启一个新故事</h3><label for="nt">项目名称</label><input class="in" id="nt" maxlength="40"><label>类型</label><div class="opt" id="ot"><button class="on">电影</button><button>电视剧</button><button>网络剧</button><button>网络微短剧</button><button>纪录片</button><button>短片</button><button>动画</button><button>其他视听项目</button></div><div class="err" id="ne"></div><button class="btn pri" id="nc">创建并进入</button>');
 $("ot").onclick=function(e){if(e.target.tagName=="BUTTON"){[].forEach.call(this.children,function(b){b.classList.toggle("on",b==e.target)})}};
 $("nc").onclick=function(){var t=$("nt").value.trim();if(!t){$("ne").textContent="请填写项目名称";return}var ty=$("ot").querySelector(".on").textContent,b=this;b.disabled=true;b.textContent="正在创建…";A().projects.create({title:t,type:ty}).then(function(p){closeM();openP(p)}).catch(function(e){$("ne").textContent=e.message;b.disabled=false;b.textContent="创建并进入"})}}
/* ---------- 编辑器 ---------- */
var T=[["动作",""],["场景","s"],["人物","c"],["对白","d"],["括号","b"],["转场","t"]],NEXT={s:"",c:"d",d:"",b:"d",t:"s","":""},pa=$("pa"),tb=$("tb");
T.forEach(function(t,i){var b=document.createElement("button");b.dataset.k=t[1];b.innerHTML=t[0]+'<span class="k">'+(i+1)+"</span>";b.onmousedown=function(e){e.preventDefault()};b.onclick=function(){tbClick(t[1])};tb.appendChild(b)});
(function(){var s=document.createElement("span");s.className="v";tb.appendChild(s);
 [["＋ 新场次","⌘↵",function(){newScene()},"在当前行之后新开一场　⌘/Ctrl + Enter"],["＋ 分页","⌘⇧↵",function(){insertBreak()},"在光标处分页　⌘/Ctrl + Shift + Enter"]].forEach(function(x){var b=document.createElement("button");b.className="ac";b.title=x[3];b.innerHTML=x[0]+'<span class="k">'+x[1]+"</span>";b.onmousedown=function(e){e.preventDefault()};b.onclick=x[2];tb.appendChild(b)})})();
/* ---------- 文档模型 v2 / 净化 / 历史 / 输入（P0） ---------- */
var composing=false,docGen=0,HS={};
var TYPES={s:1,c:1,d:1,b:1,t:1,pb:1},PH={pb:"","":"动作与环境描写",s:"场景标题，例如：内景 · 老屋 · 夜",c:"人物",d:"对白",b:"括号 · 表演提示",t:"转场"};
var BAD=/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\ufeff]/;
function clean(x){x=String(x);return BAD.test(x)?x.replace(new RegExp(BAD.source,"g"),""):x}
function S(x){return clean(typeof x=="string"?x:"").slice(0,200000)}
var SKIP={SCRIPT:1,STYLE:1,NOSCRIPT:1,TEMPLATE:1,IFRAME:1,OBJECT:1,EMBED:1,TEXTAREA:1,SELECT:1,BUTTON:1};
function rd(el){if(!el.firstElementChild)return clean(el.textContent).replace(/\n+$/,"");var o="";(function w(n){for(var c=n.firstChild;c;c=c.nextSibling){if(c.nodeType==3)o+=c.data;else if(c.nodeType==1){if(c.tagName=="BR")o+="\n";else if(SKIP[c.tagName]);else{if(/^(DIV|P)$/.test(c.tagName)&&o&&o.slice(-1)!="\n")o+="\n";w(c)}}}})(el);return clean(o).replace(/\n+$/,"")}
function ced(root){return[].slice.call(root.querySelectorAll('[contenteditable="true"]'))}
function readModel(k,root){
 if(k=="script"){var b=[];[].forEach.call(root.children,function(p){if(p.tagName!="P"&&p.tagName!="DIV")return;var t=p.getAttribute("data-t")||"";b.push([TYPES[t]?t:"",rd(p).replace(/\n/g," ")])});return{v:2,k:k,b:b}}
 var f=ced(root).filter(function(e){return!e.closest(".it")}).map(rd);
 var l=[].map.call(root.querySelectorAll(".lst"),function(ls){return[].filter.call(ls.children,function(c){return c.classList.contains("it")&&!c.hasAttribute("data-del")}).map(function(it){return ced(it).map(rd)})});
 return{v:2,k:k,f:f,l:l}}
function sane(k,c){if(!c||typeof c!="object")return null;
 if(k=="script"){var b=Array.isArray(c.b)?c.b.slice(0,20000):[];return{v:2,k:k,b:b.map(function(x){x=Array.isArray(x)?x:["",""];var t=S(x[0]);return[TYPES[t]?t:"",S(x[1])]})}}
 var f=Array.isArray(c.f)?c.f.slice(0,100).map(S):[],l=Array.isArray(c.l)?c.l.slice(0,20).map(function(a){return(Array.isArray(a)?a:[]).slice(0,500).map(function(v){return(Array.isArray(v)?v:[]).slice(0,10).map(S)})}):null;
 return{v:2,k:k,f:f,l:l}}
function legacy(k,html){var d=new DOMParser().parseFromString(String(html),"text/html");return sane(k,readModel(k,d.body))}
function mkP(t,x){var p=document.createElement("p");if(t)p.dataset.t=t;p.dataset.ph=PH[t||""];if(t=="pb")p.setAttribute("contenteditable","false");if(x)p.textContent=x;return p}
function put(e,x){e.textContent="";String(x||"").split("\n").forEach(function(ln,i){if(i)e.appendChild(document.createElement("br"));if(ln)e.appendChild(document.createTextNode(ln))})}
function buildDoc(k,m,d){pa.textContent="";
 if(k=="script"){(m&&m.b&&m.b.length?m.b:[["s",""],["",""]]).forEach(function(x){pa.appendChild(mkP(x[0],x[1]))});return}
 var h=document.createElement("h2");h.textContent=d.name;var sb=document.createElement("div");sb.className="sub";sb.setAttribute("contenteditable","false");sb.textContent=d.hint;pa.appendChild(h);pa.appendChild(sb);
 var box=document.createElement("div");box.innerHTML=KIND[k]();while(box.firstChild)pa.appendChild(box.firstChild);
 if(!m)return;
 ced(pa).filter(function(e){return!e.closest(".it")}).forEach(function(e,i){if(m.f&&i<m.f.length)put(e,m.f[i])});
 [].forEach.call(pa.querySelectorAll(".lst"),function(ls,i){var items=m.l&&m.l[i];if(!items)return;var ad=ls.parentNode.querySelector("[data-add]"),t=ad&&ad.dataset.add;if(!t||!TP[t])return;ls.textContent="";
  items.forEach(function(vals){ls.insertAdjacentHTML("beforeend",TP[t]());var it=ls.lastElementChild;ced(it).forEach(function(e,j){put(e,vals[j])})})})}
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
pa.addEventListener("paste",function(e){e.preventDefault();var t=clean((e.clipboardData||window.clipboardData).getData("text/plain")).replace(/\r\n?/g,"\n");if(!t)return;
 if(ST.kind=="script")pasteScript(t);else insText(t);afterInput(false)});
function curP(){var s=getSelection();if(!s.anchorNode||!pa.contains(s.anchorNode))return null;var n=s.anchorNode.nodeType==3?s.anchorNode.parentNode:s.anchorNode;return n.closest("p")}
function setT(p,k){if(!p||p.dataset.t=="pb")return;if(k)p.dataset.t=k;else delete p.dataset.t;p.dataset.ph=PH[k||""];mark(p);record(false);dirty()}
function mark(p){if(ST.kind!="script"){$("ft").textContent="结构化材料";return}if(!p)return;var k=p.dataset.t||"";[].forEach.call(tb.children,function(b){if(b.dataset.k!=null)b.classList.toggle("on",b.dataset.k==k)});
 var s=p;while(s&&!s.dataset.n)s=s.previousElementSibling;var n=s?s.dataset.n:"",m=[].indexOf.call(pa.children,p)+1,pg=pageOf(p);
 $("ft").textContent=(T.filter(function(t){return t[1]==k})[0]||["动作"])[0]+" · "+(n?"第 "+n+" 场 · ":"")+"第 "+pg+" / "+(ST.pages||1)+" 页 · 第 "+m+" 行";hiPane(n,pg);asst(p)}
document.addEventListener("selectionchange",function(){mark(curP())});
function openP(p){ST.proj=p;$("et").textContent=p.title;$("ec").textContent=p.type+" · "+p.status;$("s-edit").classList.remove("noside");
 A().docs.list(p.id).then(function(ds){ST.docs=ds;var h="",g="";ds.forEach(function(d){if(d.group!=g){g=d.group;h+='<div class="gp">'+esc(g)+"</div>"}h+='<button class="mt" data-st="'+d.status+'" data-id="'+esc(d.id)+'"><b>'+esc(d.name)+"</b><small>"+esc(d.hint)+"</small></button>"});$("mats").innerHTML='<i class="hl" id="hl"></i>'+h;go("s-edit",function(){loadDoc(ds[0].id,true)});tabP("scn")})}
$("mats").onclick=function(e){var m=e.target.closest(".mt");if(m&&m.dataset.id!=ST.cur){flush().then(function(){loadDoc(m.dataset.id)})}};
function loadDoc(id,first){var d=ST.docs.filter(function(x){return x.id==id})[0];ST.cur=id;ST.kind=id;$("pgs").classList.add("cut");[].forEach.call($("mats").querySelectorAll(".mt"),function(b){b.classList.toggle("on",b.dataset.id==id)});var hb=$("mats").querySelector(".mt.on"),hh=$("hl");if(hb&&hh){hh.style.height=hb.offsetHeight+"px";hh.style.transform="translateY("+hb.offsetTop+"px)"}
 var done=function(r){var k=d.kind||id;ST.kind=k;ST.rev=r.rev;pa.className="paper"+(k=="script"?" script":" board");pa.contentEditable=k=="script"?"true":"false";tb.hidden=k!="script";
  var m=null;try{m=r.content?sane(k,r.content):(r.html?legacy(k,r.html):null)}catch(x){m=null}buildDoc(k,m,d);docGen++;fixDoc();pa.style.minHeight="";var isS=k=="script";$("pgs").hidden=!isS;$("addpg").hidden=!isS;if(isS)reflow(true);$("pgs").classList.remove("cut");
  $("sc").scrollTop=0;pa.querySelectorAll(".it,.fd,.sy").forEach(function(e,i){e.style.setProperty("--i",Math.min(i,14))});ST.ap=0;stats();scenes();asst(null);mark(null);var h=hs();h.cur=snap();h.g=0};
 if(first){pa.classList.add("cut");A().docs.get(ST.proj.id,id).then(done)}else{pa.classList.add("cut");setTimeout(function(){A().docs.get(ST.proj.id,id).then(done)},300)}}
function body(){return readModel(ST.kind,pa)}
var tl,ts;function setS(s,t){var e=$("st");e.dataset.s=s;e.lastChild.textContent=t;document.dispatchEvent(new CustomEvent("sw:sync",{detail:{state:s}}))}
function dirty(){setS("local","本地已保存");stats();clearTimeout(ts);ts=setTimeout(flush,2200)}
function flush(){clearTimeout(ts);if($("st").dataset.s!="local")return Promise.resolve();setS("syncing","同步中…");return A().docs.save(ST.proj.id,ST.cur,{content:body(),rev:ST.rev}).then(function(r){ST.rev=r.rev;setS("synced","已同步");var m=ST.docs.filter(function(x){return x.id==ST.cur})[0];m.status=1;$("mats").querySelector('[data-id="'+ST.cur+'"]').dataset.st=1}).catch(function(x){if(x.conflict)setS("conflict","存在冲突，点击处理");else setS("error","同步失败，点击重试")})}
$("st").onclick=function(){var s=this.dataset.s;if(s=="error"){setS("local","本地已保存");flush()}if(s=="conflict")modal('<h3>处理同步冲突</h3><p class="mute">云端版本已发生变化。请先复制本地稿，或载入云端版本。载入云端版本会放弃尚未同步的本地修改。</p><button class="btn" id="copyLocal">复制本地稿</button><button class="btn pri" id="loadRemote">载入云端版本</button>')};
$("mc").addEventListener("click",function(e){if(e.target.id==="copyLocal"){var text=exportPlainText();if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(text).then(function(){toast("本地稿已复制")}).catch(function(){toast("复制失败，请手动复制正文")});else toast("浏览器不支持自动复制，请手动复制正文")}if(e.target.id==="loadRemote"){closeM();loadDoc(ST.cur)}});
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
function stats(){var c=Math.max(0,pa.innerText.replace(/\s/g,"").length-hl2());$("fw").textContent=c+" 字";meter();if(ST.kind=="script")reflow();else $("fp").textContent=""}
/* 右侧面板 */
function tabP(k){ST.pane=k;[].forEach.call($("pt").children,function(b){b.classList.toggle("on",b.dataset.p==k)});({scn:scenes,pgs:pagesPane,ast:assist,ver:vers})[k]()}
$("pt").onclick=function(e){if(e.target.dataset.p)tabP(e.target.dataset.p)};
function refreshPane(){if(ST.pane=="scn")scenes();else if(ST.pane=="pgs")pagesPane()}
function scenes(){if(ST.pane!="scn")return;var pb=$("pb");if(ST.kind!="script"){pb.innerHTML='<div class="mute">场景列表只在“剧本正文”中使用。这份材料按字段填写，内容自动保存。</div>';return}
 var L=sceneList(),g=GEO,n=ST.pages||1,cp=curP(),cs=cp;while(cs&&!cs.dataset.n)cs=cs.previousElementSibling;var cn=cs?cs.dataset.n:"",words=$("fw").textContent.replace(" 字","");
 var h='<div class="kpi"><div><b>'+L.length+'</b>场</div><div><b>'+n+'</b>页</div><div><b>'+words+'</b>字</div><div title="按行业惯例 1 页 ≈ 1 分钟估算"><b>'+n+'</b>分钟</div></div><div class="acts"><button class="btn" data-sa="end">＋ 在末尾新增一场</button></div>';
 L.forEach(function(s,i){var fr=Math.max(.1,s.h/g.cw);h+='<div class="scn'+(String(s.n)==cn?" cur":"")+'" data-n="'+s.n+'"><button class="li" data-k="'+i+'"><span class="sn">'+(s.n<10?"0":"")+s.n+'</span><span class="tt">'+esc(s.p.textContent.trim())+'</span><small>第 '+pageOf(s.p)+' 页 · 约 '+fr.toFixed(1)+' 页 · '+s.w+' 字</small></button><span class="mv"><button data-mv="-1" title="上移一场"'+(i?"":" disabled")+'>↑</button><button data-mv="1" title="下移一场"'+(i<L.length-1?"":" disabled")+'>↓</button><button data-sa="after" data-k="'+i+'" title="在其后新增一场">＋</button></span></div>'});
 if(!L.length)h+='<div class="mute" style="margin-top:14px">还没有场景。把一行设为“场景”（Tab 或 ⌘/Ctrl+2），或按 ⌘/Ctrl+Enter 新开一场，场次号会自动编排在这里。</div>';
 pb.innerHTML=h}
$("pb").onclick=function(e){var t=e.target,m=t.closest("[data-mv]");
 if(m){if(!m.disabled){var li=m.closest(".scn").querySelector(".li");moveScene(+li.dataset.k,+m.dataset.mv)}return}
 var sa=t.closest("[data-sa]");if(sa){newScene(sa.dataset.sa,sa.dataset.k);return}
 var l=t.closest(".li[data-k]");if(l){var s=sceneList()[+l.dataset.k];if(s)focusP(s.p);return}
 var pg=t.closest("[data-pg]");if(pg){goPage(+pg.dataset.pg);return}
 if(t.closest("#pgadd")){addPageEnd();return}
 if(t.closest("#pgbrk")){insertBreak();return}
 var a=t.closest("[data-a]");if(a){var card=a.closest(".sg"),suggestion=card&&card.dataset.text||"";if(a.dataset.a==="copy"&&suggestion){navigator.clipboard.writeText(suggestion).then(function(){toast("建议已复制")}).catch(function(){toast("复制失败，请手动复制")})}if(a.dataset.a==="ignore"&&card)card.remove()}
 var r=t.closest("[data-r]");if(r)A().versions.restore(ST.proj.id,r.dataset.r).then(function(){loadDoc(ST.cur);toast("已恢复到所选版本")}).catch(function(x){toast("恢复失败："+x.message)});
 if(t.id=="ga"){t.disabled=true;t.textContent="检查中…";var text=pa.innerText||"",checks=[];if(!text.trim())checks.push("当前材料还是空白，请先补充核心内容。");else{if(text.replace(/\\s/g,"").length<120)checks.push("当前内容较短，可继续补充具体人物、行动、阻碍或事实依据。");if(ST.kind==="script"){if(!pa.querySelector("p[data-t=s]"))checks.push("尚未建立明确的场景标题，请核对内外景、地点与时间。");if(!pa.querySelector("p[data-t=d]"))checks.push("目前没有对白段落，请确认本场是否确实以无对白行动推进。");if(!pa.querySelector("p[data-t=c]"))checks.push("目前没有人物标记，请确认出场人物是否清晰。")}else{var empty=[].slice.call(pa.querySelectorAll("[contenteditable=true]")).filter(function(x){return !x.innerText.trim()});if(empty.length)checks.push("仍有 "+empty.length+" 个结构字段未填写，建议检查是否有关键内容遗漏。")}}if(!checks.length)checks.push("基础完整性检查未发现明显空项；仍需人工核对逻辑、事实与创作质量。");var h="";checks.forEach(function(v){h+='<div class="sg" data-text="'+esc(v)+'">'+esc(v)+'<div><button class="btn" data-a="copy">复制建议</button><button class="btn" data-a="ignore">忽略</button></div></div>'});if($("sl"))$("sl").innerHTML=h;t.disabled=false;t.textContent="重新执行本地检查"}}
function assist(){$("pb").innerHTML='<div class="mute" style="margin-bottom:12px">本地完整性检查只检查结构与空项，不调用 AI，也不会擅自改写正文。</div><button class="btn pri" id="ga" style="width:100%">执行本地检查</button><div id="sl" style="margin-top:14px"></div>'}
function vers(){$("pb").innerHTML='<div class="mute">加载中…</div>';A().versions.list(ST.proj.id).then(function(vs){if(ST.pane!="ver")return;$("pb").innerHTML=vs.length?vs.map(function(v){return '<div class="li">版本 v'+v.n+' · '+fmt(v.at)+'<small>'+esc(v.note||"无备注")+'</small><button class="btn" style="margin-top:8px;padding:3px 10px;font-size:12px" data-r="'+esc(v.id)+'">恢复</button></div>'}).join(""):'<div class="mute">还没有版本。点击顶部“保存版本”留下一个可回看的节点。</div>'})}
$("tp").onclick=function(){$("s-edit").classList.toggle("noside")};
$("bk").onclick=function(){flush().then(function(){go("s-home",loadHome)})};
$("sv").onclick=function(){var b=this;b.disabled=true;flush().then(function(){if($("st").dataset.s!=="synced")throw new Error("当前内容尚未同步，不能创建版本");return A().versions.create(ST.proj.id,{note:ST.docs.filter(function(x){return x.id==ST.cur})[0].name})}).then(function(v){$("cn").textContent="版本 v"+v.n;var c=$("clap");c.classList.remove("go");void c.offsetWidth;c.classList.add("go");setTimeout(function(){c.classList.remove("go")},1900);if(ST.pane=="ver")vers()}).catch(function(e){toast("保存版本失败："+e.message)}).finally(function(){b.disabled=false})};
$("ex").onclick=function(){modal('<h3>导出与交付</h3><p class="mute">导出当前打开的材料；剧本正文按当前文档结构保留场景、人物、对白与分页。</p><label>格式</label><div class="opt" id="of"><button class="on" data-f="pdf">PDF / 打印</button><button data-f="docx">Word（DOCX）</button><button data-f="fdx">Final Draft（FDX）</button><button data-f="txt">纯文本（TXT）</button></div><div class="err" id="xe"></div><button class="btn pri" id="xg" style="margin-top:14px">开始导出</button>');
 $("of").onclick=function(e){if(e.target.dataset.f)[].forEach.call(this.children,function(b){b.classList.toggle("on",b==e.target)})};
 $("xg").onclick=function(){var f=$("of").querySelector(".on").dataset.f,w=f==="pdf"?window.open("about:blank","_blank"):null;this.disabled=true;this.textContent="正在生成…";flush().then(function(){if($("st").dataset.s!=="synced")throw new Error("当前内容尚未成功同步，请先解决保存问题再导出");return A().export(ST.proj.id,{format:f,printWindow:w})}).then(function(){closeM();toast(f==="pdf"?"已打开打印版式，请在浏览器中选择“保存为 PDF”":"已生成 "+f.toUpperCase()+" 文件")}).catch(function(x){if(w)w.close();$("xe").textContent=x.message;$("xg").disabled=false;$("xg").textContent="重试"})};
};
/* ---------- v3：分材料视图 / 格式辅助 / 质感交互 ---------- */
function hl2(){var a=pa.querySelector("h2"),b=pa.querySelector(".sub");return(a?a.innerText.replace(/\s/g,"").length:0)+(b?b.innerText.replace(/\s/g,"").length:0)}
function F(l,ph,c){return'<div class="fd '+(c||"")+'"><label>'+l+'</label><div contenteditable="true" data-ph="'+ph+'"></div></div>'}
function E(ph,c){return'<div contenteditable="true" class="'+(c||"")+'" data-ph="'+ph+'"></div>'}
var X='<span class="mv2"><button data-up aria-label="上移" title="上移">↑</button><button data-dn aria-label="下移" title="下移">↓</button></span><button class="x" data-x aria-label="删除">×</button>';
var TP={char:function(){return'<div class="it">'+X+F("姓名","")+F("想要什么","")+F("被什么阻止","")+F("转变","")+"</div>"},beat:function(){return'<div class="it bt">'+X+E("这个节点发生了什么")+"</div>"},rule:function(){return'<div class="it bt">'+X+E("一条规则")+"</div>"},scene:function(){return'<div class="it sr">'+X+'<span class="no"></span>'+E("场景")+E("人物")+E("事件")+"</div>"},log:function(){var d=new Date();return'<div class="it lg">'+X+'<time contenteditable="true">'+(d.getMonth()+1)+"月"+d.getDate()+"日</time>"+F("这一稿的意图","")+F("结果","")+"</div>"},note:function(){return'<div class="it nt">'+X+E("标签","tg")+E("记点什么：参考片、采风、素材……")+"</div>"}};
TP.relation=function(){return '<div class="it">'+X+F("人物A","填写人物姓名")+F("人物B","填写人物姓名")+F("关系性质","亲属 / 合作 / 对立")+F("形成原因","")+F("利益或情感连接","")+F("潜在矛盾","")+F("关系变化节点","")+'</div>'};
TP.source=function(){return '<div class="it">'+X+F("资料名称","")+F("作者 / 发布机构","")+F("出处与日期","")+F("关键内容","")+F("版权 / 授权备注","")+'</div>'};
TP.question=function(){return '<div class="it">'+X+F("采访问题","开放式问题")+F("追问方向","")+F("采访对象 / 目的","")+'</div>'};
TP.fact=function(){return '<div class="it">'+X+F("待核事实","")+F("证据来源","")+F("核查结论","")+F("核查日期 / 责任人","")+'</div>'};
TP.thread=function(){return '<div class="it">'+X+F("线索内容","")+F("埋设位置","")+F("预期回收位置","")+F("实际回收位置","")+F("当前状态与备注","")+'</div>'};
TP.visual=function(){return '<div class="it">'+X+F("参考对象 / 作品","")+F("视觉特征","")+F("可借鉴元素","")+F("适用场景","")+F("出处 / 链接","")+'</div>'};
TP.narration=function(){return '<div class="it">'+X+F("解说段落","")+F("对应画面 / 时间码","")+F("事实依据","")+F("来源标注","")+'</div>'};
TP.editSegment=function(){return '<div class="it">'+X+F("段落 / 时间码","")+F("核心素材","")+F("段落叙事功能","")+F("声音 / 转场设计","")+F("删改备注","")+'</div>'};
TP.episode=function(){return '<div class="it">'+X+F("集数 / 阶段","")+F("本集核心事件","")+F("人物行动","")+F("冲突升级","")+F("结尾钩子","")+'</div>'};
function LS(t,n,lb,ex){var h='<div class="wrap"><div class="lst '+(ex||"")+'">';for(var i=0;i<n;i++)h+=TP[t]();return h+'</div><button class="add" data-add="'+t+'">'+lb+"</button></div>"}
var KIND={pitch:function(){return'<div class="g2">'+F("题材与类型","例如：悬疑 / 家庭")+F("一句话故事","谁想要什么，被什么阻止")+F("核心冲突","主角与什么对抗","w")+F("目标观众","为谁而写")+F("独特卖点","这个故事凭什么不一样","w")+"</div>"},
synopsis:function(){var h="";[["起","故事如何开始"],["承","矛盾如何展开"],["转","最大的转折"],["合","如何收束"]].forEach(function(x){h+='<div class="sy"><i>'+x[0]+"</i>"+E(x[1])+"</div>"});return h+'<div class="meter"><b>0</b> / 300 字<div class="b"><span></span></div></div>'},
chars:function(){return LS("char",1,"＋ 添加人物","cg")},world:function(){return'<div class="g3"><div>'+F("时间","故事发生的年代与时长")+"</div><div>"+F("地点","主要空间与地理")+'</div><div><div class="gl2">规则</div>'+LS("rule",2,"＋ 添加规则")+"</div></div>"},
outline:function(){var h='<div class="g3">';["第一幕 · 建置","第二幕 · 对抗","第三幕 · 解决"].forEach(function(a){h+='<div class="act"><h4>'+a+"</h4>"+LS("beat",2,"＋ 添加节点")+"</div>"});return h+"</div>"},
beats:function(){return'<div class="syncbar"><button class="btn" data-sync>从剧本正文同步场次</button><span>按场景标题生成分场表，已有同名场景不会重复。</span></div><div class="rh"><span></span><span>场景</span><span>人物</span><span>事件</span></div>'+LS("scene",3,"＋ 添加一场","rows")},
script:function(){return"<p data-t='s' data-ph='场景标题，例如：内景 · 老屋 · 夜'></p><p data-ph='动作与环境描写'></p>"},
revlog:function(){return LS("log",1,"＋ 记录一次改稿","tl")},notes:function(){return LS("note",2,"＋ 添加笔记","mas")}};
var FORM_TEMPLATES={
projectIdea:["核心创意与切入角度","题材类型与表达主题","叙事方式与视听风格","目标受众与项目定位","创新点与实现路径"],
logline:["主人公是谁","主人公的身份与处境","主人公明确想要什么","核心阻碍是什么","失败代价 / 独特情境","一句话故事表述"],
storySynopsis:["故事开端与人物处境","激励事件与主动目标","关键事件及主要转折","危机、高潮与最终选择","结局及人物变化"],
projectSynopsis:["项目核心设定与类型定位","主人公处境、目标与关键困境","核心人物关系与主要对立","持续性故事引擎与阶段升级","全片 / 全剧主线走向与结局方向"],
characterBio:["基本身份、年龄与职业","成长经历与关键经验","外在目标与内在需求","性格优势、缺陷与行为习惯","人物秘密与关系矛盾","人物弧光与关键选择"],
seriesCharacterBio:["人物身份与全剧核心处境","前史、关键经历与秘密","贯穿全剧的长期目标","阶段性任务与关系变化","跨集人物弧光","结局状态与最终选择"],
coreCharacter:["人物身份标签与记忆点","明确欲望与现实目标","核心缺陷及行为底层逻辑","人物反差、秘密与反转空间","主要关系与利益绑定","成长路径与结局状态"],
roleSetting:["角色定位与叙事功能","性格、欲望、缺陷与行为习惯","人物关系及核心冲突","视觉轮廓、服装道具与动作特征","关键表演节点与角色变化"],
seriesOutline:["全剧核心命题与故事引擎","主要人物及主线目标","主线、支线与人物弧光","故事阶段划分与关键转折","中后段危机与高潮","结局收束及人物终局"],
revisionNote:["本轮修改目标","原稿存在的具体问题","结构与情节调整","人物与关系调整","场景 / 对白调整","修改原因与效果判断","尚未解决的问题"],
episodeSynopsis:["本集核心事件","主要人物行动与关系变化","本集关键转折","主线 / 支线推进","本集结尾状态"],
episodeOutline:["开场状态与本集任务","主要段落及行动目标","冲突升级与信息揭示","关键转折与人物选择","结尾悬念 / 情绪落点"],
statement:["创作缘起与核心表达","主题立场与现实观察","人物 / 事件的选择逻辑","叙事结构与视听策略","创作难点及处理方式"],
projectIntro:["项目名称、类型与规格","核心故事 / 内容简介","主要人物或拍摄对象","主题价值与项目特色","主创信息与开发阶段"],
episodePlan:["总集数、单集时长与整体节奏","全剧阶段划分及阶段任务","逐集核心事件与人物行动","每集冲突升级、信息揭示与情绪落点","每集结尾钩子及下一集承接","跨集伏笔、回收与连续性检查"],
thread:["线索 / 伏笔内容","关联人物","首次埋设位置","预期回收位置","实际回收位置","当前状态与连续性备注"],
issue:["核心议题与关键问题","议题产生的现实背景","不同主体的立场与利益关系","可调查、可验证的事实问题","影片希望形成的观察与思考"],
subject:["基本身份与现实处境","人物经历及当前关键事件","主要诉求、矛盾与关系网络","可持续观察的行动与变化","拍摄可及性、授权与伦理风险"],
interview:["采访对象与采访目标","核心问题","追问方向","需要核实的事实","采访伦理与敏感边界"],
research:["资料名称与类型","作者 / 发布机构","发布时间与原始出处","关键内容与可用信息","与影片的关联","版权 / 授权及引用备注"],
factcheck:["待核实事实","当前说法与出处","独立证据 / 交叉来源","核查过程","核查结论与可信程度"],
docOutline:["影片核心问题与观察视角","主要人物 / 主体线","关键事件与阶段变化","段落组织与信息推进","结尾状态与开放问题"],
scenePlan:["场景 / 地点与时间","拍摄对象及现场行动","预期画面与景别","同期声 / 采访 / 环境声","拍摄条件、许可与风险"],
narration:["解说段落","对应画面 / 时间码","必要背景与事实信息","观点表达及证据依据","来源标注与事实核查"],
shooting:["场景标题与拍摄时空","拍摄对象及现场行动","画面内容、景别与运动","同期声、采访与环境声","现场调度、素材编号与执行备注"],
editing:["影片段落与时间码范围","核心素材及来源编号","段落叙事功能与信息增量","声音、音乐与转场设计","删减、补拍及结构调整说明","事实准确性与最终核对"],
visual:["整体视觉方向与参考依据","色彩体系及情绪对应","造型、场景与材质规范","镜头、构图与运动原则","光线、特效与动画节奏","跨场景一致性检查"]
};
Object.keys(FORM_TEMPLATES).forEach(function(k){KIND[k]=function(){return '<div class="g2">'+FORM_TEMPLATES[k].map(function(label){return F(label,'填写'+label)}).join('')+'</div>'}});
KIND.relations=function(){return '<div class="relation-guide"><b>人物关系记录</b><p>每条记录对应一组人物关系，填写双方人物、关系性质、形成原因、利益或情感连接及变化节点。</p></div>'+LS("relation",1,"＋ 添加一组人物关系","rows")};
KIND.research=function(){return '<div class="g2">'+FORM_TEMPLATES.research.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("source",1,"＋ 添加一条资料来源","rows")};
KIND.interview=function(){return '<div class="g2">'+FORM_TEMPLATES.interview.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("question",2,"＋ 添加采访问题","rows")};
KIND.factcheck=function(){return '<div class="g2">'+FORM_TEMPLATES.factcheck.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("fact",1,"＋ 添加一条核查记录","rows")};
KIND.thread=function(){return '<div class="g2">'+FORM_TEMPLATES.thread.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("thread",1,"＋ 添加一条线索记录","rows")};
KIND.episodePlan=function(){return '<div class="g2">'+FORM_TEMPLATES.episodePlan.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("episode",1,"＋ 添加逐集规划","rows")};
KIND.editing=function(){return '<div class="g2">'+FORM_TEMPLATES.editing.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("editSegment",1,"＋ 添加剪辑段落","rows")};
KIND.scenePlan=function(){return '<div class="g2">'+FORM_TEMPLATES.scenePlan.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("scene",1,"＋ 添加拍摄场景","rows")};
KIND.shooting=function(){return '<div class="g2">'+FORM_TEMPLATES.shooting.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("scene",1,"＋ 添加拍摄场次","rows")};
KIND.docOutline=function(){return '<div class="g2">'+FORM_TEMPLATES.docOutline.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("beat",1,"＋ 添加叙事段落","rows")};
KIND.visual=function(){return '<div class="g2">'+FORM_TEMPLATES.visual.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("visual",1,"＋ 添加视觉参考","rows")};KIND.narration=function(){return '<div class="g2">'+FORM_TEMPLATES.narration.map(function(label){return F(label,'填写'+label)}).join('')+'</div>'+LS("narration",1,"＋ 添加解说段落","rows")};
function meter(){if(ST.kind!="synopsis")return;var n=0;pa.querySelectorAll(".sy [contenteditable]").forEach(function(e){n+=e.textContent.replace(/\s/g,"").length});var m=pa.querySelector(".meter");if(m){m.querySelector("b").textContent=n;m.style.setProperty("--w",Math.min(100,n/3)+"%")}}
pa.addEventListener("click",function(e){
 var pbk=e.target.closest("p[data-t=pb]");if(pbk&&ST.kind=="script"){pbk.remove();afterInput(false);toast("已移除分页",{label:"撤销",fn:function(){hist(-1)}});return}
 var mvb=e.target.closest("[data-up],[data-dn]");if(mvb){var mit=mvb.closest(".it"),up=mvb.hasAttribute("data-up"),sib=mit&&(up?mit.previousElementSibling:mit.nextElementSibling);
  if(sib&&sib.classList.contains("it")&&!sib.hasAttribute("data-del")){mit.style.animation="none";sib.style.animation="none";if(up)mit.parentNode.insertBefore(mit,sib);else mit.parentNode.insertBefore(sib,mit);record(false);dirty()}return}
 var syb=e.target.closest("[data-sync]");if(syb){syncScenes(syb);return}
 var b=e.target.closest("[data-add]"),x=e.target.closest("[data-x]");
 if(b){var l=b.parentNode.querySelector(".lst");l.insertAdjacentHTML("beforeend",TP[b.dataset.add]());var n=l.lastElementChild;n.style.setProperty("--i",0);var f=n.querySelector("[contenteditable]");if(f)f.focus();record(false);dirty()}
 if(x){var it=x.closest(".it"),par=it.parentNode,nx=it.nextSibling,g=docGen;it.setAttribute("data-del","");it.style.opacity=0;it.style.transform="scale(.95)";record(false);dirty();
  setTimeout(function(){if(it.hasAttribute("data-del")&&it.parentNode)it.remove()},350);
  toast("已删除一项",{label:"撤销",fn:function(){if(g!==docGen)return;it.removeAttribute("data-del");it.style.opacity="";it.style.transform="";it.style.animation="none";if(!it.isConnected){if(nx&&nx.parentNode===par)par.insertBefore(it,nx);else par.appendChild(it)}record(false);dirty()}})}});
function parts(t){var o={0:0,1:0,2:0};t.split("·").map(function(x){return x.trim()}).filter(Boolean).forEach(function(x){if(/^(内景|外景|内外景)$/.test(x))o[0]=x;else if(/^(日|夜|晨|黄昏|清晨|傍晚|凌晨)$/.test(x))o[2]=x;else o[1]=x});return o}
function scn(p,i,v){var o=parts(p.textContent);o[i]=v;p.textContent=[o[0],o[1],o[2]].filter(Boolean).join(" · ")}
function cen(p){var c=$("sc"),a=p.getBoundingClientRect(),b=c.getBoundingClientRect();c.scrollBy({top:a.top-b.top-b.height/2+a.height/2,behavior:"smooth"})}
function focusP(p){reflow(true);var r=document.createRange();r.selectNodeContents(p);r.collapse(false);var s=getSelection();pa.focus();s.removeAllRanges();s.addRange(r);mark(p);cen(p);p.classList.remove("pls");void p.offsetWidth;p.classList.add("pls")}
function tbClick(k){if(ST.kind!="script")return;var p=curP()||[].filter.call(pa.children,function(x){return x.dataset.t!="pb"}).pop();if(!p)return;if(p.textContent.trim()&&(p.dataset.t||"")!=k){var n=mkP(k,"");p.after(n);p=n;record(false);dirty()}else setT(p,k);ST.ap=0;focusP(p)}
function asst(p){var a=$("asl");if(ST.kind!="script"){a.innerHTML="<span>按字段填写，内容自动保存。点“＋”添加条目，悬停条目右上角可删除。</span>";ST.ap=null;return}
 var t=p?p.dataset.t||"":"";if(ST.ap===p&&a.dataset.k===t)return;ST.ap=p;a.dataset.k=t;var g=[],h;
 if(t=="s"){h="场景标题 · 点选即可组合";var L=[];pa.querySelectorAll("p[data-t=s]").forEach(function(x){var l=parts(x.textContent)[1];if(l&&L.indexOf(l)<0)L.push(l)});g=[["io",["内景","外景","内外景"]],["tm",["日","夜","晨","黄昏"]],["lc",L.slice(0,6)]]}
 else if(t=="c"){var N=[];pa.querySelectorAll("p[data-t=c]").forEach(function(x){var n=x.textContent.trim();if(n&&N.indexOf(n)<0&&x!==p)N.push(n)});g=[["c",N.slice(0,8)]];h=N.length?"人物 · 点选已出场人物，Enter 后接对白":"人物 · 直接输入姓名，Enter 后接对白"}
 else if(t=="d"){var w="",q=p&&p.previousElementSibling;while(q&&!w){if(q.dataset.t=="c")w=q.textContent.trim();q=q.previousElementSibling}h="对白 · "+(w||"未指定人物")+" 说";g=[["a",["……","——","？","！"]]]}
 else if(t=="b"){h="括号 · 表演提示";g=[["b",["低声","冷笑","迟疑","画外音","对自己","看向别处"]]]}
 else if(t=="t"){h="转场";g=[["t",["切至","淡入","淡出","叠化","闪回","黑场"]]]}
 else{h="动作 · 常用起笔";g=[["a",["沉默片刻","转身","走向","看向","推开门","点燃一支烟"]]]}
 var s="<span>"+h+"</span>",i=0;g.forEach(function(x){x[1].forEach(function(v){s+='<button class="chip" style="--i:'+i+++'" data-k="'+x[0]+'" data-v="'+v+'">'+v+"</button>"});s+='<span class="vs"></span>'});a.innerHTML=s}
$("asl").onmousedown=function(e){if(e.target.closest(".chip"))e.preventDefault()};
$("asl").onclick=function(e){var c=e.target.closest(".chip");if(!c)return;var p=ST.ap||curP();if(!p)return;var k=c.dataset.k,v=c.dataset.v;
 if(k=="io")scn(p,0,v);else if(k=="tm")scn(p,2,v);else if(k=="lc")scn(p,1,v);else if(k=="c"||k=="t")p.textContent=v;else if(k=="b")p.textContent="（"+v+"）";
 else{if(curP()!==p)focusP(p);insText(v)}
 var ap=ST.ap;fixDoc();if(k!="a")focusP(p);else mark(p);ST.ap=ap;record(false);dirty();clearTimeout(tl);tl=setTimeout(scenes,300)};
document.addEventListener("pointermove",function(e){var c=e.target.closest&&e.target.closest(".it,.pj,.last");if(c){var r=c.getBoundingClientRect();c.style.setProperty("--mx",e.clientX-r.left+"px");c.style.setProperty("--my",e.clientY-r.top+"px")}document.documentElement.style.setProperty("--px",(e.clientX/innerWidth-.5).toFixed(3))});
/* ---------- v4：场次编号 / 真分页 / 页面管理 ----------
   场次号与页码都由排版实时计算，不写入存储；只有“手动分页”是文档内容（类型 pb）。
   页面按 A4 比例排版，整块下推：场景标题/人物/括号不会孤悬在页底，且各设备页数一致（整页等比缩放）。 */
var GEO={PH:976,PT:82,PB:76,G:30,step:1006,cw:818},KWN={s:1,c:1,b:1},rf=0;
function esc(x){return String(x==null?"":x).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
function fit(){var sc=$("sc"),w=sc.clientWidth-40,fs=Math.max(7,Math.min(16.5,w/41.82));if(Math.abs(fs-(fit.v||0))>.005){fit.v=fs;sc.style.setProperty("--fs",fs.toFixed(3)+"px")}}
function geo(){var cs=getComputedStyle(pa),fs=parseFloat(cs.fontSize),W=pa.getBoundingClientRect().width,PH=W*297/210,PT=parseFloat(cs.paddingTop),PB=parseFloat(cs.paddingBottom),G=fs*1.8;GEO={PH:PH,PT:PT,PB:PB,G:G,step:PH+G,cw:PH-PT-PB};return GEO}
function pageOf(p){return Math.max(1,Math.min(ST.pages||1,Math.floor((p.offsetTop+2)/GEO.step)+1))}
function renumber(){var n=0;[].forEach.call(pa.children,function(p){var v=p.dataset.t=="s"&&p.textContent.trim()?String(++n):null;if(v){if(p.getAttribute("data-n")!==v)p.setAttribute("data-n",v)}else if(p.hasAttribute("data-n"))p.removeAttribute("data-n")});return n}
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
 [].forEach.call(pg.children,function(s,k){s.style.top=k*g.step+"px";s.style.height=g.PH+"px";var a=s.firstChild,b=s.lastChild,v=(k+1)+".";if(a.textContent!==ti)a.textContent=ti;if(b.textContent!==v)b.textContent=v})}
function doReflow(){rf=0;if(ST.kind!="script"||!ST.cur||$("s-edit").hidden)return;fit();var cp=curP(),act=document.activeElement===pa;renumber();var n=paginate();ST.pages=n;sheets(n);
 $("fp").textContent="共 "+n+" 页 · 约 "+n+" 分钟";
 if(cp&&act&&!composing){var sc=$("sc"),r=cp.getBoundingClientRect(),sr=sc.getBoundingClientRect(),delta=0;if(r.bottom>sr.bottom-28)delta=r.bottom-sr.bottom+36;else if(r.top<sr.top+12)delta=r.top-sr.top-36;if(delta)sc.scrollTo({top:sc.scrollTop+delta,behavior:"auto"})}
 mark(cp);clearTimeout(tl);tl=setTimeout(refreshPane,250)}
function reflow(now){if(now){cancelAnimationFrame(rf);doReflow();return}if(!rf)rf=requestAnimationFrame(doReflow)}
function hiPane(n,pg){var b=$("pb");[].forEach.call(b.querySelectorAll(".scn"),function(e){e.classList.toggle("cur",e.dataset.n==n)});[].forEach.call(b.querySelectorAll(".pgr"),function(e){e.classList.toggle("cur",+e.dataset.pg==pg-1)})}
function sceneList(){var out=[],c=null;[].forEach.call(pa.children,function(p){if(p.dataset.t=="s"&&p.textContent.trim()){c={p:p,n:out.length+1,h:p.offsetHeight,w:0};out.push(c)}else if(c&&p.dataset.t!="pb"){c.h+=p.offsetHeight+6;c.w+=p.textContent.replace(/\s/g,"").length}});return out}
function newPb(){var b=mkP("pb","");b.setAttribute("contenteditable","false");return b}
function newScene(mode,k){if(ST.kind!="script")return;var n,p;
 if(mode=="end"||mode=="after"){var at=pa.lastElementChild;
  if(mode=="after"){var s=sceneList()[+k];if(s){at=s.p;while(at.nextElementSibling&&!(at.nextElementSibling.dataset.t=="s"&&at.nextElementSibling.textContent.trim()))at=at.nextElementSibling}}
  n=mkP("s","");if(at)at.after(n);else pa.appendChild(n);n.after(mkP("",""))}
 else{p=curP()||pa.lastElementChild;if(!p)return;
  if(p.dataset.t!="pb"&&p.dataset.t!="s"&&!p.textContent.trim()){setT(p,"s");n=p;if(!p.nextElementSibling)p.after(mkP("",""))}
  else{n=mkP("s","");p.after(n);n.after(mkP("",""))}}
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
function moveScene(k,d){var L=sceneList(),a=L[k],b=L[k+d];if(!a||!b)return;var ps=[].slice.call(pa.children);
 function rng(s){var i=ps.indexOf(s.p),j=i+1;while(j<ps.length&&!(ps[j].dataset.t=="s"&&ps[j].textContent.trim()))j++;return ps.slice(i,j)}
 var ra=rng(a),rb=rng(b);if(d<0){ra.forEach(function(e){pa.insertBefore(e,rb[0])})}else{rb.forEach(function(e){pa.insertBefore(e,ra[0])})}
 fixDoc();record(false);dirty();focusP(a.p);toast("场次已调整，编号已自动更新")}
function pagesPane(){if(ST.pane!="pgs")return;var pb=$("pb");if(ST.kind!="script"){pb.innerHTML='<div class="mute">页面只在“剧本正文”中使用。</div>';return}
 var g=GEO,n=ST.pages||1,pg=[],cp=curP(),cur=cp?pageOf(cp)-1:-1,i;for(i=0;i<n;i++)pg.push({t:"",s:[],f:0});
 [].forEach.call(pa.children,function(p){if(p.dataset.t=="pb")return;var k=Math.min(n-1,Math.max(0,Math.floor((p.offsetTop+2)/g.step))),o=pg[k],tx=p.textContent.trim();if(!o.t&&tx)o.t=tx;if(p.dataset.n)o.s.push(+p.dataset.n);var b=p.offsetTop+p.offsetHeight-k*g.step-g.PT;if(b>o.f)o.f=b});
 var h='<div class="acts"><button class="btn pri" id="pgadd">＋ 末尾添加新页</button><button class="btn" id="pgbrk" title="⌘/Ctrl+Shift+Enter">在光标处分页</button></div><div class="mute" style="font-size:12px;margin:0 0 12px">页面按 A4 排版自动计算，按行业惯例 1 页 ≈ 1 分钟。需要强制换页时插入分页符。</div>';
 pg.forEach(function(o,k){var f=Math.round(Math.max(0,Math.min(1,o.f/g.cw))*100),sc=o.s.length?"场 "+o.s[0]+(o.s.length>1?"–"+o.s[o.s.length-1]:""):"续";h+='<button class="pgr'+(k==cur?" cur":"")+'" data-pg="'+k+'"><i>'+(k+1)+'</i><span><b>'+(esc(o.t.slice(0,26))||"空白页")+'</b><small>'+sc+' · 已用 '+f+'%</small></span><em style="--f:'+f+'%"></em></button>'});
 pb.innerHTML=h}
function syncScenes(btn){var lb="从剧本正文同步场次";btn.disabled=true;btn.textContent="读取中…";
 flush().then(function(){var scriptDoc=ST.docs.filter(function(d){return d.materialType==="文学剧本"||d.kind==="script"})[0];if(!scriptDoc)throw new Error("当前项目没有文学剧本材料");return A().docs.get(ST.proj.id,scriptDoc.id)}).then(function(r){var m=null;try{m=r.content?sane("script",r.content):(r.html?legacy("script",r.html):null)}catch(x){}
  var sc=[],cur=null;((m&&m.b)||[]).forEach(function(x){var t=x[0],tx=x[1].trim();if(t=="s"){cur=tx?{h:tx,c:[]}:null;if(cur)sc.push(cur)}else if(t=="c"&&cur&&tx&&cur.c.indexOf(tx)<0)cur.c.push(tx)});
  var ls=pa.querySelector(".lst"),have={},add=0;
  [].slice.call(ls.children).forEach(function(it){if(!it.classList.contains("it")||it.hasAttribute("data-del"))return;var f=ced(it);if(!f.some(function(e){return e.textContent.trim()}))it.remove();else if(f[0]&&f[0].textContent.trim())have[f[0].textContent.trim()]=1});
  sc.forEach(function(s){if(have[s.h])return;ls.insertAdjacentHTML("beforeend",TP.scene());var it=ls.lastElementChild,f=ced(it);put(f[0],s.h);put(f[1],s.c.join("、"));have[s.h]=1;add++});
  btn.disabled=false;btn.textContent=lb;if(add){record(false);dirty()}
  toast(sc.length?(add?"已同步 "+add+" 场":"分场表已是最新"):"剧本正文里还没有场景标题")})
 .catch(function(x){btn.disabled=false;btn.textContent=lb;toast("同步失败："+x.message)})}
$("addpg").onclick=addPageEnd;
if(window.ResizeObserver)new ResizeObserver(function(){reflow()}).observe($("sc"));
if(document.fonts&&document.fonts.addEventListener)document.fonts.addEventListener("loadingdone",function(){reflow()});
/* ---------- 启动 ---------- */
addEventListener("resize",function(){tabTo(tabs.querySelector(".on"));reflow()});
document.fonts.ready.then(function(){tabTo(tabs.querySelector(".on"));reflow()});tabTo(tabs.querySelector(".on"));
setTimeout(function(){$("l1").classList.add("o");$("l2").classList.add("o")},120);
A().auth.me().then(function(u){if(u){$("s-auth").hidden=true;toHome()}}).catch(function(x){$("ae").textContent="暂时无法验证登录状态："+x.message+"。请检查网络后重试。"});
