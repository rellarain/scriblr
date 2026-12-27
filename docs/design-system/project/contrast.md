# Contrast

Generated from `frontend/src/theme/contrastAudit.ts` by `npm run design-system`; the test `contrastAudit.test.ts` keeps every row at or above its threshold.

Text is held to **4.5:1** (WCAG 2.1 AA); icons and the edges of controls to **3:1**; large text (24px, or 18.66px bold) to 3:1. The theme moves a colour's lightness only as far as its hue needs, so a ratio below holds for **every hue** a user can pick, not just the defaults.

Each cell is the ratio at the default hues (theme 330, accent 32, alert 200) and, in brackets, the worst ratio over a 30-degree grid of all three palette hues (and every 5 degrees of a level colour).

## Theme surfaces

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Ink on surface-base | 3:1 | 12.6 (12.4) | 13.9 (13.7) | 9.7 (9.7) | 10.7 (9.9) |
| Muted ink on surface-base | 4.5:1 | 12.6 (12.4) | 13.9 (13.7) | 8.2 (8.2) | 9.0 (8.4) |
| Faint ink on surface-base | 4.5:1 | 12.6 (12.4) | 13.9 (13.7) | 7.4 (7.4) | 8.1 (7.5) |
| Ink on surface-base under a recess | 3:1 | 8.2 (8.0) | 9.0 (8.8) | 13.9 (13.9) | 14.7 (14.0) |
| Muted ink on surface-base under a recess | 4.5:1 | 8.2 (8.0) | 9.0 (8.8) | 11.6 (11.6) | 12.2 (11.7) |
| Faint ink on surface-base under a recess | 4.5:1 | 8.2 (8.0) | 9.0 (8.8) | 10.3 (10.3) | 10.8 (10.4) |
| Ink on surface-side | 3:1 | 11.2 (11.1) | 12.4 (12.1) | 11.2 (11.2) | 12.4 (11.7) |
| Muted ink on surface-side | 4.5:1 | 11.2 (11.1) | 12.4 (12.1) | 9.4 (9.4) | 10.4 (9.8) |
| Faint ink on surface-side | 4.5:1 | 11.2 (11.1) | 12.4 (12.1) | 8.4 (8.4) | 9.2 (8.8) |
| Ink on surface-side under a recess | 3:1 | 7.3 (7.3) | 8.0 (7.9) | 15.1 (15.1) | 15.9 (15.4) |
| Muted ink on surface-side under a recess | 4.5:1 | 7.3 (7.3) | 8.0 (7.9) | 12.5 (12.5) | 13.1 (12.7) |
| Faint ink on surface-side under a recess | 4.5:1 | 7.3 (7.3) | 8.0 (7.9) | 11.0 (11.0) | 11.6 (11.3) |
| Ink on surface-deep | 3:1 | 9.4 (9.3) | 10.3 (9.9) | 13.7 (13.5) | 15.1 (14.7) |
| Muted ink on surface-deep | 4.5:1 | 9.4 (9.3) | 10.3 (9.9) | 11.4 (11.2) | 12.5 (12.1) |
| Faint ink on surface-deep | 4.5:1 | 9.4 (9.3) | 10.3 (9.9) | 10.1 (10.0) | 11.1 (10.8) |
| Ink on surface-deep under a recess | 3:1 | 6.2 (6.2) | 6.8 (6.5) | 16.8 (16.6) | 17.6 (17.4) |
| Muted ink on surface-deep under a recess | 4.5:1 | 6.2 (6.2) | 6.8 (6.5) | 13.8 (13.6) | 14.4 (14.2) |
| Faint ink on surface-deep under a recess | 4.5:1 | 6.2 (6.2) | 6.8 (6.5) | 12.1 (12.0) | 12.6 (12.5) |
| Ink on surface-deeper | 3:1 | 6.8 (6.8) | 7.4 (6.8) | 16.4 (15.8) | 16.3 (15.9) |
| Muted ink on surface-deeper | 4.5:1 | 6.8 (6.8) | 7.4 (6.8) | 13.4 (13.0) | 13.4 (13.1) |
| Faint ink on surface-deeper | 4.5:1 | 6.8 (6.8) | 7.4 (6.8) | 11.8 (11.5) | 11.8 (11.5) |
| Ink on surface-deeper under a recess | 3:1 | 4.6 (4.6) | 5.0 (4.6) | 18.4 (18.0) | 18.3 (18.1) |
| Muted ink on surface-deeper under a recess | 4.5:1 | 4.6 (4.6) | 5.0 (4.6) | 14.9 (14.7) | 14.9 (14.7) |
| Faint ink on surface-deeper under a recess | 4.5:1 | 4.6 (4.6) | 5.0 (4.6) | 13.1 (12.9) | 13.0 (12.9) |
| Ink on surface-sidebar-1 | 3:1 | 7.5 (7.5) | 8.2 (7.7) | 7.8 (7.4) | 8.6 (7.6) |
| Muted ink on surface-sidebar-1 | 4.5:1 | 7.5 (7.5) | 8.2 (7.7) | 6.7 (6.3) | 7.3 (6.5) |
| Faint ink on surface-sidebar-1 | 4.5:1 | 7.5 (7.5) | 8.2 (7.7) | 6.1 (5.8) | 6.6 (6.0) |
| Ink on surface-sidebar-1 under a recess | 3:1 | 5.1 (5.1) | 5.5 (5.2) | 12.3 (11.8) | 12.9 (12.0) |
| Muted ink on surface-sidebar-1 under a recess | 4.5:1 | 5.1 (5.1) | 5.5 (5.2) | 10.2 (9.9) | 10.8 (10.1) |
| Faint ink on surface-sidebar-1 under a recess | 4.5:1 | 5.1 (5.1) | 5.5 (5.2) | 9.1 (8.8) | 9.6 (9.0) |
| Ink on surface-sidebar-2 | 3:1 | 9.7 (9.6) | 10.6 (10.2) | 13.3 (13.1) | 14.7 (14.1) |
| Muted ink on surface-sidebar-2 | 4.5:1 | 9.7 (9.6) | 10.6 (10.2) | 11.0 (10.9) | 12.1 (11.7) |
| Faint ink on surface-sidebar-2 | 4.5:1 | 9.7 (9.6) | 10.6 (10.2) | 9.8 (9.7) | 10.7 (10.4) |
| Ink on surface-sidebar-2 under a recess | 3:1 | 6.4 (6.4) | 7.0 (6.7) | 16.5 (16.4) | 17.4 (17.0) |
| Muted ink on surface-sidebar-2 under a recess | 4.5:1 | 6.4 (6.4) | 7.0 (6.7) | 13.5 (13.5) | 14.2 (13.9) |
| Faint ink on surface-sidebar-2 under a recess | 4.5:1 | 6.4 (6.4) | 7.0 (6.7) | 11.9 (11.9) | 12.5 (12.3) |
| Ink on surface-raised-a | 3:1 | 12.2 (12.1) | 13.5 (13.3) | 10.1 (10.1) | 11.1 (10.3) |
| Muted ink on surface-raised-a | 4.5:1 | 12.2 (12.1) | 13.5 (13.3) | 8.5 (8.5) | 9.4 (8.7) |
| Faint ink on surface-raised-a | 4.5:1 | 12.2 (12.1) | 13.5 (13.3) | 7.7 (7.7) | 8.4 (7.8) |
| Ink on surface-raised-a under a recess | 3:1 | 8.0 (7.8) | 8.7 (8.6) | 14.2 (14.2) | 15.0 (14.4) |
| Muted ink on surface-raised-a under a recess | 4.5:1 | 8.0 (7.8) | 8.7 (8.6) | 11.8 (11.8) | 12.4 (11.9) |
| Faint ink on surface-raised-a under a recess | 4.5:1 | 8.0 (7.8) | 8.7 (8.6) | 10.5 (10.5) | 11.0 (10.6) |
| Ink on surface-raised-b | 3:1 | 10.0 (9.9) | 11.0 (10.6) | 12.9 (12.7) | 14.2 (13.6) |
| Muted ink on surface-raised-b | 4.5:1 | 10.0 (9.9) | 11.0 (10.6) | 10.7 (10.6) | 11.8 (11.3) |
| Faint ink on surface-raised-b | 4.5:1 | 10.0 (9.9) | 11.0 (10.6) | 9.5 (9.5) | 10.4 (10.1) |
| Ink on surface-raised-b under a recess | 3:1 | 6.6 (6.5) | 7.2 (7.0) | 16.2 (16.2) | 17.1 (16.7) |
| Muted ink on surface-raised-b under a recess | 4.5:1 | 6.6 (6.5) | 7.2 (7.0) | 13.3 (13.3) | 14.0 (13.7) |
| Faint ink on surface-raised-b under a recess | 4.5:1 | 6.6 (6.5) | 7.2 (7.0) | 11.8 (11.7) | 12.3 (12.1) |
| Ink on surface-raised-active | 3:1 | 13.7 (13.4) | 15.1 (14.9) | 8.7 (8.5) | 9.6 (8.7) |
| Muted ink on surface-raised-active | 4.5:1 | 13.7 (13.4) | 15.1 (14.9) | 7.4 (7.3) | 8.1 (7.4) |
| Faint ink on surface-raised-active | 4.5:1 | 13.7 (13.4) | 15.1 (14.9) | 6.7 (6.6) | 7.3 (6.7) |
| Ink on surface-raised-active under a recess | 3:1 | 8.8 (8.7) | 9.7 (9.6) | 13.1 (12.9) | 13.8 (13.0) |
| Muted ink on surface-raised-active under a recess | 4.5:1 | 8.8 (8.7) | 9.7 (9.6) | 10.9 (10.7) | 11.5 (10.9) |
| Faint ink on surface-raised-active under a recess | 4.5:1 | 8.8 (8.7) | 9.7 (9.6) | 9.7 (9.6) | 10.2 (9.7) |
| Ink on surface-raised | 3:1 | 10.9 (10.8) | 12.0 (11.7) | 11.6 (11.6) | 12.8 (12.2) |
| Muted ink on surface-raised | 4.5:1 | 10.9 (10.8) | 12.0 (11.7) | 9.7 (9.7) | 10.7 (10.2) |
| Faint ink on surface-raised | 4.5:1 | 10.9 (10.8) | 12.0 (11.7) | 8.7 (8.7) | 9.5 (9.1) |
| Ink on surface-raised under a recess | 3:1 | 7.2 (7.1) | 7.8 (7.6) | 15.4 (15.4) | 16.2 (15.8) |
| Muted ink on surface-raised under a recess | 4.5:1 | 7.2 (7.1) | 7.8 (7.6) | 12.7 (12.7) | 13.3 (13.0) |
| Faint ink on surface-raised under a recess | 4.5:1 | 7.2 (7.1) | 7.8 (7.6) | 11.2 (11.2) | 11.7 (11.5) |

