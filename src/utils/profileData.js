export function isValidProfile(points) {
  return Array.isArray(points)
    && points.every(point => (
      Array.isArray(point)
      && point.length >= 2
      && Number.isFinite(Number(point[0]))
      && Number.isFinite(Number(point[1]))
      && Number(point[0]) >= 0
    ))
}

export function parseProfileFile(contents, filename) {
  if (filename.toLowerCase().endsWith('.csv')) {
    return contents
      .trim()
      .split(/\r?\n/)
      .filter(line => line.trim())
      .map(line => line.split(',').map(Number))
  }

  let parsed = JSON.parse(contents)
  if (!Array.isArray(parsed) && parsed.points) parsed = parsed.points

  return parsed.map(point => (
    Array.isArray(point) ? point : [point.x, point.y]
  ))
}

export function toCsv(points) {
  return points.map(([radius, height]) => `${radius},${height}`).join('\n')
}

export function toVector2Source(points) {
  const lines = points.map(([radius, height]) => (
    `  new THREE.Vector2(${radius}, ${height})`
  ))

  return `const points = [\n${lines.join(',\n')}\n];`
}
