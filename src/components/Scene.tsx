// The 3D view: the gift and its paper, folded to `progress`. The paper is one mesh whose points are
// recomputed from lib/wrap whenever something changes.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { P2, P3 } from '../lib/fold';
import { tile, type Pattern } from '../lib/patterns';
import { softForm } from '../lib/pouch';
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
  ribbonColor: string;
  progress: number;
}

interface Api {
  setSheet: (o: Sheet, w: Wrap) => void;
  setPattern: (p: Pattern) => void;
  setRibbonColor: (color: string) => void;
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
  const cloth = new THREE.MeshToonMaterial({ ...pushed, color: 0x8da2c8 });
  /** Something soft, with a line around its middle. */
  const softGift = new THREE.Group().add(new THREE.Mesh(new THREE.BufferGeometry(), cloth), new THREE.LineLoop(new THREE.BufferGeometry(), line));
  const string = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshToonMaterial({ color: 0xf2c14e, gradientMap: pushed.gradientMap }));
  // Its edges are dark triangles instead of lines, so it is not pushed back: that would let the lines of the paper through.
  const satin = [0, 1].map(() => new THREE.MeshToonMaterial({ gradientMap: pushed.gradientMap, side: THREE.DoubleSide }));
  const ribbonColor = new THREE.Color();
  const ribbon = new THREE.Mesh(new THREE.BufferGeometry(), [...satin, new THREE.MeshBasicMaterial({ color: INK, side: THREE.DoubleSide })]);
  ribbon.frustumCulled = false;
  const gift = new THREE.Group().add(boxGift, turnedGift, softGift, string);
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

  const soften = (size: P3) => {
    const [body, ring] = softGift.children as THREE.Mesh[];
    for (const old of [body, ring]) old.geometry.dispose();
    body.geometry = new THREE.SphereGeometry(1, 64, 40);
    const pos = body.geometry.getAttribute('position');
    for (let i = 0; i < pos.count; i++) pos.setXYZ(i, ...softForm([pos.getX(i), pos.getY(i), pos.getZ(i)], size));
    body.geometry.computeVertexNormals();
    ring.geometry = new THREE.BufferGeometry().setFromPoints(
      Array.from({ length: 96 }, (_, i) => new THREE.Vector3(...softForm([Math.cos((i * Math.PI) / 48), 0, Math.sin((i * Math.PI) / 48)], size))));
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
  root.add(gift, ribbon, ...stickers, ...meshes);

  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 2000);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enablePan = false;
  // On a phone, swiping up or down scrolls the page; sideways turns the box and a pinch zooms.
  renderer.domElement.style.touchAction = 'pan-y';
  controls.minZoom = 0.6;
  controls.maxZoom = 6;

  let sheet: Sheet | null = null;
  let wrap: Wrap | null = null;
  /** How far everything has got, and how far the paper: it stays finished while the ribbon is tied. */
  let all = 0;
  let progress = 0;
  let faces: { part: Part; at: P2 }[] = [];
  /** Drawn from one moment on, until another. */
  let edges: { part: Part; at: P2; from: number; until: number }[] = [];
  let frame = 0;
  const render = () => {
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      renderer.render(scene, camera);
    });
  };
  controls.addEventListener('change', render);
  // A phone may take the graphics away from an app in the background. Once they are back, nothing is drawn until something asks for it.
  renderer.domElement.addEventListener('webglcontextrestored', render);

  /** Wide enough for the flat sheet at first, then closing in on the gift. */
  const fit = () => {
    if (!wrap) return;
    const { clientWidth: w, clientHeight: h } = host;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    // On a tiny gift the bow is the bigger of the two.
    const giftDiag = Math.max(Math.hypot(...wrap.size), wrap.ribbon ? wrap.ribbon.span * 1.2 + wrap.size[1] : 0) * root.scale.x;
    const flat = 1 - THREE.MathUtils.smoothstep(progress, ...(wrap.closeIn ?? [1, 4]));
    const { loose = 0, close = 0 } = wrap.ribbon ? { loose: wrap.ribbon.loose(all), close: wrap.ribbon.close(all) } : {};
    const open = THREE.MathUtils.lerp(giftDiag * (1.35 + loose), SIZE * 1.12, flat);
    const need = THREE.MathUtils.lerp(open, (wrap.ribbon?.room(all) ?? 0) * root.scale.x, close);
    const aspect = w / h;
    // A soft gift waits beside the paper until it goes in. Seen from HOME, this is how far to the left it reaches.
    const [across, , along] = wrap.soft ?? [0, 0, 0];
    const beside = wrap.soft ? ((wrap.pose(progress).z ?? 0) + along / 2) * 0.58 + (across / 2) * 0.82 : 0;
    const viewH = Math.max(need, need / aspect, (2.1 * beside * root.scale.x) / aspect);
    camera.top = viewH / 2;
    camera.bottom = -viewH / 2;
    camera.left = (-viewH * aspect) / 2;
    camera.right = (viewH * aspect) / 2;
    camera.updateProjectionMatrix();
    render();
  };

  /** The two halves of the ribbon are lighter and darker while they are tied. */
  const shade = () => {
    const by = wrap?.ribbon?.shade(all) ?? 0;
    satin[0].color.copy(ribbonColor).lerp(new THREE.Color(0xffffff), 0.45 * by);
    satin[1].color.copy(ribbonColor).lerp(new THREE.Color(INK), 0.42 * by);
  };

  /** Ties the ribbon around the finished gift, which is tipped up when the ribbon turns underneath, and turned to show the knot. */
  const tie = () => {
    const view = wrap?.ribbon;
    const { points, kinds } = view?.mesh(all) ?? { points: [], kinds: [] };
    ribbon.geometry.dispose();
    ribbon.geometry = new THREE.BufferGeometry();
    const order = ribbon.material.map((_, m) => kinds.flatMap((kind, i) => (kind === m ? points.slice(3 * i, 3 * i + 3) : [])));
    ribbon.visible = points.length > 0;
    if (ribbon.visible) {
      ribbon.geometry.setAttribute('position', new THREE.Float32BufferAttribute(order.flat(2), 3));
      ribbon.geometry.computeVertexNormals();
      let from = 0;
      order.forEach((of, m) => {
        ribbon.geometry.addGroup(from, of.length, m);
        from += of.length;
      });
    }
    shade();
    const middle = new THREE.Vector3(0, (wrap?.size[1] ?? 0) / 2, 0);
    const target = middle.clone().multiplyScalar(root.scale.x);
    root.quaternion.setFromAxisAngle(new THREE.Vector3(1, 0, 0), -(view?.tip(all) ?? 0));
    const close = view?.close(all) ?? 0;
    if (view && close > 0) {
      const [a, v, n, origin] = [view.knot.a, view.knot.v, view.knot.n, view.knot.origin].map((p) => new THREE.Vector3(...p));
      // Seen from HOME: to the right, up, and towards the viewer.
      const toward = HOME.clone().normalize();
      const right = new THREE.Vector3(0, 1, 0).cross(toward).normalize();
      const up = toward.clone().cross(right);
      const out = toward.clone().multiplyScalar(Math.cos(view.knot.raised)).addScaledVector(up, Math.sin(view.knot.raised));
      const facing = new THREE.Matrix4().makeBasis(right, out, right.clone().cross(out)).multiply(new THREE.Matrix4().makeBasis(a, n, v).transpose());
      root.quaternion.slerp(new THREE.Quaternion().setFromRotationMatrix(facing), close);
      middle.lerp(origin.addScaledVector(n, view.span * 0.12), close);
    }
    // What is looked at stays in the middle of the view.
    root.position.copy(target).sub(middle.multiplyScalar(root.scale.x).applyQuaternion(root.quaternion));
  };

  const refold = () => {
    if (!sheet || !wrap) return;
    progress = wrap.ribbon?.paper(all) ?? all;
    tie();
    const lines = edges.filter(({ from, until }) => progress >= from && progress < until);
    for (const [geometry, points] of [[paper, faces], [creases, lines]] as const) {
      const pos = geometry.getAttribute('position') as THREE.BufferAttribute;
      points.forEach(({ part, at }, i) => pos.setXYZ(i, ...part.at(at, progress)));
      pos.needsUpdate = true;
    }
    creases.setDrawRange(0, lines.length);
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
      sticker.position.set(x, y, (i ? -1 : 1) * (length / 2 + (wrap?.sticker?.out ?? 0) + (1 - shown) * length * 0.4));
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
      boxGift.visible = !w.turned && !w.soft;
      softGift.visible = !!w.soft;
      if (w.soft) soften(w.soft);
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
      for (const part of w.parts) {
        const draw = (lines: [P2, P2][] = [], from = -Infinity, until = Infinity) => edges.push(...lines.flat().map((at) => ({ part, at, from, until })));
        draw(part.covered?.lines, undefined, part.covered?.from);
        draw(part.lines);
        draw(part.formed?.lines, part.formed?.from);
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
    setRibbonColor(color) {
      ribbonColor.set(color);
      shade();
      render();
    },
    setProgress(p) {
      all = p;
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

export default function Scene({ sheet, wrap, pattern, ribbonColor, progress }: Props) {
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
  useEffect(() => api.current?.setRibbonColor(ribbonColor), [ribbonColor]);
  useEffect(() => api.current?.setProgress(progress), [progress]);

  return (
    <div className="scene" ref={host}>
      {failed && <p className="scene-failed">The 3D view needs WebGL, which this browser has turned off. The cutting plan below still works.</p>}
      <button type="button" className="scene-reset" onClick={() => api.current?.reset()}>Reset view</button>
    </div>
  );
}
