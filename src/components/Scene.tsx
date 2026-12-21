// The 3D view: the box and its paper, folded to `progress`. The paper is one mesh whose points are
// recomputed from lib/fold whenever something changes.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { pieces, place, type P2, type Piece } from '../lib/fold';
import { tile, type Pattern } from '../lib/patterns';
import type { Sheet } from '../lib/sheet';

const INK = 0x1d2840;
/** The sheet's diagonal is always drawn this long, so any box fills the view. */
const SIZE = 100;
const HOME = new THREE.Vector3(120, 130, 170);

interface Props {
  sheet: Sheet;
  pattern: Pattern;
  progress: number;
}

interface Api {
  setSheet: (o: Sheet) => void;
  setPattern: (p: Pattern) => void;
  setProgress: (p: number) => void;
  reset: () => void;
  dispose: () => void;
}

function toonGradient(): THREE.DataTexture {
  const tones = new Uint8Array([165, 165, 165, 255, 212, 212, 212, 255, 255, 255, 255, 255]);
  const g = new THREE.DataTexture(tones, 3, 1, THREE.RGBAFormat);
  g.minFilter = g.magFilter = THREE.NearestFilter;
  g.needsUpdate = true;
  return g;
}

function createScene(host: HTMLElement): Api {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.domElement.className = 'scene-canvas';
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene();
  scene.add(new THREE.AmbientLight(0xffffff, 1.5));
  const sun = new THREE.DirectionalLight(0xffffff, 2.2);
  sun.position.set(-40, 160, 90);
  scene.add(sun);
  const root = new THREE.Group();
  scene.add(root);

  // Surfaces are pushed back a little in depth, so the lines on them stay visible.
  const pushed = { gradientMap: toonGradient(), polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 };
  const card = new THREE.MeshToonMaterial({ color: 0xdcb988, ...pushed });
  const print = new THREE.MeshToonMaterial({ ...pushed, side: THREE.FrontSide });
  const inside = new THREE.MeshToonMaterial({ color: 0xfffaf0, ...pushed, side: THREE.BackSide });
  const line = new THREE.LineBasicMaterial({ color: INK });

  const paper = new THREE.BufferGeometry();
  const creases = new THREE.BufferGeometry();
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const box = new THREE.Group();
  box.add(new THREE.Mesh(unitBox, card), new THREE.LineSegments(new THREE.EdgesGeometry(unitBox), line));
  const meshes = [new THREE.Mesh(paper, print), new THREE.Mesh(paper, inside), new THREE.LineSegments(creases, line)];
  for (const m of meshes) m.frustumCulled = false; // the points move, the bounds would go stale
  root.add(box, ...meshes);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  // On a phone, swiping up or down scrolls the page; sideways turns the box and a pinch zooms.
  renderer.domElement.style.touchAction = 'pan-y';
  controls.minZoom = 0.6;
  controls.maxZoom = 6;

  let sheet: Sheet | null = null;
  let progress = 0;
  let faces: { piece: Piece; at: P2 }[] = [];
  let edges: { piece: Piece; at: P2 }[] = [];
  let frame = 0;
  const render = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener('change', render);

  /** Wide enough for the flat sheet at first, then closing in on the box. */
  const fit = () => {
    if (!sheet) return;
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const boxDiag = Math.hypot(sheet.length, sheet.width, sheet.height) * root.scale.x;
    const flat = 1 - THREE.MathUtils.smoothstep(progress, 1, 4);
    const need = THREE.MathUtils.lerp(boxDiag * 1.35, SIZE * 1.12, flat);
    const aspect = w / h;
    const viewH = Math.max(need, need / aspect);
    camera.top = viewH / 2;
    camera.bottom = -viewH / 2;
    camera.left = (-viewH * aspect) / 2;
    camera.right = (viewH * aspect) / 2;
    camera.updateProjectionMatrix();
    render();
  };

  const refold = () => {
    if (!sheet) return;
    const o = sheet;
    for (const [geometry, points] of [[paper, faces], [creases, edges]] as const) {
      const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
      points.forEach(({ piece, at }, i) => pos.setXYZ(i, ...place(o, piece, at, progress)));
      pos.needsUpdate = true;
    }
    paper.computeVertexNormals();
    // Slightly smaller than the paper around it, and hovering until it is put down.
    const gap = Math.max(o.length, o.width) * 0.004;
    box.scale.set(o.width - gap, Math.max(o.height - gap, o.height * 0.9), o.length - gap);
    const lift = (1 - THREE.MathUtils.smoothstep(progress, 0, 1)) * (o.height * 0.5 + 0.12 * Math.hypot(o.around, o.along));
    box.position.y = o.height / 2 + lift;
    fit();
  };

  const reset = () => {
    camera.zoom = 1;
    controls.target.set(0, sheet ? (sheet.height / 2) * root.scale.x : 0, 0);
    camera.position.copy(HOME).add(controls.target);
    controls.update();
    fit();
  };

  const observer = new ResizeObserver(fit);
  observer.observe(host);

  return {
    setSheet(o) {
      sheet = o;
      root.scale.setScalar(SIZE / Math.hypot(o.around, o.along));
      faces = [];
      edges = [];
      for (const piece of pieces(o)) {
        const c = piece.corners;
        for (let i = 1; i + 1 < c.length; i++) for (const at of [c[0], c[i], c[i + 1]]) faces.push({ piece, at });
        c.forEach((at, i) => edges.push({ piece, at }, { piece, at: c[(i + 1) % c.length] }));
      }
      paper.setAttribute('position', new THREE.BufferAttribute(new Float32Array(faces.length * 3), 3));
      paper.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(faces.flatMap((f) => f.at)), 2));
      paper.deleteAttribute('normal');
      creases.setAttribute('position', new THREE.BufferAttribute(new Float32Array(edges.length * 3), 3));
      refold();
      reset();
    },
    setPattern(p) {
      print.map?.dispose();
      const map = new THREE.CanvasTexture(tile(p));
      map.wrapS = map.wrapT = THREE.RepeatWrapping;
      map.repeat.setScalar(1 / p.size); // the paper's uv are in cm
      map.colorSpace = THREE.SRGBColorSpace;
      map.anisotropy = 4;
      print.map = map;
      print.needsUpdate = true;
      render();
    },
    setProgress(p) {
      progress = p;
      refold();
    },
    reset,
    dispose() {
      cancelAnimationFrame(frame);
      observer.disconnect();
      controls.dispose();
      print.map?.dispose();
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

export default function Scene({ sheet, pattern, progress }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const api = useRef<Api | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    try {
      api.current = createScene(host.current!);
    } catch (error) {
      console.error(error);
      setFailed(true);
    }
    return () => {
      api.current?.dispose();
      api.current = null;
    };
  }, []);
  useEffect(() => api.current?.setSheet(sheet), [sheet]);
  useEffect(() => api.current?.setPattern(pattern), [pattern]);
  useEffect(() => api.current?.setProgress(progress), [progress]);

  return (
    <div className="scene" ref={host}>
      {failed && <p className="scene-failed">The 3D view needs WebGL, which this browser has turned off. The cutting plan below still works.</p>}
      <button type="button" className="scene-reset" onClick={() => api.current?.reset()}>Reset view</button>
    </div>
  );
}