## Hover and pressed

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Ink on surface-base lifted 22% | 4.5:1 | 7.8 (7.7) | 8.5 (8.4) | 5.2 (5.2) | 5.6 (5.2) |
| Muted ink on surface-base lifted 22% | 4.5:1 | 7.8 (7.7) | 8.5 (8.4) | 4.6 (4.6) | 4.9 (4.6) |
| Ink on surface-deep lifted 22% | 4.5:1 | 6.0 (5.9) | 6.5 (6.2) | 6.8 (6.7) | 7.4 (7.2) |
| Muted ink on surface-deep lifted 22% | 4.5:1 | 6.0 (5.9) | 6.5 (6.2) | 5.9 (5.8) | 6.4 (6.2) |

## Fills

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Text on the accent | 4.5:1 | 4.6 (4.6) | 4.7 (4.6) | 9.5 (4.6) | 8.5 (4.8) |
| Text on the accent, hovered | 4.5:1 | 7.8 (7.8) | 8.3 (8.1) | 12.2 (7.6) | 11.4 (8.0) |
| Text on the dimmed accent | 4.5:1 | 9.0 (9.0) | 9.7 (9.5) | 12.3 (8.8) | 11.6 (9.7) |
| Text on the alert | 4.5:1 | 4.6 (4.7) | 4.7 (4.6) | 10.4 (4.7) | 9.6 (4.7) |
| Text on accent 2 | 4.5:1 | 4.6 (4.6) | 4.7 (4.6) | 9.5 (4.6) | 8.5 (4.8) |
| Text on accent 2, hovered | 4.5:1 | 7.8 (7.8) | 8.3 (8.1) | 12.2 (7.6) | 11.4 (8.0) |
| Alert message text on the alert | 4.5:1 | 4.6 (4.7) | 4.7 (4.6) | 10.4 (4.7) | 9.6 (4.7) |

