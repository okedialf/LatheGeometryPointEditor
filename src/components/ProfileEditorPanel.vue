<template>
  <section class="panel profile-panel">
    <div class="panel-header">
      <h2>2D Profile Editor</h2>
      <div class="controls">
        <q-input
          class="grid-input"
          dark
          dense
          filled
          type="number"
          label="Grid"
          v-model.number="gridSize"
          min="0.01"
          step="0.1"
          @update:model-value="drawEditor"
        />
        <q-checkbox
          dark
          dense
          v-model="snap"
          label="Snap"
          @update:model-value="drawEditor"
        />
        <span class="point-count">{{ points.length }} points</span>
      </div>
    </div>

    <div class="canvas-container">
      <canvas
        ref="editor"
        @pointerdown="pointerDown"
        @pointermove="pointerMove"
        @pointerup="pointerUp"
        @pointercancel="pointerUp"
        @dblclick.prevent="doubleClick"
        @wheel.prevent="zoomEditor"
        @contextmenu="handleContextMenu"
      />
    </div>

    <div class="profile-toolbox">
      <span class="toolbox-label">Tools</span>
      <q-btn
        dense
        no-caps
        :outline="drawingTool !== 'eraser'"
        :unelevated="drawingTool === 'eraser'"
        :color="drawingTool === 'eraser' ? 'blue-7' : 'grey-5'"
        icon="ink_eraser"
        label="Eraser"
        :disable="drawingTool === 'pen'"
        aria-label="Eraser tool"
        @click="setDrawingTool('eraser')"
      />
      <q-btn
        dense
        no-caps
        :outline="drawingTool !== 'select'"
        :unelevated="drawingTool === 'select'"
        :color="drawingTool === 'select' ? 'blue-7' : 'grey-5'"
        icon="near_me"
        label="Select"
        :disable="drawingTool === 'pen'"
        aria-label="Select tool"
        @click="setDrawingTool('select')"
      />
      <q-btn
        dense
        no-caps
        :outline="drawingTool !== 'pen'"
        :unelevated="drawingTool === 'pen'"
        :color="drawingTool === 'pen' ? 'blue-7' : 'grey-5'"
        icon="edit"
        :label="drawingTool === 'pen' ? 'Pen mode' : 'Pen'"
        :disable="drawingTool === 'pen'"
        aria-label="Pen tool"
        @click="setDrawingTool('pen')"
      />
      <q-btn
        dense
        no-caps
        :outline="drawingTool !== 'pencil'"
        :unelevated="drawingTool === 'pencil'"
        :color="drawingTool === 'pencil' ? 'blue-7' : 'grey-5'"
        icon="gesture"
        label="Pencil"
        :disable="drawingTool === 'pen'"
        aria-label="Pencil tool"
        @click="setDrawingTool('pencil')"
      />
      <q-btn v-if="drawingTool === 'pen'" dense unelevated no-caps color="deep-purple-7" label="Finish path" @click="finishPenPath" />
      <q-btn v-if="drawingTool === 'pen'" dense outline no-caps label="Draw another path" @click="resumePenDrawing" />
      <span v-if="drawingTool === 'pen'" class="pen-hint">Right-click or Finish path. Click a node to select and drag it; use Draw another path to continue.</span>
      <q-btn v-if="drawingTool === 'pen'" dense outline no-caps label="Exit Pen mode" @click="exitPenMode" />
      <span class="active-tool">Active: {{ activeToolLabel }}</span>
      <q-separator vertical dark />
      <span class="toolbox-label">Add shape</span>
      <q-btn dense outline no-caps label="Line" :disable="drawingTool === 'pen'" @click="addShape('line')" />
      <q-btn
        dense
        outline
        no-caps
        label="Rectangle"
        :disable="drawingTool === 'pen'"
        @click="addShape('rectangle')"
      />
      <q-btn
        dense
        outline
        no-caps
        label="Triangle"
        :disable="drawingTool === 'pen'"
        @click="addShape('triangle')"
      />
      <q-btn dense outline no-caps label="Circle" :disable="drawingTool === 'pen'" @click="addShape('circle')" />
    </div>

    <div class="point-tools">
      <div v-if="!selectedPoints.length" class="tool-placeholder">
        Select a point to edit its coordinates. Shift-click to select several.
      </div>

      <div v-else class="selection-row">
        <strong>{{ selectionLabel }}</strong>

        <template v-if="selectedPoints.length === 1">
          <q-input
            class="point-input"
            dark
            dense
            filled
            type="number"
            label="Radius"
            :model-value="points[selectedPoints[0]][0]"
            min="0"
            step="0.1"
            @update:model-value="editCoordinate(0, $event)"
          />
          <q-input
            class="point-input"
            dark
            dense
            filled
            type="number"
            label="Height"
            :model-value="points[selectedPoints[0]][1]"
            step="0.1"
            @update:model-value="editCoordinate(1, $event)"
          />
          <q-btn
            flat
            dense
            no-caps
            color="red-3"
            icon="delete"
            label="Delete"
            @click="deleteSelected"
          />
        </template>

        <template v-else>
          <q-btn
            outline
            dense
            no-caps
            label="Insert between"
            @click="insertBetweenSelectedPoints"
          />
          <q-btn
            outline
            dense
            no-caps
            label="Scale"
            @click="toggleTransform('scale')"
          />
          <q-btn
            outline
            dense
            no-caps
            label="Rotate"
            @click="toggleTransform('rotate')"
          />
          <q-btn
            flat
            dense
            no-caps
            color="red-3"
            icon="delete"
            label="Delete"
            @click="deleteSelected"
          />
        </template>
      </div>

      <div
        v-if="selectedPoints.length > 1 && transformMode"
        class="transform-row"
      >
        <template v-if="transformMode === 'scale'">
          <span>Scale around selection center</span>
          <q-input
            class="transform-input"
            dark
            dense
            filled
            type="number"
            label="Radius ×"
            v-model.number="scaleRadius"
            min="0.01"
            step="0.1"
          />
          <q-input
            class="transform-input"
            dark
            dense
            filled
            type="number"
            label="Height ×"
            v-model.number="scaleHeight"
            min="0.01"
            step="0.1"
          />
          <q-btn
            unelevated
            dense
            no-caps
            color="blue-7"
            label="Apply scale"
            @click="applyScale"
          />
        </template>

        <template v-else>
          <span>Rotate profile around selection center</span>
          <q-input
            class="transform-input"
            dark
            dense
            filled
            type="number"
            label="Degrees"
            v-model.number="rotationDegrees"
            step="5"
          />
          <q-btn
            unelevated
            dense
            no-caps
            color="blue-7"
            label="Apply rotation"
            @click="applyRotation"
          />
        </template>
      </div>
    </div>

    <div class="coordinates">
      <div class="coordinates-header">
        <div>
          <h3>Coordinates</h3>
          <span>Array of [radius, height] pairs</span>
        </div>
        <div class="coordinate-actions">
          <q-btn outline no-caps dense label="Apply" @click="applyArray" />
          <q-btn
            flat
            no-caps
            dense
            icon="content_copy"
            label="Copy"
            @click="copyArray"
          />
        </div>
      </div>

      <textarea
        class="coordinate-input"
        v-model="arrayText"
        spellcheck="false"
        aria-label="Profile coordinates array"
        placeholder="[[0.5, 0], [1, 2]]"
      />
      <div class="array-message" :class="{ error: arrayError }">
        {{
          arrayError ||
          "Edit the array, then select Apply. Or Copy to use in your application"
        }}
      </div>
    </div>

    <div class="info">
      Double-click: Add point | Shift-click: Select multiple | Drag: Move point
      / box-select | Right-click a node: Delete dialog | Wheel: Zoom
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed, inject } from "vue";
import { profileEditorKey } from "../composables/useProfileEditor";

