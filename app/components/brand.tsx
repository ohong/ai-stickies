import Link from 'next/link'
import Image from 'next/image'

const paths = {
  heart: 'M12 21S2 15 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 7-10 13-10 13Z',
  folder: 'M3 6q0-2 2-2h5l3 3h6q2 0 2 2v9q0 2-2 2H5q-2 0-2-2ZM3 10h18',
  search: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
  grid: 'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  colors: 'M12 3a9 9 0 0 0 0 18c5 0-1-6 4-6h1a4 4 0 0 0 4-4c0-4-4-8-9-8ZM7 11h.7M10 7h.7M15 8h.7M8 15h.7',
  flip: 'M12 2v20M3 18h5V6ZM21 18h-5V6Z',
  eraser: 'M3 14 14 3q1-1 2 0l5 5q1 1 0 2L10 21H8l-5-5q-1-1 0-2ZM9 8l7 7M9 21h12',
  trash: 'M3 6h18M6 6l1 14h10l1-14M10 6V3h4v3M10 10v6m4-6v6',
  print: 'M6 8V3h12v5M6 17H3V8h18v9h-3M6 14h12v7H6Zm11-3h1',
  photo: 'M3 6q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2Z M3 16l5-5 5 5 3-3 5 5 M16 8.5a1.3 1.3 0 1 1-2.6 0 1.3 1.3 0 1 1 2.6 0',
  camera: 'M3 9q0-2 2-2h2l2-3h6l2 3h2q2 0 2 2v9q0 2-2 2H5q-2 0-2-2Z M16 13a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  globe: 'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0M2 12h20M12 2C6 7 6 17 12 22c6-5 6-15 0-20',
  menu: 'M3 5h18M3 12h18M3 19h18',
  close: 'M5 5l14 14M19 5 5 19',
  right: 'M3 12h17m-7-7 7 7-7 7',
  left: 'M21 12H4m7-7-7 7 7 7',
  down: 'm6 9 6 6 6-6',
  check: 'm4 12 5 5L20 6',
  download: 'M12 3v12m-5-5 5 5 5-5M4 15v4q0 2 2 2h12q2 0 2-2v-4',
  share: 'M12 16V2m-5 5 5-5 5 5M7 10H5q-2 0-2 2v7q0 2 2 2h14q2 0 2-2v-7q0-2-2-2h-2',
  mail: 'M3 6q0-2 2-2h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2ZM3 6l9 7 9-7',
  plus: 'M4 12h16M12 4v16',
  edit: 'm4 15 12-12q1-1 2 0l3 3q1 1 0 2L9 20l-6 1ZM14 5l5 5',
  retry: 'M3 11a9 9 0 1 1 2 7M3 5v6h6',
  lock: 'M6 10h12q2 0 2 2v7q0 2-2 2H6q-2 0-2-2v-7q0-2 2-2Zm1 0V7a5 5 0 0 1 10 0v3M12 14v3',
  copy: 'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2ZM4 15q-1 0-1-2V5q0-2 2-2h8q2 0 2 1',
  album: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm3 0v16m4-11h5m-5 4h3',
  sparkle: 'M10 3C10 9 7 12 2 13c5 1 8 3 8 9 1-6 3-8 8-9-5-1-7-4-8-10Zm9-2v6m-3-3h6',
}

export function Icon({ name, size = 22, className }: { name: keyof typeof paths; size?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} className={className} viewBox="0 0 24 24"
      fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}

export function Brand() {
  return (
    <Link className="brand" href="/">
      <Image src="/art/mascot.webp" width={44} height={44} unoptimized alt="" />
      AI Stickies
    </Link>
  )
}

export function Mascot({ pose, size = 114, className = '' }: {
  pose: 'photo' | 'draw' | 'letter' | 'heart'
  size?: number
  className?: string
}) {
  return <Image src={`/art/star-${pose}.webp`} alt="" width={size} height={size} unoptimized
    className={`mx-auto object-contain ${className}`} />
}