## Paper

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Paper ink on paper | 4.5:1 | 14.3 (13.5) | 14.3 (13.0) | 12.6 (10.3) | 15.9 (14.2) |
| Paper ink2 on paper | 4.5:1 | 11.3 (10.2) | 11.3 (9.8) | 11.5 (9.3) | 14.5 (12.9) |
| Paper label on paper | 4.5:1 | 9.6 (8.1) | 10.1 (7.8) | 10.7 (8.7) | 13.5 (12.0) |
| Paper muted on paper | 4.5:1 | 9.6 (7.6) | 10.1 (6.8) | 10.2 (8.3) | 12.9 (11.4) |
| Paper placeholder on paper | 4.5:1 | 9.7 (7.6) | 10.0 (6.8) | 9.5 (7.7) | 12.0 (10.6) |
| Page muted text (ink at 88%) on paper | 4.5:1 | 10.5 (9.9) | 10.5 (9.6) | 10.2 (8.4) | 12.6 (11.3) |
| Paper ink on paper-soft | 4.5:1 | 13.6 (12.8) | 13.6 (12.6) | 12.0 (10.3) | 15.1 (13.7) |
| Paper ink2 on paper-soft | 4.5:1 | 10.7 (9.6) | 10.7 (9.5) | 10.9 (9.3) | 13.8 (12.5) |
| Paper label on paper-soft | 4.5:1 | 9.1 (7.7) | 9.6 (7.5) | 10.2 (8.7) | 12.8 (11.6) |
| Paper muted on paper-soft | 4.5:1 | 9.1 (7.4) | 9.6 (6.6) | 9.7 (8.3) | 12.2 (11.1) |
| Paper placeholder on paper-soft | 4.5:1 | 9.2 (7.3) | 9.5 (6.6) | 9.0 (7.7) | 11.4 (10.3) |
| Page muted text (ink at 88%) on paper-soft | 4.5:1 | 10.1 (9.4) | 10.1 (9.3) | 9.7 (8.4) | 12.0 (11.0) |
| Paper ink on page | 4.5:1 | 12.4 (10.8) | 12.1 (10.4) | 12.9 (9.3) | 15.1 (10.5) |
| Paper ink2 on page | 4.5:1 | 9.8 (8.6) | 9.5 (8.5) | 11.7 (8.6) | 13.8 (9.6) |
| Paper label on page | 4.5:1 | 8.3 (7.6) | 8.5 (7.3) | 10.9 (8.0) | 12.8 (9.0) |
| Paper muted on page | 4.5:1 | 8.3 (7.6) | 8.5 (7.2) | 10.4 (7.7) | 12.2 (8.7) |
| Paper placeholder on page | 4.5:1 | 8.4 (7.6) | 8.5 (7.2) | 9.7 (7.2) | 11.4 (8.1) |
| Page muted text (ink at 88%) on page | 4.5:1 | 9.3 (8.4) | 9.1 (8.1) | 10.3 (7.6) | 12.0 (8.5) |
| Paper ink on field | 4.5:1 | 11.8 (11.2) | 11.8 (10.7) | 14.2 (12.1) | 17.0 (15.5) |
| Paper ink2 on field | 4.5:1 | 9.3 (8.4) | 9.3 (8.1) | 12.9 (11.0) | 15.5 (14.1) |
| Paper label on field | 4.5:1 | 7.9 (6.6) | 8.3 (6.4) | 12.1 (10.2) | 14.4 (13.1) |
| Paper muted on field | 4.5:1 | 7.9 (6.3) | 8.3 (5.6) | 11.5 (9.7) | 13.7 (12.5) |
| Paper placeholder on field | 4.5:1 | 8.0 (6.3) | 8.3 (5.6) | 10.7 (9.0) | 12.8 (11.6) |
| Page muted text (ink at 88%) on field | 4.5:1 | 9.0 (8.4) | 9.0 (8.2) | 11.3 (9.7) | 13.3 (12.3) |
| Paper ink on field-deep | 4.5:1 | 6.9 (5.8) | 6.6 (5.3) | 10.9 (7.2) | 12.4 (8.4) |
| Paper ink2 on field-deep | 4.5:1 | 5.5 (4.6) | 5.2 (4.6) | 9.9 (6.7) | 11.3 (7.7) |
| Paper label on field-deep | 4.5:1 | 4.6 (4.6) | 4.6 (4.6) | 9.2 (6.3) | 10.6 (7.2) |
| Paper muted on field-deep | 4.5:1 | 4.6 (4.6) | 4.6 (4.6) | 8.8 (6.0) | 10.1 (6.9) |
| Paper placeholder on field-deep | 4.5:1 | 4.7 (4.6) | 4.6 (4.6) | 8.2 (5.6) | 9.4 (6.5) |
| Page muted text (ink at 88%) on field-deep | 4.5:1 | 5.7 (4.9) | 5.5 (4.6) | 8.8 (6.1) | 10.0 (6.9) |
| Paper ink on frame-1 | 4.5:1 | 11.7 (10.1) | 11.4 (9.7) | 12.4 (8.8) | 14.7 (10.0) |
| Paper ink2 on frame-1 | 4.5:1 | 9.3 (8.1) | 9.0 (8.1) | 11.3 (8.1) | 13.4 (9.2) |
| Paper label on frame-1 | 4.5:1 | 7.8 (7.3) | 8.0 (7.1) | 10.6 (7.6) | 12.5 (8.6) |
| Paper muted on frame-1 | 4.5:1 | 7.8 (7.3) | 8.0 (6.9) | 10.1 (7.3) | 11.9 (8.3) |
| Page muted text (ink at 88%) on frame-1 | 4.5:1 | 8.9 (7.9) | 8.7 (7.7) | 10.0 (7.3) | 11.7 (8.2) |
| Number badge ink on its recess, on frame-1 | 4.5:1 | 8.7 (7.5) | 8.4 (7.2) | 14.9 (11.8) | 16.6 (12.9) |
| Paper ink on frame-2 | 4.5:1 | 10.8 (9.2) | 10.4 (8.8) | 11.2 (7.6) | 13.3 (8.7) |
| Paper ink2 on frame-2 | 4.5:1 | 8.5 (7.4) | 8.2 (7.4) | 10.2 (7.0) | 12.1 (8.0) |
| Paper label on frame-2 | 4.5:1 | 7.2 (6.8) | 7.4 (6.7) | 9.5 (6.5) | 11.3 (7.5) |
| Paper muted on frame-2 | 4.5:1 | 7.2 (6.8) | 7.4 (6.6) | 9.1 (6.3) | 10.7 (7.2) |
| Page muted text (ink at 88%) on frame-2 | 4.5:1 | 8.3 (7.3) | 8.1 (7.0) | 9.1 (6.3) | 10.6 (7.2) |
| Paper ink on frame-3 | 4.5:1 | 9.9 (8.4) | 9.5 (7.9) | 10.4 (6.8) | 12.4 (8.0) |
| Paper ink2 on frame-3 | 4.5:1 | 7.8 (6.7) | 7.5 (6.7) | 9.5 (6.3) | 11.3 (7.3) |
| Paper label on frame-3 | 4.5:1 | 6.6 (6.4) | 6.7 (6.3) | 8.9 (5.9) | 10.5 (6.9) |
| Paper muted on frame-3 | 4.5:1 | 6.6 (6.4) | 6.7 (6.2) | 8.5 (5.7) | 10.0 (6.6) |
| Page muted text (ink at 88%) on frame-3 | 4.5:1 | 7.8 (6.8) | 7.5 (6.5) | 8.5 (5.7) | 10.0 (6.6) |
| Paper ink on frame-4 | 4.5:1 | 9.1 (7.6) | 8.7 (7.1) | 9.7 (6.2) | 11.5 (7.3) |
| Paper ink2 on frame-4 | 4.5:1 | 7.2 (6.1) | 6.8 (6.1) | 8.9 (5.7) | 10.5 (6.7) |
| Paper label on frame-4 | 4.5:1 | 6.1 (5.9) | 6.1 (5.9) | 8.3 (5.4) | 9.8 (6.3) |
| Paper muted on frame-4 | 4.5:1 | 6.1 (5.9) | 6.1 (5.9) | 7.9 (5.1) | 9.3 (6.0) |
| Page muted text (ink at 88%) on frame-4 | 4.5:1 | 7.2 (6.2) | 6.9 (5.9) | 7.9 (5.2) | 9.3 (6.1) |
| Paper ink on frame-5 | 4.5:1 | 8.3 (6.9) | 7.9 (6.3) | 9.0 (5.6) | 10.7 (6.7) |
| Paper ink2 on frame-5 | 4.5:1 | 6.5 (5.5) | 6.2 (5.5) | 8.2 (5.2) | 9.8 (6.1) |
| Paper label on frame-5 | 4.5:1 | 5.5 (5.5) | 5.6 (5.5) | 7.7 (4.9) | 9.1 (5.8) |
| Paper muted on frame-5 | 4.5:1 | 5.5 (5.5) | 5.6 (5.5) | 7.3 (4.7) | 8.7 (5.5) |
| Page muted text (ink at 88%) on frame-5 | 4.5:1 | 6.7 (5.7) | 6.4 (5.4) | 7.4 (4.8) | 8.7 (5.6) |
| Page error text on paper | 4.5:1 | 5.7 (5.6) | 5.9 (5.6) | 6.5 (4.6) | 7.6 (4.8) |
| Page error text on paper-soft | 4.5:1 | 5.4 (5.2) | 5.6 (5.2) | 6.2 (4.6) | 7.2 (4.6) |
| Page error text on page | 4.5:1 | 4.9 (4.8) | 4.9 (4.8) | 6.6 (4.7) | 7.2 (4.7) |
| Page error text on field | 4.5:1 | 4.7 (4.6) | 4.8 (4.6) | 7.3 (5.4) | 8.1 (5.2) |
| Page error text on frame-1 | 4.5:1 | 4.7 (4.6) | 4.7 (4.6) | 6.4 (4.6) | 7.0 (4.6) |
| Page text, selected: the accent at 30% over the paper | 4.5:1 | 10.2 (8.3) | 10.0 (7.2) | 7.0 (4.8) | 8.8 (7.0) |
| Page text, found: the accent at 26% over the paper | 4.5:1 | 10.7 (8.9) | 10.5 (7.9) | 7.6 (5.3) | 9.6 (7.7) |
| Page text, noted: the accent at 16% over the paper | 4.5:1 | 12.0 (10.6) | 11.9 (9.6) | 9.2 (6.8) | 11.8 (9.8) |
| Page text, flagged: the alert at 14% over the paper | 4.5:1 | 12.1 (10.6) | 12.0 (9.8) | 9.8 (6.9) | 12.3 (9.7) |
| Page text, placeholder: the accent at 12% over the paper | 4.5:1 | 12.5 (11.3) | 12.5 (10.4) | 10.0 (7.5) | 12.8 (10.8) |

