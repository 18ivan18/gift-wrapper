# Gift Wrapper

Type in the size of a box, a cylinder, a bottle or something soft and get the sheet of wrapping paper it needs, where to cut it from the roll, and a 3D view that folds it step by step.

**Try it: https://18ivan18.github.io/gift-wrapper/**

![A box being wrapped in striped paper, with its measurements and the sheet to cut](docs/screenshot.png)

The address bar always holds a link to the gift you typed in, for example `?shape=cylinder&diameter=5&height=60&pattern=dots`. **Copy link** copies it. A way to wrap it other than the best one is in the link too: `tube=20` or `way=diagonal` for a box, `way=box` or `way=pouch` for something soft. A ribbon is `ribbon=cross`, `band` or `neck`, with `ribboncolor=red`, `cream` or `navy` if it is not gold.

**Add another gift** starts a list: every gift has its own shape, sizes, way to wrap it, ribbon and number of the same, and all share the roll, its pattern and the overlaps. The page then says how much roll and ribbon to buy, and draws all sheets on the roll so that they waste little of it. A list can have up to 40 gifts, and its link looks like `?roll=60&gift=box_30x20x10&gift=cylinder_8x12_band-red_x3&show=2`: shape, sizes, a way to wrap it if it is not the best one, the ribbon, and how many.

## On your phone

After the first visit it also works without a network. To open it like an app, add it to the home screen:

- iPhone: open it in Safari, then Share, **Add to Home Screen**. Open it from the icon once while you are online, as iPhones keep an app's files apart from Safari's.
- Android: open it in Chrome, then the menu, **Add to Home screen** or **Install app**.

Opened from its icon, it starts with the gifts you last changed on that device. A link always shows what is in the link, and just looking at one does not replace your own gifts.

## Run it

    npm install
    npm run dev     # http://localhost:4321/gift-wrapper
    npm test
    npm run build && npm run preview     # the real thing, offline too: http://localhost:4400/gift-wrapper

Built with Astro, React and three.js, with no backend. Every push to `main` is tested and deployed to GitHub Pages.

## How it works

For a box lying on its `length × width` face, with `width ≥ height`, the sheet is:

- around the box: `2 × (width + height) + seam overlap`
- along the box: `length + 2 × flap`, where `flap = height / 2 + end overlap`

The flap is capped at `width / 2`, where the corner folds would collide, and at `height`. The app compares wrapping along each of the three sides and picks the one that uses the least roll.

A box can also be wrapped diagonally: it lies turned on the sheet, on its largest side, and the four corners of the paper fold in over it. For a box of `length ≥ width ≥ height`, turned by an angle of up to 45°, the sheet is:

- one side: `length × cos + width × sin + 2 × height × cos + seam overlap`
- the other: `length × sin + width × cos + 2 × height × cos + seam overlap`

With that the paper reaches the top edge of every side. The corners also meet on the top from the angle where the box's diagonal runs along the sheet, up to 45°, where the sheet is a square of `(length + width + 2 × height) / √2 + seam overlap`. Between those two angles the sheet is never smaller than at both of them, so the app takes the better of the two. The edges on the top overlap by the seam overlap; the end overlap is not used. A test checks on many sizes of box that this covers everything and that a smaller sheet does not.

Diagonal is harder to fold, so it is never the recommended way. It does not help on a narrow roll either: one of the tubes always fits on a narrower one. What it can save is length of roll, when the way around the box is just too long to lie across it. A 30 × 20 × 10 cm box on a 60 cm roll takes 51.5 cm of it instead of 62. It is not offered when a corner would reach past the far edge of the top, as on long, thin boxes.

For a cylinder, the ends are closed with small pleats, about 1.3 cm wide (at least 6 and at most 96 of them), and the sheet is:

- around it: `π × diameter + seam overlap`
- along it: `height + 2 × flap`, where `flap = diameter / 2 + end overlap`, capped at the far edge of the round end

The 3D view folds the cylinder as a tube with one flat side per pleat, so the paper only bends at creases and never stretches. Tubes thinner than about 9 cm are drawn with 24 sides to look round, so they show more pleats than you need to fold; the step text and the cutting plan give the real number.

A bottle is rolled up like a cylinder and pleated only at its base. Then it is stood up and the paper above the shoulder is gathered around the neck and tied. The sheet is:

- around it: `π × diameter + seam overlap`
- along it: `flap + outline + ruffle`

The `flap` is that of a cylinder. The `outline` is the way up the side of the bottle and over its shoulder, because the paper has to follow it down to the neck: about 1 cm more than the height for a wine bottle. The `ruffle` is what stays loose above the top: two thirds of the diameter, between 3 and 10 cm. The shoulder and the neck are not asked for, since they change the paper only by about a centimetre on everyday bottles. The app takes the proportions of a wine bottle: a neck of 27% of the height and 38% of the diameter.

