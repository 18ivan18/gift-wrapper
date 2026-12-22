// What a phone needs to know to put the page on its home screen.
import { BASE, FROM_ICON } from '../lib/app';

const icon = (name: string, size: number, purpose: 'any' | 'maskable') => ({ src: `${BASE}icons/${name}.png`, sizes: `${size}x${size}`, type: 'image/png', purpose });

export const GET = () => Response.json({
  id: BASE,
  name: 'Gift Wrapper',
  short_name: 'Gift Wrap',
  description: 'Works out the sheet of wrapping paper a gift needs, and shows how to fold it.',
  lang: 'en',
  start_url: BASE + FROM_ICON,
  scope: BASE,
  display: 'standalone',
  // There is no dark version of these two: they colour the moment before the page shows. From then on its own theme-color counts.
  background_color: '#f4ecdc',
  theme_color: '#f4ecdc',
  icons: [icon('icon-192', 192, 'any'), icon('icon-512', 512, 'any'), icon('maskable-512', 512, 'maskable')],
});
