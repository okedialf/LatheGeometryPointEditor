import { Notify } from 'quasar'
import { onBeforeUnmount, onMounted, ref } from 'vue'
import {
  isValidProfile,
  parseProfileFile,
  toCsv,
  toVector2Source
} from '@/utils/profileData'
import {
  insertProfilePoints,
  rotateProfilePoints,
  scaleProfilePoints
} from '@/utils/profileTransforms'
import { useProfileCanvas } from './useProfileCanvas'

const INITIAL_POINTS = [
  [0.5, 0],
  [0.8, 0.2],
  [1, 0.5],
  [1.2, 1],
  [1.1, 2],
  [0.9, 3],
  [0.6, 4],
  [0.4, 4.2]
]

export function useProfileEditor() {
  const points = ref(INITIAL_POINTS.map(point => [...point]))
  const arrayText = ref(JSON.stringify(INITIAL_POINTS, null, 2))
  const arrayError = ref('')
  const file = ref(null)
  const gridSize = ref(0.5)
  const snap = ref(true)
  const wireframe = ref(false)
  const segments = ref(64)
  const selectedPoints = ref([])
  const transformMode = ref('')
  const scaleRadius = ref(1)
  const scaleHeight = ref(1)
  const rotationDegrees = ref(15)

  function syncCoordinateArray() {
    arrayText.value = JSON.stringify(points.value, null, 2)
    arrayError.value = ''
  }

  const {
    editor,
    drawEditor,
    pointerDown,
    pointerMove,
    pointerUp,
    zoomEditor,
    handleContextMenu
  } = useProfileCanvas({
    points,
    gridSize,
    snap,
    selectedPoints,
    transformMode,
    onChange: syncCoordinateArray,
    onDelete: index => deleteIndices([index])
  })

  function refreshEditor() {
    drawEditor()
    syncCoordinateArray()
  }

  function deleteIndices(indices) {
    [...indices]
      .sort((a, b) => b - a)
      .forEach(index => points.value.splice(index, 1))

    selectedPoints.value = []
    transformMode.value = ''
    refreshEditor()
  }

  function deleteSelected() {
    deleteIndices(selectedPoints.value)
  }

  function editCoordinate(axis, value) {
    const index = selectedPoints.value[0]
    const coordinate = Number(value)

    if (!Number.isFinite(coordinate) || (axis === 0 && coordinate < 0)) return

    points.value[index][axis] = coordinate
    drawEditor()
    syncCoordinateArray()
  }

  function applyArray() {
    try {
      const importedPoints = JSON.parse(arrayText.value)
      if (!isValidProfile(importedPoints)) {
        throw new Error('Use [radius, height] pairs; radius must be zero or greater.')
      }

      points.value = importedPoints.map(point => [Number(point[0]), Number(point[1])])
      selectedPoints.value = []
      transformMode.value = ''
      arrayError.value = ''
      drawEditor()
    } catch (error) {
      arrayError.value = error instanceof SyntaxError
        ? 'Invalid array syntax. Example: [[0.5, 0], [1, 2]].'
        : error.message
    }
  }

  function insertBetweenSelectedPoints() {
    const result = insertProfilePoints(points.value, selectedPoints.value)
    if (!result.insertedIndices.length) return

    points.value = result.points
    selectedPoints.value = result.insertedIndices
    transformMode.value = ''
    refreshEditor()
  }

  function applyTransform(transformPoints, values, errorMessage) {
    if (values.some(value => !Number.isFinite(value)) || values.some(value => value <= 0)) return

    const transformedPoints = transformPoints(points.value, selectedPoints.value, ...values)
    if (transformedPoints.some(([radius]) => radius < 0)) {
      Notify.create({ type: 'negative', message: errorMessage })
      return
    }

    selectedPoints.value.forEach((index, selectedIndex) => {
      points.value[index] = transformedPoints[selectedIndex]
    })

    transformMode.value = ''
    refreshEditor()
  }

  function applyScale() {
    applyTransform(
      scaleProfilePoints,
      [Number(scaleRadius.value), Number(scaleHeight.value)],
      'Scale would move a selected point to a negative radius.'
    )
  }

  function applyRotation() {
    const degrees = Number(rotationDegrees.value)
    if (!Number.isFinite(degrees)) return

    applyTransform(
      (profile, indices) => rotateProfilePoints(profile, indices, degrees),
      [1],
      'Rotation would move a selected point to a negative radius.'
    )
  }

  async function copyArray() {
    try {
      await navigator.clipboard.writeText(JSON.stringify(points.value, null, 2))
      Notify.create({
        message: 'Coordinate array copied',
        icon: 'content_copy',
        timeout: 1500,
        position: 'bottom'
      })
    } catch {
      arrayError.value = 'Clipboard unavailable; select and copy the array manually.'
    }
  }

  function downloadFile(filename, contents, contentType) {
    const blob = new Blob([contents], { type: contentType })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')

    link.href = url
    link.download = filename
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  function exportJson() {
    downloadFile('lathe-points.json', JSON.stringify(points.value, null, 2), 'application/json')
  }

  function exportCsv() {
    downloadFile('lathe-points.csv', toCsv(points.value), 'text/csv')
  }

  function exportVector2() {
    downloadFile('lathe-points.js', toVector2Source(points.value), 'text/javascript')
  }

  async function importFile(event) {
    const selectedFile = event.target.files?.[0]
    if (!selectedFile) return

    try {
      const contents = await selectedFile.text()
      const importedPoints = parseProfileFile(contents, selectedFile.name)

      if (!isValidProfile(importedPoints)) {
        throw new Error('Expected coordinate pairs with non-negative radii.')
      }

      points.value = importedPoints.map(point => [Number(point[0]), Number(point[1])])
      selectedPoints.value = []
      transformMode.value = ''
      refreshEditor()
    } catch (error) {
      Notify.create({ type: 'negative', message: `Import failed: ${error.message}` })
    }

    event.target.value = ''
  }

  function clearPoints() {
    points.value = []
    selectedPoints.value = []
    transformMode.value = ''
    refreshEditor()
  }

  function handleKeydown(event) {
    const isEditingText = ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
    if (isEditingText || !selectedPoints.value.length) return

    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      deleteIndices(selectedPoints.value)
    }
  }

  onMounted(() => {
    window.addEventListener('keydown', handleKeydown)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('keydown', handleKeydown)
  })

  return {
    points,
    arrayText,
    arrayError,
    editor,
    file,
    gridSize,
    snap,
    wireframe,
    segments,
    selectedPoints,
    transformMode,
    scaleRadius,
    scaleHeight,
    rotationDegrees,
    drawEditor,
    pointerDown,
    pointerMove,
    pointerUp,
    zoomEditor,
    handleContextMenu,
    editCoordinate,
    deleteSelected,
    insertBetweenSelectedPoints,
    applyScale,
    applyRotation,
    applyArray,
    copyArray,
    exportJson,
    exportCsv,
    exportVector2,
    importFile,
    clearPoints
  }
}