Rolling and pleating a bottle use the cylinder's exact folds. The gather is approximate, as real paper crumples there: every second edge of the tube moves in to the neck and the others fold out, which keeps the width of the paper and never stretches its length; only the outer folds come out a little too short.

Something soft, like a sweater, a scarf or a plush toy, goes into a paper pouch or into a box. As a rule of thumb the app recommends the pouch when the gift is at most a third as thick as it is wide, since thicker things make a lumpy pouch. The box it suggests is 1 cm bigger each way, rounded up to whole centimetres, and is wrapped like any other box.

The pouch is an envelope from one sheet: fold both sides over into a flat tube with a seam at the back, fold the bottom up and tape it, slide the gift in and fold the top over. The empty pouch is `width + thickness + 2 cm` wide and `length + thickness + 2 cm` long: two layers of that width go around the gift, each end closes at half its thickness, and the 2 cm are room to slide it in. The sheet is:

- around it: `2 × pouch width + seam overlap`
- along it: `pouch length + 2 × fold`, where `fold = 3 cm + end overlap`, at most half the pouch

Folding the empty pouch is exact. The bulge of the filled one is approximate: the paper keeps its width, and its length along the middle, but comes out too short near the corners, where real paper crumples.

A ribbon is optional, and is tied in extra steps after the paper. The piece to cut is the way around the finished gift plus an allowance for the bow, rounded up to 5 cm:

- cross on a box: `2 × (length + height) + 2 × (width + height)`, once around each way
- band on a box: once around the shorter way
- band on a cylinder: `π × diameter`; a cross adds `2 × (height + diameter)`
- on a pouch: `2 × pouch width`; a cross adds `2 × pouch length`
- on a bottle: once around the gathered neck
- the bow: `4 × its span + 14 × the ribbon's width`, where the span is `0.6 × √(length × width)` of the side it sits on, between 5 and 30 cm

The two loops take about 2.4 spans and the tails 0.8 each; the rest is for the knots, which take more of a wide ribbon. The 3D view ties the bow as you would: the ends go around the gift, cross, tuck under, and make two loops, one pushed through under the other. It moves in close for that, and shows the two halves of the ribbon in a light and a dark shade until the bow is done. The ribbon keeps its real length all the time, and a test checks that it is enough for the bow that is drawn. How it moves is laid out by hand, not simulated, so a real ribbon will crease and twist in its own way.

With several gifts, the sheets are laid out on one roll. They may be turned by 90°, and every cut goes straight from edge to edge of the paper in hand. The app puts the pieces down one by one, each where it makes the roll longest by the least, and tries this in thousands of orders, mostly small changes to the best one so far. That takes a few milliseconds. One piece after another, as each would be cut on its own, is one of the tries, so the result is never longer than that; on made-up lists of 5 to 40 everyday gifts it was 11 to 14% shorter on average. It is a good layout, not always the best possible one. Sides are rounded up to whole millimetres first.

The app does not change how a gift is wrapped to make the list shorter, as the 3D view would then change whenever another gift does. Instead, each way to wrap a gift shows what the whole list would take with it.

To work offline, a service worker keeps all files of a build on the device. The page always opens from there, and the browser then looks for a new version in the background: it is fetched whole, checked against the hashes from its build, and shown the next time the page is opened. An app that is never closed looks again whenever you come back to it, and moves on to a new version after an hour in the background.

- `src/lib/sheet.ts`: the paper calculator
- `src/lib/fold.ts` (box), `src/lib/diagonal.ts` (box, diagonally), `src/lib/roll.ts` (cylinder), `src/lib/bottle.ts` (bottle, on top of the cylinder) and `src/lib/pouch.ts` (soft): the fold lines, and where the paper is at every moment
- `src/lib/ribbon.ts`: the ribbon's length, and its way around the gift
- `src/lib/tie.ts`: the knot and the bow, from crossing the ends to trimming them
- `src/lib/ways.ts`: the ways to wrap each shape, best first
- `src/lib/wrap.ts`: what the views need to know about any shape
- `src/lib/form.ts`: the sizes to ask for, their limits and starting values, and each shape's calculator
- `src/lib/gifts.ts`: a list of gifts, and what to buy for it
- `src/lib/pack.ts`: laying out sheets on one roll
- `src/lib/link.ts`: reading and writing the shareable link
- `src/sw.js`: the service worker; `offline.mjs` gives it the list of files at the end of a build, and `src/lib/offline.ts` starts it
- `src/lib/app.ts` and `src/pages/manifest.webmanifest.ts`: opening it from the home screen
- `src/components/`: the 3D scene, cutting plans, list of gifts and step slider
