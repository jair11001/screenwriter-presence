export type MaterialDefinition = {
  title: string
  description: string
  sections: string[]
  writingMode: 'freeform' | 'structured' | 'screenplay'
}

const materialDefinitions: Record<string, MaterialDefinition> = {
  '选题策划': { title: '选题策划', description: '先说明为什么值得拍，再明确作品要进入的现实处境与核心问题。以下结构仅作梳理参考。', sections: ['选题缘起与现实背景','核心议题与关键问题','主要人物 / 拍摄对象与故事入口','现实基础、资料来源与可拍性','创作价值与差异化表达'], writingMode: 'structured' },
  '项目创意': { title: '项目创意', description: '集中表达项目的核心创意、视听表达和叙事辨识度，避免把创意说明写成剧情梗概。', sections: ['核心创意与切入角度','题材类型与表达主题','叙事方式与视听风格','目标受众与项目定位','创新点与实现路径'], writingMode: 'structured' },
  '一句话故事': { title: '一句话故事', description: '用尽可能简洁的一句话呈现主角、目标、阻碍和独特情境。不要把背景介绍和主题阐释都塞进一句话。', sections: ['主人公是谁','主人公想要什么','遭遇什么核心阻碍','采取什么关键行动','故事最有辨识度的结果或悬念'], writingMode: 'structured' },
  '故事梗概': { title: '故事梗概', description: '以完整、连贯的叙事文字讲清故事发生、发展与结果。这里是自由写作空间，不需要按场次或剧本格式书写。', sections: ['故事开端与人物处境','关键事件与主要转折','人物选择及冲突升级','高潮与结局','主题表达（按需）'], writingMode: 'freeform' },
  '人物小传': { title: '人物小传', description: '人物小传应服务于戏剧行动：人物经历如何塑造其欲望、缺陷、选择，以及人物可能发生的变化。', sections: ['基本身份与人物处境','成长经历与关键创伤 / 经验','外在目标与内在需求','性格特征、优势与缺陷','人物关系、秘密与矛盾','人物弧光与关键选择'], writingMode: 'structured' },
  '人物关系表': { title: '人物关系表', description: '明确关系的性质、变化和戏剧功能。关系不是静态标签，应能解释人物之间的利益、情感与冲突。', sections: ['人物及身份','关系性质与形成原因','当前利益 / 情感连接','潜在矛盾与权力差','关系变化节点'], writingMode: 'structured' },
  '故事大纲': { title: '故事大纲', description: '以因果关系组织全片或全剧的主要事件，突出关键行动、转折和人物选择，而不是罗列场景。', sections: ['开端：人物与核心处境','激励事件与主动目标','第一阶段转折','冲突发展与中点变化','危机、高潮与最终选择','结局及人物变化'], writingMode: 'structured' },
  '分集梗概': { title: '分集梗概', description: '每集以叙事段落讲清本集主要事件、人物行动和情节结果，并交代本集与全剧主线的关系。', sections: ['本集核心事件','主要人物行动与关系变化','本集关键转折','主线 / 支线推进','本集结尾状态'], writingMode: 'freeform' },
  '分集大纲': { title: '分集大纲', description: '在分集梗概基础上拆解本集的戏剧推进，明确段落功能、冲突升级和结尾钩子。', sections: ['开场状态与本集任务','主要段落及行动目标','冲突升级与信息揭示','关键转折与人物选择','结尾悬念 / 情绪落点'], writingMode: 'structured' },
  '分场大纲': { title: '分场大纲', description: '按场次组织故事行动，但保持大纲密度：写清场景目的、人物行动、冲突变化和场尾结果，不提前写成完整对白。', sections: ['场次 / 时空信息','本场人物与行动目标','主要事件与冲突','信息变化 / 情节推进','场尾结果与下一场衔接'], writingMode: 'structured' },
  '文学剧本': { title: '文学剧本', description: '正式剧本正文由独立场次编辑器管理。请进入“分集与场次”工作区写作，避免在材料文稿中形成第二份正文。', sections: ['场景标题（内 / 外景、日 / 夜、地点）','动作与可视化行为','人物出场与对白','必要的括号提示 / 画外音','转场与场次衔接'], writingMode: 'screenplay' },
  '创作阐述': { title: '创作阐述', description: '说明创作立场、主题理解、叙事策略与视听表达，论述应落实到具体人物、事件和形式选择。', sections: ['创作缘起与核心表达','主题立场与现实观察','人物 / 事件的选择逻辑','叙事结构与视听策略','创作难点及处理方式'], writingMode: 'freeform' },
  '项目简介': { title: '项目简介', description: '面向制片、平台、评审或合作方，准确说明项目是什么、讲什么、具备什么价值。优先清楚，不堆砌形容词。', sections: ['项目名称、类型与规格','核心故事 / 内容简介','主要人物或拍摄对象','主题价值与项目特色','主创信息与当前开发阶段'], writingMode: 'freeform' },
  '修改说明': { title: '修改说明', description: '以可核对的方式说明本轮修改，不只写“优化人物”或“加强节奏”，应指出具体改动及其原因。', sections: ['本轮修改目标','结构与情节调整','人物与关系调整','场景 / 对白调整','未采纳意见及原因','待解决问题'], writingMode: 'freeform' },
}

const fallbackDefinition: MaterialDefinition = {
  title: '创作材料',
  description: '这是自由创作空间。可按项目实际需要组织内容，不必遵循固定顺序。',
  sections: ['核心内容','关键论据 / 情节','待完善事项'],
  writingMode: 'freeform',
}

export function getMaterialDefinition(type: string): MaterialDefinition {
  return materialDefinitions[type] ?? fallbackDefinition
}

export const materialTypeOptions = Object.keys(materialDefinitions)
