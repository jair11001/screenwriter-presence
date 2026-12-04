
/* ---------- Production API adapter ---------- */
(function(){
  if(window.ScreenwriterAPI)return;
  var BASE=(document.querySelector('meta[name="screenwriter-api-base"]')||{}).content||"";if(!BASE||BASE.indexOf("__SCREENWRITER_API_BASE__")>=0)BASE="https://screenwriter-presence-api.shanshifilm.workers.dev";BASE=BASE.replace(/\/$/,"");
  var TOKEN="screenwriter-presence-token";
  var updatedAt={},currentDoc={},kindById={};
  function request(path,options){
    options=options||{};
    var headers={"Content-Type":"application/json"};
    var token=localStorage.getItem(TOKEN);
    if(token)headers.Authorization="Bearer "+token;
    return fetch(BASE+"/api"+path,{method:options.method||"GET",headers:headers,body:options.body?JSON.stringify(options.body):undefined})
      .then(function(r){return r.json().catch(function(){return {error:"服务器响应格式错误"}}).then(function(data){
        if(!r.ok){var e=new Error(data.error||("请求失败："+r.status));e.status=r.status;e.conflict=r.status===409;throw e}
        return data;
      })});
  }
  function project(p){return {id:p.id,title:p.title,type:p.project_type,status:p.status,updatedAt:p.updated_at||p.updatedAt||Date.now()}}
  var kindMap={
    "选题策划":"pitch","项目创意":"projectIdea","项目简介":"projectIntro","一句话故事":"oneLine","一句话简述":"oneLine","故事梗概":"storySynopsis","项目梗概":"projectSynopsis",
    "人物小传":"chars","全剧人物小传":"chars","人物关系表":"relations","核心人物设定":"coreCharacter","角色设定":"roleDesign",
    "世界观设定":"world","故事大纲":"outline","全剧故事大纲":"outline","分场大纲":"beats","文学剧本":"script",
    "修改记录":"revlog","修改说明":"changeNote","创作阐述":"notes","备注资料":"notes","投稿梗概（300—500字）":"submissionSynopsis",
    "资料与史料":"docSources","核心议题":"docIssue","拍摄对象":"docSubject","采访提纲":"docInterview","事实核查记录":"docFactCheck",
    "叙事大纲":"docNarrative","场景规划":"docScenePlan","解说词":"docNarration","拍摄脚本":"docShooting","剪辑结构":"docEdit",
    "分集梗概":"episodeSynopsis","分集大纲":"episodeOutline","集数规划":"episodePlan","单集剧本":"singleEpisode","跨集情节线索":"plotThread",
    "分镜头脚本":"storyboard","视觉风格设定":"visualStyle","拍摄计划":"docShootPlan"
  };
  function groupFor(kind){return ({
    pitch:"前期策划",projectIdea:"前期策划",projectIntro:"前期策划",oneLine:"前期策划",storySynopsis:"前期策划",projectSynopsis:"前期策划",
    chars:"人物开发",relations:"人物开发",coreCharacter:"人物开发",roleDesign:"人物开发",
    docIssue:"纪录片开发",docSubject:"纪录片开发",docInterview:"纪录片开发",docSources:"纪录片开发",docFactCheck:"纪录片开发",
    world:"结构搭建",outline:"结构搭建",beats:"结构搭建",episodeSynopsis:"分集开发",episodeOutline:"分集开发",episodePlan:"分集开发",
    singleEpisode:"正文写作",plotThread:"分集开发",docNarrative:"纪录片结构",docScenePlan:"纪录片结构",docNarration:"纪录片结构",
    docShooting:"拍摄执行",docShootPlan:"拍摄执行",docEdit:"后期剪辑",storyboard:"镜头创作",visualStyle:"镜头创作",
    submissionSynopsis:"投稿交付",script:"正文写作",revlog:"正文写作",changeNote:"正文写作",notes:"创作资料"
  })[kind]||"创作材料"}
  function hintFor(kind){return ({
    pitch:"题材、类型与核心冲突",projectIdea:"核心创意、叙事方式与差异化表达",projectIntro:"项目定位、主题、主要人物与表达方向",
    oneLine:"30—100字，压缩主角、目标与核心阻碍",storySynopsis:"800—1500字，完整叙述故事起承转合",
    projectSynopsis:"项目定位、主要人物与持续性冲突",chars:"人物欲望、阻碍与转变",relations:"人物关系、利益连接与变化节点",
    coreCharacter:"人物身份、目标、阻碍与弧光",roleDesign:"角色功能、行为习惯与视觉识别",
    world:"时间、地点与故事规则",outline:"故事结构与关键节点",beats:"逐场梳理场景、人物与事件",
    episodeSynopsis:"逐集梳理事件、转折与结尾状态",episodeOutline:"逐集拆解戏剧段落与钩子",episodePlan:"集数、每集任务与结尾悬念",
    singleEpisode:"先选集数，再写本集完整剧本",plotThread:"伏笔、人物关联、埋设与回收位置",
    docIssue:"议题、现实背景与可核查问题",docSubject:"拍摄对象处境、行动与拍摄伦理",
    docInterview:"采访目标、主问题、追问与交叉核实",docSources:"资料来源、形成时间、可信度与版权",
    docFactCheck:"事实陈述、证据来源与核查结论",docNarrative:"真实事件、人物行动与信息揭示顺序",
    docScenePlan:"地点、行动、拍摄条件与许可",docNarration:"解说词与影像段落对应",docShooting:"拍摄对象、画面、声音与执行要点",
    docShootPlan:"拍摄日程、人员、设备、许可与风险预案",docEdit:"素材、段落结构、时间码与剪辑逻辑",
    storyboard:"镜号、时长、景别、运动、画面、光线与声音",visualStyle:"色彩、构图、材质、光线与镜头运动",
    submissionSynopsis:"300—500字，符合夏衍杯投稿梗概要求",script:"按规范格式撰写剧本正文",
    revlog:"记录每次改稿的意图与结果",changeNote:"本次修改范围、原因与遗留问题",notes:"采风、参考片与创作资料"
  })[kind]||"创作材料"}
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
      me:function(){if(!localStorage.getItem(TOKEN))return Promise.resolve(null);return request("/auth/me").then(function(r){return r.user}).catch(function(e){if(e.status===401){localStorage.removeItem(TOKEN);return null}throw e})},
      login:function(a){return request("/auth/login",{method:"POST",body:{email:a.email,password:a.password}}).then(function(r){localStorage.setItem(TOKEN,r.token);return r.user})},
      register:function(a){return request("/auth/register",{method:"POST",body:{email:a.email,password:a.password}}).then(function(r){localStorage.setItem(TOKEN,r.token);return r.user})},
      forgot:function(){return Promise.reject(new Error("密码重置功能尚未接入，请联系平台管理员"))},
      logout:function(){localStorage.removeItem(TOKEN);return Promise.resolve(true)}
    },
    projects:{
      list:function(){return request("/projects").then(function(r){return r.projects.map(project)})},
      create:function(a){return request("/projects",{method:"POST",body:{title:a.title,projectType:a.type,targetWords:0}}).then(function(r){return project(r.project)})},
      remove:function(id){return request("/projects/"+encodeURIComponent(id),{method:"DELETE"})}
    },
    admin:{
      users:function(){return request("/admin/users").then(function(r){return r.users})},
      update:function(id,patch){return request("/admin/users/"+encodeURIComponent(id),{method:"PATCH",body:patch})}
    },
    docs:{
      list:function(projectId){return request("/projects/"+encodeURIComponent(projectId)+"/materials").then(function(r){
        return r.materials.map(function(m){var kind=kindMap[m.material_type]||"notes";kindById[m.id]=kind;return {id:m.id,kind:kind,name:m.title||m.material_type,hint:hintFor(kind),group:groupFor(kind),status:m.plain_text?1:0,materialType:m.material_type}})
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
    export:function(){return Promise.reject(new Error("正式导出服务尚未接入；为避免生成空文件，当前暂不提供模拟下载"))},
    assist:{
      suggest:function(){return Promise.reject(new Error("AI 辅助服务尚未接入正式 API"))},
      decide:function(){return Promise.reject(new Error("AI 辅助服务尚未接入正式 API"))}
    }
  };
})();
var A=function(){return window.ScreenwriterAPI},$=function(i){return document.getElementById(i)},ST={proj:null,docs:[],cur:null,rev:0,user:null,adminUsers:[]};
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
$("fg").onclick=function(e){e.preventDefault();var m=$("em").value;if(!m){$("ae").textContent="请先填写邮箱地址";return}A().auth.forgot(m).then(function(){toast("如果该邮箱已注册，重置邮件已发送")})};
$("af").onsubmit=function(e){e.preventDefault();var b=$("ab"),er=$("ae");er.textContent="";b.disabled=true;b.textContent="请稍候…";
 A().auth[mode]({email:$("em").value.trim(),password:$("pw").value}).then(function(user){ST.user=user;toHome()}).catch(function(x){er.textContent=x.message;$("af").parentNode.classList.remove("shake");void $("af").offsetWidth;$("af").parentNode.classList.add("shake");b.disabled=false;tabTo(tabs.querySelector(".on"))})};
var lines=[["sh","内景 · 老屋 · 夜"],["","雨水顺着窗框渗进来。桌上的录音机还亮着红灯。"],["ch","陈默"],["dl","如果还有下一页，我想把没说完的话写下来。"]];
(function type(){var box=$("typ"),li=0,ci=0,el;function nx(){if(li>=lines.length){setTimeout(function(){box.innerHTML="";li=0;ci=0;nx()},4200);return}if(!ci){el=document.createElement("div");el.className=lines[li][0];box.appendChild(el)}
 el.innerHTML=lines[li][1].slice(0,++ci)+'<span class="caret"></span>';if(ci>=lines[li][1].length){el.textContent=lines[li][1];li++;ci=0;setTimeout(nx,500)}else setTimeout(nx,70)}setTimeout(nx,2200)})();

/* ---------- 剧本导入：DOCX / FDX / TXT / Fountain -> 原生剧本段落 ---------- */
function classifyImportedLine(line,previous,next){
 var value=line.trim();
 if(/^(内景|外景|内外景|INT\.?|EXT\.?|INT\.\/EXT\.?|I\/E\.?)\s*[·. ]/i.test(value))return "sceneHeading";
 if(/^(切至|切入|淡出|淡入|叠化|转场|CUT TO:|FADE (IN|OUT)|DISSOLVE TO:)/i.test(value))return "transition";
 if(/^（[^）]+）$|^\([^)]{1,40}\)$/.test(value))return "parenthetical";
 if(/^[\u4e00-\u9fa5·]{2,6}$/.test(value)&&next.trim()&&next.trim().length<100&&!/^(内景|外景|内外景|INT\.|EXT\.)/i.test(next.trim()))return "characterCue";
 if(/^[A-Z][A-Z0-9 .()'_-]{1,28}$/.test(value)&&next.trim())return "characterCue";
 if(previous.trim()&&/^[\u4e00-\u9fa5·]{2,6}$/.test(previous.trim()))return "dialogue";
 if(/^[A-Z][A-Z0-9 .()'_-]{1,28}$/.test(previous.trim()))return "dialogue";
 return "action";
}
function importedTextParagraphs(value){
 var lines=value.replace(/\r\n?/g,"\n").split("\n").map(function(line){return line.trim()}).filter(Boolean);
 return lines.map(function(line,index){return {text:line,type:classifyImportedLine(line,lines[index-1]||"",lines[index+1]||"")}});
}
function importedFdxParagraphs(value){
 var xml=new DOMParser().parseFromString(value,"application/xml");
 if(xml.querySelector("parsererror"))throw new Error("Final Draft 文件结构无法解析");
 return Array.from(xml.getElementsByTagName("Paragraph")).map(function(node){
  var type=(node.getAttribute("Type")||"Action").toLowerCase();
  var text=Array.from(node.getElementsByTagName("Text")).map(function(item){return item.textContent||""}).join("").trim();
  var kind=type.includes("scene heading")?"sceneHeading":type==="character"?"characterCue":type==="dialogue"?"dialogue":type==="parenthetical"?"parenthetical":type==="transition"?"transition":"action";
  return {type:kind,text:text};
 }).filter(function(item){return item.text});
}
async function readDocxEntry(buffer,entryName){
 var bytes=new Uint8Array(buffer),view=new DataView(buffer),eocd=-1;
 for(var i=bytes.length-22;i>=Math.max(0,bytes.length-65558);i--){if(view.getUint32(i,true)===0x06054b50){eocd=i;break}}
 if(eocd<0)throw new Error("DOCX 压缩包目录损坏");
 var count=view.getUint16(eocd+10,true),offset=view.getUint32(eocd+16,true);
 for(var n=0;n<count;n++){
  if(view.getUint32(offset,true)!==0x02014b50)throw new Error("DOCX 文件目录格式不正确");
  var method=view.getUint16(offset+10,true),size=view.getUint32(offset+20,true),nameLength=view.getUint16(offset+28,true),extraLength=view.getUint16(offset+30,true),commentLength=view.getUint16(offset+32,true);
  var name=new TextDecoder().decode(bytes.slice(offset+46,offset+46+nameLength));
  if(name===entryName){
   var localOffset=view.getUint32(offset+42,true);
   if(view.getUint32(localOffset,true)!==0x04034b50)throw new Error("DOCX 正文数据损坏");
   var localNameLength=view.getUint16(localOffset+26,true),localExtraLength=view.getUint16(localOffset+28,true),start=localOffset+30+localNameLength+localExtraLength,compressed=bytes.slice(start,start+size);
   if(method===0)return new TextDecoder().decode(compressed);
   if(method===8){
    if(typeof DecompressionStream==="undefined")throw new Error("当前浏览器不支持 DOCX 解压，请改用 Final Draft 或 TXT 文件");
    return await new Response(new Blob([compressed]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).text();
   }
   throw new Error("DOCX 使用了暂不支持的压缩方式");
  }
  offset+=46+nameLength+extraLength+commentLength;
 }
 throw new Error("DOCX 文件中没有找到正文");
}
async function importedDocxParagraphs(buffer){
 var ns="http://schemas.openxmlformats.org/wordprocessingml/2006/main",xmlText=await readDocxEntry(buffer,"word/document.xml"),doc=new DOMParser().parseFromString(xmlText,"application/xml");
 if(doc.querySelector("parsererror"))throw new Error("Word 正文 XML 无法解析");
 var nodes=Array.from(doc.getElementsByTagNameNS(ns,"p")),texts=nodes.map(function(node){return Array.from(node.getElementsByTagNameNS(ns,"t")).map(function(item){return item.textContent||""}).join("").trim()}),result=[];
 for(var i=0;i<nodes.length;i++){
  var text=texts[i];if(!text)continue;
  var styleNode=nodes[i].getElementsByTagNameNS(ns,"pStyle")[0],style=(styleNode&&styleNode.getAttributeNS(ns,"val")||"").toLowerCase(),type="action";
  if(/scene.?heading|场景标题|场次标题|heading[23]/.test(style))type="sceneHeading";
  else if(/character|人物/.test(style))type="characterCue";
  else if(/dialogue|对白/.test(style))type="dialogue";
  else if(/parenthetical|括号/.test(style))type="parenthetical";
  else if(/transition|转场/.test(style))type="transition";
  else type=classifyImportedLine(text,texts[i-1]||"",texts[i+1]||"");
  result.push({type:type,text:text});
 }
 return result;
}
function groupImportedParagraphs(paragraphs){
 var usable=paragraphs.filter(function(item){return item.text.trim()}),first=usable.findIndex(function(item){return item.type==="sceneHeading"});
 if(first>0)usable=usable.slice(first);
 if(!usable.length)throw new Error("文件中没有识别到可导入的剧本文字");
 var blocks=[],sceneCount=0;
 usable.forEach(function(item){
  var type=({sceneHeading:"s",characterCue:"c",dialogue:"d",parenthetical:"b",transition:"t"})[item.type]||"";
  if(type==="s")sceneCount++;
  blocks.push([type,item.text]);
 });
 if(!sceneCount)blocks.unshift(["s","导入剧本"]);
 if(sceneCount>500)throw new Error("单次最多导入 500 场，请拆分文件后分批导入");
 return {blocks:blocks,sceneCount:Math.max(sceneCount,1),paragraphCount:blocks.length};
}
async function parseImportedScreenplay(file){
 var name=file.name.toLowerCase(),paragraphs;
 if(file.size>20*1024*1024)throw new Error("单个导入文件不能超过 20 MB");
 if(name.endsWith(".fdx"))paragraphs=importedFdxParagraphs(await file.text());
 else if(name.endsWith(".docx"))paragraphs=await importedDocxParagraphs(await file.arrayBuffer());
 else if(name.endsWith(".txt")||name.endsWith(".fountain"))paragraphs=importedTextParagraphs(await file.text());
 else throw new Error("支持 DOCX、FDX、TXT 和 Fountain；PDF 或旧版 DOC 请先转换为 DOCX / TXT");
 return groupImportedParagraphs(paragraphs);
}
function showImportPreview(result,fileName){
 modal('<h3>剧本解析完成</h3><p class="mute">'+esc(fileName)+' · 识别 '+result.sceneCount+' 场 · '+result.paragraphCount+' 个段落</p><p class="mute">导入后会按本平台格式识别场景、人物、对白、括号提示与转场。原文件不会上传，解析后的结构化文本将保存到当前项目的云端剧本材料。</p><div class="acts"><button class="btn" id="import-cancel">取消</button><button class="btn" id="import-append">追加到末尾</button><button class="btn pri" id="import-replace">替换当前正文</button></div>');
 $("import-cancel").onclick=closeM;
 function applyImport(append){
  closeM();var blocks=result.blocks.slice();
  if(append&&ST.kind==="script"){var current=body().b||[];blocks=current.concat(current.length?[["",""]]:[]).concat(blocks)}
  buildDoc("script",{v:2,k:"script",b:blocks},curDoc());fixDoc();reflow(true);record(false);dirty();
  toast((append?"已追加 ":"已导入 ")+result.sceneCount+" 场，正在同步");
 }
 $("import-append").onclick=function(){applyImport(true)};
 $("import-replace").onclick=function(){applyImport(false)};
}
$("import-script").onclick=function(){
 if(ST.kind!=="script"){toast("请先在目录中打开“文学剧本”");return}
 $("script-import-file").click();
};
$("script-import-file").onchange=function(){
 var file=this.files&&this.files[0];this.value="";if(!file)return;
 var button=$("import-script");button.disabled=true;button.textContent="解析中…";
 parseImportedScreenplay(file).then(function(result){button.disabled=false;button.textContent="导入剧本";showImportPreview(result,file.name)})
 .catch(function(error){button.disabled=false;button.textContent="导入剧本";toast("导入失败："+error.message)});
};
/* ---------- 项目 ---------- */
function toHome(){go("s-home",loadHome)}
function loadHome(){$("pg").innerHTML='<div class="sk"></div><div class="sk"></div><div class="sk"></div>'; $("lastw").innerHTML="";
 A().projects.list().then(function(ps){$("hc").textContent=ps.length+" 个项目 · 云端空间";$("admin-nav").hidden=!(ST.user&&ST.user.role==="admin");var p=ps[0],order=["电影","电视剧","网络剧","网络微短剧","纪录片","短片","动画","其他视听项目","分镜头创作"],h="";
  if(p)$("lastw").innerHTML='<div class="last"><div class="beam"></div><div><span class="tag">最近在场 · '+esc(p.type)+'</span><h2>'+esc(p.title)+'</h2><span class="mute">最近更新于 '+fmt(p.updatedAt)+'</span></div><button class="btn pri" data-o="'+esc(p.id)+'">继续创作</button></div>';
  order.forEach(function(type){var items=ps.filter(function(item){return item.type===type});if(!items.length)return;
   h+='<section class="type-row" data-kind="'+esc(type)+'"><div class="type-head"><span>'+esc(type)+'</span><small>'+items.length+' 个项目</small></div><div class="grid">';
   items.forEach(function(item){h+='<div class="pj-wrap"><button class="pj" data-g="'+esc(item.title.charAt(0))+'" data-o="'+esc(item.id)+'"><span class="tag">'+esc(item.type)+' / '+esc(item.status)+'</span><b>'+esc(item.title)+'</b><span class="mute">更新于 '+fmt(item.updatedAt)+'</span></button><button class="pj-delete" type="button" data-delete-project="'+esc(item.id)+'" aria-label="删除项目" title="删除项目">×</button></div>'});
   h+='</div></section>';
  });
  var unknown=ps.filter(function(item){return order.indexOf(item.type)<0});
  if(unknown.length){h+='<section class="type-row"><div class="type-head"><span>其他项目</span><small>'+unknown.length+' 个项目</small></div><div class="grid">'+unknown.map(function(item){return '<div class="pj-wrap"><button class="pj" data-g="'+esc(item.title.charAt(0))+'" data-o="'+esc(item.id)+'"><span class="tag">'+esc(item.type)+' / '+esc(item.status)+'</span><b>'+esc(item.title)+'</b><span class="mute">更新于 '+fmt(item.updatedAt)+'</span></button><button class="pj-delete" type="button" data-delete-project="'+esc(item.id)+'" aria-label="删除项目">×</button></div>'}).join('')+'</div></section>'}
  $("pg").innerHTML=h+'<div class="grid"><button class="pj new" id="np">＋　开启一个新故事</button></div>'; $("np").onclick=newP;ST.ps=ps
 }).catch(function(x){$("pg").innerHTML='<div class="mute">项目加载失败：'+esc(x.message)+'　<button class="btn" data-retry-projects>重试</button></div>'})
}$("hr").onclick=loadHome;$("hn").onclick=newP;
$("s-home").onclick=function(e){
 var retry=e.target.closest("[data-retry-projects]");if(retry){loadHome();return}
 var del=e.target.closest("[data-delete-project]");
 if(del){e.preventDefault();e.stopPropagation();var target=ST.ps.filter(function(x){return x.id===del.dataset.deleteProject})[0];if(!target)return;
  modal('<h3>删除项目</h3><p class="mute">确定删除「'+esc(target.title)+'」吗？项目及其材料将从工作台移除。</p><div class="acts"><button class="btn" id="pd-cancel">取消</button><button class="btn pri" id="pd-confirm">确认删除</button></div>');
  $("pd-cancel").onclick=closeM;$("pd-confirm").onclick=function(){var button=this;button.disabled=true;button.textContent="删除中…";A().projects.remove(target.id).then(function(){closeM();toast("项目已删除");loadHome()}).catch(function(error){button.disabled=false;button.textContent="确认删除";toast("删除失败："+error.message)})};return
 }
 var o=e.target.closest("[data-o]");if(o){var p=ST.ps.filter(function(x){return x.id==o.dataset.o})[0];if(p)openP(p)}
 var t=e.target.closest("[data-t]");if(t)toast(t.dataset.t)
};

function loadAdminUsers(){
 $("admin-list").innerHTML='<div class="mute">正在读取账户…</div>';
 A().admin.users().then(function(users){ST.adminUsers=users;
  $("admin-list").innerHTML=users.length?users.map(function(user){
   var disabled=user.status!=="active",self=ST.user&&user.id===ST.user.id;
   return '<div class="admin-user" data-admin-user="'+esc(user.id)+'"><div><b>'+esc(user.email)+'</b><small>'+esc(user.role)+' · '+(disabled?'已停用':'正常')+' · '+Number(user.project_count||0)+' 个项目</small></div><label>项目上限<input class="in" type="number" min="1" max="500" value="'+Number(user.project_limit||10)+'" data-admin-limit></label><div class="admin-actions"><button class="btn" type="button" data-admin-status="'+esc(user.id)+'" '+(self?'disabled':'')+'>'+(disabled?'启用账户':'停用账户')+'</button><button class="btn" type="button" data-admin-revoke="'+esc(user.id)+'" '+(self?'disabled':'')+'>踢出登录</button><button class="btn" type="button" data-admin-save="'+esc(user.id)+'">保存上限</button></div></div>'
  }).join(''):'<div class="mute">暂时没有注册账户。</div>';
 }).catch(function(error){$("admin-list").innerHTML='<div class="err">读取账户失败：'+esc(error.message)+'</div>'});
}
function openAdmin(){
 if(!ST.user||ST.user.role!=="admin"){toast("需要平台管理员权限");return}
 modal('<h3>账户管理</h3><p class="mute">停用账户会阻止其继续访问；踢出登录会撤销现有会话。项目上限按未删除项目计算，范围 1—500。</p><div id="admin-list"></div>');
 loadAdminUsers();
 $("admin-list").onclick=function(e){
  var status=e.target.closest("[data-admin-status]"),revoke=e.target.closest("[data-admin-revoke]"),save=e.target.closest("[data-admin-save]"),button=status||revoke||save;
  if(!button)return;var id=button.dataset.adminStatus||button.dataset.adminRevoke||button.dataset.adminSave;
  if(status){var user=ST.adminUsers.filter(function(item){return item.id===id})[0];if(!user)return;button.disabled=true;A().admin.update(id,{status:user.status==="active"?"disabled":"active"}).then(loadAdminUsers).catch(function(error){button.disabled=false;toast("账户状态更新失败："+error.message)});return}
  if(revoke){button.disabled=true;A().admin.update(id,{revokeSessions:true}).then(function(){toast("已撤销该账户的登录会话");button.disabled=false}).catch(function(error){button.disabled=false;toast("踢出失败："+error.message)});return}
  if(save){var input=button.closest(".admin-user").querySelector("[data-admin-limit]"),limit=Number(input.value);if(!Number.isInteger(limit)||limit<1||limit>500){toast("项目上限必须是 1—500 的整数");return}button.disabled=true;A().admin.update(id,{projectLimit:limit}).then(function(){toast("项目上限已更新");loadAdminUsers()}).catch(function(error){button.disabled=false;toast("配额更新失败："+error.message)})}
 };
}
$("admin-nav").onclick=openAdmin;

$("lo").onclick=function(){A().auth.logout().then(function(){ST.user=null;go("s-auth")})};
function newP(){modal('<h3>开启一个新故事</h3><label for="nt">项目名称</label><input class="in" id="nt" maxlength="40"><label>类型</label><div class="opt" id="ot"><button class="on">电影</button><button>电视剧</button><button>网络剧</button><button>网络微短剧</button><button>纪录片</button><button>短片</button><button>动画</button><button>其他视听项目</button><button>分镜头创作</button></div><div class="err" id="ne"></div><button class="btn pri" id="nc">创建并进入</button>');
 $("ot").onclick=function(e){if(e.target.tagName=="BUTTON"){[].forEach.call(this.children,function(b){b.classList.toggle("on",b==e.target)})}};
 $("nc").onclick=function(){var t=$("nt").value.trim();if(!t){$("ne").textContent="请填写项目名称";return}var ty=$("ot").querySelector(".on").textContent;this.disabled=true;A().projects.create({title:t,type:ty}).then(function(p){closeM();openP(p)})}}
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
function fieldEls(root){return[].slice.call(root.querySelectorAll('[contenteditable="true"],input,textarea,select'))}
function readField(field){return field.matches("input,textarea,select")?clean(field.value||""):rd(field)}
function putField(field,value){if(field.matches("input,textarea,select"))field.value=String(value||"");else put(field,value)}
function readModel(k,root){
 if(k==="storyboard"){
  var shots=[].slice.call(root.querySelectorAll("[data-shot-row]")).map(function(row){var shot={};row.querySelectorAll("[data-shot]").forEach(function(field){shot[field.dataset.shot]=field.value});return shot});
  return {v:3,kind:"storyboard",shots:shots};
 }
 if(k=="script"){var b=[];[].forEach.call(root.children,function(p){if(p.tagName!="P"&&p.tagName!="DIV")return;var t=p.getAttribute("data-t")||"";b.push([TYPES[t]?t:"",rd(p).replace(/\n/g," ")])});return{v:2,k:k,b:b}}
 var f=fieldEls(root).filter(function(e){return!e.closest(".it")}).map(readField);
 var l=[].map.call(root.querySelectorAll(".lst"),function(ls){return[].filter.call(ls.children,function(c){return c.classList.contains("it")&&!c.hasAttribute("data-del")}).map(function(it){return fieldEls(it).map(readField)})});
 return{v:2,k:k,f:f,l:l}}
function sane(k,c){if(!c||typeof c!="object")return null;
 if(k==="storyboard"){
  var rows=Array.isArray(c.shots)?c.shots.slice(0,500):[];
  return {v:3,kind:"storyboard",shots:rows.map(function(row,index){row=row&&typeof row==="object"?row:{};return {
   number:S(row.number||String(index+1).padStart(3,"0")).slice(0,32),
   duration:S(row.duration).slice(0,24),shotSize:S(row.shotSize).slice(0,60),angle:S(row.angle).slice(0,60),
   movement:S(row.movement).slice(0,80),content:S(row.content).slice(0,4000),lighting:S(row.lighting).slice(0,1000),
   sound:S(row.sound).slice(0,1000),notes:S(row.notes).slice(0,1000)
  }})};
 }
 if(k=="script"){var b=Array.isArray(c.b)?c.b.slice(0,20000):[];return{v:2,k:k,b:b.map(function(x){x=Array.isArray(x)?x:["",""];var t=S(x[0]);return[TYPES[t]?t:"",S(x[1])]})}}
 var f=Array.isArray(c.f)?c.f.slice(0,100).map(S):[],l=Array.isArray(c.l)?c.l.slice(0,20).map(function(a){return(Array.isArray(a)?a:[]).slice(0,500).map(function(v){return(Array.isArray(v)?v:[]).slice(0,10).map(S)})}):null;
 return{v:2,k:k,f:f,l:l}}
function legacy(k,html){var d=new DOMParser().parseFromString(String(html),"text/html");return sane(k,readModel(k,d.body))}
function mkP(t,x){var p=document.createElement("p");if(t)p.dataset.t=t;p.dataset.ph=PH[t||""];if(t=="pb")p.setAttribute("contenteditable","false");if(x)p.textContent=x;return p}
function put(e,x){e.textContent="";String(x||"").split("\n").forEach(function(ln,i){if(i)e.appendChild(document.createElement("br"));if(ln)e.appendChild(document.createTextNode(ln))})}
function buildDoc(k,m,d){pa.textContent="";
 if(k==="storyboard"){
  var box=document.createElement("div");box.innerHTML=KIND.storyboard();while(box.firstChild)pa.appendChild(box.firstChild);
  renderStoryboardRows(m&&Array.isArray(m.shots)&&m.shots.length?m.shots:[emptyStoryboardShot(1)]);
  return;
 }
 if(k=="script"){(m&&m.b&&m.b.length?m.b:[["s",""],["",""]]).forEach(function(x){pa.appendChild(mkP(x[0],x[1]))});return}
 var h=document.createElement("h2");h.textContent=d.name;var sb=document.createElement("div");sb.className="sub";sb.setAttribute("contenteditable","false");sb.textContent=d.hint;pa.appendChild(h);pa.appendChild(sb);
 var box=document.createElement("div");box.innerHTML=KIND[k]();while(box.firstChild)pa.appendChild(box.firstChild);
 if(!m)return;
 fieldEls(pa).filter(function(e){return!e.closest(".it")}).forEach(function(e,i){if(m.f&&i<m.f.length)putField(e,m.f[i])});
 [].forEach.call(pa.querySelectorAll(".lst"),function(ls,i){var items=m.l&&m.l[i];if(!items)return;var ad=ls.parentNode.querySelector("[data-add]"),t=ad&&ad.dataset.add;if(!t||!TP[t])return;ls.textContent="";
  items.forEach(function(vals){ls.insertAdjacentHTML("beforeend",TP[t]());var it=ls.lastElementChild;fieldEls(it).forEach(function(e,j){putField(e,vals[j])})})})}
function still(){pa.querySelectorAll(".it,.fd,.sy,h2").forEach(function(e){e.style.animation="none"})}
function curDoc(){return ST.docs.filter(function(x){return x.id==ST.cur})[0]}
function unitOf(n){var e=n&&(n.nodeType==3?n.parentNode:n);if(!e||e===pa||!pa.contains(e))return null;return ST.kind=="script"?e.closest("p"):e.closest('[contenteditable="true"]')}
function units(){return ST.kind=="script"?[].slice.call(pa.children):fieldEls(pa)}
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
pa.addEventListener("change",function(e){if(e.target&&e.target.matches("select"))afterInput(false)});
pa.addEventListener("beforeinput",function(e){var t=e.inputType||"";
 if(/^format/.test(t)||t=="insertFromDrop"||t=="insertFromYank"){e.preventDefault();return}
 if(t=="historyUndo"||t=="historyRedo"){e.preventDefault();hist(t=="historyUndo"?-1:1);return}
 if(ST.kind!="script"){var s=getSelection();if(s.rangeCount&&!s.isCollapsed&&/^(insert|delete)/.test(t)){var r=s.getRangeAt(0);if(unitOf(r.startContainer)!==unitOf(r.endContainer)){e.preventDefault();return}}}
 else if((t=="insertParagraph"||t=="insertLineBreak")&&!composing&&!e.isComposing){e.preventDefault();var p=curP();if(p)doEnter(p,t=="insertLineBreak")}});
pa.addEventListener("drop",function(e){e.preventDefault()});
pa.addEventListener("paste",function(e){if(e.target&&e.target.matches("input,textarea,select"))return;e.preventDefault();var t=clean((e.clipboardData||window.clipboardData).getData("text/plain")).replace(/\r\n?/g,"\n");if(!t)return;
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
  
var m=null;try{m=r.content?sane(k,r.content):(r.html?legacy(k,r.html):null)}catch(x){m=null}
var localDraft=null,localDraftKey=draftKey(ST.proj.id,id);
try{localDraft=JSON.parse(localStorage.getItem(localDraftKey)||"null")}catch(x){localDraft=null}
var restoredLocal=!!(localDraft&&localDraft.content&&Number(localDraft.savedAt)>Number(r.rev||0));
if(restoredLocal)m=localDraft.content;else if(localDraft)localStorage.removeItem(localDraftKey);
buildDoc(k,m,d);docGen++;fixDoc();pa.style.minHeight="";var isS=k=="script";$("pgs").hidden=!isS;$("addpg").hidden=!isS;$("import-script").hidden=!isS;$("ex").hidden=!isS;if(isS)reflow(true);$("pgs").classList.remove("cut");
  $("sc").scrollTop=0;pa.querySelectorAll(".it,.fd,.sy").forEach(function(e,i){e.style.setProperty("--i",Math.min(i,14))});ST.ap=0;stats();scenes();asst(null);mark(null);var h=hs();h.cur=snap();h.g=0;if(restoredLocal){setS("local","已恢复未同步草稿");dirty();toast("已恢复刷新前的本地草稿，正在同步云端")}else{setS("synced","已同步")}};
 if(first){pa.classList.add("cut");A().docs.get(ST.proj.id,id).then(done)}else{pa.classList.add("cut");setTimeout(function(){A().docs.get(ST.proj.id,id).then(done)},300)}}
function body(){return readModel(ST.kind,pa)}
var tl,ts;function setS(s,t){var e=$("st");e.dataset.s=s;e.lastChild.textContent=t;document.dispatchEvent(new CustomEvent("sw:sync",{detail:{state:s}}))}

var editSeq=0;
function draftKey(projectId,docId){return "screenwriter-presence-draft:"+projectId+":"+docId}
function persistLocalDraft(){
 try{localStorage.setItem(draftKey(ST.proj.id,ST.cur),JSON.stringify({savedAt:Date.now(),content:body()}));return true}
 catch(e){return false}
}
function dirty(){editSeq++;var localOk=persistLocalDraft();setS(localOk?"local":"error",localOk?"本地已保存":"本地草稿写入失败；正在尝试云端同步");stats();clearTimeout(ts);ts=setTimeout(flush,2200)}


function flush(){
 clearTimeout(ts);if($("st").dataset.s!=="local"&&$("st").dataset.s!=="error")return Promise.resolve();
 var version=editSeq,content=body(),projectId=ST.proj.id,docId=ST.cur,key=draftKey(projectId,docId);
 setS("syncing","同步中…");
 return A().docs.save(projectId,docId,{content:content,rev:ST.rev}).then(function(r){
  ST.rev=r.rev;
  var m=ST.docs.filter(function(x){return x.id===docId})[0];if(m)m.status=1;
  var item=$("mats").querySelector('[data-id="'+docId+'"]');if(item)item.dataset.st=1;
  if(editSeq===version){
   localStorage.removeItem(key);setS("synced","已同步");
  }else{
   setS("local","本地已保存");clearTimeout(ts);ts=setTimeout(flush,500);
  }
 }).catch(function(x){if(x.conflict)setS("conflict","存在冲突，云端版本未覆盖本地草稿");else setS("error","同步失败，本地草稿仍保留")})
}
$("st").onclick=function(){var s=this.dataset.s;if(s=="error"){setS("local","本地已保存");flush()}if(s=="conflict")toast("请在此处接入冲突处理界面（两个版本并排对比）")};
pa.addEventListener("keydown",function(e){if(e.target&&e.target.matches("input,textarea,select"))return;if(ime(e))return;var mod=e.metaKey||e.ctrlKey,k=e.key;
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
 var a=t.closest("[data-a]");if(a){A().assist.decide(a.dataset.id,a.dataset.a);a.closest(".sg").remove();toast(a.dataset.a=="accept"?"已采纳（请在此处接入插入逻辑）":"已忽略")}
 var r=t.closest("[data-r]");if(r)A().versions.restore(ST.proj.id,r.dataset.r).then(function(){loadDoc(ST.cur);toast("已恢复到所选版本")}).catch(function(x){toast("恢复失败："+x.message)});
 if(t.id=="ga"){t.disabled=true;t.textContent="分析中…";A().assist.suggest(ST.proj.id,ST.cur,{text:pa.innerText}).then(function(ss){var h="";ss.forEach(function(s){h+='<div class="sg">'+esc(s.text)+'<div><button class="btn" data-a="accept" data-id="'+esc(s.id)+'">采纳</button><button class="btn" data-a="ignore" data-id="'+esc(s.id)+'">忽略</button></div></div>'});if($("sl"))$("sl").innerHTML=h;t.disabled=false;t.textContent="重新获取建议"})}}
function assist(){$("pb").innerHTML='<div class="mute" style="margin-bottom:12px">建议需你逐条确认，不会擅自改写正文。</div><button class="btn pri" id="ga" style="width:100%">针对当前材料获取建议</button><div id="sl" style="margin-top:14px"></div>'}
function vers(){$("pb").innerHTML='<div class="mute">加载中…</div>';A().versions.list(ST.proj.id).then(function(vs){if(ST.pane!="ver")return;$("pb").innerHTML=vs.length?vs.map(function(v){return '<div class="li">版本 v'+v.n+' · '+fmt(v.at)+'<small>'+esc(v.note||"无备注")+'</small><button class="btn" style="margin-top:8px;padding:3px 10px;font-size:12px" data-r="'+esc(v.id)+'">恢复</button></div>'}).join(""):'<div class="mute">还没有版本。点击顶部“保存版本”留下一个可回看的节点。</div>'})}
$("tp").onclick=function(){$("s-edit").classList.toggle("noside")};
/* 移动端目录与辅助面板导航 */
(function(){
 var nav=$("mobile-nav"),shade=$("mobile-shade"),side=document.querySelector("#s-edit .side"),panel=document.querySelector("#s-edit .panel");
 if(!nav||!shade||!side||!panel)return;
 function closeMobile(){side.classList.remove("mobile-open");panel.classList.remove("mobile-open");shade.classList.remove("on");[].forEach.call(nav.querySelectorAll("button"),function(b){b.classList.remove("on")})}
 function openMenu(){panel.classList.remove("mobile-open");side.classList.add("mobile-open");shade.classList.add("on");nav.querySelector('[data-mnav="menu"]').classList.add("on")}
 function openPane(key){side.classList.remove("mobile-open");panel.classList.add("mobile-open");shade.classList.add("on");tabP(key);[].forEach.call(nav.querySelectorAll("button"),function(b){b.classList.toggle("on",b.dataset.mnav===key)})}
 nav.addEventListener("click",function(e){var b=e.target.closest("[data-mnav]");if(!b)return;var key=b.dataset.mnav;if(key==="menu"){if(side.classList.contains("mobile-open"))closeMobile();else openMenu()}else openPane(key)});
 shade.addEventListener("click",closeMobile);
 side.addEventListener("click",function(e){if(e.target.closest(".mt"))closeMobile()});
 document.addEventListener("keydown",function(e){if(e.key==="Escape")closeMobile()});
 window.addEventListener("resize",function(){if(window.innerWidth>1000)closeMobile()});
})();

$("bk").onclick=function(){flush().then(function(){go("s-home",loadHome)})};
$("sv").onclick=function(){flush().then(function(){return A().versions.create(ST.proj.id,{note:ST.docs.filter(function(x){return x.id==ST.cur})[0].name})}).then(function(v){$("cn").textContent="版本 v"+v.n;var c=$("clap");c.classList.remove("go");void c.offsetWidth;c.classList.add("go");setTimeout(function(){c.classList.remove("go")},1900);if(ST.pane=="ver")vers()})};
$("ex").onclick=function(){
 if(ST.kind!=="script"){toast("请先打开“文学剧本”材料");return}
 var blocks=readModel("script",pa).b||[],plainText=blocks.map(function(item){return item[1]||""}).join("\n"),count=plainText.replace(/\s/g,"").length;
 var synopsisDoc=ST.docs.filter(function(item){return item.kind==="submissionSynopsis"})[0];
 var title=ST.proj.title;
 modal('<h3>夏衍杯投稿准备版 · Word</h3><p class="mute">平台排版预设：A4、宋体 12 磅、约 1.5 倍行距、场景标题 / 人物 / 对白分层排版、页码、剧名页与投稿梗概页。</p><div class="export-check"><b>剧本正文</b><span>'+count.toLocaleString("zh-CN")+' 字 · 要求范围 25,000—50,000 字</span><b>投稿梗概</b><span id="export-synopsis-status">正在检查 300—500 字梗概…</span><b>匿名要求</b><span>剧名页、扉页、尾页、页眉、页脚及正文不得出现可识别作者身份的信息。</span></div><label for="export-title">剧名</label><input class="in" id="export-title" maxlength="80" value="'+esc(title)+'"><label class="export-anon"><input type="checkbox" id="export-anon"> 我已检查并确认稿件不含作者身份信息</label><div class="err" id="xe"></div><div class="acts"><button class="btn" id="export-cancel">取消</button><button class="btn pri" id="xg">生成 DOCX</button></div>');
 $("export-cancel").onclick=closeM;
 var synopsisPromise=synopsisDoc?A().docs.get(ST.proj.id,synopsisDoc.id).then(function(result){return plain(result.content)}):Promise.resolve("");
 synopsisPromise.then(function(result){
  var content=result&&result.content||{},text=Array.isArray(content.f)?content.f.filter(Boolean).join("\n"):plain(content);
  var status=$("export-synopsis-status");if(!status)return;
  var synopsisCount=text.replace(/\s/g,"").length;
  status.textContent=synopsisCount+" 字 · 要求范围 300—500 字";
  status.dataset.value=text;status.dataset.count=String(synopsisCount);
 }).catch(function(error){var status=$("export-synopsis-status");if(status)status.textContent="读取梗概失败："+error.message});
 $("xg").onclick=function(){
  var button=this,synopsisStatus=$("export-synopsis-status"),synopsis=synopsisStatus.dataset.value||"",synopsisCount=Number(synopsisStatus.dataset.count||0),exportTitle=$("export-title").value.trim();
  if(!exportTitle){$("xe").textContent="请填写剧名";return}
  if(!$("export-anon").checked){$("xe").textContent="请先确认已检查匿名要求";return}
  if(!window.ScreenwriterDocxExport){$("xe").textContent="Word 排版模块尚未加载，请刷新页面后重试";return}
  button.disabled=true;button.textContent="正在生成…";
  flush().then(function(){
   var html=blocks.map(function(item){var type=({s:"sceneHeading",c:"characterCue",d:"dialogue",b:"parenthetical",t:"transition"})[item[0]]||"";return "<p"+(type?' data-screenplay="'+type+'"':"")+">"+esc(item[1]||"")+"</p>"}).join("");
   if(count<25000||count>50000)toast("提示：当前正文 "+count+" 字，超出夏衍杯 25,000—50,000 字范围；仍将生成预览");
   if(synopsisCount<300||synopsisCount>500)toast("提示：投稿梗概为 "+synopsisCount+" 字，应为 300—500 字");
   return window.ScreenwriterDocxExport(html,exportTitle,synopsis);
  }).then(function(){closeM();toast("Word 投稿准备版已生成")}).catch(function(error){$("xe").textContent="导出失败："+error.message;button.disabled=false;button.textContent="重试"});
 };
};
/* ---------- v3：分材料视图 / 格式辅助 / 质感交互 ---------- */
function hl2(){var a=pa.querySelector("h2"),b=pa.querySelector(".sub");return(a?a.innerText.replace(/\s/g,"").length:0)+(b?b.innerText.replace(/\s/g,"").length:0)}
function F(l,ph,c){return'<div class="fd '+(c||"")+'"><label>'+l+'</label><div contenteditable="true" data-ph="'+ph+'"></div></div>'}
function E(ph,c){return'<div contenteditable="true" class="'+(c||"")+'" data-ph="'+ph+'"></div>'}
var X='<span class="mv2"><button data-up aria-label="上移" title="上移">↑</button><button data-dn aria-label="下移" title="下移">↓</button></span><button class="x" data-x aria-label="删除">×</button>';
var TP={
 char:function(){return'<div class="it">'+X+F("姓名","")+F("想要什么","")+F("被什么阻止","")+F("转变","")+"</div>"},
 beat:function(){return'<div class="it bt">'+X+E("这个节点发生了什么")+"</div>"},
 rule:function(){return'<div class="it bt">'+X+E("一条规则")+"</div>"},
 scene:function(){return'<div class="it sr">'+X+'<span class="no"></span>'+E("场景")+E("人物")+E("事件")+"</div>"},
 log:function(){var d=new Date();return'<div class="it lg">'+X+'<time contenteditable="true">'+(d.getMonth()+1)+"月"+d.getDate()+"日</time>"+F("这一稿的意图","")+F("结果","")+"</div>"},
 note:function(){return'<div class="it nt">'+X+E("标签","tg")+E("记点什么：参考片、采风、素材……")+"</div>"},
 relation:function(){return'<div class="it">'+X+F("人物 A","姓名")+F("人物 B","姓名")+F("关系性质","亲属 / 合作 / 对立 / 利益关系")+F("利益或情感连接","")+F("潜在冲突与权力差","")+F("关系变化节点","")+"</div>"},
 episode:function(){
  var options='<option value="">选择集数</option>';
  for(var n=1;n<=100;n++)options+='<option value="第 '+n+' 集">第 '+n+' 集</option>';
  return '<div class="it">'+X+'<label class="fd"><span>第几集</span><select class="in" data-episode-number>'+options+'</select></label>'+F("本集核心事件","")+F("人物行动与关系变化","")+F("关键转折","")+F("结尾状态 / 钩子","")+"</div>"
 },
 source:function(){return'<div class="it">'+X+F("资料名称","书籍 / 论文 / 档案 / 影像 / 新闻")+F("作者 / 发布机构","")+F("形成时间 / 发布日期","")+F("原始出处 / 链接 / 档案号","")+F("关键内容摘录与对应议题","")+F("可信度与交叉核验","")+F("版权 / 授权限制","")+"</div>"},
 question:function(){return'<div class="it">'+X+F("采访对象 / 信息位置","")+F("核心问题","")+F("递进追问","")+F("待核实事实","")+F("交叉验证对象","")+"</div>"},
 thread:function(){return'<div class="it">'+X+F("线索 / 伏笔名称","")+F("关联人物","")+F("首次埋设集数 / 场次","")+F("预期回收位置","")+F("实际回收位置与结果","")+F("当前状态","未埋设 / 已埋设 / 推进中 / 已回收")+"</div>"},
 claim:function(){return'<div class="it">'+X+F("待核查陈述","")+F("对应场景 / 时间","")+F("支持证据及来源","")+F("反向证据 / 不同说法","")+F("核查结论与置信程度","")+F("待补证事项","")+"</div>"},
 segment:function(){return'<div class="it">'+X+F("段落 / 时间码","")+F("核心素材及来源编号","")+F("叙事功能与信息增量","")+F("声音 / 转场设计","")+F("删减、补拍与待办","")+"</div>"},
 docscene:function(){return'<div class="it">'+X+F("场景 / 地点","")+F("时间与拍摄对象","")+F("可观察行动及叙事功能","")+F("机位、景别与声音需求","")+F("许可、安全与隐私风险","")+"</div>"},
 docshot:function(){return'<div class="it">'+X+F("镜号 / 场次","")+F("时长与景别","")+F("画面内容 / 人物调度","")+F("运动方式与机位","")+F("光线 / 影调","")+F("同期声 / 环境声 / 音乐","")+F("执行备注","")+"</div>"}
};
function LS(t,n,lb,ex){var h='<div class="wrap"><div class="lst '+(ex||"")+'">';for(var i=0;i<n;i++)h+=TP[t]();return h+'</div><button class="add" data-add="'+t+'">'+lb+"</button></div>"}
var KIND={
 pitch:function(){return'<div class="g2">'+F("题材与类型","例如：悬疑 / 家庭")+F("一句话故事","谁想要什么，被什么阻止")+F("核心冲突","主角与什么对抗","w")+F("目标观众","为谁而写")+F("独特卖点","这个故事凭什么不一样","w")+"</div>"},
 oneLine:function(){return'<div class="gl2">一句话故事 · 30—100 字</div>'+E("用一句完整的话写清主人公、目标、核心阻碍与独特情境")+'<div class="meter" data-min="30" data-max="100"><b>0</b><span class="meter-limit"> / 30—100 字</span><div class="b"><span></span></div></div>'},
 storySynopsis:function(){return'<div class="gl2">完整故事梗概 · 800—1500 字</div>'+E("以连贯叙事讲清故事开端、主要事件、关键转折、人物选择、高潮与结局")+'<div class="meter" data-min="800" data-max="1500"><b>0</b><span class="meter-limit"> / 800—1500 字</span><div class="b"><span></span></div></div>'},
 projectSynopsis:function(){return'<div class="gl2">项目梗概 · 800—1500 字</div>'+E("说明项目定位、核心设定、主要人物、持续性冲突与全剧走向")+'<div class="meter" data-min="800" data-max="1500"><b>0</b><span class="meter-limit"> / 800—1500 字</span><div class="b"><span></span></div></div>'},
 chars:function(){return LS("char",1,"＋ 添加人物","cg")},
 relations:function(){return LS("relation",2,"＋ 添加一组人物关系","cg")},
 world:function(){return'<div class="g3"><div>'+F("时间","故事发生的年代与时长")+"</div><div>"+F("地点","主要空间与地理")+'</div><div><div class="gl2">规则</div>'+LS("rule",2,"＋ 添加规则")+"</div></div>"},
 outline:function(){var h='<div class="g3">';["第一幕 · 建置","第二幕 · 对抗","第三幕 · 解决"].forEach(function(a){h+='<div class="act"><h4>'+a+"</h4>"+LS("beat",2,"＋ 添加节点")+"</div>"});return h+"</div>"},
 beats:function(){return'<div class="syncbar"><button class="btn" data-sync>从剧本正文同步场次</button><span>按场景标题生成分场表，已有同名场景不会重复。</span></div><div class="rh"><span></span><span>场景</span><span>人物</span><span>事件</span></div>'+LS("scene",3,"＋ 添加一场","rows")},
 episodeSynopsis:function(){return'<div class="gl2">分集梗概 · 每条记录必须标明集数</div>'+LS("episode",1,"＋ 添加一集梗概","")+'<div class="meter" data-min="300" data-max="800"><b>0</b><span class="meter-limit"> / 每集建议 300—800 字</span><div class="b"><span></span></div></div>'},
 episodeOutline:function(){return'<div class="gl2">分集大纲 · 按集拆解戏剧推进</div>'+LS("episode",1,"＋ 添加一集大纲","")+'<div class="mute" style="margin-top:12px">每集分别填写开场任务、主要行动、冲突升级、关键转折与结尾钩子。</div>'},
 docIssue:function(){return'<div class="g2">'+F("核心议题与关键问题","影片究竟要追问什么？","w")+F("议题产生的现实背景","")+F("不同主体的立场与利益关系","")+F("可调查、可验证的事实问题","")+F("影片希望形成的观察与思考","w")+"</div>"},
 docSubject:function(){return'<div class="g2">'+F("拍摄对象 / 基本身份","")+F("现实处境与关键经历","")+F("主要诉求、矛盾与关系网络","")+F("可持续观察的行动与变化","")+F("拍摄可及性、授权与伦理风险","w")+"</div>"},
 docInterview:function(){return'<div class="gl2">采访提纲 · 问题必须服务于事实核实</div>'+F("采访目标与待核实问题","")+F("受访者背景及其信息位置","")+LS("question",2,"＋ 添加主问题与追问","")+'<div class="mute" style="margin-top:12px">避免诱导式提问；重要事实应记录交叉验证对象与证据来源。</div>'},
 docSources:function(){return'<div class="gl2">资料与史料 · 每项材料都要保留可追溯来源</div>'+LS("source",1,"＋ 添加一项资料","")+'<div class="mute" style="margin-top:12px">建议区分一手档案、当事人材料、研究文献、媒体报道与影像资料。</div>'},
 docFactCheck:function(){return'<div class="gl2">事实核查 · 记录证据而不是只记录结论</div>'+LS("claim",1,"＋ 添加一条待核查陈述","")},
 docNarrative:function(){return'<div class="g2">'+F("叙事视角与核心问题","")+F("现实时间线与关键事件","")+F("人物行动线及关系变化","")+F("主要段落、转折与信息揭示","")+F("现场观察、采访与史料的组合方式","w")+F("结尾状态及开放性问题","w")+"</div>"},
 docScenePlan:function(){return'<div class="gl2">场景规划 · 以可拍摄行动组织场景</div>'+LS("docscene",1,"＋ 添加拍摄场景","")},
 docNarration:function(){return'<div class="gl2">解说词 · 标明对应影像段落与事实来源</div>'+F("对应段落 / 时间码","")+E("解说词正文")+F("必要背景与事实来源","")+F("观点表达与证据依据","")},
 docShooting:function(){return'<div class="gl2">拍摄脚本 · 现场执行记录</div>'+LS("docshot",1,"＋ 添加拍摄镜头","")},
 docEdit:function(){return'<div class="gl2">剪辑结构 · 从已拍摄素材组织叙事</div>'+LS("segment",1,"＋ 添加剪辑段落","")},
 storyboard:function(){return '<div class="shot-toolbar"><div><span class="gl2">分镜头脚本 · 镜头为最小执行单位</span><small>景别、角度、运动、光线与声音支持下拉建议，也可直接输入自定义内容</small></div><div class="shot-actions"><button class="btn" type="button" id="add-shot">＋ 添加镜头</button><button class="btn pri" type="button" id="export-shots">导出表格 CSV</button></div></div><datalist id="shot-size-options"><option value="大远景"><option value="远景"><option value="全景"><option value="中景"><option value="近景"><option value="特写"><option value="大特写"></datalist><datalist id="shot-angle-options"><option value="平视"><option value="俯拍"><option value="仰拍"><option value="过肩"><option value="主观视角"><option value="侧面"><option value="正面"></datalist><datalist id="shot-move-options"><option value="固定"><option value="推镜"><option value="拉镜"><option value="摇镜"><option value="横移"><option value="跟拍"><option value="升降"><option value="手持"><option value="轨道"><option value="航拍"></datalist><datalist id="shot-light-options"><option value="自然光"><option value="硬光"><option value="柔光"><option value="逆光"><option value="侧光"><option value="顶光"><option value="低照度"><option value="高反差"></datalist><datalist id="shot-sound-options"><option value="同期声"><option value="环境声"><option value="对白"><option value="旁白"><option value="音乐"><option value="静默"></datalist><div class="shot-scroll"><table class="shot-table"><thead><tr><th>镜号</th><th>时长（秒）</th><th>景别</th><th>角度</th><th>运动方式</th><th>画面内容 / 调度</th><th>光线 / 影调</th><th>声音设计</th><th>备注</th><th>操作</th></tr></thead><tbody id="shot-rows"></tbody></table></div>'},
 projectIdea:function(){return'<div class="g2">'+F("核心创意","一句话说明项目最独特的切入角度")+F("题材与类型","")+F("叙事方式与视听风格","")+F("目标受众与项目定位","")+F("创新点与实现路径","w")+"</div>"},
 projectIntro:function(){return'<div class="g2">'+F("项目定位","")+F("主题表达","")+F("主要人物 / 拍摄对象","")+F("故事或议题入口","")+F("创作方向与视听表达","w")+"</div>"},
 coreCharacter:function(){return'<div class="g2">'+F("人物身份与现实处境","")+F("人物目标与核心欲望","")+F("主要阻碍与内在矛盾","")+F("关键行动与人物弧光","")+F("与其他人物的关系","w")+"</div>"},
 roleDesign:function(){return'<div class="g2">'+F("角色定位与叙事功能","")+F("性格、欲望与行为习惯","")+F("人物关系及冲突","")+F("视觉轮廓、服装道具与动作特征","")+F("角色变化及关键表演节点","w")+"</div>"},
 changeNote:function(){return'<div class="g2">'+F("版本 / 修改日期","")+F("本次修改目标","")+F("涉及材料与场次","")+F("主要修改内容","")+F("仍待解决的问题","w")+"</div>"},
 episodePlan:function(){return'<div class="gl2">集数规划 · 每集明确独立任务和结尾钩子</div>'+LS("episode",1,"＋ 添加一集规划","")},
 singleEpisode:function(){return'<div class="gl2">单集剧本 · 先确定集数，再进入本集写作</div>'+F("第几集","例如：第 01 集")+F("本集标题 / 核心任务","")+F("本集完整剧本 / 场次安排","w")},
 plotThread:function(){return'<div class="gl2">跨集情节线索 · 记录埋设、推进与回收</div>'+LS("thread",1,"＋ 添加一条情节线索","")},
 submissionSynopsis:function(){return'<div class="gl2">投稿梗概 · 300—500 字</div>'+E("用 300—500 字概括主人公、目标、主要冲突、关键转折与结局走向")+'<div class="meter" data-min="300" data-max="500"><b>0</b><span class="meter-limit"> / 300—500 字</span><div class="b"><span></span></div></div>'},
 visualStyle:function(){return'<div class="g2">'+F("整体视觉方向与参考依据","")+F("色彩体系及情绪对应","")+F("造型、场景与材质规范","")+F("镜头、构图与运动原则","")+F("光线、特效与动画节奏","")+F("跨场景一致性检查","w")+"</div>"},
 docShootPlan:function(){return'<div class="g2">'+F("拍摄周期与日程安排","")+F("拍摄地点及许可状态","")+F("拍摄对象与现场联系人","")+F("人员分工与设备需求","")+F("天气、交通、安全与隐私风险","w")+F("备选方案与现场应急预案","w")+"</div>"},
 script:function(){return"<p data-t='s' data-ph='场景标题，例如：内景 · 老屋 · 夜'></p><p data-ph='动作与环境描写'></p>"},
 revlog:function(){return LS("log",1,"＋ 记录一次改稿","tl")},
 notes:function(){return LS("note",2,"＋ 添加笔记","mas")}
};

function emptyStoryboardShot(number){return {number:String(number).padStart(3,"0"),duration:"",shotSize:"",angle:"",movement:"",content:"",lighting:"",sound:"",notes:""}}
function storyboardInput(field,value,list,placeholder){
 var tag=field==="content"||field==="notes"?"textarea":"input",listAttr=list?' list="'+list+'"':"",ph=placeholder||"";
 if(tag==="input")return '<input data-shot="'+field+'"'+listAttr+' placeholder="'+esc(ph)+'" value="'+esc(value||"")+'">';
 return '<textarea data-shot="'+field+'" placeholder="'+esc(ph)+'">'+esc(value||"")+'</textarea>';
}
function renderStoryboardRows(rows){
 var body=$("shot-rows");if(!body)return;
 body.innerHTML=(rows||[]).map(function(row,index){
  row=row||emptyStoryboardShot(index+1);
  return '<tr data-shot-row>'+
   '<td>'+storyboardInput("number",row.number,null,"001")+'</td>'+
   '<td>'+storyboardInput("duration",row.duration,null,"秒")+'</td>'+
   '<td>'+storyboardInput("shotSize",row.shotSize,"shot-size-options","景别")+'</td>'+
   '<td>'+storyboardInput("angle",row.angle,"shot-angle-options","角度")+'</td>'+
   '<td>'+storyboardInput("movement",row.movement,"shot-move-options","运动方式")+'</td>'+
   '<td>'+storyboardInput("content",row.content,null,"画面内容、人物调度与动作")+'</td>'+
   '<td>'+storyboardInput("lighting",row.lighting,"shot-light-options","光线与影调")+'</td>'+
   '<td>'+storyboardInput("sound",row.sound,"shot-sound-options","对白、环境声、音乐")+'</td>'+
   '<td>'+storyboardInput("notes",row.notes,null,"执行备注")+'</td>'+
   '<td><button type="button" class="shot-remove" data-shot-remove aria-label="删除镜头">×</button></td></tr>'
 }).join("");
}
function addStoryboardShot(){
 var rows=readModel("storyboard",pa).shots||[];
 rows.push(emptyStoryboardShot(rows.length+1));renderStoryboardRows(rows);record(false);dirty();
 var last=$("shot-rows").lastElementChild;if(last){var input=last.querySelector('[data-shot="content"]');if(input)input.focus()}
}
function exportStoryboardCsv(){
 var shots=readModel("storyboard",pa).shots||[];
 shots=shots.filter(function(shot){return Object.keys(shot).some(function(key){return String(shot[key]||"").trim()})});
 if(!shots.length){toast("请先填写至少一条镜头记录，再导出表格");return}
 var headers=["镜号","时长（秒）","景别","拍摄角度","运动方式","画面内容 / 调度","光线 / 影调","声音设计","备注"];
 var fields=["number","duration","shotSize","angle","movement","content","lighting","sound","notes"];
 var csv=[headers].concat(shots.map(function(shot){return fields.map(function(key){return shot[key]||""})})).map(function(row){return row.map(function(value){return '"'+String(value).replace(/"/g,'""')+'"'}).join(",")}).join("\r\n");
 var url=URL.createObjectURL(new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"})),anchor=document.createElement("a");
 anchor.href=url;anchor.download=(ST.proj&&ST.proj.title||"项目")+"-分镜头脚本.csv";anchor.click();setTimeout(function(){URL.revokeObjectURL(url)},1000);
}
pa.addEventListener("click",function(e){
 if(e.target.closest("#add-shot")){addStoryboardShot();return}
 if(e.target.closest("#export-shots")){exportStoryboardCsv();return}
 var remove=e.target.closest("[data-shot-remove]");if(remove){remove.closest("[data-shot-row]").remove();record(false);dirty()}
});

function meter(){
 var m=pa.querySelector(".meter");if(!m)return;
 var n=0;ced(pa).forEach(function(e){if(!e.closest(".it"))n+=rd(e).replace(/\s/g,"").length});
 if(ST.kind==="episodeSynopsis"){n=0;pa.querySelectorAll(".it").forEach(function(it){fieldEls(it).forEach(function(field){if(!field.matches("select"))n+=readField(field).replace(/\s/g,"").length})})}
 var min=Number(m.dataset.min||0),max=Number(m.dataset.max||100);
 m.querySelector("b").textContent=n;
 m.style.setProperty("--w",Math.min(100,max?100*n/max:0)+"%");
}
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
 if(cp&&act&&!composing){var r=cp.getBoundingClientRect(),sr=$("sc").getBoundingClientRect();if(r.bottom>sr.bottom-24||r.top<sr.top+8)cp.scrollIntoView({block:"nearest"})}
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
 flush().then(function(){return A().docs.get(ST.proj.id,"script")}).then(function(r){var m=null;try{m=r.content?sane("script",r.content):(r.html?legacy("script",r.html):null)}catch(x){}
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
A().auth.me().then(function(u){if(u){ST.user=u;$("s-auth").hidden=true;toHome()}});
