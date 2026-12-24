const paths = {
  play: 'M8 5.5v13l10.5-6.5z',
  stop: 'M7 7h10v10H7z',
  pause: 'M8 6v12M16 6v12',
  record: 'M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10z',
  close: 'M6 6l12 12M18 6L6 18',
  lock: 'M7 11h10v8H7zM9 11V8a3 3 0 0 1 6 0v3',
  star: 'M12 4l2.4 5 5.6.8-4 3.9.9 5.5L12 16.6l-4.9 2.6.9-5.5-4-3.9 5.6-.8z',
  sound: 'M5 10v4h3l4 4V6l-4 4zM15.5 9a4 4 0 0 1 0 6M18 6.5a8 8 0 0 1 0 11',
  plus: 'M12 5v14M5 12h14',
  undo: 'M9 7L5 11l4 4M5 11h9a5 5 0 0 1 0 10h-2',
  trash: 'M5 7h14M10 7V5h4v2M7 7l1 12h8l1-12',
  file: 'M12 15V4M8 8l4-4 4 4M5 19h14',
  save: 'M12 4v11M8 11l4 4 4-4M5 19h14',
}
const filled = new Set(['play', 'stop', 'record', 'star'])

export const Icon = ({ name }: { name: keyof typeof paths }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true" fill={filled.has(name) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={paths[name]} />
  </svg>
)
