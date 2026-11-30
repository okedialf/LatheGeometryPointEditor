export type ProfilePoint = [radius: number, height: number]

export function isValidProfile(value: unknown): value is ProfilePoint[] {
  if (!Array.isArray(value)) return false

  const points: unknown[] = value
  return Array.isArray(points)
    && points.every(point => (
      Array.isArray(point)
      && point.length >= 2
      && typeof point[0] === 'number'
      && typeof point[1] === 'number'
      && Number.isFinite(point[0])
      && Number.isFinite(point[1])
      && point[0] >= 0
    ))
}

export function parseProfileFile(contents: string, filename: string): unknown {
  if (filename.toLowerCase().endsWith('.csv')) {
    return contents
      .trim()
      .split(/\r?\n/)
      .filter(line => line.trim())
      .map(line => line.split(',').map(Number))
  }

  let parsed: unknown = JSON.parse(contents)
  if (
    !Array.isArray(parsed)
    && typeof parsed === 'object'
    && parsed !== null
    && 'points' in parsed
  ) {
    parsed = parsed.points
  }

  if (!Array.isArray(parsed)) {
    throw new Error('Expected a coordinate array or an object containing points.')
  }

  return parsed.map((point: unknown) => {
    if (Array.isArray(point)) return point
    if (typeof point !== 'object' || point === null || !('x' in point) || !('y' in point)) {
      return point
    }

    return [point.x, point.y]
  })
}

export function toCsv(points: ProfilePoint[]): string {
  return points.map(([radius, height]) => `${radius},${height}`).join('\n')
}

export function toVector2Source(points: ProfilePoint[]): string {
  const lines = points.map(([radius, height]) => (
    `  new THREE.Vector2(${radius}, ${height})`
  ))

  return `const points = [\n${lines.join(',\n')}\n];`
}
