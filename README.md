# Gift Wrapper

Type in the size of a box and get the sheet of wrapping paper it needs, where to cut it from the roll, and a 3D view that folds it step by step.

**Try it: https://18ivan18.github.io/gift-wrapper/**

![A box being wrapped in striped paper, with its measurements and the sheet to cut](docs/screenshot.png)

## Run it

    npm install
    npm run dev     # http://localhost:4321/gift-wrapper
    npm test

Built with Astro, React and three.js, with no backend. Every push to `main` is tested and deployed to GitHub Pages.

## How it works

For a box lying on its `length × width` face, with `width ≥ height`, the sheet is:

- around the box: `2 × (width + height) + seam overlap`
- along the box: `length + 2 × flap`, where `flap = height / 2 + end overlap`

The flap is capped at `width / 2`, where the corner folds would collide, and at `height`. The app compares wrapping along each of the three sides and picks the one that uses the least roll.

- `src/lib/sheet.ts`: the paper calculator
- `src/lib/fold.ts`: the fold lines, and where the paper is at every moment of the folding
- `src/components/`: the 3D scene, cutting plan and step slider
