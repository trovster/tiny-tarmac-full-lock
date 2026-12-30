# Tiny Tarmac: Full Lock artwork

The tagline is **Turn right to go left.** and the brand background is shale brown, `#4a2616` (the page, splash, theme colour and icons). All the Two Wheels games share that brown, and the chequered flag. Full Lock's own colour is pale green, `#a5e08c`.

```sh
npm run artwork      # needs Chrome or Playwright's headless Chromium (CHROME_BIN to point elsewhere), and Pillow for the launch images
```

- **Logo:** `public/assets/ui/logo.webp`, drawn from `src/ui/logo.ts`. Tiny Tarmac's road-sign slabs, with the icon's bike where the truck usually is, the chequered flag beside it, and a plate with the game's name in its own colour. The splash in `index.html` shows it with a loading bar under it; if the shape changes, update its `aspect-ratio`.
- **App icons:** `favicon-32.png`, `apple-touch-icon.png`, `icon-192.png` and `icon-512.png` in `public/assets/ui/`. A speedway bike with its rider's boot out, dirt off the back wheel, and the flag, square and full-bleed, because iOS and Android round the corners themselves.
- **Artwork:** `brand/artwork.webp` (2400 × 1200), without the logo, for the game's page on games.trovster.com, whose logo covers the left of it. The real game: the first bend of The Big Bowl on the last lap, with the bikes posed.
- **Social card:** `public/assets/img/og-image.jpg` (1200 × 630). The same bend, with the logo beside it.
- **iOS launch images:** `scripts/startup-images.py`. Not committed: the deploy workflow makes them before the build.

The script starts its own dev server. The bend, the bikes and the camera for each picture are in step 3 of `scripts/artwork.mjs`.
