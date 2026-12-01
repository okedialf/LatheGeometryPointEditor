<template>
  <section class="panel preview-panel">
    <div class="panel-header">
      <h2>3D Preview</h2>
      <div class="controls">
        <q-input
          class="segments-input"
          dark
          dense
          filled
          type="number"
          label="Segments"
          v-model.number="segments"
          min="3"
          max="512"
          step="1"
        />
        <q-checkbox dark dense v-model="wireframe" label="Wireframe" />
      </div>
    </div>
    <div class="preview-container" ref="preview"></div>
    <div class="info">Drag to rotate | Scroll to zoom | Right drag to pan</div>
  </section>
</template>

<script setup lang="ts">
import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { inject, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { profileEditorKey } from "../composables/useProfileEditor";

const profileEditor = inject(profileEditorKey);
if (!profileEditor)
  throw new Error("LathePreviewPanel requires the profile editor provider.");

const { points, segments, wireframe } = profileEditor;
const preview = ref<HTMLDivElement | null>(null);

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let controls: OrbitControls | null = null;
let latheMesh: THREE.Mesh<
  THREE.BufferGeometry,
  THREE.MeshStandardMaterial
> | null = null;
let animationFrame = 0;

function updateGeometry() {
  if (!scene) return;

  if (latheMesh) {
    scene.remove(latheMesh);
    latheMesh.geometry.dispose();
    latheMesh.material.dispose();
    latheMesh = null;
  }

  if (points.value.length < 2) return;

  const profile = points.value.map(
    ([radius, height]) => new THREE.Vector2(radius, height),
  );
  const segmentCount = Math.max(3, Math.min(512, Number(segments.value) || 64));
  const geometry = new THREE.LatheGeometry(profile, segmentCount);
  geometry.computeVertexNormals();

  const material = new THREE.MeshStandardMaterial({
    color: 0x58c9bd,
    metalness: 0.4,
    roughness: 0.32,
    side: THREE.DoubleSide,
    wireframe: wireframe.value,
  });

  latheMesh = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>(
    geometry,
    material,
  );
  latheMesh.castShadow = true;
  latheMesh.receiveShadow = true;
  scene.add(latheMesh);
}

function resizePreview() {
  if (!renderer || !preview.value || !camera) return;

  const width = preview.value.clientWidth;
  const height = preview.value.clientHeight;
  if (!width || !height) return;

  camera.aspect = width / height;
  camera.updateProjectionMatrix();
  renderer.setSize(width, height, false);
}

function animate() {
  animationFrame = requestAnimationFrame(animate);
  controls?.update();
  if (renderer && scene && camera) renderer.render(scene, camera);
}

async function initializePreview() {
  await nextTick();
  const container = preview.value;
  if (!container) return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x111720);

  camera = new THREE.PerspectiveCamera(42, 1, 0.1, 1000);
  camera.position.set(8, 6, 10);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  container.appendChild(renderer.domElement);

  controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;

  scene.add(new THREE.HemisphereLight(0xc9e8ee, 0x24303b, 2));

  const keyLight = new THREE.DirectionalLight(0xffffff, 3);
  keyLight.position.set(5, 9, 7);
  scene.add(keyLight);

  scene.add(new THREE.GridHelper(16, 16, 0x526271, 0x293541));
  scene.add(new THREE.AxesHelper(2));

  resizePreview();
  updateGeometry();
  window.addEventListener("resize", resizePreview);
  animate();
}

function disposePreview() {
  window.removeEventListener("resize", resizePreview);
  cancelAnimationFrame(animationFrame);
  controls?.dispose();
  renderer?.dispose();

  if (latheMesh) {
    latheMesh.geometry.dispose();
    latheMesh.material.dispose();
  }
}

watch([points, segments, wireframe], updateGeometry, { deep: true });
onMounted(initializePreview);
onBeforeUnmount(disposePreview);
</script>
