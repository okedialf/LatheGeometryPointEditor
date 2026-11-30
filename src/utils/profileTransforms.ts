import type { ProfilePoint } from './profileData'

export function insertProfilePoints(
  points: ProfilePoint[],
  selectedIndices: number[]
): { points: ProfilePoint[]; insertedIndices: number[] } {
  const indices = [...selectedIndices].sort((a, b) => a - b)
  if (indices.length < 2) return { points, insertedIndices: [] }

  const firstIndex = indices[0]
  const lastIndex = indices[indices.length - 1]
  const expandedPoints: ProfilePoint[] = []
  const insertedIndices: number[] = []

  points.forEach((point, index) => {
    expandedPoints.push([...point])

    if (index < firstIndex || index >= lastIndex) return

    const nextPoint = points[index + 1]
    expandedPoints.push([
      (point[0] + nextPoint[0]) / 2,
      (point[1] + nextPoint[1]) / 2
    ])
    insertedIndices.push(expandedPoints.length - 1)
  })

  return { points: expandedPoints, insertedIndices }
}

export function getSelectionCenter(points: ProfilePoint[], selectedIndices: number[]) {
  const selectedPoints = selectedIndices.map(index => points[index])
  const count = selectedPoints.length

  return {
    radius: selectedPoints.reduce((sum, point) => sum + point[0], 0) / count,
    height: selectedPoints.reduce((sum, point) => sum + point[1], 0) / count
  }
}

export function scaleProfilePoints(
  points: ProfilePoint[],
  selectedIndices: number[],
  radiusScale: number,
  heightScale: number
): ProfilePoint[] {
  const center = getSelectionCenter(points, selectedIndices)

  return selectedIndices.map((index): ProfilePoint => {
    const [radius, height] = points[index]

    return [
      center.radius + (radius - center.radius) * radiusScale,
      center.height + (height - center.height) * heightScale
    ]
  })
}

export function rotateProfilePoints(
  points: ProfilePoint[],
  selectedIndices: number[],
  degrees: number
): ProfilePoint[] {
  const center = getSelectionCenter(points, selectedIndices)
  const radians = degrees * Math.PI / 180
  const cosine = Math.cos(radians)
  const sine = Math.sin(radians)

  return selectedIndices.map((index): ProfilePoint => {
    const [radius, height] = points[index]
    const radiusOffset = radius - center.radius
    const heightOffset = height - center.height

    return [
      center.radius + radiusOffset * cosine - heightOffset * sine,
      center.height + radiusOffset * sine + heightOffset * cosine
    ]
  })
}