## Preview page

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Preview page text, day tone | 4.5:1 | 12.1 (10.4) | 12.1 (10.4) | 12.1 (10.4) | 12.1 (10.4) |
| Preview page quiet text, day tone | 4.5:1 | 8.5 (7.2) | 8.5 (7.2) | 8.5 (7.2) | 8.5 (7.2) |
| Preview page text, found, day tone | 4.5:1 | 9.3 (8.2) | 9.2 (7.9) | 10.9 (9.7) | 10.7 (10.1) |
| Preview page text, noted, day tone | 4.5:1 | 10.3 (9.0) | 10.2 (9.7) | 11.3 (10.8) | 11.2 (10.3) |
| Preview page text, flagged, day tone | 4.5:1 | 10.4 (8.3) | 10.3 (7.9) | 11.4 (9.2) | 11.4 (9.2) |
| Preview page text, placeholder, day tone | 4.5:1 | 10.7 (9.3) | 10.6 (10.1) | 11.5 (10.7) | 11.4 (10.3) |
| Preview page text on a hovered sentence, day tone | 4.5:1 | 14.2 (12.3) | 14.2 (12.3) | 14.2 (12.3) | 14.2 (12.3) |
| Preview page quiet text on a hovered sentence, day tone | 4.5:1 | 10.1 (6.4) | 10.1 (6.4) | 10.1 (6.4) | 10.1 (6.4) |
| Preview page text on a selected sentence, day tone | 4.5:1 | 14.2 (10.3) | 14.2 (10.3) | 14.2 (10.3) | 14.2 (10.3) |
| Preview page quiet text on a selected sentence, day tone | 4.5:1 | 10.1 (5.4) | 10.1 (5.4) | 10.1 (5.4) | 10.1 (5.4) |
| Preview page text, night tone | 4.5:1 | 15.1 (10.5) | 15.1 (10.5) | 15.1 (10.5) | 15.1 (10.5) |
| Preview page quiet text, night tone | 4.5:1 | 12.2 (8.7) | 12.2 (8.7) | 12.2 (8.7) | 12.2 (8.7) |
| Preview page text, found, night tone | 4.5:1 | 11.3 (10.3) | 11.4 (7.8) | 8.8 (6.5) | 9.2 (7.4) |
| Preview page text, noted, night tone | 4.5:1 | 12.7 (10.4) | 12.8 (9.7) | 11.0 (8.7) | 11.2 (9.1) |
| Preview page text, flagged, night tone | 4.5:1 | 13.3 (7.9) | 13.4 (7.4) | 11.5 (7.0) | 11.6 (7.4) |
| Preview page text, placeholder, night tone | 4.5:1 | 13.3 (10.4) | 13.4 (10.6) | 12.0 (9.5) | 12.2 (9.4) |
| Preview page text on a hovered sentence, night tone | 4.5:1 | 9.0 (6.9) | 9.0 (6.9) | 9.0 (6.9) | 9.0 (6.9) |
| Preview page quiet text on a hovered sentence, night tone | 4.5:1 | 7.3 (5.5) | 7.3 (5.5) | 7.3 (5.5) | 7.3 (5.5) |
| Preview page text on a selected sentence, night tone | 4.5:1 | 6.8 (5.6) | 6.8 (5.6) | 6.8 (5.6) | 6.8 (5.6) |
| Preview page quiet text on a selected sentence, night tone | 4.5:1 | 5.5 (4.6) | 5.5 (4.6) | 5.5 (4.6) | 5.5 (4.6) |

