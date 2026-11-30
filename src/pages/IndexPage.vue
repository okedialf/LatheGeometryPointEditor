<template>
  <div class="app-shell">
    <header class="topbar">
      <h1>LatheGeometry Point Editor</h1>
      <div class="toolbar">
        <q-btn outline no-caps dense icon="upload_file" label="Import" @click="file.click()" />
        <q-btn outline no-caps dense label="JSON" @click="exportJson" />
        <q-btn outline no-caps dense label="CSV" @click="exportCsv" />
        <q-btn unelevated no-caps dense color="blue-7" label="THREE.Vector2[]" @click="exportVector2" />
        <q-btn unelevated no-caps dense color="red-9" label="Clear" @click="clearPoints" />
        <input ref="file" type="file" accept=".json,.csv,.txt" hidden @change="importFile">
      </div>
    </header>

    <main class="workspace">
      <section class="panel profile-panel">
        <div class="panel-header">
          <h2>2D Profile Editor</h2>
          <div class="controls">
            <q-input class="grid-input" dark dense filled type="number" label="Grid" v-model.number="gridSize" min="0.01" step="0.1" @update:model-value="drawEditor" />
            <q-checkbox dark dense v-model="snap" label="Snap" @update:model-value="drawEditor" />
            <span class="point-count">{{ points.length }} points</span>
          </div>
        </div>
        <div class="canvas-container"><canvas ref="editor" @pointerdown="pointerDown" @pointermove="pointerMove" @pointerup="pointerUp" @pointercancel="pointerUp" @wheel.prevent="wheel" @contextmenu="contextMenu" /></div>
        <div class="point-tools">
          <div v-if="!selectedPoints.length" class="tool-placeholder">Select a point to edit its coordinates. Shift-click to select several.</div>
          <div v-else class="selection-row">
            <strong>{{ selectedPoints.length }} point{{ selectedPoints.length === 1 ? '' : 's' }} selected</strong>
            <template v-if="selectedPoints.length === 1">
              <q-input class="point-input" dark dense filled type="number" label="Radius" :model-value="points[selectedPoints[0]][0]" min="0" step="0.1" @update:model-value="editCoordinate(0, $event)" />
              <q-input class="point-input" dark dense filled type="number" label="Height" :model-value="points[selectedPoints[0]][1]" step="0.1" @update:model-value="editCoordinate(1, $event)" />
              <q-btn flat dense no-caps color="red-3" icon="delete" label="Delete" @click="deleteSelected" />
            </template>
            <template v-else>
              <q-btn outline dense no-caps label="Insert between" @click="insertBetween" />
              <q-btn outline dense no-caps label="Scale" @click="transformMode = transformMode === 'scale' ? '' : 'scale'" />
              <q-btn outline dense no-caps label="Rotate" @click="transformMode = transformMode === 'rotate' ? '' : 'rotate'" />
              <q-btn flat dense no-caps color="red-3" icon="delete" label="Delete" @click="deleteSelected" />
            </template>
          </div>
          <div v-if="selectedPoints.length > 1 && transformMode" class="transform-row">
            <template v-if="transformMode === 'scale'">
              <span>Scale around selection center</span>
              <q-input class="transform-input" dark dense filled type="number" label="Radius ×" v-model.number="scaleRadius" min="0.01" step="0.1" />
              <q-input class="transform-input" dark dense filled type="number" label="Height ×" v-model.number="scaleHeight" min="0.01" step="0.1" />
              <q-btn unelevated dense no-caps color="blue-7" label="Apply scale" @click="applyScale" />
            </template>
            <template v-else>
              <span>Rotate profile around selection center</span>
              <q-input class="transform-input" dark dense filled type="number" label="Degrees" v-model.number="rotationDegrees" step="5" />
              <q-btn unelevated dense no-caps color="blue-7" label="Apply rotation" @click="applyRotation" />
            </template>
          </div>
        </div>
        <div class="coordinates">
          <div class="coordinates-header">
            <div><h3>Coordinates</h3><span>Array of [radius, height] pairs</span></div>
            <div class="coordinate-actions">
              <q-btn outline no-caps dense label="Apply" @click="applyArray" />
              <q-btn flat no-caps dense icon="content_copy" label="Copy" @click="copyArray" />
            </div>
          </div>
          <textarea class="coordinate-input" v-model="arrayText" spellcheck="false" aria-label="Profile coordinates array" placeholder="[[0.5, 0], [1, 2]]" />
          <div class="array-message" :class="{ error: arrayError }">{{ arrayError || 'Edit the array, then select Apply.' }}</div>
        </div>
        <div class="info">Click: Select or add | Shift-click: Select multiple | Drag: Move | Right-click a node: Delete dialog | Wheel: Zoom</div>
      </section>

      <section class="panel preview-panel">
        <div class="panel-header">
          <h2>3D Preview</h2>
          <div class="controls">
            <q-input class="segments-input" dark dense filled type="number" label="Segments" v-model.number="segments" min="3" max="512" step="1" @update:model-value="updateGeometry" />
            <q-checkbox dark dense v-model="wireframe" label="Wireframe" @update:model-value="updateGeometry" />
          </div>
        </div>
        <div class="preview-container" ref="preview"></div>
        <div class="info">Drag to rotate | Scroll to zoom | Right drag to pan</div>
      </section>
    </main>
  </div>
