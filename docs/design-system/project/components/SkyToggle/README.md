# Sky toggle

A 120 x 30 painted sky in the UUI bar (its **Clock**) that shows the time of day and changes it, and opens the Schedule drawer.

Code: `theme/SkyToggle.tsx`, `SkyScene.tsx`, `skyLook.ts`, `sky.ts`, `skyToggle.scss`.

## Anatomy

- **Left button**: a sun or a moon (with its phase, from the real date). Pressing it steps to the next time of day **that is on** (Dawn, Day, Dusk, Night, skipping any that are off) and **locks** it. With only one on there is nothing to step to: the button is dimmed and says so.
- **Middle button**: the time and the date ("11:40 AM", "OCT 10"), dimmed while locked. Pressing it returns to following the clock (with two or more times of day on the app follows the day bar; with one it uses that one).
- **Schedule toggle** (the UUI bar's Clock only, the shell round): a calendar at the right end, in the sky's text colour, that opens the **Schedule drawer** (and closes UUI's); while it is open it is ringed in that colour. The time steps left to make room.
- **The sky** behind both is painted per zone from the zone's hues: dawn and dusk are gradients of the theme hue, the day sky is the accent colour, the night sky the darkest theme shade; the sun, a moon, stars and two flat clouds are drawn on it. Only the text is a real part of the buttons.

## Tokens

The sky uses `accent` (Day), the theme hue's shades (Dawn, Dusk, Night) and white clouds at 30 to 55%. The time text is the accent hue, moved from the lightness the zone wants until it reads (4.5:1) against every colour of the sky behind it, on the rows the two lines are drawn on (4 to 26 of the 30: `TEXT_TOP` and `TEXT_BOTTOM` in `skyLook.ts`; the date is 11px, the floor); if a bright accent leaves no such colour, the dusk sky is held darker until one does. The audit covers it (`sky-text`). The same sky is the header of each card in the [theme settings panel](../ThemeSettings/README.md), scaled up to the card's width; a time of day that is off there is painted from the theme hue alone at 45% of the saturation, and its text is fitted to that sky (`sky-text-off`).

## Don't

- Don't read the toggle's art as the app's palette; it is an illustration of the zone.
- Don't hide the lock state: a locked zone dims the time and says so in the button's label ("Locked to Day. Follow the clock").