## Reactions

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Like heart on its fill (S 30) | 3:1 | 3.2 (3.2) | 3.2 (3.2) | 5.3 (3.2) | 5.3 (3.2) |
| Like heart on its fill (S 62) | 3:1 | 3.3 (3.3) | 3.3 (3.3) | 4.9 (3.5) | 4.9 (3.5) |
| Like heart on its fill (S 96) | 3:1 | 3.3 (3.2) | 3.3 (3.2) | 4.4 (3.6) | 4.4 (3.6) |
| Dislike heart on its fill (S 26) | 3:1 | 3.3 (3.2) | 3.3 (3.2) | 6.1 (3.2) | 5.6 (3.3) |
| Dislike heart on its fill (S 58) | 3:1 | 3.3 (3.2) | 3.3 (3.2) | 5.7 (3.7) | 5.3 (3.8) |
| Dislike heart on its fill (S 92) | 3:1 | 3.3 (3.2) | 3.4 (3.2) | 5.2 (3.8) | 4.8 (4.0) |

## Level panels

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Level title on its fill | 4.5:1 | 7.4 (7.1) | 6.8 (6.6) | 6.8 (6.6) | 7.4 (6.8) |
| Level text on fill-1 | 4.5:1 | 8.5 (8.1) | 7.9 (7.7) | 7.9 (7.7) | 8.5 (7.8) |
| Muted level text (90%) on fill-1 | 4.5:1 | 7.2 (7.0) | 6.8 (6.6) | 6.8 (6.6) | 7.2 (6.7) |
| Level text on fill-2 | 4.5:1 | 9.7 (9.3) | 9.1 (8.9) | 9.1 (8.9) | 9.7 (9.0) |
| Muted level text (90%) on fill-2 | 4.5:1 | 8.2 (7.9) | 7.7 (7.6) | 7.7 (7.6) | 8.2 (7.7) |
| Level text on fill-3 | 4.5:1 | 11.1 (10.7) | 10.5 (10.3) | 10.5 (10.3) | 11.1 (10.4) |
| Muted level text (90%) on fill-3 | 4.5:1 | 9.3 (9.0) | 8.9 (8.7) | 8.9 (8.7) | 9.3 (8.8) |
| Level text on fill-4 | 4.5:1 | 12.6 (12.3) | 12.1 (11.9) | 12.1 (11.9) | 12.6 (12.0) |
| Muted level text (90%) on fill-4 | 4.5:1 | 10.5 (10.3) | 10.1 (9.9) | 10.1 (9.9) | 10.5 (10.0) |
| Outline page muted text (85%) on the page | 4.5:1 | 6.7 (6.4) | 6.2 (6.1) | 6.2 (6.1) | 6.7 (6.2) |
| Outline page label (75%) on the page | 4.5:1 | 5.6 (5.4) | 5.3 (5.1) | 5.3 (5.1) | 5.6 (5.2) |
| Outline label (75%) on a card | 4.5:1 | 6.3 (6.1) | 5.9 (5.8) | 5.9 (5.8) | 6.3 (5.9) |
| Header button text on its wash | 4.5:1 | 4.9 (4.8) | 4.7 (4.6) | 4.7 (4.6) | 4.9 (4.6) |
| Collapsed header text on its hover | 4.5:1 | 5.4 (5.2) | 5.1 (5.0) | 5.1 (5.0) | 5.4 (5.1) |
| Text on a cover wash | 4.5:1 | 10.8 (10.4) | 10.2 (10.0) | 10.2 (10.0) | 10.8 (10.1) |
| Text in an input (a recess of the fill) | 4.5:1 | 8.9 (8.6) | 8.3 (8.1) | 8.3 (8.1) | 8.9 (8.2) |
| Placeholder (80%) in an input | 4.5:1 | 6.4 (6.2) | 6.0 (5.9) | 6.0 (5.9) | 6.4 (6.0) |
| Arc tab label (92%) on the cover colour | 4.5:1 | 6.6 (6.3) | 6.1 (5.9) | 6.1 (5.9) | 6.6 (6.0) |
| Shelf series title on its series' darkened colour | 4.5:1 | 9.7 (9.3) | 9.1 (8.9) | 9.1 (8.9) | 9.7 (9.0) |
| Card stripe (the accent colour, lifted) on the level page | 3:1 | 4.6 (4.0) | 4.6 (3.8) | 4.8 (3.7) | 4.8 (3.8) |

## Plot colours

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Ink on a plot category, the worst hue | 4.5:1 | 12.6 (12.0) | 13.9 (13.8) | 7.3 (6.1) | 9.3 (9.3) |
| White on a plot category row in the contents, the worst hue | 4.5:1 | 7.5 (7.2) | 7.9 (7.1) | 6.8 (6.8) | 6.8 (6.8) |
| The place, fieldset and field heading a value card or a plotpoint tile, the worst hue | 4.5:1 | 8.4 (8.1) | 9.1 (8.9) | 5.4 (4.6) | 6.7 (6.7) |
| The faint kind label on the card of an inherited answer, the worst hue | 4.5:1 | 6.4 (6.1) | 6.9 (6.8) | 7.6 (6.8) | 8.8 (8.8) |
| White on a plot subcategory, the worst hue | 4.5:1 | 7.4 (7.1) | 7.3 (6.9) | 6.8 (6.8) | 6.8 (6.8) |
| White on a plot cluster, the worst hue | 4.5:1 | 7.2 (7.1) | 6.6 (6.6) | 6.6 (6.6) | 6.8 (6.8) |
| A keyword chip on a plotline row of the contents (also hovered), the worst hue | 4.5:1 | 6.0 (5.7) | 6.3 (6.2) | 5.6 (5.0) | 6.7 (6.7) |
| A keyword chip on a folded parent chip of the Plot editor, the worst hue | 4.5:1 | 5.6 (5.5) | 5.3 (5.3) | 5.3 (4.8) | 5.3 (5.3) |
| A keyword chip on a category, subcategory or cluster row, the worst hue | 4.5:1 | 5.2 (5.1) | 4.8 (4.8) | 5.2 (5.2) | 5.3 (5.3) |
| A link chip on a plotline row of the contents, the worst row and linked hue | 4.5:1 | 5.9 (5.7) | 6.3 (6.2) | 5.4 (4.7) | 6.6 (6.6) |
| A link chip in the Keywords field of a plot editor, the worst card and linked hue | 4.5:1 | 8.6 (8.5) | 8.6 (8.1) | 9.2 (8.5) | 9.4 (9.4) |
| A link chip on a parent chip or a child row of the Plot editor, the worst card and linked hue | 4.5:1 | 5.5 (5.5) | 5.5 (5.2) | 5.1 (4.6) | 5.1 (5.1) |

