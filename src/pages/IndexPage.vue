<template>
  <div class="app-shell">
    <header class="topbar">
      <h1>LatheGeometry Point Editor</h1>
      <div class="toolbar">
        <q-btn
          outline
          no-caps
          dense
          icon="upload_file"
          label="Import"
          @click="openImportDialog"
        />
        <q-btn outline no-caps dense label="JSON" @click="exportJson" />
        <q-btn outline no-caps dense label="CSV" @click="exportCsv" />
        <q-btn
          unelevated
          no-caps
          dense
          color="blue-7"
          label="THREE.Vector2[]"
          @click="exportVector2"
        />
        <q-btn
          unelevated
          no-caps
          dense
          color="red-9"
          label="Clear"
          @click="clearPoints"
        />
        <q-btn
          label="Github"
          href="https://github.com/okedialf/LatheGeometryPointEditor"
          target="_blank"
        />
        <input
          ref="file"
          type="file"
          accept=".json,.csv,.txt"
          hidden
          @change="importFile"
        />
      </div>
    </header>

    <main class="workspace">
      <ProfileEditorPanel />
      <LathePreviewPanel />
    </main>
  </div>
</template>

<script setup lang="ts">
import { provide } from "vue";
import LathePreviewPanel from "@/components/LathePreviewPanel.vue";
import ProfileEditorPanel from "@/components/ProfileEditorPanel.vue";
import {
  profileEditorKey,
  useProfileEditor,
} from "@/composables/useProfileEditor";

const profileEditor = useProfileEditor();
provide(profileEditorKey, profileEditor);

const {
  file,
  openImportDialog,
  clearPoints,
  exportJson,
  exportCsv,
  exportVector2,
  importFile,
} = profileEditor;
</script>
