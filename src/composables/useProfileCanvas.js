import { Dialog } from 'quasar'
import { onBeforeUnmount, onMounted, ref } from 'vue'

export function useProfileCanvas({
  points,
  gridSize,
  snap,
  selectedPoints,
  transformMode,
  onChange,
  onDelete
}) {
  const editor = ref(null)

  let context
  let zoom = 65
  let offsetX = 0
  let offsetY = 0
  let dragging = false
  let dragIndex = -1

  function worldToScreen(x, y) {
    const bounds = editor.value.getBoundingClientRect()

    return {
      x: bounds.width / 2 + offsetX + x * zoom,
      y: bounds.height / 2 + offsetY - y * zoom
    }
  }

  function screenToWorld(x, y) {
    const bounds = editor.value.getBoundingClientRect()

    return {
      x: (x - bounds.width / 2 - offsetX) / zoom,
      y: -(y - bounds.height / 2 - offsetY) / zoom
    }
  }

  function drawGrid(width, height, origin) {
    const grid = Math.max(0.01, Number(gridSize.value) || 0.5)
    const spacing = grid * zoom

    if (spacing <= 7) return

    context.strokeStyle = '#202b36'
    context.lineWidth = 1

    for (let x = ((origin.x % spacing) + spacing) % spacing; x < width; x += spacing) {
      context.beginPath()
      context.moveTo(x, 0)
      context.lineTo(x, height)
      context.stroke()
    }

    for (let y = ((origin.y % spacing) + spacing) % spacing; y < height; y += spacing) {
      context.beginPath()
      context.moveTo(0, y)
      context.lineTo(width, y)
      context.stroke()
    }
  }

  function drawProfileLine() {
    if (!points.value.length) return

    context.beginPath()
    points.value.forEach(([radius, height], index) => {
      const position = worldToScreen(radius, height)
      if (index === 0) context.moveTo(position.x, position.y)
      else context.lineTo(position.x, position.y)
    })
    context.strokeStyle = '#58c9bd'
    context.lineWidth = 2
    context.stroke()
  }

  function drawProfilePoints() {
    points.value.forEach(([radius, height], index) => {
      const position = worldToScreen(radius, height)
      const isSelected = selectedPoints.value.includes(index)

      context.beginPath()
      context.arc(position.x, position.y, isSelected ? 7 : 5, 0, Math.PI * 2)
      context.fillStyle = isSelected ? '#fff1a8' : '#ff9b66'
      context.fill()
      context.strokeStyle = isSelected ? '#60a5fa' : '#ffe0c9'
      context.lineWidth = isSelected ? 2 : 1.3
      context.stroke()

      if (isSelected) {
        context.fillStyle = '#dbeafe'
        context.font = '10px system-ui'
        context.fillText(String(index + 1), position.x + 9, position.y - 8)
      }
    })
  }

  function drawEditor() {
    if (!context || !editor.value) return

    const width = editor.value.clientWidth
    const height = editor.value.clientHeight
    const origin = worldToScreen(0, 0)

    context.clearRect(0, 0, width, height)
    context.fillStyle = '#111720'
    context.fillRect(0, 0, width, height)
    drawGrid(width, height, origin)

    context.strokeStyle = '#405160'
    context.lineWidth = 1.2
    context.beginPath()
    context.moveTo(origin.x, 0)
    context.lineTo(origin.x, height)
    context.moveTo(0, origin.y)
    context.lineTo(width, origin.y)
    context.stroke()

    context.fillStyle = '#8292a2'
    context.font = '11px system-ui'
    context.fillText('RADIUS  →', 14, 20)
    context.fillText('HEIGHT  ↑', origin.x + 9, 20)

    drawProfileLine()
    drawProfilePoints()
  }

  function findPointAt(x, y) {
    for (let index = points.value.length - 1; index >= 0; index -= 1) {
      const position = worldToScreen(points.value[index][0], points.value[index][1])
      if (Math.hypot(position.x - x, position.y - y) < 13) return index
    }

    return -1
  }

  function addPointAt(x, y) {
    const point = screenToWorld(x, y)
    points.value.push([Math.max(0, point.x), point.y])
    selectedPoints.value = [points.value.length - 1]
    transformMode.value = ''
    onChange()
    drawEditor()
  }

  function pointerDown(event) {
    if (event.button !== 0) return

    const bounds = editor.value.getBoundingClientRect()
    const x = event.clientX - bounds.left
    const y = event.clientY - bounds.top
    const index = findPointAt(x, y)

    if (event.shiftKey) {
      if (index < 0) {
        addPointAt(x, y)
        return
      }

      selectedPoints.value = selectedPoints.value.includes(index)
        ? selectedPoints.value.filter(selectedIndex => selectedIndex !== index)
        : [...selectedPoints.value, index]
      transformMode.value = ''
      drawEditor()
      return
    }

    if (index < 0 && selectedPoints.value.length) {
      selectedPoints.value = []
      transformMode.value = ''
      drawEditor()
      return
    }

    if (index < 0) {
      addPointAt(x, y)
      return
    }

    selectedPoints.value = [index]
    transformMode.value = ''
    dragIndex = index
    dragging = true
    editor.value.setPointerCapture(event.pointerId)
    drawEditor()
  }

  function pointerMove(event) {
    if (!dragging || dragIndex < 0) return

    const bounds = editor.value.getBoundingClientRect()
    const point = screenToWorld(event.clientX - bounds.left, event.clientY - bounds.top)
    const grid = Math.max(0.01, Number(gridSize.value) || 0.5)
    let radius = Math.max(0, point.x)
    let height = point.y

    if (snap.value) {
      radius = Math.round(radius / grid) * grid
      height = Math.round(height / grid) * grid
    }

    points.value[dragIndex] = [Number(radius.toFixed(4)), Number(height.toFixed(4))]
    onChange()
    drawEditor()
  }

  function pointerUp() {
    dragging = false
    dragIndex = -1
  }

  function zoomEditor(event) {
    zoom = Math.max(8, Math.min(300, zoom * (event.deltaY < 0 ? 1.1 : 0.91)))
    drawEditor()
  }

  function handleContextMenu(event) {
    event.preventDefault()

    const bounds = editor.value.getBoundingClientRect()
    const x = event.clientX - bounds.left
    const y = event.clientY - bounds.top
    const index = findPointAt(x, y)

    if (index < 0) {
      addPointAt(x, y)
      return
    }

    const [radius, height] = points.value[index]
    Dialog.create({
      title: 'Delete profile point?',
      message: `Delete point ${index + 1} at [${radius}, ${height}]?`,
      cancel: { label: 'Keep point', flat: true },
      ok: { label: 'Delete point', color: 'negative', flat: true },
      persistent: true
    }).onOk(() => onDelete(index))
  }

  function resizeEditor() {
    if (!editor.value) return

    const canvas = editor.value
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.round(canvas.clientWidth * pixelRatio)
    const height = Math.round(canvas.clientHeight * pixelRatio)

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    context = canvas.getContext('2d')
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    drawEditor()
  }

  onMounted(() => {
    resizeEditor()
    window.addEventListener('resize', resizeEditor)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', resizeEditor)
  })

  return {
    editor,
    drawEditor,
    pointerDown,
    pointerMove,
    pointerUp,
    zoomEditor,
    handleContextMenu
  }
}
