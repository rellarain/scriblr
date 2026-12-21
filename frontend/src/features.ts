// What is built but held back for a later version (docs/roadmap.md). Phase 1 makes WUI, UUI, VUI, HUI and AUI version 1, with no
// placeholders, so what belongs to version 2 is off the screen: its code and any saved data are kept, and it comes back when this is on.
//
// Off in phase 1 (WUI v2, with RUI in phase 2):
// - publishing to readers: Writer settings > Readers and earnings, a book's Publish and a chapter's Publish button in the Outline, and the For
//   readers sections of Characters and Maps. (A chapter's published copies, the content flag on a passage and a footnote's Published switch went
//   with the old Preview, on 2026-12-20: their data and routes are kept, and they are drawn again when readers are.)
// (Items was held back too, until the character creator's inventory brought it back in v1 on 2026-12-04.)
//
// A test of something held back turns it on with `vi.mock('<path>/features', () => ({ V2_FEATURES: true }))`.
export const V2_FEATURES = false

// The global Schedule (docs/requirements/schedule-v1.md; roadmap GS6 to GS12), built beside the Writer's own Schedule until the switch at GS9. Only
// a dev server started with VITE_SCHEDULE_V2=1 shows it; a test turns it on with `vi.mock('<path>/features', ...)`.
export const SCHEDULE_V2 = import.meta.env.VITE_SCHEDULE_V2 === '1'