</template>

<script setup>
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Dialog, Notify } from 'quasar';
const seed=[[0.5,0],[0.8,0.2],[1,0.5],[1.2,1],[1.1,2],[0.9,3],[0.6,4],[0.4,4.2]];
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue';

  const points=ref(seed.map(p=>[...p])),arrayText=ref(JSON.stringify(seed,null,2)),arrayError=ref('');
  const editor=ref(null),preview=ref(null),file=ref(null),gridSize=ref(.5),snap=ref(true),wireframe=ref(false),segments=ref(64),selectedPoints=ref([]),transformMode=ref(''),scaleRadius=ref(1),scaleHeight=ref(1),rotationDegrees=ref(15);
  let ctx,zoom=65,ox=0,oy=0,dragging=false,dragIndex=-1,renderer,scene,camera,controls,mesh;
  const setArray=()=>{arrayText.value=JSON.stringify(points.value,null,2);arrayError.value=''};
  const screen=(x,y)=>{const r=editor.value.getBoundingClientRect();return{x:r.width/2+ox+x*zoom,y:r.height/2+oy-y*zoom}};
  const world=(x,y)=>{const r=editor.value.getBoundingClientRect();return{x:(x-r.width/2-ox)/zoom,y:-(y-r.height/2-oy)/zoom}};
  function drawEditor(){if(!ctx||!editor.value)return;const c=editor.value,w=c.clientWidth,h=c.clientHeight;ctx.clearRect(0,0,w,h);ctx.fillStyle='#111720';ctx.fillRect(0,0,w,h);const g=Math.max(.01,+gridSize.value||.5),step=g*zoom,o=screen(0,0);if(step>7){ctx.strokeStyle='#202b36';ctx.lineWidth=1;for(let x=((o.x%step)+step)%step;x<w;x+=step){ctx.beginPath();ctx.moveTo(x,0);ctx.lineTo(x,h);ctx.stroke()}for(let y=((o.y%step)+step)%step;y<h;y+=step){ctx.beginPath();ctx.moveTo(0,y);ctx.lineTo(w,y);ctx.stroke()}}ctx.strokeStyle='#405160';ctx.lineWidth=1.2;ctx.beginPath();ctx.moveTo(o.x,0);ctx.lineTo(o.x,h);ctx.moveTo(0,o.y);ctx.lineTo(w,o.y);ctx.stroke();ctx.fillStyle='#8292a2';ctx.font='11px system-ui';ctx.fillText('RADIUS  →',14,20);ctx.fillText('HEIGHT  ↑',o.x+9,20);if(points.value.length){ctx.beginPath();points.value.forEach((p,i)=>{const s=screen(...p);i?ctx.lineTo(s.x,s.y):ctx.moveTo(s.x,s.y)});ctx.strokeStyle='#58c9bd';ctx.lineWidth=2;ctx.stroke()}points.value.forEach((p,i)=>{const s=screen(...p),isSelected=selectedPoints.value.includes(i);ctx.beginPath();ctx.arc(s.x,s.y,isSelected?7:5,0,Math.PI*2);ctx.fillStyle=isSelected?'#fff1a8':'#ff9b66';ctx.fill();ctx.strokeStyle=isSelected?'#60a5fa':'#ffe0c9';ctx.lineWidth=isSelected?2:1.3;ctx.stroke();if(isSelected){ctx.fillStyle='#dbeafe';ctx.font='10px system-ui';ctx.fillText(String(i+1),s.x+9,s.y-8)}})}
  function updateGeometry(){if(!scene)return;if(mesh){scene.remove(mesh);mesh.geometry.dispose();mesh.material.dispose();mesh=null}if(points.value.length<2)return;const geo=new THREE.LatheGeometry(points.value.map(p=>new THREE.Vector2(...p)),Math.max(3,Math.min(512,+segments.value||64)));geo.computeVertexNormals();mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color:0x58c9bd,metalness:.4,roughness:.32,side:THREE.DoubleSide,wireframe:wireframe.value}));mesh.castShadow=true;mesh.receiveShadow=true;scene.add(mesh)}
  const refresh=()=>{drawEditor();updateGeometry();setArray()};
  const find=(x,y)=>{for(let i=points.value.length-1;i>=0;i--){const s=screen(...points.value[i]);if(Math.hypot(s.x-x,s.y-y)<13)return i}return -1};
  const pointerDown=e=>{if(e.button!==0)return;const r=editor.value.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top,i=find(x,y);if(e.shiftKey){if(i>=0){selectedPoints.value=selectedPoints.value.includes(i)?selectedPoints.value.filter(n=>n!==i):[...selectedPoints.value,i]}else{const p=world(x,y);points.value.push([Math.max(0,p.x),p.y]);selectedPoints.value=[points.value.length-1];refresh();return}transformMode.value='';drawEditor();return}if(i<0&&selectedPoints.value.length){selectedPoints.value=[];transformMode.value='';drawEditor();return}if(i<0){const p=world(x,y);points.value.push([Math.max(0,p.x),p.y]);selectedPoints.value=[points.value.length-1];transformMode.value='';refresh()}else{selectedPoints.value=[i];transformMode.value='';dragIndex=i;dragging=true;editor.value.setPointerCapture(e.pointerId);drawEditor()}};
  const pointerMove=e=>{if(!dragging||dragIndex<0)return;const r=editor.value.getBoundingClientRect(),p=world(e.clientX-r.left,e.clientY-r.top),g=Math.max(.01,+gridSize.value||.5);let x=Math.max(0,p.x),y=p.y;if(snap.value){x=Math.round(x/g)*g;y=Math.round(y/g)*g}points.value[dragIndex]=[+x.toFixed(4),+y.toFixed(4)];drawEditor();updateGeometry();setArray()};
  const pointerUp=()=>{dragging=false;dragIndex=-1};const wheel=e=>{zoom=Math.max(8,Math.min(300,zoom*(e.deltaY<0?1.1:.91)));drawEditor()};
  const deleteIndices=indices=>{[...indices].sort((a,b)=>b-a).forEach(i=>points.value.splice(i,1));selectedPoints.value=[];transformMode.value='';refresh()};
  const deleteSelected=()=>deleteIndices(selectedPoints.value);
  const contextMenu=e=>{e.preventDefault();const r=editor.value.getBoundingClientRect(),i=find(e.clientX-r.left,e.clientY-r.top);if(i<0){const p=world(e.clientX-r.left,e.clientY-r.top);points.value.push([Math.max(0,p.x),p.y]);selectedPoints.value=[points.value.length-1];refresh();return}Dialog.create({title:'Delete profile point?',message:`Delete point ${i+1} at [${points.value[i][0]}, ${points.value[i][1]}]?`,cancel:{label:'Keep point',flat:true},ok:{label:'Delete point',color:'negative',flat:true},persistent:true}).onOk(()=>deleteIndices([i]))};
  const editCoordinate=(axis,value)=>{const i=selectedPoints.value[0],n=Number(value);if(!Number.isFinite(n)||(axis===0&&n<0))return;points.value[i][axis]=n;drawEditor();updateGeometry();setArray()};
  const applyArray=()=>{try{const a=JSON.parse(arrayText.value);if(!Array.isArray(a)||a.some(p=>!Array.isArray(p)||p.length<2||!Number.isFinite(+p[0])||!Number.isFinite(+p[1])||+p[0]<0))throw Error('Use [radius, height] pairs; radius must be ≥ 0.');points.value=a.map(p=>[+p[0],+p[1]]);selectedPoints.value=[];transformMode.value='';arrayError.value='';drawEditor();updateGeometry()}catch(e){arrayError.value=e instanceof SyntaxError?'Invalid array syntax. Example: [[0.5, 0], [1, 2]].':e.message}};
  const insertBetween=()=>{const ids=[...selectedPoints.value].sort((a,b)=>a-b);if(ids.length<2)return;const first=ids[0],last=ids.at(-1),next=[],added=[];points.value.forEach((p,i)=>{next.push([...p]);if(i>=first&&i<last){const q=points.value[i+1];next.push([(p[0]+q[0])/2,(p[1]+q[1])/2]);added.push(next.length-1)}});points.value=next;selectedPoints.value=added;transformMode.value='';refresh()};
  const centroid=()=>{const pts=selectedPoints.value.map(i=>points.value[i]);return{x:pts.reduce((s,p)=>s+p[0],0)/pts.length,y:pts.reduce((s,p)=>s+p[1],0)/pts.length}};
  const applyScale=()=>{const c=centroid(),sx=Number(scaleRadius.value),sy=Number(scaleHeight.value);if(!Number.isFinite(sx)||!Number.isFinite(sy)||sx<=0||sy<=0)return;const transformed=selectedPoints.value.map(i=>[c.x+(points.value[i][0]-c.x)*sx,c.y+(points.value[i][1]-c.y)*sy]);if(transformed.some(p=>p[0]<0)){Notify.create({type:'negative',message:'Scale would move a selected point to a negative radius.'});return}selectedPoints.value.forEach((index,n)=>{points.value[index]=transformed[n]});transformMode.value='';refresh()};
  const applyRotation=()=>{const degrees=Number(rotationDegrees.value);if(!Number.isFinite(degrees))return;const c=centroid(),a=degrees*Math.PI/180,cos=Math.cos(a),sin=Math.sin(a),transformed=selectedPoints.value.map(i=>{const dx=points.value[i][0]-c.x,dy=points.value[i][1]-c.y;return[c.x+dx*cos-dy*sin,c.y+dx*sin+dy*cos]});if(transformed.some(p=>p[0]<0)){Notify.create({type:'negative',message:'Rotation would move a selected point to a negative radius.'});return}selectedPoints.value.forEach((index,n)=>{points.value[index]=transformed[n]});transformMode.value='';refresh()};
  const copyArray=async()=>{try{await navigator.clipboard.writeText(JSON.stringify(points.value,null,2));Notify.create({message:'Coordinate array copied',icon:'content_copy',timeout:1500,position:'bottom'})}catch{arrayError.value='Clipboard unavailable; select and copy the array manually.'}};
  const download=(name,text,type)=>{const u=URL.createObjectURL(new Blob([text],{type})),a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};
  const exportJson=()=>download('lathe-points.json',JSON.stringify(points.value,null,2),'application/json');
  const exportCsv=()=>download('lathe-points.csv',points.value.map(p=>`${p[0]},${p[1]}`).join('\n'),'text/csv');
  const exportVector2=()=>{const code=`const points = [\n${points.value.map(p=>`  new THREE.Vector2(${p[0]}, ${p[1]})`).join(',\n')}\n];`;download('lathe-points.js',code,'text/javascript')};
  const importFile=async e=>{const f=e.target.files?.[0];if(!f)return;try{const t=await f.text();let a;if(f.name.toLowerCase().endsWith('.csv'))a=t.trim().split(/\r?\n/).filter(Boolean).map(l=>l.split(',').map(Number));else{a=JSON.parse(t);if(!Array.isArray(a)&&a.points)a=a.points;a=a.map(p=>Array.isArray(p)?p:[p.x,p.y])}if(!Array.isArray(a)||a.some(p=>!Array.isArray(p)||!Number.isFinite(+p[0])||!Number.isFinite(+p[1])||+p[0]<0))throw Error('Expected coordinate pairs with non-negative radii');points.value=a.map(p=>[+p[0],+p[1]]);selectedPoints.value=[];transformMode.value='';refresh()}catch(err){Notify.create({type:'negative',message:'Import failed: '+err.message})}e.target.value=''};
  const resetPoints=()=>{points.value=seed.map(p=>[...p]);selectedPoints.value=[];transformMode.value='';zoom=65;ox=oy=0;refresh()};
  const clearPoints=()=>{points.value=[];selectedPoints.value=[];transformMode.value='';refresh()};
  const keydown=e=>{if((e.key==='Delete'||e.key==='Backspace')&&selectedPoints.value.length&&!['INPUT','TEXTAREA'].includes(document.activeElement.tagName)){e.preventDefault();deleteSelected()}};
  const resize=()=>{if(editor.value){const c=editor.value,d=Math.min(devicePixelRatio||1,2);c.width=Math.round(c.clientWidth*d);c.height=Math.round(c.clientHeight*d);ctx=c.getContext('2d');ctx.setTransform(d,0,0,d,0,0);drawEditor()}if(renderer&&preview.value){const w=preview.value.clientWidth,h=preview.value.clientHeight;camera.aspect=w/h;camera.updateProjectionMatrix();renderer.setSize(w,h,false)}};
  function animate(){requestAnimationFrame(animate);controls?.update();if(renderer)renderer.render(scene,camera)}
  onMounted(async()=>{await nextTick();scene=new THREE.Scene();scene.background=new THREE.Color(0x111720);camera=new THREE.PerspectiveCamera(42,1,.1,1000);camera.position.set(8,6,10);renderer=new THREE.WebGLRenderer({antialias:true});renderer.setPixelRatio(Math.min(devicePixelRatio||1,2));renderer.outputColorSpace=THREE.SRGBColorSpace;renderer.shadowMap.enabled=true;preview.value.appendChild(renderer.domElement);controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;scene.add(new THREE.HemisphereLight(0xc9e8ee,0x24303b,2));const light=new THREE.DirectionalLight(0xffffff,3);light.position.set(5,9,7);scene.add(light);scene.add(new THREE.GridHelper(16,16,0x526271,0x293541));scene.add(new THREE.AxesHelper(2));resize();updateGeometry();window.addEventListener('resize',resize);window.addEventListener('keydown',keydown);animate()});
  onBeforeUnmount(()=>{window.removeEventListener('resize',resize);window.removeEventListener('keydown',keydown);controls?.dispose();renderer?.dispose();if(mesh){mesh.geometry.dispose();mesh.material.dispose()}});


</script>
