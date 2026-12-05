import type { Item, Parameters, Result } from '../core/types'
import { area, clip, corners, projective, transform, type Point } from './homography'

const distance = (a: Point, b: Point) => Math.hypot(a[0] - b[0], a[1] - b[1])
const contrast = (a: number, b: number) => 100 * Math.abs(a - b) / Math.max(a, b)
const display = (value: number) => Number(value.toFixed(2))

export function evaluate(items: Item[], parameters: Parameters): Result {
  const width = Number(parameters.wallWidth)
  const height = Number(parameters.wallHeight)
  const minArea = Number(parameters.minArea)
  const maxTilt = Number(parameters.maxTilt)
  const minVisible = Number(parameters.minVisible)
  const settings = [width, height, minArea, maxTilt, minVisible].every(Number.isFinite) && width > 0 && height > 0
  const findings: Result['findings'] = []
  const marks: Result['plot']['marks'] = []
  let good = 0
  let peakArea = 0
  let peakTilt = 0
  let layout: Result['plot']['layout']
  for (const item of settings ? items : []) {
    const shape = corners(String(item.values.corners))
    const [a, b] = String(item.values.aspect).split(':').map(Number)
    const source: Point[] = [[0, 0], [a / b, 0], [a / b, 1], [0, 1]]
    const mapping = shape && [a, b].every(value => Number.isFinite(value) && value > 0) ? projective(source, shape) : null
    const inverse = shape && mapping ? projective(shape, source) : null
    if (!shape || !mapping || !inverse) {
      findings.push({ id: item.id, title: item.name, detail: '四角须按左上、右上、右下、左下排成凸四边形，部分坐标可能重合或顺序颠倒。', value: '重测四角', tone: 'warn' })
      continue
    }
    const [topLeft, topRight, bottomRight, bottomLeft] = shape
    const total = area(shape)
    const usable = clip(shape, width, height)
    const squareMetres = area(usable) / 10000
    const visible = 100 * area(usable) / total
    const tilt = Math.max(contrast(distance(topLeft, topRight), distance(bottomLeft, bottomRight)),
      contrast(distance(topLeft, bottomLeft), distance(topRight, bottomRight)))
    const back = transform(inverse, [width / 2, height / 2])
    const canonical = transform(mapping, [a / b / 2, 0.5])
    const ready = squareMetres >= minArea && visible >= minVisible && tilt <= maxTilt
    if (ready) good++
    peakArea = Math.max(peakArea, squareMetres)
    peakTilt = Math.max(peakTilt, tilt)
    findings.push({
      id: item.id, title: item.name,
      detail: `墙内 ${display(visible)}% · 可见 ${display(squareMetres)} m² · ${back ? `墙心对应画幅 ${display(100 * back[0] * b / a)}% × ${display(100 * back[1])}%` : '墙心无法逆算'}`,
      value: `梯形 ${display(tilt)}%`, tone: ready ? 'good' : 'warn',
    })
    marks.push({ label: item.name, value: display(tilt), limit: maxTilt, group: item.group })
    if (!layout && canonical && usable.length) {
      const wall: Point[] = [[0, 0], [width, 0], [width, height], [0, height], [0, 0]]
      const [cx, cy] = canonical
      const marker = Math.max(2, width / 80)
      layout = {
        width, height,
        paths: [
          { points: wall, tone: 'neutral' }, { points: [...usable, usable[0]], tone: ready ? 'good' : 'warn' },
          { points: [[cx - marker, cy], [cx + marker, cy]], tone: 'neutral' },
          { points: [[cx, cy - marker], [cx, cy + marker]], tone: 'neutral' },
        ],
      }
    }
  }
  return {
    headline: !items.length ? '待录入四角实测' : !settings ? '待确认白墙参数' : good === items.length ? '当前机位均可校正' : `${items.length - good} 个机位需调整`,
    summary: settings ? `墙内比例至少 ${minVisible}%，可见面积至少 ${minArea} m²；坐标以左上角为原点。` : '白墙宽高及门槛须填写有效数值。',
    metrics: [
      { label: '通过机位', value: `${good} / ${items.length}`, detail: '面积、墙内比例和对边差均达到放映条件' },
      { label: '最大墙内面积', value: `${display(peakArea)} m²`, detail: '裁掉墙外区域后保留的最大面积' },
      { label: '最大梯形差', value: `${display(peakTilt)}%`, detail: '横向与竖向对边长度差中取大者' },
    ],
    findings,
    plot: { title: '白墙可见轮廓与梯形差', unit: '%', variant: 'bars', marks, layout },
  }
}
