import type { Field, Item } from '../core/types'

export const fields: Field[] = [
  { key: 'corners', label: '墙面四角（左上、右上、右下、左下；x,y）', type: 'text' },
  { key: 'aspect', label: '原始画幅', type: 'select', options: ['16:9', '4:3', '16:10'] },
]

export const seedRecords: Item[] = [
  { id: 'P-01', name: '正中桌位', group: '主墙', values: { corners: '18,19;201,18;200,121;18,119', aspect: '16:9' }, note: '镜头已对准桌中心线。' },
  { id: 'P-05', name: '短架三脚位', group: '主墙', values: { corners: '26,27;197,20;202,115;23,113', aspect: '16:9' }, note: '短架低于常用桌位约 15 cm。' },
  { id: 'P-11', name: '靠窗斜位', group: '侧墙', values: { corners: '16,29;203,12;208,128;16,108', aspect: '16:9' }, note: '避开走道，右边远端墙线偏开。' },
  { id: 'P-18', name: '排椅间台位', group: '主墙', values: { corners: '21,25;214,14;220,126;16,114', aspect: '16:10' }, note: '右前脚可再向后退一格。' },
  { id: 'P-23', name: '挨门临时位', group: '侧墙', values: { corners: '-11,25;177,20;184,127;-4,104', aspect: '16:9' }, note: '左下部分投到可用白墙外。' },
  { id: 'P-28', name: '收纳隔台', group: '备用机位', values: { corners: '28,19;189,16;190,122;29,119', aspect: '4:3' }, note: '备用老机用四比三画幅。' },
]