## Inbox tones

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Ink on the neutral tone | 4.5:1 | 4.6 (4.6) | 5.0 (4.8) | 4.6 (4.5) | 4.9 (4.7) |
| yes tone as a mark on sidebar-1 | 3:1 | 4.8 (4.7) | 4.9 (4.8) | 3.7 (3.2) | 3.6 (3.2) |
| no tone as a mark on sidebar-1 | 3:1 | 4.8 (4.7) | 4.8 (4.8) | 4.0 (3.2) | 4.1 (3.2) |
| mid tone as a mark on sidebar-1 | 3:1 | 4.8 (4.8) | 4.8 (4.8) | 3.3 (3.2) | 3.3 (3.2) |
| yes tone as a mark on sidebar-1 under a recess | 3:1 | 3.3 (3.2) | 3.3 (3.2) | 5.8 (4.9) | 5.4 (4.7) |
| no tone as a mark on sidebar-1 under a recess | 3:1 | 3.2 (3.2) | 3.2 (3.2) | 6.3 (4.9) | 6.1 (4.7) |
| mid tone as a mark on sidebar-1 under a recess | 3:1 | 3.2 (3.2) | 3.2 (3.2) | 5.1 (4.9) | 4.9 (4.7) |
| yes tone as a mark on sidebar-2 | 3:1 | 6.2 (5.9) | 6.3 (5.7) | 6.3 (5.1) | 6.2 (5.3) |
| no tone as a mark on sidebar-2 | 3:1 | 6.2 (5.9) | 6.2 (5.7) | 6.8 (5.0) | 7.0 (5.3) |
| mid tone as a mark on sidebar-2 | 3:1 | 6.2 (5.9) | 6.2 (5.8) | 5.5 (5.1) | 5.6 (5.3) |
| yes tone as a mark on sidebar-2 under a recess | 3:1 | 4.1 (3.8) | 4.1 (3.7) | 7.8 (6.3) | 7.3 (6.1) |
| no tone as a mark on sidebar-2 under a recess | 3:1 | 4.1 (3.8) | 4.1 (3.7) | 8.5 (6.3) | 8.3 (6.1) |
| mid tone as a mark on sidebar-2 under a recess | 3:1 | 4.1 (3.9) | 4.1 (3.7) | 6.9 (6.3) | 6.6 (6.2) |

## Theme panel

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Timeline icon on its zone segment | 3:1 | 3.3 (3.4) | 7.5 (3.7) | 7.5 (3.7) | 3.3 (3.4) |
| Uses counted inside a hue swatch | 4.5:1 | 4.6 (4.6) | 4.7 (4.6) | 9.5 (4.6) | 8.5 (4.8) |

## Sky toggle

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Time and date on the sky | 4.5:1 | 4.6 (4.6) | 4.6 (4.6) | 4.6 (4.6) | 7.5 (4.6) |
| Time and date on the sky, locked | 4.5:1 | 4.6 (4.6) | 4.6 (4.6) | 4.6 (4.6) | 6.1 (4.6) |
| Name and time on the sky of a time of day that is off | 4.5:1 | 4.7 (4.6) | 5.6 (4.6) | 4.6 (4.6) | 5.9 (5.4) |

## Dropdown lists

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| An option in the list a dropdown opens (the ink on the base surface) | 4.5:1 | 12.6 (12.4) | 13.9 (13.7) | 9.7 (9.7) | 10.7 (9.9) |
| An option that cannot be chosen (the ink at 55% in the base surface) | 3:1 | 3.9 (3.9) | 4.1 (4.0) | 4.2 (4.2) | 4.5 (4.3) |

