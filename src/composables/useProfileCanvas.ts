import { Dialog } from 'quasar'
import { onBeforeUnmount, onMounted, ref, type Ref } from 'vue'
import type { ProfilePoint } from '@/utils/profileData'

interface ProfileCanvasOptions {
  points: Ref<ProfilePoint[]>
  gridSize: Ref<number>
  snap: Ref<boolean>
  selectedPoints: Ref<number[]>
  transformMode: Ref<string>
  drawingTool: Ref<'select' | 'pen' | 'pencil' | 'eraser'>
  onChange: () => void
  onDelete: (index: number) => void
}

export function useProfileCanvas({
  points,
  gridSize,
  snap,
  selectedPoints,
  transformMode,
  drawingTool,
  onChange,
  onDelete
}: ProfileCanvasOptions) {
  const editor = ref<HTMLCanvasElement | null>(null)

  let context: CanvasRenderingContext2D | null = null
  let zoom = 65
  let offsetX = 0
  let offsetY = 0
  let dragging = false
  let dragIndex = -1
  let selecting = false
  let selectionStart = { x: 0, y: 0 }
  let selectionEnd = { x: 0, y: 0 }
  let drawingStroke = false
  let erasing = false
  type PenNode = { anchor: { x: number; y: number }; incoming?: { x: number; y: number }; outgoing?: { x: number; y: number } }
  let penNodes: PenNode[] = []
  let penDragStart: { x: number; y: number } | null = null
  let swallowPenDoubleClick = false
  let penHasFinishedPath = false
  let penGeneratedStart = 0
  let penGeneratedEnd = 0

  function worldToScreen(x: number, y: number) {
    const bounds = editor.value!.getBoundingClientRect()

    return {
      x: bounds.width / 2 + offsetX + x * zoom,
      y: bounds.height / 2 + offsetY - y * zoom
    }
  }

  function screenToWorld(x: number, y: number) {
    const bounds = editor.value!.getBoundingClientRect()

    return {
      x: (x - bounds.width / 2 - offsetX) / zoom,
      y: -(y - bounds.height / 2 - offsetY) / zoom
    }
  }

  function drawGrid(width: number, height: number, origin: { x: number; y: number }) {
    const grid = Math.max(0.01, Number(gridSize.value) || 0.5)
    const spacing = grid * zoom
    const drawingContext = context!

    if (spacing <= 7) return

    drawingContext.strokeStyle = '#202b36'
    drawingContext.lineWidth = 1

    for (let x = ((origin.x % spacing) + spacing) % spacing; x < width; x += spacing) {
      drawingContext.beginPath()
      drawingContext.moveTo(x, 0)
      drawingContext.lineTo(x, height)
      drawingContext.stroke()
    }

    for (let y = ((origin.y % spacing) + spacing) % spacing; y < height; y += spacing) {
      drawingContext.beginPath()
      drawingContext.moveTo(0, y)
      drawingContext.lineTo(width, y)
      drawingContext.stroke()
    }
  }

  function drawProfileLine() {
    if (!points.value.length) return

    const drawingContext = context!
    drawingContext.beginPath()
    points.value.forEach(([radius, height], index) => {
      const position = worldToScreen(radius, height)
      if (index === 0) drawingContext.moveTo(position.x, position.y)
      else drawingContext.lineTo(position.x, position.y)
    })
    drawingContext.strokeStyle = '#58c9bd'
    drawingContext.lineWidth = 2
    drawingContext.stroke()
  }

  function drawProfilePoints() {
    const drawingContext = context!
    points.value.forEach(([radius, height], index) => {
      const position = worldToScreen(radius, height)
      const isSelected = selectedPoints.value.includes(index)
      const penNodeEdit = drawingTool.value === 'pen' && penHasFinishedPath

      drawingContext.beginPath()
      drawingContext.arc(position.x, position.y, isSelected ? 8 : penNodeEdit ? 7 : 5, 0, Math.PI * 2)
      drawingContext.fillStyle = isSelected ? '#fff1a8' : penNodeEdit ? '#c4b5fd' : '#ff9b66'
      drawingContext.fill()
      drawingContext.strokeStyle = isSelected ? '#60a5fa' : penNodeEdit ? '#ede9fe' : '#ffe0c9'
      drawingContext.lineWidth = isSelected ? 2 : 1.3
      drawingContext.stroke()

      if (isSelected) {
        drawingContext.fillStyle = '#dbeafe'
        drawingContext.font = '10px system-ui'
        drawingContext.fillText(String(index + 1), position.x + 9, position.y - 8)
      }
    })
  }

  function drawEditor() {
    if (!context || !editor.value) return

    const canvas = editor.value
    const drawingContext = context
    if (!canvas || !drawingContext) return

    const width = canvas.clientWidth
    const height = canvas.clientHeight
    const origin = worldToScreen(0, 0)

    drawingContext.clearRect(0, 0, width, height)
    drawingContext.fillStyle = '#111720'
    drawingContext.fillRect(0, 0, width, height)
    drawGrid(width, height, origin)

    drawingContext.strokeStyle = '#405160'
    drawingContext.lineWidth = 1.2
    drawingContext.beginPath()
    drawingContext.moveTo(origin.x, 0)
    drawingContext.lineTo(origin.x, height)
    drawingContext.moveTo(0, origin.y)
    drawingContext.lineTo(width, origin.y)
    drawingContext.stroke()

    drawingContext.fillStyle = '#8292a2'
    drawingContext.font = '11px system-ui'
    drawingContext.fillText('RADIUS  →', 14, 20)
    drawingContext.fillText('HEIGHT  ↑', origin.x + 9, 20)

    drawProfileLine()
    drawProfilePoints()
    drawPenPath()
    if (selecting) {
      drawingContext.fillStyle = 'rgba(96, 165, 250, 0.14)'
      drawingContext.strokeStyle = '#60a5fa'
      drawingContext.lineWidth = 1
      const x = Math.min(selectionStart.x, selectionEnd.x)
      const y = Math.min(selectionStart.y, selectionEnd.y)
      const width = Math.abs(selectionEnd.x - selectionStart.x)
      const height = Math.abs(selectionEnd.y - selectionStart.y)
      drawingContext.fillRect(x, y, width, height)
      drawingContext.strokeRect(x, y, width, height)
    }
  }

  function drawPenPath() {
    if (!penNodes.length || !context) return
    const drawingContext = context
    drawingContext.save()
    drawingContext.strokeStyle = '#a78bfa'
    drawingContext.lineWidth = 2
    drawingContext.setLineDash([5, 4])
    drawingContext.beginPath()
    const first = worldToScreen(penNodes[0].anchor.x, penNodes[0].anchor.y)
    drawingContext.moveTo(first.x, first.y)
    for (let index = 1; index < penNodes.length; index += 1) {
      const previous = penNodes[index - 1]
      const current = penNodes[index]
      const a = worldToScreen(previous.anchor.x, previous.anchor.y)
      const b = worldToScreen(current.anchor.x, current.anchor.y)
      const c1 = worldToScreen(previous.outgoing?.x ?? previous.anchor.x, previous.outgoing?.y ?? previous.anchor.y)
      const c2 = worldToScreen(current.incoming?.x ?? current.anchor.x, current.incoming?.y ?? current.anchor.y)
      drawingContext.moveTo(a.x, a.y)
      drawingContext.bezierCurveTo(c1.x, c1.y, c2.x, c2.y, b.x, b.y)
    }
    drawingContext.stroke()
    drawingContext.setLineDash([])
    for (const node of penNodes) {
      const p = worldToScreen(node.anchor.x, node.anchor.y)
      drawingContext.fillStyle = '#c4b5fd'
      drawingContext.fillRect(p.x - 4, p.y - 4, 8, 8)
      if (node.outgoing) {
        const h = worldToScreen(node.outgoing.x, node.outgoing.y)
        drawingContext.strokeStyle = '#a78bfa'
        drawingContext.beginPath(); drawingContext.moveTo(p.x, p.y); drawingContext.lineTo(h.x, h.y); drawingContext.stroke()
        drawingContext.beginPath(); drawingContext.arc(h.x, h.y, 3, 0, Math.PI * 2); drawingContext.fill()
      }
    }
    drawingContext.restore()
  }

  function finishPenPath() {
    if (penNodes.length < 2) { penNodes = []; drawEditor(); return }
    const result: ProfilePoint[] = []
    for (let index = 1; index < penNodes.length; index += 1) {
      const previous = penNodes[index - 1]
      const current = penNodes[index]
      for (let step = 0; step < 12; step += 1) {
        const t = step / 12
        const u = 1 - t
        const x = u ** 3 * previous.anchor.x + 3 * u ** 2 * t * (previous.outgoing?.x ?? previous.anchor.x) + 3 * u * t ** 2 * (current.incoming?.x ?? current.anchor.x) + t ** 3 * current.anchor.x
        const y = u ** 3 * previous.anchor.y + 3 * u ** 2 * t * (previous.outgoing?.y ?? previous.anchor.y) + 3 * u * t ** 2 * (current.incoming?.y ?? current.anchor.y) + t ** 3 * current.anchor.y
        result.push([Number(Math.max(0, x).toFixed(4)), Number(y.toFixed(4))])
      }
    }
    const last = penNodes[penNodes.length - 1].anchor
    result.push([Number(Math.max(0, last.x).toFixed(4)), Number(last.y.toFixed(4))])
    penGeneratedStart = points.value.length
    points.value.push(...result)
    penGeneratedEnd = points.value.length
    selectedPoints.value = []
    penNodes = []
    penHasFinishedPath = true
    onChange()
    drawEditor()
  }

  function findPointAt(x: number, y: number): number {
    let nearestIndex = -1
    let nearestDistance = drawingTool.value === 'pen' && penHasFinishedPath ? 22 : 13
    for (let index = 0; index < points.value.length; index += 1) {
      const position = worldToScreen(points.value[index][0], points.value[index][1])
      const distance = Math.hypot(position.x - x, position.y - y)
      if (distance <= nearestDistance) {
        nearestDistance = distance
        nearestIndex = index
      }
    }
    return nearestIndex
  }

  function nearestGeneratedPenPoint(x: number, y: number): number {
    let nearestIndex = -1
    let nearestDistance = Number.POSITIVE_INFINITY
    for (let index = penGeneratedStart; index < penGeneratedEnd; index += 1) {
      const position = worldToScreen(points.value[index][0], points.value[index][1])
      const distance = Math.hypot(position.x - x, position.y - y)
      if (distance < nearestDistance) {
        nearestDistance = distance
        nearestIndex = index
      }
    }
    return nearestIndex
  }

  function addPointAt(x: number, y: number) {
    const point = screenToWorld(x, y)
    points.value.push([Math.max(0, point.x), point.y])
    selectedPoints.value = [points.value.length - 1]
    transformMode.value = ''
    onChange()
    drawEditor()
  }

  function pointerDown(event: PointerEvent) {
    if (event.button !== 0) return

    // A double-click is the Pen gesture for finishing a path. Handle it on
    // the second press so that press cannot accidentally add another anchor.
    if (drawingTool.value === 'pen' && event.detail >= 2) {
      finishPenPath()
      swallowPenDoubleClick = true
      return
    }

    const bounds = editor.value!.getBoundingClientRect()
    const x = event.clientX - bounds.left
    const y = event.clientY - bounds.top
    const index = findPointAt(x, y)

    if (drawingTool.value === 'pencil') {
      const point = screenToWorld(x, y)
      points.value.push([Math.max(0, point.x), point.y])
      dragIndex = points.value.length - 1
      drawingStroke = true
      dragging = true
      editor.value!.setPointerCapture(event.pointerId)
      selectedPoints.value = []
      onChange()
      drawEditor()
      return
    }

    if (drawingTool.value === 'eraser') {
      erasing = true
      editor.value!.setPointerCapture(event.pointerId)
      erasePoint(index)
      return
    }

    if (drawingTool.value === 'pen') {
      if (penNodes.length === 0 && penHasFinishedPath) {
        const generatedIndex = nearestGeneratedPenPoint(x, y)
        if (generatedIndex < 0) return
        if (event.shiftKey) {
          selectedPoints.value = selectedPoints.value.includes(generatedIndex)
            ? selectedPoints.value.filter(selectedIndex => selectedIndex !== generatedIndex)
            : [...selectedPoints.value, generatedIndex]
          drawEditor()
          return
        }
        selectedPoints.value = [generatedIndex]
        dragIndex = generatedIndex
        dragging = true
        editor.value!.setPointerCapture(event.pointerId)
        drawEditor()
        return
      }
      void index
      const anchor = screenToWorld(x, y)
      const node: PenNode = { anchor: { x: Math.max(0, anchor.x), y: anchor.y } }
      penNodes.push(node)
      penDragStart = { x, y }
      editor.value!.setPointerCapture(event.pointerId)
      drawEditor()
      return
    }

    if (event.shiftKey && index >= 0) {
      selectedPoints.value = selectedPoints.value.includes(index)
        ? selectedPoints.value.filter(selectedIndex => selectedIndex !== index)
        : [...selectedPoints.value, index]
      transformMode.value = ''
      drawEditor()
      return
    }

    if (index < 0) {
      selecting = true
      selectionStart = { x, y }
      selectionEnd = { x, y }
      editor.value!.setPointerCapture(event.pointerId)
      transformMode.value = ''
      drawEditor()
      return
    }

    selectedPoints.value = [index]
    transformMode.value = ''
    dragIndex = index
    dragging = true
    editor.value!.setPointerCapture(event.pointerId)
    drawEditor()
  }

  function pointerMove(event: PointerEvent) {
    if (drawingTool.value === 'pen' && penDragStart && (event.buttons & 1)) {
      const bounds = editor.value!.getBoundingClientRect()
      const node = penNodes[penNodes.length - 1]
      const dx = event.clientX - bounds.left - penDragStart.x
      const dy = event.clientY - bounds.top - penDragStart.y
      const handle = screenToWorld(penDragStart.x + dx, penDragStart.y + dy)
      node.outgoing = { x: Math.max(0, handle.x), y: handle.y }
      if (penNodes.length > 1) {
        const prev = penNodes[penNodes.length - 2].anchor
        node.incoming = { x: Math.max(0, node.anchor.x - (node.outgoing.x - node.anchor.x)), y: node.anchor.y - (node.outgoing.y - node.anchor.y) }
      }
      drawEditor()
      return
    }
    if (erasing) {
      const bounds = editor.value!.getBoundingClientRect()
      erasePoint(findPointAt(event.clientX - bounds.left, event.clientY - bounds.top))
      return
    }
    if (selecting) {
      const bounds = editor.value!.getBoundingClientRect()
      selectionEnd = { x: event.clientX - bounds.left, y: event.clientY - bounds.top }
      drawEditor()
      return
    }
    if (!dragging || dragIndex < 0) return

    const bounds = editor.value!.getBoundingClientRect()
    const point = screenToWorld(event.clientX - bounds.left, event.clientY - bounds.top)
    const grid = Math.max(0.01, Number(gridSize.value) || 0.5)
    let radius = Math.max(0, point.x)
    let height = point.y

    if (snap.value) {
      radius = Math.round(radius / grid) * grid
      height = Math.round(height / grid) * grid
    }

    if (drawingStroke) {
      const previous = points.value[dragIndex]
      if (Math.hypot(previous[0] - radius, previous[1] - height) > 0.08) {
        points.value.push([Number(radius.toFixed(4)), Number(height.toFixed(4))])
        dragIndex = points.value.length - 1
      }
    } else {
      points.value[dragIndex] = [Number(radius.toFixed(4)), Number(height.toFixed(4))]
    }
    onChange()
    drawEditor()
  }

  function pointerUp() {
    penDragStart = null
    erasing = false
    if (selecting) {
      const left = Math.min(selectionStart.x, selectionEnd.x)
      const right = Math.max(selectionStart.x, selectionEnd.x)
      const top = Math.min(selectionStart.y, selectionEnd.y)
      const bottom = Math.max(selectionStart.y, selectionEnd.y)
      if (right - left > 4 || bottom - top > 4) {
        selectedPoints.value = points.value.flatMap(([radius, height], index) => {
          const position = worldToScreen(radius, height)
          return position.x >= left && position.x <= right && position.y >= top && position.y <= bottom ? [index] : []
        })
      } else {
        selectedPoints.value = []
      }
      selecting = false
      drawEditor()
    }
    dragging = false
    dragIndex = -1
    drawingStroke = false
  }

  function erasePoint(index: number) {
    if (index < 0) return
    points.value.splice(index, 1)
    selectedPoints.value = selectedPoints.value
      .filter(selectedIndex => selectedIndex !== index)
      .map(selectedIndex => selectedIndex > index ? selectedIndex - 1 : selectedIndex)
    onChange()
    drawEditor()
  }

  function doubleClick(event: MouseEvent) {
    if (swallowPenDoubleClick) {
      swallowPenDoubleClick = false
      event.preventDefault()
      return
    }
    if (drawingTool.value === 'pen') { finishPenPath(); return }
    const bounds = editor.value!.getBoundingClientRect()
    addPointAt(event.clientX - bounds.left, event.clientY - bounds.top)
  }

  function finishPenPathAction() {
    finishPenPath()
  }

  function resumePenDrawing() {
    penHasFinishedPath = false
    drawEditor()
  }

  function exitPenMode() {
    penNodes = []
    penDragStart = null
    penHasFinishedPath = false
    drawingTool.value = 'select'
    drawEditor()
  }

  function zoomEditor(event: WheelEvent) {
    zoom = Math.max(8, Math.min(300, zoom * (event.deltaY < 0 ? 1.1 : 0.91)))
    drawEditor()
  }

  function handleContextMenu(event: MouseEvent) {
    event.preventDefault()

    if (drawingTool.value === 'pen') {
      finishPenPath()
      return
    }

    const bounds = editor.value!.getBoundingClientRect()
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
    if (!canvas) return
    const pixelRatio = Math.min(window.devicePixelRatio || 1, 2)
    const width = Math.round(canvas.clientWidth * pixelRatio)
    const height = Math.round(canvas.clientHeight * pixelRatio)

    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }

    context = canvas.getContext('2d')
    if (!context) return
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
    finishPenPath: finishPenPathAction,
    resumePenDrawing,
    exitPenMode,
    doubleClick,
    zoomEditor,
    handleContextMenu
  }
}
