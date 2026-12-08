var wbData={production:{sheets:[],activeId:"",projectId:"",composerCategory:"电影",composerTemplateId:"",mode:"platform",customCategory:"电影",customProjectName:"",archiveSavedAt:"",archiveTitle:""},pitch:{target:"",track:"",projectTitle:"",fields:{},archiveSavedAt:"",archiveTitle:""}};
var wbLoaded={production:false,pitch:false},wbSaving={production:false,pitch:false},wbPersisted={production:false,pitch:false},wbUpdatedAt={production:null,pitch:null},wbSaveTimers={};

async function wbLoadConfig(name,forceReload){
 var paths={production:"/data/production-templates.json",pitch:"/data/pitch-config.json"},path=paths[name];
 if(!path)throw new Error("未知的工作区配置："+name);
 var data=await A().config.load("workbench:"+name,path,function(value){
  if(!value||value.schemaVersion!==1)throw new Error("配置文件版本不兼容");
  if(name==="production"){
   if(!value.projectTemplates||typeof value.projectTemplates!=="object"||!Array.isArray(value.commonTemplates)||!value.commonTemplates.length)throw new Error("制片模板数据结构不完整");
   Object.keys(value.projectTemplates).forEach(function(key){if(!Array.isArray(value.projectTemplates[key]))throw new Error("制片项目类型模板无效："+key)});
  }else if(!Array.isArray(value.tracks)||!value.tracks.length||!Array.isArray(value.fields)||!value.fields.length||!value.organizations||typeof value.organizations!=="object")throw new Error("创投配置数据结构不完整");
 },{force:!!forceReload});
 if(name==="production"){WB_PRODUCTION_TEMPLATES=data.projectTemplates;WB_COMMON_TEMPLATES=data.commonTemplates}
 else{PITCH_TRACKS=data.tracks;PITCH_FIELDS=data.fields;PITCH_ORGS=data.organizations}
 return data
}
function wbRenderLoadError(root,message,retry){
 A().ui.renderError(root,message,retry,{className:"library-note",buttonClass:"btn",buttonText:"重新加载"})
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
 if(!confirm(message)){var status=document.querySelector('[data-wb-status="'+key+'"]');A().ui.saveStatus(status,"cancelled","已取消保存");return false}
 return true
}
function wbArchiveTitle(key){if(key==="pitch")return String(wbData.pitch.projectTitle||"创投项目").trim();var state=wbData.production,sheet=state.sheets.find(function(item){return item.id===state.activeId})||state.sheets[0];if(sheet&&sheet.projectName)return String(sheet.projectName).trim();var project=(ST.ps||[]).find(function(item){return item.id===state.projectId});return String(project&&project.title||state.customProjectName||"制片工作表").trim()}
function wbDraftKey(key){return "sw_workbench_draft_"+(ST.user&&ST.user.id||"anonymous")+":"+key}
function wbSave(key,createRevision,options){
 options=options||{};
 clearTimeout(wbSaveTimers[key]);wbSaveTimers[key]=null;A().saveQueue.cancel("workbench:"+key);
 if(key==="production"){wbData.production.activeId=wbData.production.activeId||"";var tpl=document.querySelector("[data-wb-template]");if(tpl)wbData.production.composerTemplateId=tpl.value}
 var activeProductionSheet=key==="production"&&wbData.production.sheets.some(function(sheet){return sheet.id===wbData.production.activeId&&sheet.templateId});if(!wbHasContent(key)&&!wbPersisted[key]&&!(createRevision&&activeProductionSheet)){var emptyStatus=document.querySelector('[data-wb-status="'+key+'"]');A().ui.saveStatus(emptyStatus,"idle","尚无填写内容，不会保存空白工作区");return Promise.resolve(false)}
 if(createRevision&&!wbConfirmSave(key))return Promise.resolve(false)
 return A().saveQueue.run("workbench-ui:"+key,async function(){
  wbSaving[key]=true;var status=document.querySelector('[data-wb-status="'+key+'"]');A().ui.saveStatus(status,"syncing","正在同步云端…");
  var snapshot;
  try{
   if(createRevision){wbData[key].archiveSavedAt=new Date().toISOString();wbData[key].archiveTitle=wbArchiveTitle(key)}
   snapshot=JSON.stringify(wbData[key]);
   var saved=await A().workbench.save(key,JSON.parse(snapshot),{keepalive:!!options.keepalive&&keepaliveSafe(snapshot),expectedUpdatedAt:wbUpdatedAt[key]});wbUpdatedAt[key]=saved.updatedAt||wbUpdatedAt[key];
   if(createRevision)await A().history.workbench.create(key);
   wbPersisted[key]=wbHasContent(key)||(key==="production"&&activeProductionSheet);
   if(JSON.stringify(wbData[key])===snapshot){
    SW_STORAGE.removeItem(wbDraftKey(key));
    A().ui.saveStatus(status,wbPersisted[key]?"synced":"idle",wbPersisted[key]?(createRevision?"已保存，历史备份已更新":"已同步至云端"):"内容已清空，空白工作区不再计入使用量");
   }else{
    A().ui.saveStatus(status,"local","本机已保存，新内容等待云端同步");
    wbScheduleSave(key);
   }
  }catch(e){
   A().ui.saveStatus(status,e&&e.status===409?"conflict":"error",e&&e.status===409?"版本冲突，本机草稿已保留":"云端同步失败，本机草稿已保留");
   if(e&&e.message&&/PROJECT_LIMIT|项目名额已用完/.test(e.message))showQuotaNotice();else toast("暂时没有保存成功，请检查网络后重试。");
  }finally{wbSaving[key]=false}
 },{retry:false})
}
function wbScheduleSave(key){
 clearTimeout(wbSaveTimers[key]);
 var status=document.querySelector('[data-wb-status="'+key+'"]');
 if(!wbHasContent(key)&&!wbPersisted[key]){A().ui.saveStatus(status,"idle","尚无填写内容，不会保存空白工作区");return}
 try{SW_STORAGE.setItem(wbDraftKey(key),JSON.stringify({payload:wbData[key],at:Date.now()}))}catch(_){}
 A().ui.saveStatus(status,"local","已保存在本机，等待云端同步…");
 wbSaveTimers[key]=A().saveQueue.schedule("workbench:"+key,function(){wbSaveTimers[key]=null;return wbSave(key)},CLOUD_SAVE_DEBOUNCE_MS)
}
async function wbLoad(key){
 if(wbLoaded[key])return wbData[key];
 var status=document.querySelector('[data-wb-status="'+key+'"]');A().ui.saveStatus(status,"loading","正在读取云端资料…");
 var result=await A().workbench.get(key);wbUpdatedAt[key]=result.updatedAt||null;var data=result.payload||{},localDraft=null,restoreLocalDraft=false;
 try{localDraft=JSON.parse(SW_STORAGE.getItem(wbDraftKey(key))||"null");if(localDraft&&localDraft.payload&&Number(localDraft.at||0)>(Date.parse(result.updatedAt||"")||0)){data=localDraft.payload;restoreLocalDraft=true}}catch(_){localDraft=null}
 if(key==="production"){var savedSheets=Array.isArray(data.sheets)?data.sheets:[],activeSheet=savedSheets.find(function(sh){return sh.id===data.activeId})||savedSheets[0],hasProjects=!!(ST.ps&&ST.ps.length),savedProjectId=data.projectId||activeSheet&&activeSheet.projectId||"",savedMode=data.mode||(savedProjectId?"platform":hasProjects?"platform":"custom");if(savedMode==="platform"&&!hasProjects)savedMode="custom";wbData.production={sheets:savedSheets,activeId:data.activeId||activeSheet&&activeSheet.id||"",projectId:savedProjectId||(hasProjects?ST.ps[0].id:""),mode:savedMode,customCategory:data.customCategory||data.composerCategory||activeSheet&&activeSheet.category||"电影",customProjectName:data.customProjectName||(!activeSheet?.projectId&&activeSheet?.projectName)||"",composerCategory:data.composerCategory||activeSheet&&activeSheet.category||"电影",composerTemplateId:data.composerTemplateId||activeSheet&&activeSheet.templateId||"",archiveSavedAt:data.archiveSavedAt||"",archiveTitle:data.archiveTitle||""};}
 else{wbData.pitch=Object.assign({target:"",track:"",projectTitle:"",fields:{},archiveSavedAt:"",archiveTitle:""},data,{fields:data.fields||{}});if(wbData.pitch.target==="综合对照")wbData.pitch.target="";if(!PITCH_TRACKS.some(function(t){return t.value===wbData.pitch.track&&t.target===wbData.pitch.target}))wbData.pitch.track="";}
 wbLoaded[key]=true;wbPersisted[key]=wbHasContent(key);if(restoreLocalDraft)wbScheduleSave(key);return wbData[key]
}
async function wbOpenHistory(key){try{var history=await A().history.workbench.get(key);if(!history.revision){toast('暂时还没有历史备份。保存工作区后，即可在这里下载。');return}var revision=history.revision,category=key==='production'?'制片':'创投',name=historyRecordName({version_number:revision.revision_number,created_at:revision.created_at,payload:revision.payload},category),at=new Date(revision.created_at).toLocaleString('zh-CN');modal('<div class="achievement-entry-kicker">WORKSPACE HISTORY</div><h3>历史备份</h3><p class="mute">'+esc(name)+'</p><p class="mute">保存于 '+esc(at)+' · 保留至 '+esc(new Date(revision.expires_at).toLocaleDateString('zh-CN'))+'</p><p>这份备份可下载查看，不会改变当前工作区。</p><div class="revision-preview-actions"><button class="btn" id="wb-history-close">关闭</button><button class="btn pri" id="wb-history-download">下载备份</button></div>');$('wb-history-close').onclick=closeM;$('wb-history-download').onclick=function(){downloadHistoryRecord(name,{recordName:name,category:category,createdAt:revision.created_at,expiresAt:revision.expires_at,payload:revision.payload});closeM()}}catch(e){toast('历史备份读取失败：'+e.message)}}
function wbDownloadFile(name,mime,data){var url=URL.createObjectURL(new Blob([data],{type:mime})),a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(function(){URL.revokeObjectURL(url)},1500)}
function historyTimestamp(value){var d=new Date(value),parts=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Shanghai',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(d),o={};parts.forEach(function(p){o[p.type]=p.value});return o.year+'.'+o.month+'.'+o.day+'-'+o.hour+':'+o.minute}
function historySafeName(value){return String(value||'未命名内容').split(String.fromCharCode(92)).join('-').split('/').join('-').split('*').join('-').split('?').join('-').split('<').join('-').split('>').join('-').split('|').join('-').split(String.fromCharCode(34)).join('-').replace(/\s+/g,' ').trim()||'未命名内容'}
function historyRecordName(record,category,title){var number=Number(record.revision_number||record.version_number||record.n||1),at=record.created_at||record.at||new Date().toISOString(),payload=record.payload||{},name=title||record.material_title||record.archiveTitle||payload.archiveTitle||payload.projectTitle||(category==='制片'?'制片工作区':category==='创投'?'创投项目':'未命名材料');return'第'+number+'版('+historyTimestamp(at)+')'+historySafeName(name)+'-'+category}
function historyDownloadName(name){return historySafeName(name).replace(/(\d{4}\.\d{2}\.\d{2}-\d{2}):(\d{2})/,'$1_$2')}
function downloadHistoryRecord(name,payload){wbDownloadFile(historyDownloadName(name)+'.json','application/json;charset=utf-8',JSON.stringify(payload,null,2));toast('已为您准备好文件，正在下载。')}
function quotaIsFull(){return !!(ST.user&&Number(ST.user.project_limit)>0&&Array.isArray(ST.ps)&&ST.ps.length>=Number(ST.user.project_limit))}
function quotaCanInvite(){return !!(ST.user&&ST.user.role!=='admin'&&Number(ST.user.project_limit||0)<6&&Number(ST.user.referralRewardCount||0)<3)}
function showQuotaNotice(){var limit=Number(ST.user&&ST.user.project_limit||0),canInvite=quotaCanInvite();modal('<h3>项目名额已用完</h3><p class="mute">您当前已使用全部 '+limit+' 个项目名额，暂时无法创建新的创作内容。</p><p>'+(canInvite?'您可以先导出备份并删除已有项目，也可以邀请好友成功注册，获得额外项目名额。':'请先导出备份，再删除一个已有项目，之后就可以继续创作了。')+'</p><p class="mute">删除项目会同时删除其关联资料，且无法恢复。建议您先完成备份。</p><div class="revision-preview-actions"><button class="btn" id="quota-notice-close">知道了</button>'+(canInvite?'<button class="btn pri" id="quota-notice-account">查看邀请奖励</button>':'')+'</div>');$("quota-notice-close").onclick=closeM;var account=$("quota-notice-account");if(account)account.onclick=function(){closeM();openAccount()}}
function wbCsvCell(v){return A().exportCore.csvCell(v)}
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
   var control=column[2]==="calc"?'<output class="wb-amount">'+(value?Number(value).toLocaleString("zh-CN"):"—")+'</output>':'<input class="in'+(type==="date"?' wb-date':"")+'" data-cell="'+column[0]+'" data-row="'+index+'" type="'+type+'" '+(type==="date"?'min="'+dateBounds.min+'" max="'+dateBounds.max+'"':type==="number"?'min="0" step="any"':"")+' value="'+esc(value)+'">';
   return'<td data-label="'+esc(column[1])+'">'+control+'</td>'
  }).join("");
  return'<tr data-row="'+index+'">'+cells+'<td data-label="操作"><button class="wb-remove-row" data-remove-row="'+index+'" title="删除本行">删除</button></td></tr>'
 }).join("");
 var hasCalc=template.cols.some(function(column){return column[2]==="calc"});
 box.innerHTML='<div class="wb-sheet-heading"><div><h2>'+esc(sheet.name)+'</h2><p>'+esc(template.desc)+'</p></div></div><div class="wb-meta-grid"><div class="wb-meta-field"><label for="wb-meta-date">填表日期</label><input id="wb-meta-date" class="in wb-date" type="date" data-meta="date" min="'+dateBounds.min+'" max="'+dateBounds.max+'" value="'+esc(sheet.date)+'"></div><div class="wb-meta-field"><label for="wb-meta-prepared-by">编制人/部门</label><input id="wb-meta-prepared-by" class="in" data-meta="preparedBy" value="'+esc(sheet.preparedBy)+'"></div></div><div class="wb-table-wrap"><table class="wb-data-table"><thead><tr>'+headers+'<th>操作</th></tr></thead><tbody><tr class="wb-guidance-row" aria-label="各列填写提示">'+hints+'<td>填写提示</td></tr>'+rows+'</tbody></table></div>'+(hasCalc?'<div class="wb-budget-total"><span>计算合计</span><b data-budget-total>¥0</b></div>':"");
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
 var navTitle=document.createElement("h3");navTitle.textContent="材料目录（点击可定位）";nav.appendChild(navTitle);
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
function wbDocxZip(files){return A().exportCore.zipStore(files)}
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

