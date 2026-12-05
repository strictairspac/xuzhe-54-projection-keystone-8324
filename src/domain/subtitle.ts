import type {
  FrameSlot, SlotKey, SlotMeasurement, SubtitleBox, Switchboard,
} from '../core/types'
import type { Item } from '../core/types'
import { corners, projective, transform, type Point } from './homography'

const mainGroups = ['主墙', '备用机位']
const fallbackAspect = '16:9'

function parseAspect(aspect: string): [number, number] | null {
  const [a, b] = String(aspect).split(':').map(Number)
  return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 ? [a, b] : null
}

function aspectOf(item: Item | undefined): string {
  const aspect = item?.values.aspect
  return typeof aspect === 'string' && parseAspect(aspect) ? aspect : fallbackAspect
}

function cornersOf(item: Item | undefined): string {
  const raw = item?.values.corners
  return typeof raw === 'string' ? raw : ''
}

function pickItem(items: Item[], preferredGroups: string[]): Item | undefined {
  for (const group of preferredGroups) {
    const found = items.find(item => item.group === group && corners(cornersOf(item)))
    if (found) return found
  }
  return items.find(item => corners(cornersOf(item)))
}

export const defaultSubtitle: SubtitleBox = { x: 0.14, y: 0.78, width: 0.72, height: 0.12 }

export function createSwitchboard(items: Item[]): Switchboard {
  const mainItem = pickItem(items, mainGroups)
  const backupItem = pickItem(items, ['备用机位', '侧墙'])
  const mainCorners = cornersOf(mainItem)
  const mainMeasurement: SlotMeasurement | null = mainItem && corners(mainCorners)
    ? { phase: 'opening', corners: mainCorners, aspect: aspectOf(mainItem), at: new Date().toISOString() }
    : null
  const mainSlot: FrameSlot = {
    itemId: mainItem?.id ?? '',
    status: mainMeasurement ? 'measured' : 'pending',
    corners: mainCorners,
    aspect: aspectOf(mainItem),
    current: mainMeasurement,
    history: mainMeasurement ? [mainMeasurement] : [],
  }
  const backupSlot: FrameSlot = {
    itemId: backupItem?.id ?? '',
    status: 'pending',
    corners: cornersOf(backupItem),
    aspect: aspectOf(backupItem),
    current: null,
    history: [],
  }
  return {
    wall: { width: 220, height: 132 },
    box: { ...defaultSubtitle },
    slots: { main: mainSlot, backup: backupSlot },
  }
}

export type SubtitleGeometry = {
  ok: boolean
  inside: boolean
  frame: Point[]
  wallQuad: Point[]
  frameWall: Point[]
  maxOutside: number
  reason: string
}

/** 在归一化原始画幅上框出整条字幕，映射到墙坐标后逐点核对是否越出墙矩形。 */
export function subtitleGeometry(slot: FrameSlot, box: SubtitleBox, wall: Switchboard['wall']): SubtitleGeometry {
  const shape = corners(slot.corners)
  const ratio = parseAspect(slot.aspect)
  if (!shape || !ratio) {
    return { ok: false, inside: false, frame: [], wallQuad: [], frameWall: [], maxOutside: 0, reason: '四角须按左上、右上、右下、左下排成凸四边形。' }
  }
  const [a, b] = ratio
  const frameWidth = a / b
  const source: Point[] = [[0, 0], [frameWidth, 0], [frameWidth, 1], [0, 1]]
  const mapping = projective(source, shape)
  if (!mapping) {
    return { ok: false, inside: false, frame: [], wallQuad: [], frameWall: [], maxOutside: 0, reason: '单应矩阵退化，无法映射字幕。' }
  }
  const projectAll = (polygon: Point[]): Point[] | null => {
    const projected: Point[] = []
    for (const point of polygon) {
      const mapped = transform(mapping, point)
      if (!mapped) return null
      projected.push(mapped)
    }
    return projected
  }
  const frameWall = projectAll(source)
  const frame: Point[] = [
    [box.x, box.y],
    [box.x + box.width, box.y],
    [box.x + box.width, box.y + box.height],
    [box.x, box.y + box.height],
  ].map(([x, y]) => [x * frameWidth, y])
  const wallQuad = projectAll(frame)
  if (!frameWall || !wallQuad) {
    return { ok: false, inside: false, frame, wallQuad: [], frameWall: frameWall ?? [], maxOutside: 0, reason: '字幕角点映射失败，请重测四角。' }
  }
  let maxOutside = 0
  for (const [x, y] of wallQuad) {
    maxOutside = Math.max(maxOutside, -x, x - wall.width, -y, y - wall.height)
  }
  const inside = maxOutside <= 0.05
  return {
    ok: true,
    inside,
    frame,
    wallQuad,
    frameWall,
    maxOutside: Math.max(0, maxOutside),
    reason: inside ? '整条字幕落在墙内。' : `字幕越墙 ${maxOutside.toFixed(1)} cm，需挪机或收窄字幕。`,
  }
}

