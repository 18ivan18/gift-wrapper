# Gift Wrap

Type in a box (x, y, z) and get the sheet of wrapping paper it needs, where to cut it from the roll, and a 3D view that folds it step by step.

    npm install
    npm run dev        # http://localhost:4321
    npm test
    npm run typecheck

Astro + React + three.js, no backend.

- `src/lib/sheet.ts`: the paper calculator. Takes three numbers, returns the possible sheets, best first.
- `src/lib/fold.ts`: the fold lines, and where every point of the sheet is at each moment of the folding.
- `src/components/Scene.tsx`: draws that in 3D. `CutPlan.tsx` draws it flat, `Steps.tsx` is the slider.

## The maths

For a box lying on its `length × width` face, with `width ≥ height`:

- around the box: `2 (width + height) + seam overlap`
- along the box: `length + 2 × flap`, with `flap = height / 2 + end overlap`

The flap is never deeper than `width / 2`, where the 45° folds from the two sides would collide, nor than `height`, where it would stick out past the end. So a square end gets no overlap: its flaps just meet.

The tube can run along any of the three sides. The best sheet is the one that uses the least roll.

The folding is exact at every finished step. In between, the corner triangles are approximated, since real paper bends there.
