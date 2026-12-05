import type { Field, Scenario } from '../core/types'

export const controls: Field[] = [
  { key: 'wallWidth', label: '白墙宽', type: 'number', min: 20, max: 2000, unit: 'cm' },
  { key: 'wallHeight', label: '白墙高', type: 'number', min: 20, max: 2000, unit: 'cm' },
  { key: 'minArea', label: '墙内最小投影面积', type: 'number', min: 0.1, max: 100, step: 0.1, unit: 'm²' },
  { key: 'maxTilt', label: '对边长度差上限', type: 'number', min: 0, max: 100, unit: '%' },
  { key: 'minVisible', label: '最小墙内比例', type: 'number', min: 1, max: 100, unit: '%' },
]

export const scenarios: Scenario[] = [
  { name: '午间常规档', description: '采用白墙全幅，保留普通图文范围。', values: { wallWidth: 220, wallHeight: 132, minArea: 1.5, maxTilt: 30, minVisible: 93 } },
  { name: '字幕放映档', description: '提高墙内覆盖要求，同时降低可接受梯形程度。', values: { wallWidth: 220, wallHeight: 132, minArea: 1.5, maxTilt: 15, minVisible: 97 } },
  { name: '下沿布幕挡位', description: '下方露出一条幕布，测算白墙内附加裁剪。', values: { wallWidth: 205, wallHeight: 111, minArea: 1.45, maxTilt: 25, minVisible: 91 } },
]
