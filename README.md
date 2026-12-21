# Gift Wrapper

Type in the size of a box or a cylinder and get the sheet of wrapping paper it needs, where to cut it from the roll, and a 3D view that folds it step by step.

**Try it: https://18ivan18.github.io/gift-wrapper/**

![A box being wrapped in striped paper, with its measurements and the sheet to cut](docs/screenshot.png)

The address bar always holds a link to the gift you typed in, for example `?shape=cylinder&diameter=5&height=60&pattern=dots`. **Copy link** copies it.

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

For a cylinder, the ends are closed with small pleats, about 1.3 cm wide (at least 6 and at most 96 of them), and the sheet is:

- around it: `π × diameter + seam overlap`
- along it: `height + 2 × flap`, where `flap = diameter / 2 + end overlap`, capped at the far edge of the round end

The 3D view folds the cylinder as a tube with one flat side per pleat, so the paper only bends at creases and never stretches. Tubes thinner than about 9 cm are drawn with 24 sides to look round, so they show more pleats than you need to fold; the step text and the cutting plan give the real number.

- `src/lib/sheet.ts`: the paper calculator
- `src/lib/fold.ts` (box) and `src/lib/roll.ts` (cylinder): the fold lines, and where the paper is at every moment
- `src/lib/wrap.ts`: what the views need to know about either shape
- `src/lib/form.ts`: the sizes to ask for, their limits and starting values
- `src/lib/link.ts`: reading and writing the shareable link
- `src/components/`: the 3D scene, cutting plan and step slider