## Schedule

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| A role's stripe or dot on its block (the recess) or on the panel, the worst role | 3:1 | 3.5 (3.4) | 3.8 (3.7) | 3.8 (3.8) | 4.2 (3.9) |
| Ink on the pledged hours (a missed item, the hours) | 4.5:1 | 10.4 (10.3) | 11.5 (11.3) | 7.5 (7.5) | 8.2 (7.6) |
| Ink on the stretch being dragged out (the accent at 22% over the pledged hours) | 4.5:1 | 8.7 (7.6) | 9.4 (7.7) | 5.5 (4.7) | 6.0 (5.2) |
| A milestone's key (the base surface) on its mark | 4.5:1 | 8.4 (8.3) | 9.0 (8.9) | 6.9 (6.9) | 7.5 (7.0) |
| A reached milestone's key (the base surface) on its softer mark | 4.5:1 | 5.2 (5.1) | 5.4 (5.4) | 5.0 (5.0) | 5.5 (5.2) |
| The pledge meter's ends (the mark) on its track | 3:1 | 5.0 (5.0) | 5.3 (5.2) | 10.8 (10.7) | 11.4 (11.3) |
| Ink on a fresh card or the head of a finished phase (the item's fill at 45% in the surface), the worst hue | 4.5:1 | 6.1 (5.5) | 5.8 (5.8) | 8.2 (8.2) | 8.7 (8.4) |
| White on a loose card (the item's fill at 88% in the surface), the worst hue | 4.5:1 | 5.8 (5.7) | 5.4 (5.3) | 7.0 (7.0) | 7.2 (7.1) |
| Now and next in the top bar (the ink on its raised ground, hovered) | 4.5:1 | 8.9 (8.8) | 9.7 (9.4) | 10.7 (10.6) | 11.8 (11.3) |
| The lowest shade of an activity-grid day (the accent hue in OKLCH) on the console's tile, the worst hue | 3:1 | 3.4 (3.3) | 3.2 (3.1) | 3.2 (3.1) | 3.4 (3.2) |
| A facet's line, dot, icon or bar on the console's tile, the worst facet hue | 3:1 | 5.0 (4.8) | 4.7 (4.6) | 4.7 (4.6) | 5.0 (4.7) |
| White on a shift's block (the facet colour mixed into the card), the worst facet hue and state | 4.5:1 | 6.2 (6.1) | 6.1 (6.0) | 6.1 (6.0) | 6.2 (6.0) |
| A task still to do (the phase's colour in the ink) on its card in the timeline's banner | 3:1 | 4.5 (4.4) | 4.8 (4.6) | 4.0 (3.8) | 4.2 (4.1) |

## Project outline

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| Ink on a series card's tint, the worst series hue | 4.5:1 | 12.6 (12.0) | 13.9 (13.8) | 7.3 (6.1) | 9.3 (9.3) |
| The ink at 90% (number, counts) on a series card's tint, the worst series hue | 4.5:1 | 10.8 (10.3) | 11.8 (11.7) | 6.3 (5.3) | 8.0 (8.0) |
| Ink in a field or button (a recess) on a series card's tint, the worst series hue | 4.5:1 | 9.3 (8.9) | 10.3 (10.2) | 10.2 (8.9) | 12.3 (12.3) |

## Panels

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| AUI: Ink on the panel's surface-base | 4.5:1 | 7.6 (7.2) | 7.5 (6.6) | 7.5 (6.6) | 7.6 (7.2) |
| AUI: Muted ink on the panel's surface-base | 4.5:1 | 6.5 (6.2) | 6.4 (5.5) | 6.4 (5.5) | 6.5 (6.2) |
| AUI: Faint ink on the panel's surface-base | 3:1 | 5.9 (5.6) | 5.8 (4.9) | 5.8 (4.9) | 5.9 (5.6) |
| AUI: Ink on the panel's surface-side | 4.5:1 | 9.1 (8.3) | 9.1 (7.6) | 9.1 (7.5) | 9.1 (8.2) |
| AUI: Muted ink on the panel's surface-side | 4.5:1 | 7.7 (7.1) | 7.8 (6.4) | 7.8 (6.3) | 7.7 (7.0) |
| AUI: Faint ink on the panel's surface-side | 3:1 | 7.0 (6.4) | 7.0 (5.7) | 7.0 (5.7) | 7.0 (6.4) |
| AUI: Ink on the panel's surface-deep | 4.5:1 | 11.9 (10.3) | 12.3 (9.6) | 12.3 (9.0) | 11.9 (9.7) |
| AUI: Muted ink on the panel's surface-deep | 4.5:1 | 9.9 (8.6) | 10.2 (7.9) | 10.2 (7.6) | 9.9 (8.2) |
| AUI: Faint ink on the panel's surface-deep | 3:1 | 8.9 (7.7) | 9.1 (7.1) | 9.1 (6.7) | 8.9 (7.4) |
| AUI: Ink on the panel's surface-deeper | 4.5:1 | 16.2 (14.2) | 16.2 (13.8) | 16.2 (12.2) | 16.2 (12.6) |
| AUI: Muted ink on the panel's surface-deeper | 4.5:1 | 13.3 (11.7) | 13.3 (11.3) | 13.3 (10.1) | 13.3 (10.5) |
| AUI: Faint ink on the panel's surface-deeper | 3:1 | 11.7 (10.4) | 11.7 (9.9) | 11.7 (8.9) | 11.7 (9.4) |
| AUI: Ink on the panel's surface-sidebar-2 | 4.5:1 | 11.4 (9.9) | 11.7 (9.2) | 11.7 (8.8) | 11.4 (9.4) |
| AUI: Muted ink on the panel's surface-sidebar-2 | 4.5:1 | 9.5 (8.4) | 9.8 (7.7) | 9.8 (7.3) | 9.5 (8.0) |
| AUI: Faint ink on the panel's surface-sidebar-2 | 3:1 | 8.6 (7.5) | 8.7 (6.8) | 8.7 (6.5) | 8.6 (7.2) |
| AUI: Ink on the panel's surface-raised-a | 4.5:1 | 8.0 (7.5) | 7.9 (6.8) | 7.9 (6.8) | 8.0 (7.5) |
| AUI: Muted ink on the panel's surface-raised-a | 4.5:1 | 6.8 (6.4) | 6.7 (5.7) | 6.7 (5.7) | 6.8 (6.4) |
| AUI: Faint ink on the panel's surface-raised-a | 3:1 | 6.2 (5.8) | 6.1 (5.1) | 6.1 (5.1) | 6.2 (5.8) |
| AUI: Ink on the panel's surface-raised-b | 4.5:1 | 10.9 (9.6) | 11.1 (8.9) | 11.1 (8.5) | 10.9 (9.2) |
| AUI: Muted ink on the panel's surface-raised-b | 4.5:1 | 9.2 (8.1) | 9.3 (7.4) | 9.3 (7.1) | 9.2 (7.8) |
| AUI: Faint ink on the panel's surface-raised-b | 3:1 | 8.2 (7.3) | 8.4 (6.6) | 8.4 (6.4) | 8.2 (7.0) |
| AUI: Ink on the panel's surface-raised-active | 4.5:1 | 6.7 (6.4) | 6.5 (5.9) | 6.5 (5.9) | 6.7 (6.4) |
| AUI: Muted ink on the panel's surface-raised-active | 4.5:1 | 5.8 (5.5) | 5.6 (5.0) | 5.6 (5.0) | 5.8 (5.5) |
| AUI: Faint ink on the panel's surface-raised-active | 3:1 | 5.3 (5.0) | 5.1 (4.5) | 5.1 (4.5) | 5.3 (5.0) |
| AUI: Ink on the panel's surface-raised | 4.5:1 | 9.5 (8.6) | 9.6 (7.9) | 9.6 (7.8) | 9.5 (8.5) |
| AUI: Muted ink on the panel's surface-raised | 4.5:1 | 8.1 (7.3) | 8.1 (6.6) | 8.1 (6.5) | 8.1 (7.2) |
| AUI: Faint ink on the panel's surface-raised | 3:1 | 7.3 (6.6) | 7.3 (5.9) | 7.3 (5.8) | 7.3 (6.5) |
| AUI: Ink on the panel's surface-sidebar-1 | 4.5:1 | 9.1 (8.3) | 9.1 (7.6) | 9.1 (7.5) | 9.1 (8.2) |
| AUI: Muted ink on the panel's surface-sidebar-1 | 4.5:1 | 7.7 (7.1) | 7.8 (6.4) | 7.8 (6.3) | 7.7 (7.0) |
| AUI: Faint ink on the panel's surface-sidebar-1 | 3:1 | 7.0 (6.4) | 7.0 (5.7) | 7.0 (5.7) | 7.0 (6.4) |
| AUI: Ink on the strongest wash over the panel | 4.5:1 | 5.3 (5.2) | 5.3 (5.3) | 5.3 (5.3) | 5.3 (5.2) |
| AUI: Muted ink on the strongest wash over the panel | 4.5:1 | 4.7 (4.6) | 4.7 (4.6) | 4.7 (4.6) | 4.7 (4.6) |
| AUI: The deep ink on a light control | 4.5:1 | 10.2 (9.9) | 10.1 (9.5) | 10.1 (9.5) | 10.2 (9.9) |
| AUI: The deep ink on a light control, hovered | 4.5:1 | 7.7 (6.9) | 7.7 (6.6) | 7.7 (6.5) | 7.7 (6.7) |
| HUI: Ink on the panel's surface-base | 4.5:1 | 7.6 (7.2) | 7.5 (6.6) | 7.5 (6.6) | 7.6 (7.2) |
| HUI: Muted ink on the panel's surface-base | 4.5:1 | 6.5 (6.2) | 6.4 (5.5) | 6.4 (5.5) | 6.5 (6.2) |
| HUI: Faint ink on the panel's surface-base | 3:1 | 5.9 (5.6) | 5.8 (4.9) | 5.8 (4.9) | 5.9 (5.6) |
| HUI: Ink on the panel's surface-side | 4.5:1 | 9.1 (8.3) | 9.1 (7.6) | 9.1 (7.5) | 9.1 (8.2) |
| HUI: Muted ink on the panel's surface-side | 4.5:1 | 7.7 (7.1) | 7.8 (6.4) | 7.8 (6.3) | 7.7 (7.0) |
| HUI: Faint ink on the panel's surface-side | 3:1 | 7.0 (6.4) | 7.0 (5.7) | 7.0 (5.7) | 7.0 (6.4) |
| HUI: Ink on the panel's surface-deep | 4.5:1 | 11.9 (10.3) | 12.3 (9.6) | 12.3 (9.0) | 11.9 (9.7) |
| HUI: Muted ink on the panel's surface-deep | 4.5:1 | 9.9 (8.6) | 10.2 (7.9) | 10.2 (7.6) | 9.9 (8.2) |
| HUI: Faint ink on the panel's surface-deep | 3:1 | 8.9 (7.7) | 9.1 (7.1) | 9.1 (6.7) | 8.9 (7.4) |
| HUI: Ink on the panel's surface-deeper | 4.5:1 | 16.2 (14.2) | 16.2 (13.8) | 16.2 (12.2) | 16.2 (12.6) |
| HUI: Muted ink on the panel's surface-deeper | 4.5:1 | 13.3 (11.7) | 13.3 (11.3) | 13.3 (10.1) | 13.3 (10.5) |
| HUI: Faint ink on the panel's surface-deeper | 3:1 | 11.7 (10.4) | 11.7 (9.9) | 11.7 (8.9) | 11.7 (9.4) |
| HUI: Ink on the panel's surface-sidebar-2 | 4.5:1 | 11.4 (9.9) | 11.7 (9.2) | 11.7 (8.8) | 11.4 (9.4) |
| HUI: Muted ink on the panel's surface-sidebar-2 | 4.5:1 | 9.5 (8.4) | 9.8 (7.7) | 9.8 (7.3) | 9.5 (8.0) |
| HUI: Faint ink on the panel's surface-sidebar-2 | 3:1 | 8.6 (7.5) | 8.7 (6.8) | 8.7 (6.5) | 8.6 (7.2) |
| HUI: Ink on the panel's surface-raised-a | 4.5:1 | 8.0 (7.5) | 7.9 (6.8) | 7.9 (6.8) | 8.0 (7.5) |
| HUI: Muted ink on the panel's surface-raised-a | 4.5:1 | 6.8 (6.4) | 6.7 (5.7) | 6.7 (5.7) | 6.8 (6.4) |
| HUI: Faint ink on the panel's surface-raised-a | 3:1 | 6.2 (5.8) | 6.1 (5.1) | 6.1 (5.1) | 6.2 (5.8) |
| HUI: Ink on the panel's surface-raised-b | 4.5:1 | 10.9 (9.6) | 11.1 (8.9) | 11.1 (8.5) | 10.9 (9.2) |
| HUI: Muted ink on the panel's surface-raised-b | 4.5:1 | 9.2 (8.1) | 9.3 (7.4) | 9.3 (7.1) | 9.2 (7.8) |
| HUI: Faint ink on the panel's surface-raised-b | 3:1 | 8.2 (7.3) | 8.4 (6.6) | 8.4 (6.4) | 8.2 (7.0) |
| HUI: Ink on the panel's surface-raised-active | 4.5:1 | 6.7 (6.4) | 6.5 (5.9) | 6.5 (5.9) | 6.7 (6.4) |
| HUI: Muted ink on the panel's surface-raised-active | 4.5:1 | 5.8 (5.5) | 5.6 (5.0) | 5.6 (5.0) | 5.8 (5.5) |
| HUI: Faint ink on the panel's surface-raised-active | 3:1 | 5.3 (5.0) | 5.1 (4.5) | 5.1 (4.5) | 5.3 (5.0) |
| HUI: Ink on the panel's surface-raised | 4.5:1 | 9.5 (8.6) | 9.6 (7.9) | 9.6 (7.8) | 9.5 (8.5) |
| HUI: Muted ink on the panel's surface-raised | 4.5:1 | 8.1 (7.3) | 8.1 (6.6) | 8.1 (6.5) | 8.1 (7.2) |
| HUI: Faint ink on the panel's surface-raised | 3:1 | 7.3 (6.6) | 7.3 (5.9) | 7.3 (5.8) | 7.3 (6.5) |
| HUI: Ink on the panel's surface-sidebar-1 | 4.5:1 | 9.1 (8.3) | 9.1 (7.6) | 9.1 (7.5) | 9.1 (8.2) |
| HUI: Muted ink on the panel's surface-sidebar-1 | 4.5:1 | 7.7 (7.1) | 7.8 (6.4) | 7.8 (6.3) | 7.7 (7.0) |
| HUI: Faint ink on the panel's surface-sidebar-1 | 3:1 | 7.0 (6.4) | 7.0 (5.7) | 7.0 (5.7) | 7.0 (6.4) |
| HUI: Ink on the strongest wash over the panel | 4.5:1 | 5.3 (5.2) | 5.3 (5.3) | 5.3 (5.3) | 5.3 (5.2) |
| HUI: Muted ink on the strongest wash over the panel | 4.5:1 | 4.7 (4.6) | 4.7 (4.6) | 4.7 (4.6) | 4.7 (4.6) |
| HUI: The deep ink on a light control | 4.5:1 | 10.2 (9.9) | 10.1 (9.5) | 10.1 (9.5) | 10.2 (9.9) |
| HUI: The deep ink on a light control, hovered | 4.5:1 | 7.7 (6.9) | 7.7 (6.6) | 7.7 (6.5) | 7.7 (6.7) |

## Bookcase

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| The focus ring and drop gap (the accent, lifted) on a shelf, the worst accent hue | 3:1 | 4.5 (4.3) | 3.7 (3.6) | 4.9 (4.8) | 5.5 (5.1) |
| A mark in the alert colour, lifted, on a shelf, the worst alert hue | 3:1 | 4.2 (4.0) | 3.5 (3.4) | 5.0 (4.9) | 5.4 (5.0) |
| Text in the alert colour, lifted further, on a shelf, the worst alert hue | 4.5:1 | 5.8 (5.6) | 5.1 (5.0) | 6.1 (6.0) | 6.6 (6.1) |
| The dark ink on a button in the lifted alert colour, the worst alert hue | 4.5:1 | 9.6 (9.6) | 8.9 (8.9) | 10.4 (10.4) | 10.6 (10.6) |

## Hue slider

| Pair | Needs | Dawn | Day | Dusk | Night |
|---|---|---|---|---|---|
| White on the degree chip (the slider's colour for the hue, deepened as far as white needs) | 4.5:1 | 4.6 (4.6) | 4.7 (4.6) | 6.6 (5.1) | 9.7 (8.7) |

## Below the threshold

Nothing: every documented pair reads in every zone for every hue.
