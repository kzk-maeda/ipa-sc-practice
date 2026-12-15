const icons = {
  play: 'M6 4l13 8-13 8z',
  pause: 'M8 5v14M16 5v14',
  replay: 'M4 4v6h6M4 10a8 8 0 1 1 1 8',
  previous: 'M5 5v14M19 5 8 12l11 7z',
  next: 'M19 5v14M5 5l11 7-11 7z',
  attack: 'M13 2 4 14h7l-1 8 10-12h-8z',
  defense: 'M12 2 3 6v5c0 5 5 9 9 11 4-2 9-6 9-11V6zM8 12l3 3 5-6',
  forward: 'M4 12h16m-7-7 7 7-7 7',
  book: 'M2 4q5-2 10 1 5-3 10-1v15q-5-2-10 1-5-3-10-1zM12 5v15',
  quiz: 'M8 5H4v16h16V5h-4M8 3h8v4H8zM8 14l3 3 5-6',
  diagram: 'M3 4h18v16H3zM10 9l5 3-5 3z',
  menu: 'M4 6h.1M9 6h11M4 12h.1M9 12h11M4 18h.1M9 18h11',
}

export function Icon({ name }: { name: keyof typeof icons }) {
  return <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
    <path d={icons[name]} />
  </svg>
}
