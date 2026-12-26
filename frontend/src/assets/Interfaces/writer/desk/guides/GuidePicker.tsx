import type { Guides } from './useGuides'
import './guides.scss'

// The project's guide chosen (the Writer as a desk, D11): one for the project, laid over each of its books. None is a choice like any other.
export default function GuidePicker({ guides, value, onChange }: { guides: Guides; value: string | null; onChange: (id: string | null) => void }) {
  const known = value !== null && guides.all.some(g => g.id === value)
  const group = (label: string, list: Guides['all']) => (list.length > 0 ? <optgroup label={label}>{list.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}</optgroup> : null)
  return (
    <label className="dkGuidePick">
      <span className="bkLab">Guide</span>
      <select aria-label="Structure guide" title="A guide is laid over the book as markers, by share of its words. It is only to look at." value={known ? value! : ''} onChange={e => onChange(e.target.value || null)}>
        <option value="">No guide</option>
        {group('Built in', guides.builtIn)}
        {group('From Scriblr', guides.admin)}
        {group('Yours', guides.writer)}
      </select>
    </label>
  )
}
