export type MainInterface = 'reader' | 'learning' | 'writer'
export type Handedness = 'left' | 'right'

// HUI's consoles, each opened from its rail button (the chat from a chat head), several side by side in a panel wider than one column (the
// shell round, SH3). In the panel's order, left to right.
// (Settings is the panel header's, the shell's round 2, SR5: shell/PanelHead.tsx.)
export const HUI_CONSOLE_IDS = ['chat', 'queue', 'outbox'] as const
export type HuiConsole = typeof HUI_CONSOLE_IDS[number]
