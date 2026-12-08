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
var ACHIEVEMENT_RECORDS_CACHE=null,ACHIEVEMENT_RECORDS_CACHE_USER=null,ACHIEVEMENT_CLOUD_UPDATED_AT=null;
function achievementStorageOwner(){return String(ST.user&&ST.user.id||"anonymous")}
function achievementStorageKey(){return"sw_achievement_cabinet_v1:"+achievementStorageOwner()}
function achievementSyncMetaKey(){return achievementStorageKey()+":sync"}
function achievementBaseKey(){return achievementStorageKey()+":base"}
function loadAchievementRecords(){var owner=achievementStorageOwner();if(ACHIEVEMENT_RECORDS_CACHE&&ACHIEVEMENT_RECORDS_CACHE_USER===owner)return ACHIEVEMENT_RECORDS_CACHE;ACHIEVEMENT_RECORDS_CACHE_USER=owner;try{ACHIEVEMENT_RECORDS_CACHE=JSON.parse(SW_STORAGE.getItem(achievementStorageKey())||"{}")||{}}catch(e){ACHIEVEMENT_RECORDS_CACHE={}}return ACHIEVEMENT_RECORDS_CACHE}
function achievementStable(value){if(Array.isArray(value))return "["+value.map(achievementStable).join(",")+"]";if(value&&typeof value==="object")return "{"+Object.keys(value).sort().map(function(key){return JSON.stringify(key)+":"+achievementStable(value[key])}).join(",")+"}";return JSON.stringify(value)}
function achievementRecordList(value){return Array.isArray(value)?value:value?[value]:[]}
function achievementMergeRecords(base,local,remote){
 var merged={},keys=new Set(Object.keys(base||{}).concat(Object.keys(local||{}),Object.keys(remote||{})));
 keys.forEach(function(key){
  var b=base&&base[key],l=local&&local[key],r=remote&&remote[key],lc=achievementStable(l)!==achievementStable(b),rc=achievementStable(r)!==achievementStable(b);
  if(lc&&rc&&l&&r){
   var all=achievementRecordList(l).concat(achievementRecordList(r)),seen=new Set();
   merged[key]=all.filter(function(item){var id=[item.edition,item.category,item.work,item.creator].map(function(v){return String(v||"").trim()}).join("|");if(seen.has(id))return false;seen.add(id);return true})
  }else if(lc){if(l!==undefined)merged[key]=l}
  else if(r!==undefined)merged[key]=r
 });
 return merged
}
function saveAchievementRecords(records,options){
 options=options||{};
 var owner=achievementStorageOwner(),key=achievementStorageKey(),snapshot=JSON.stringify(records);
 ACHIEVEMENT_RECORDS_CACHE=records;ACHIEVEMENT_RECORDS_CACHE_USER=owner;
 SW_STORAGE.setItem(key,snapshot);SW_STORAGE.setItem(achievementSyncMetaKey(),JSON.stringify({dirty:true,updatedAt:Date.now()}));
 function persist(payload,expectedUpdatedAt){return A().workbench.save("achievements",{records:payload},{retry:true,expectedUpdatedAt:expectedUpdatedAt,keepalive:!!options.keepalive})}
 return persist(records,ACHIEVEMENT_CLOUD_UPDATED_AT).catch(async function(error){
  if(!error||error.status!==409)throw error;
  var latest=await A().workbench.get("achievements"),remote=latest&&latest.payload&&latest.payload.records;
  if(!remote||typeof remote!=="object"||Array.isArray(remote))remote={};
  var base={};try{base=JSON.parse(SW_STORAGE.getItem(achievementBaseKey())||"{}")||{}}catch(_){}
  records=achievementMergeRecords(base,records,remote);snapshot=JSON.stringify(records);ACHIEVEMENT_CLOUD_UPDATED_AT=latest.updatedAt||null;
  ACHIEVEMENT_RECORDS_CACHE=records;SW_STORAGE.setItem(key,snapshot);
  return persist(records,ACHIEVEMENT_CLOUD_UPDATED_AT)
 }).then(function(response){
  ACHIEVEMENT_CLOUD_UPDATED_AT=response.updatedAt||ACHIEVEMENT_CLOUD_UPDATED_AT;
  if(owner===achievementStorageOwner()&&SW_STORAGE.getItem(key)===snapshot){SW_STORAGE.setItem(achievementSyncMetaKey(),JSON.stringify({dirty:false,updatedAt:Date.now()}));SW_STORAGE.setItem(achievementBaseKey(),snapshot)}
  return response
 })
}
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
 form.onsubmit=function(e){
 e.preventDefault();var validation=A().forms.validate(form,["edition","category","work"]);if(!validation.valid)return;
 var data=new FormData(form),entry={edition:String(data.get("edition")||"").trim(),category:String(data.get("category")||"").trim(),work:String(data.get("work")||"").trim(),creator:String(data.get("creator")||"").trim()};
 var list=Array.isArray(records[award.id])?records[award.id]:(records[award.id]?[records[award.id]]:[]);list.push(entry);records[award.id]=list;
 var submit=form.querySelector('[type="submit"]');
 A().forms.submit(submit,function(){return saveAchievementRecords(records)},"正在保存…").then(function(){closeM();renderAchievementCabinet();toast("获奖记录已保存至云端")}).catch(function(error){closeM();renderAchievementCabinet();toast("已保存在本机，云端同步失败："+error.message)})
};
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
   ACHIEVEMENT_CLOUD_UPDATED_AT=response&&response.updatedAt||null;
   var remote=response&&response.payload&&response.payload.records;
   if(!remote||typeof remote!=="object"||Array.isArray(remote))remote={};
   var local=loadAchievementRecords(),meta=null,base={};
   try{meta=JSON.parse(SW_STORAGE.getItem(achievementSyncMetaKey())||"null");base=JSON.parse(SW_STORAGE.getItem(achievementBaseKey())||"{}")||{}}catch(_){}
   if((meta&&meta.dirty)||(!meta&&Object.keys(local).length)){
    var merged=achievementMergeRecords(base,local,remote);
    ACHIEVEMENT_RECORDS_CACHE=merged;ACHIEVEMENT_RECORDS_CACHE_USER=owner;SW_STORAGE.setItem(achievementStorageKey(),JSON.stringify(merged));renderAchievementCabinet();
    saveAchievementRecords(merged).then(function(){if(owner===achievementStorageOwner())renderAchievementCabinet()}).catch(function(error){if(owner===achievementStorageOwner())toast("本机获奖记录已保留，云端同步待重试："+error.message)});
   }else{
    ACHIEVEMENT_RECORDS_CACHE=remote;ACHIEVEMENT_RECORDS_CACHE_USER=owner;SW_STORAGE.setItem(achievementStorageKey(),JSON.stringify(remote));SW_STORAGE.setItem(achievementBaseKey(),JSON.stringify(remote));SW_STORAGE.setItem(achievementSyncMetaKey(),JSON.stringify({dirty:false,updatedAt:Date.now()}));renderAchievementCabinet()
   }
  }).catch(function(error){if(owner!==achievementStorageOwner())return;console.warn("Achievement cloud sync unavailable",error);toast("奖项展柜暂时使用本机记录，云端读取失败")});
 }).catch(function(error){
  if(owner!==achievementStorageOwner()||!root)return;
  A().ui.renderError(root,error.message+"，请检查网络后重试。",openAchievements,{className:"library-note",buttonClass:"btn",buttonText:"重新加载奖项目录"});
 });
}
