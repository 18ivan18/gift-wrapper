// Wrapping paper prints, drawn on a small tile that repeats. `size` is the tile's side in cm.
export interface Pattern {
  id: string;
  name: string;
  size: number;
  base: string;
  draw: (ctx: CanvasRenderingContext2D, n: number) => void;
}

const dot = (ctx: CanvasRenderingContext2D, x: number, y: number, r: number) => {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
};

export const PATTERNS: Pattern[] = [
  {
    id: 'stripes', name: 'Stripes', size: 4, base: '#d9574a',
    draw: (ctx, n) => { ctx.fillStyle = '#fbf0dd'; ctx.fillRect(0, 0, n * 0.35, n); },
  },
  {
    id: 'dots', name: 'Dots', size: 4, base: '#2f8f7f',
    draw: (ctx, n) => { ctx.fillStyle = '#fbf0dd'; dot(ctx, n / 4, n / 4, n * 0.12); dot(ctx, (n * 3) / 4, (n * 3) / 4, n * 0.12); },
  },
  {
    id: 'checks', name: 'Checks', size: 5, base: '#fbf0dd',
    draw: (ctx, n) => {
      ctx.fillStyle = 'rgba(54, 98, 160, 0.55)';
      ctx.fillRect(0, 0, n / 2, n);
      ctx.fillRect(0, 0, n, n / 2);
    },
  },
  { id: 'kraft', name: 'Kraft', size: 5, base: '#c9a06c', draw: () => {} },
];

export function tile(p: Pattern, n = 128): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = p.base;
  ctx.fillRect(0, 0, n, n);
  p.draw(ctx, n);
  return canvas;
}
