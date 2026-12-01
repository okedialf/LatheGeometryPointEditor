import { Notify } from 'quasar'
import { onBeforeUnmount, onMounted, ref, type InjectionKey } from 'vue'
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
import type { ProfilePoint } from '@/utils/profileData'

type ProfileTransform = (
  points: ProfilePoint[],
  selectedIndices: number[],
  ...values: number[]
) => ProfilePoint[]

const INITIAL_POINTS: ProfilePoint[] = [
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
  const points = ref<ProfilePoint[]>(INITIAL_POINTS.map(point => [point[0], point[1]]))
  const arrayText = ref(JSON.stringify(INITIAL_POINTS, null, 0))
  const arrayError = ref('')
  const file = ref<HTMLInputElement | null>(null)
  const gridSize = ref(0.5)
  const snap = ref(false)
  const wireframe = ref(false)
  const segments = ref(64)
  const selectedPoints = ref<number[]>([])
  const transformMode = ref('')
  const scaleRadius = ref(1)
  const scaleHeight = ref(1)
  const rotationDegrees = ref(15)
  const drawingTool = ref<'select' | 'pen' | 'pencil' | 'eraser'>('select')

  function syncCoordinateArray() {
    arrayText.value = JSON.stringify(points.value, null, 0)
    arrayError.value = ''
  }

  const {
    editor,
    drawEditor,
    pointerDown,
    pointerMove,
    pointerUp,
    finishPenPath,
    resumePenDrawing,
    exitPenMode,
    zoomEditor,
    handleContextMenu
  } = useProfileCanvas({
    points,
    drawingTool,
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

  function deleteIndices(indices: number[]) {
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

  function editCoordinate(axis: 0 | 1, value: unknown) {
    const index = selectedPoints.value[0]
    const coordinate = Number(value)

    if (index === undefined) return
    if (!Number.isFinite(coordinate) || (axis === 0 && coordinate < 0)) return

    points.value[index][axis] = coordinate
    drawEditor()
    syncCoordinateArray()
  }

  function applyArray() {
    try {
      const importedPoints: unknown = JSON.parse(arrayText.value)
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
        : error instanceof Error ? error.message : 'Unable to apply the coordinate array.'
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

  function applyTransform(
    transformPoints: ProfileTransform,
    values: number[],
    errorMessage: string
  ) {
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

  function downloadFile(filename: string, contents: string, contentType: string) {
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

  async function importFile(event: Event) {
    const input = event.target as HTMLInputElement
    const selectedFile = input.files?.[0]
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
      const message = error instanceof Error ? error.message : 'Unknown import error.'
      Notify.create({ type: 'negative', message: `Import failed: ${message}` })
    }

    input.value = ''
  }

  function clearPoints() {
    points.value = []
    selectedPoints.value = []
    transformMode.value = ''
    refreshEditor()
  }

  function addShape(shape: 'line' | 'rectangle' | 'triangle' | 'circle') {
    const presets: Record<typeof shape, ProfilePoint[]> = {
      line: [[0.5, 0], [2, 2]],
      rectangle: [[0.5, 0], [2, 0], [2, 2], [0.5, 2], [0.5, 0]],
      triangle: [[0.5, 0], [2, 0], [1.25, 2], [0.5, 0]],
      circle: Array.from({ length: 25 }, (_, index) => {
        const angle = (index / 24) * Math.PI * 2
        return [1.25 + Math.cos(angle) * 0.75, 1 + Math.sin(angle) * 1] as ProfilePoint
      })
    }
    points.value = presets[shape].map(([radius, height]) => [radius, height])
    selectedPoints.value = []
    transformMode.value = ''
    refreshEditor()
  }

  function openImportDialog() {
    file.value?.click()
  }

  function handleKeydown(event: KeyboardEvent) {
    const isEditingText = ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName ?? '')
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
    openImportDialog,
    gridSize,
    snap,
    wireframe,
    segments,
    selectedPoints,
    transformMode,
    scaleRadius,
    scaleHeight,
    rotationDegrees,
    drawingTool,
    addShape,
    drawEditor,
    pointerDown,
    pointerMove,
    pointerUp,
    finishPenPath,
    resumePenDrawing,
    exitPenMode,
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

export type ProfileEditorModel = ReturnType<typeof useProfileEditor>
export const profileEditorKey: InjectionKey<ProfileEditorModel> = Symbol('profileEditor')