export type SlotView = FrameSlot & {
  key: SlotKey
  label: string
  itemName: string
  geometry: SubtitleGeometry
}

export type SwitchDecision = {
  main: SlotView
  backup: SlotView
  canOpen: boolean
  canSwitch: boolean
  openReason: string
  switchReason: string
}

export const slotLabels: Record<SlotKey, string> = { main: '主机位', backup: '备用机位' }

export function evaluateSwitch(board: Switchboard, items: Item[]): SwitchDecision {
  const build = (key: SlotKey): SlotView => {
    const slot = board.slots[key]
    const itemName = items.find(item => item.id === slot.itemId)?.name ?? '未选机位'
    return { key, label: slotLabels[key], itemName, ...slot, geometry: subtitleGeometry(slot, board.box, board.wall) }
  }
  const main = build('main')
  const backup = build('backup')

  const canOpen = main.status === 'measured' && main.geometry.ok && main.geometry.inside
  const openReason = !main.current
    ? '主机位尚无实测四角。'
    : canOpen
      ? '主机位容得下整条字幕，可照常开场。'
      : `主机位字幕越墙 ${main.geometry.maxOutside.toFixed(1)} cm，不能照常开场。`

  const mainReady = main.status === 'measured' && main.geometry.ok && main.geometry.inside
  const backupReady = backup.status === 'measured' && backup.geometry.ok && backup.geometry.inside
  const lateOnly = backup.status === 'pending'
    && backup.history.some(entry => entry.phase === 'late-pre-move')
  let switchReason: string
  if (backup.status !== 'measured') {
    switchReason = lateOnly
      ? '备用位仅存有挪架前的迟到测量，记录在案但不放行换位；等挪架后复测。'
      : '备用位正在挪架，等待挪架后复测四角。'
  } else if (!backup.geometry.inside) {
    switchReason = `备用位复测后字幕仍越墙 ${backup.geometry.maxOutside.toFixed(1)} cm，暂不可换位。`
  } else if (!mainReady) {
    switchReason = '备用位复测通过，但主机位字幕未通过墙内核验。'
  } else {
    switchReason = '两个机位都容得下整条字幕，可换到备用位。'
  }
  const canSwitch = mainReady && backupReady

  return { main, backup, canOpen, canSwitch, openReason, switchReason }
}

export function validateSubtitleBox(box: SubtitleBox): string {
  const values = [box.x, box.y, box.width, box.height]
  if (values.some(value => !Number.isFinite(value) || value < 0 || value > 1)) {
    return '字幕框各边须为 0 到 1 之间的画幅比例。'
  }
  if (box.width <= 0 || box.height <= 0) return '字幕框宽高必须大于 0。'
  if (box.x + box.width > 1 || box.y + box.height > 1) return '字幕框超出了原始画幅。'
  return ''
}
