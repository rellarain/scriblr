// The week of the activity grid (components/ActivityCalendar.tsx) and of the Schedule's calendar starts on Monday or Sunday, a setting.
export type WeekStart = 'monday' | 'sunday'
export const rowLetters = (start: WeekStart): string[] => (start === 'monday' ? ['M', 'T', 'W', 'T', 'F', 'S', 'S'] : ['S', 'M', 'T', 'W', 'T', 'F', 'S'])
