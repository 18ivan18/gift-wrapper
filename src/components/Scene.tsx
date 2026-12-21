// The 3D view: the gift and its paper, folded to `progress`. The paper is one mesh whose points are
// recomputed from lib/wrap whenever something changes.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { P2 } from '../lib/fold';
import { tile, type Pattern } from '../lib/patterns';
import type { Sheet } from '../lib/sheet';
import type { Part, Wrap } from '../lib/wrap';

const INK = 0x1d2840;
/** The sheet's diagonal is always drawn this long, so any gift fills the view. */
const SIZE = 100;
const HOME = new THREE.Vector3(120, 130, 170);

interface Props {
  sheet: Sheet;
  wrap: Wrap;
  pattern: Pattern;
  progress: number;
}

interface Api {
  setSheet: (o: Sheet, w: Wrap) => void;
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
  // Lying along z on one of its flat sides, 1 across the corners.
  const unitCylinder = (sides: number) => new THREE.CylinderGeometry(0.5, 0.5, 1, sides).rotateX(Math.PI / 2).rotateZ(Math.PI / sides);
  const solid = (g: THREE.BufferGeometry) =>
    new THREE.Group().add(new THREE.Mesh(g, card), new THREE.LineSegments(new THREE.EdgesGeometry(g, 30), line));
  const gifts = { box: solid(unitBox), cylinder: new THREE.Group() };
  let giftSides = 0;
  const gift = new THREE.Group().add(gifts.box, gifts.cylinder);

  const disc = new THREE.CircleGeometry(1, 48);
  const rim = new THREE.BufferGeometry().setFromPoints(new THREE.EllipseCurve(0, 0, 1, 1).getPoints(48));
  const label = new THREE.MeshToonMaterial({ color: 0xf2c14e, ...pushed });
  const stickers = [1, -1].map((end) => {
    const sticker = new THREE.Group().add(new THREE.Mesh(disc, label), new THREE.Line(rim, line));
    if (end < 0) sticker.rotation.y = Math.PI;
    return sticker;
  });
  const meshes = [new THREE.Mesh(paper, print), new THREE.Mesh(paper, inside), new THREE.LineSegments(creases, line)];
  for (const m of meshes) m.frustumCulled = false; // the points move, the bounds would go stale
  root.add(gift, ...stickers, ...meshes);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  // On a phone, swiping up or down scrolls the page; sideways turns the box and a pinch zooms.
  renderer.domElement.style.touchAction = 'pan-y';
  controls.minZoom = 0.6;
  controls.maxZoom = 6;

  let sheet: Sheet | null = null;
  let wrap: Wrap | null = null;
  let progress = 0;
  let faces: { part: Part; at: P2 }[] = [];
  let edges: { part: Part; at: P2 }[] = [];
  /** Where the lines that get covered start in `edges`, kept last, and when that is. */
  let covered = { start: 0, from: Infinity };
  let frame = 0;
  const render = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener('change', render);

  /** Wide enough for the flat sheet at first, then closing in on the gift. */
  const fit = () => {
    if (!wrap) return;
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const giftDiag = Math.hypot(...wrap.size) * root.scale.x;
    const flat = 1 - THREE.MathUtils.smoothstep(progress, 1, 4);
    const need = THREE.MathUtils.lerp(giftDiag * 1.35, SIZE * 1.12, flat);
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
    if (!sheet || !wrap) return;
    for (const [geometry, points] of [[paper, faces], [creases, edges]] as const) {
      const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
      points.forEach(({ part, at }, i) => pos.setXYZ(i, ...part.at(at, progress)));
      pos.needsUpdate = true;
    }
    creases.setDrawRange(0, progress >= covered.from ? covered.start : Infinity);
    paper.computeVertexNormals();
    // Slightly smaller than the paper around it, and hovering until it is put down.
    const [width, height, length] = wrap.size;
    const { x, y, turn } = wrap.pose(progress);
    const gap = Math.max(length, width) * 0.004;
    gift.scale.set(width - gap, sheet.shape === 'cylinder' ? width - gap : Math.max(height - gap, height * 0.9), length - gap);
    const lift = (1 - THREE.MathUtils.smoothstep(progress, 0, 1)) * (height * 0.5 + 0.12 * Math.hypot(sheet.around, sheet.along));
    gift.position.set(x, y + lift, 0);
    gift.rotation.z = -turn;
    const shown = wrap.sticker?.shown(progress) ?? 0;
    stickers.forEach((sticker, i) => {
      sticker.visible = shown > 0;
      // Comes in from outside and lands on the pleats.
      sticker.position.set(x, y, (i ? -1 : 1) * (length / 2 + gap * 4 + (1 - shown) * length * 0.4));
      sticker.scale.setScalar((wrap?.sticker?.radius ?? 1) * Math.min(1, shown * 4) || 1);
    });
    fit();
  };

  const reset = () => {
    camera.zoom = 1;
    controls.target.set(0, wrap ? (wrap.size[1] / 2) * root.scale.x : 0, 0);
    camera.position.copy(HOME).add(controls.target);
    controls.update();
    fit();
  };

  const observer = new ResizeObserver(fit);
  observer.observe(host);

  return {
    setSheet(o, w) {
      sheet = o;
      wrap = w;
      gifts.box.visible = o.shape === 'box';
      gifts.cylinder.visible = o.shape === 'cylinder';
      if (o.shape === 'cylinder' && o.sides !== giftSides) {
        giftSides = o.sides;
        for (const old of gifts.cylinder.children) (old as THREE.Mesh).geometry.dispose();
        const body = unitCylinder(o.sides);
        gifts.cylinder.clear().add(new THREE.Mesh(body, card), new THREE.LineSegments(new THREE.EdgesGeometry(body, 30), line));
      }
      root.scale.setScalar(SIZE / Math.hypot(o.around, o.along));
      faces = [];
      edges = [];
      for (const part of w.parts) {
        const c = part.corners;
        for (let i = 1; i + 1 < c.length; i++) for (const at of [c[0], c[i], c[i + 1]]) faces.push({ part, at });
        for (const at of part.lines.flat()) edges.push({ part, at });
      }
      covered = { start: edges.length, from: w.parts.find((p) => p.covered)?.covered?.from ?? Infinity };
      for (const part of w.parts) for (const at of part.covered?.lines.flat() ?? []) edges.push({ part, at });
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

export default function Scene({ sheet, wrap, pattern, progress }: Props) {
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
  useEffect(() => api.current?.setSheet(sheet, wrap), [sheet, wrap]);
  useEffect(() => api.current?.setPattern(pattern), [pattern]);
  useEffect(() => api.current?.setProgress(progress), [progress]);

  return (
    <div className="scene" ref={host}>
      {failed && <p className="scene-failed">The 3D view needs WebGL, which this browser has turned off. The cutting plan below still works.</p>}
      <button type="button" className="scene-reset" onClick={() => api.current?.reset()}>Reset view</button>
    </div>
  );
}
