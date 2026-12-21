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
  const boxGift = new THREE.Group().add(new THREE.Mesh(unitBox, card), new THREE.LineSegments(new THREE.EdgesGeometry(unitBox), line));
  /** A round gift, lying along z on one of its flat sides, open or closed by a disc at both ends. */
  const turnedGift = new THREE.Group();
  const string = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshToonMaterial({ color: 0xf2c14e, gradientMap: pushed.gradientMap }));
  const gift = new THREE.Group().add(boxGift, turnedGift, string);
  const turn = ({ side, sides, color }: NonNullable<Wrap['turned']>) => {
    const surface = new THREE.MeshToonMaterial({ ...pushed, color: color ?? card.color });
    const lie = (g: THREE.BufferGeometry) => g.rotateZ(Math.PI / sides - Math.PI / 2);
    const body = new THREE.LatheGeometry(side.map(([z, r]) => new THREE.Vector2(r, -z)), sides);
    turnedGift.add(new THREE.Mesh(body.rotateX(-Math.PI / 2).rotateZ(Math.PI / sides), surface));
    for (const [[z, r], end] of [[side[0], 1], [side[side.length - 1], -1]] as const) {
      const cap = lie(new THREE.CircleGeometry(r, sides));
      if (end < 0) cap.rotateY(Math.PI);
      const ring = new THREE.EdgesGeometry(cap);
      turnedGift.add(new THREE.Mesh(cap.translate(0, 0, z), surface), new THREE.LineSegments(ring.translate(0, 0, z), line));
    }
  };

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
  /** In `edges`, the lines that get covered come first and those that form later last: how many points, and from when. */
  let covered = { count: 0, from: Infinity };
  let formed = { count: 0, from: Infinity };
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
    const first = progress >= covered.from ? covered.count : 0;
    creases.setDrawRange(first, edges.length - first - (progress >= formed.from ? 0 : formed.count));
    paper.computeVertexNormals();
    // Slightly smaller than the paper around it, and hovering until it is put down.
    const [width, height, length] = wrap.size;
    const { x, y, z = 0, turn, tilt = 0 } = wrap.pose(progress);
    const gap = Math.max(length, width) * 0.004;
    boxGift.scale.set(width - gap, Math.max(height - gap, height * 0.9), length - gap);
    const lift = (1 - THREE.MathUtils.smoothstep(progress, 0, 1)) * (height * 0.5 + 0.12 * Math.hypot(sheet.around, sheet.along));
    gift.position.set(x, y + lift, z);
    gift.rotation.set(tilt, 0, -turn);
    const tied = wrap.tie?.shown(progress) ?? 0;
    string.visible = tied > 0;
    // Pulled tight from a loose loop.
    string.scale.set(2.2 - 1.2 * tied, 2.2 - 1.2 * tied, 1);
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
      boxGift.visible = !w.turned;
      for (const old of turnedGift.children as THREE.Mesh[]) {
        old.geometry.dispose();
        if (old.material !== line) (old.material as THREE.Material).dispose();
      }
      turnedGift.clear();
      if (w.turned) turn(w.turned);
      string.geometry.dispose();
      if (w.tie) string.geometry = new THREE.TorusGeometry(w.tie.radius, w.tie.radius * 0.13, 10, 48).translate(0, 0, w.tie.z);
      root.scale.setScalar(SIZE / Math.hypot(o.around, o.along));
      faces = [];
      edges = [];
      for (const part of w.parts) {
        const c = part.corners;
        for (let i = 1; i + 1 < c.length; i++) for (const at of [c[0], c[i], c[i + 1]]) faces.push({ part, at });
      }
      /** Adds these lines of all parts, and tells how many points they have. */
      const draw = (lines: (part: Part) => [P2, P2][] | undefined) => {
        const before = edges.length;
        for (const part of w.parts) for (const at of lines(part)?.flat() ?? []) edges.push({ part, at });
        return edges.length - before;
      };
      covered = { count: draw((p) => p.covered?.lines), from: w.parts[0].covered?.from ?? Infinity };
      draw((p) => p.lines);
      formed = { count: draw((p) => p.formed?.lines), from: w.parts[0].formed?.from ?? Infinity };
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
