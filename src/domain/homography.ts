export type Point = [number, number]

export function corners(raw: string): Point[] | null {
  const points = raw.trim().split(/[;；]/).map(token => token.trim().split(/[,，]/).map(value => value.trim() ? Number(value) : NaN))
  if (points.length !== 4 || points.some(point => point.length !== 2 ||
    point.some(value => !Number.isFinite(value) || Math.abs(value) > 2000))) return null
  const polygon = points as Point[]
  const cross = (a: Point, b: Point, c: Point) => (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
  return polygon.every((point, index) => cross(point, polygon[(index + 1) % 4], polygon[(index + 2) % 4]) > 0.0001)
    ? polygon
    : null
}

export function projective(from: Point[], to: Point[]): number[] | null {
  const row = from.flatMap(([x, y], index) => {
    const [u, v] = to[index]
    return [[x, y, 1, 0, 0, 0, -u * x, -u * y, u], [0, 0, 0, x, y, 1, -v * x, -v * y, v]]
  })
  for (let col = 0; col < 8; col++) {
    let pivot = col
    for (let i = col + 1; i < 8; i++) if (Math.abs(row[i][col]) > Math.abs(row[pivot][col])) pivot = i
    if (Math.abs(row[pivot][col]) < 1e-9) return null
    const temporary = row[pivot]
    row[pivot] = row[col]
    row[col] = temporary
    const diagonal = row[col][col]
    for (let j = col; j <= 8; j++) row[col][j] /= diagonal
    for (let i = 0; i < 8; i++) {
      if (i === col) continue
      const factor = row[i][col]
      for (let j = col; j <= 8; j++) row[i][j] -= row[col][j] * factor
    }
  }
  return [...row.map(values => values[8]), 1]
}

export function transform(matrix: number[], [x, y]: Point): Point | null {
  const w = matrix[6] * x + matrix[7] * y + 1
  if (Math.abs(w) < 1e-9) return null
  const result: Point = [(matrix[0] * x + matrix[1] * y + matrix[2]) / w, (matrix[3] * x + matrix[4] * y + matrix[5]) / w]
  return result.every(Number.isFinite) ? result : null
}

export function clip(points: Point[], width: number, height: number): Point[] {
  const sides = [[0, 0, 1], [0, width, -1], [1, 0, 1], [1, height, -1]]
  let result = points
  for (const [axis, edge, sign] of sides) {
    const next: Point[] = []
    result.forEach((end, index) => {
      const start = result[(index + result.length - 1) % result.length]
      const a = (start[axis] - edge) * sign
      const b = (end[axis] - edge) * sign
      if ((a >= 0) !== (b >= 0)) {
        const ratio = a / (a - b)
        next.push([start[0] + (end[0] - start[0]) * ratio, start[1] + (end[1] - start[1]) * ratio])
      }
      if (b >= 0) next.push(end)
    })
    result = next
  }
  return result
}

export function area(points: Point[]) {
  return Math.abs(points.reduce((sum, point, index) => {
    const next = points[(index + 1) % points.length]
    return sum + point[0] * next[1] - point[1] * next[0]
  }, 0)) / 2
}
