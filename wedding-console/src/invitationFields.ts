export interface TextField {
  key: string
  label: string
  kind?: 'textarea' | 'image' | 'time'
  required?: boolean
}

export interface RepeatableFields {
  key: string
  title: string
  entry: string
  fields: TextField[]
  extraFields?: TextField[]
}

interface Section {
  key: string
  title: string
  fields: TextField[]
  canDisable?: boolean
  lists?: RepeatableFields[]
}

export const invitationSections: Section[] = [
  {
    key: 'basics', title: '基础信息',
    fields: [
      { key: 'groomDisplayName', label: '新郎的请柬显示名' }, { key: 'brideDisplayName', label: '新娘的请柬显示名' },
      { key: 'checkInTime', label: '签到时间', kind: 'time' }, { key: 'ceremonyTime', label: '仪式时间', kind: 'time' },
      { key: 'timeZone', label: '时区' }, { key: 'address', label: '场地详细地址' }, { key: 'mapUrl', label: '地图链接' },
      { key: 'arrivalNote', label: '到场说明', kind: 'textarea' },
      { key: 'pageTitle', label: '浏览器标题' }, { key: 'shareTitle', label: '分享标题' },
      { key: 'shareDescription', label: '分享说明', kind: 'textarea' },
      { key: 'shareImage', label: '分享封面', kind: 'image' }
    ]
  },
  {
    key: 'cover', title: '迎宾封面',
    fields: [
      { key: 'title', label: '封面标题' }, { key: 'button', label: '入口按钮文案' },
      { key: 'background', label: '封面竖版背景', kind: 'image' }, { key: 'stamp', label: '封面邮戳', kind: 'image' },
      { key: 'hint', label: '封面提示', kind: 'textarea' }, { key: 'stampText', label: '盖戳文案' },
      { key: 'stampHint', label: '盖戳后提示' }, { key: 'windHint', label: '风车互动提示' },
      { key: 'coupleLine', label: '双人互动文案', kind: 'textarea' },
      { key: 'coupleReturn', label: '双人翻回文案', kind: 'textarea' }, { key: 'reply', label: '插画旁白' }
    ],
    lists: [{
      key: 'characters', title: '人物与宠物', entry: '角色',
      fields: [
        { key: 'role', label: '角色称呼' }, { key: 'name', label: '名牌显示名' },
        { key: 'nameplate', label: '名牌底图', kind: 'image' }
      ]
    }]
  },
  {
    key: 'story', title: '故事叠卡', canDisable: true,
    fields: [{ key: 'title', label: '页面标题' }, { key: 'hint', label: '翻阅提示' }],
    lists: [{
      key: 'stories', title: '照片与说明', entry: '故事卡',
      fields: [
        { key: 'image', label: '照片', kind: 'image', required: true },
        { key: 'description', label: '照片说明', kind: 'textarea', required: true },
      ],
      extraFields: [
        { key: 'title', label: '卡片标题' }, { key: 'date', label: '故事时间' },
        { key: 'location', label: '故事地点' }, { key: 'alt', label: '图片描述' }
      ]
    }]
  },
  {
    key: 'post', title: '城市邮局', canDisable: true,
    fields: [{ key: 'title', label: '页面标题' }, { key: 'hint', label: '选择邮戳提示' }],
    lists: [{
      key: 'cities', title: '城市与邮戳', entry: '城市',
      fields: [
        { key: 'name', label: '城市名' }, { key: 'stamp', label: '邮戳图片', kind: 'image' },
        { key: 'title', label: '城市故事标题' }, { key: 'description', label: '城市故事说明', kind: 'textarea' }
      ]
    }]
  },
  {
    key: 'chat', title: '纸上对话', canDisable: true,
    fields: [
      { key: 'title', label: '聊天标题' }, { key: 'avatar', label: '聊天头像', kind: 'image' },
      { key: 'banner', label: '聊天横幅', kind: 'image' }, { key: 'handoff', label: '递信时的回复', kind: 'textarea' }
    ],
    lists: [
      { key: 'greetings', title: '开场消息', entry: '消息', fields: [{ key: 'text', label: '消息文字', kind: 'textarea' }] },
      { key: 'replies', title: '聊天问答', entry: '问答', fields: [
        { key: 'question', label: '宾客问题' }, { key: 'answer', label: '新人回复', kind: 'textarea' }
      ] }
    ]
  },
  {
    key: 'letter', title: '信封与信纸',
    fields: [
      { key: 'envelopeTitle', label: '来信标题' }, { key: 'openingHint', label: '拆信提示' },
      { key: 'imprint', label: '封面压印文字' }, { key: 'liningColor', label: '内衬颜色' },
      { key: 'title', label: '请柬标题' }, { key: 'salutation', label: '开头称呼' },
      { key: 'groomSignature', label: '新郎落款' }, { key: 'brideSignature', label: '新娘落款' },
      { key: 'signOff', label: '落款敬语' }
    ],
    lists: [{
      key: 'paragraphs', title: '请柬正文', entry: '段落',
      fields: [{ key: 'text', label: '段落文字', kind: 'textarea' }]
    }]
  },
  {
    key: 'back', title: '背面感谢', canDisable: true,
    fields: [
      { key: 'button', label: '背面入口文案' }, { key: 'title', label: '背面标题' },
      { key: 'thanks', label: '感谢语', kind: 'textarea' }, { key: 'secondLanguage', label: '第二语言感谢语', kind: 'textarea' },
      { key: 'illustration', label: '背面插画', kind: 'image' }
    ]
  }
]