const editorModel = inject(profileEditorKey);
if (!editorModel)
  throw new Error("ProfileEditorPanel requires the profile editor provider.");
const {
  points,
  arrayText,
  arrayError,
  editor,
  gridSize,
  snap,
  selectedPoints,
  transformMode,
  scaleRadius,
  scaleHeight,
  rotationDegrees,
  drawEditor,
  pointerDown,
  pointerMove,
  pointerUp,
  doubleClick,
  finishPenPath,
  resumePenDrawing,
  zoomEditor,
  handleContextMenu,
  editCoordinate,
  deleteSelected,
  insertBetweenSelectedPoints,
  applyScale,
  applyRotation,
  applyArray,
  copyArray,
} = editorModel;

const drawingTool = editorModel.drawingTool;
const exitPenMode = editorModel.exitPenMode;
const addShape = editorModel.addShape;
const activeToolLabel = computed(
  () =>
    ({ select: "Select", pen: "Pen", pencil: "Pencil", eraser: "Eraser" })[
      drawingTool.value
    ],
);
function setDrawingTool(tool: "select" | "pen" | "pencil" | "eraser") {
  drawingTool.value = tool;
}

const selectionLabel = computed(
  () =>
    `${selectedPoints.value.length} point${selectedPoints.value.length === 1 ? "" : "s"} selected`,
);

function toggleTransform(mode) {
  transformMode.value = transformMode.value === mode ? "" : mode;
}
</script>
