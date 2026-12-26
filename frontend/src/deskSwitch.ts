// The Writer is a desk (docs/requirements/wui-v1.md, The Writer as a desk; roadmap D2 to D12): an open project is three fixed sections, Project and
// Outline at the left, the Draft in the centre, Plot and Notes at the right. It was built behind this switch, slice by slice, and turned on for
// everyone by its last slice (D12, 2026-12-26), which also runs the file's upgrade to version 18 and took the bookcase's five tiles away.
//
// The switch stays as a constant while the last of what was written both ways is folded into one (the `DESK` checks left in the shared parts are
// all true). Tests that stand in for this file with `vi.mock('<path>/deskSwitch', () => ({ DESK: true }))` say what it already says.
export const DESK: boolean = true
