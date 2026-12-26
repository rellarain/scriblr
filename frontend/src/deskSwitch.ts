// The Writer as a desk (docs/requirements/wui-v1.md; roadmap D2 to D12): an open project as three fixed sections in place of the bookcase's five
// tiles. It is built behind this switch, slice by slice, and turned on for everyone by its last slice (D12), which also runs the file's upgrade.
// Until then the bookcase is the Writer.
//
// Off unless the frontend is started or built with VITE_SCRIBLR_DESK=1 (to look at the desk while it is built: `VITE_SCRIBLR_DESK=1 npm run dev`).
// It is apart from features.ts so that the tests which stand in for that file keep working; a test of the desk turns it on with
// `vi.mock('<path>/deskSwitch', () => ({ DESK: true }))`.
export const DESK: boolean = import.meta.env.VITE_SCRIBLR_DESK === '1'
