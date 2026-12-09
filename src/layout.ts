export type Cell = readonly [number, number]
export const TILE = 2.85
export const FLOOR = [
  '#################',
  '#...............#',
  '#...#..###..#...#',
  '#...............#',
  '###.##.....##.###',
  '#.....#...#.....#',
  '#.....#...#.....#',
  '#...............#',
  '###.##.....##.###',
  '#...#.......#...#',
  '#...............#',
  '#################',
]
export const START: Cell = [8, 10]
export const ITEMS = [
  { name: 'Microphone', type: 'Audio', room: 'Recording booth', cell: [2, 1] as Cell },
  { name: 'Green screen', type: 'Backdrop', room: 'Chroma stage', cell: [14, 2] as Cell },
  { name: 'Camera', type: 'Video', room: 'Projection room', cell: [2, 10] as Cell },
]
export const CAST = [
  { name: 'Hemlock Hare', cell: [2, 5] as Cell, patrol: [[1, 3], [4, 7], [7, 3], [2, 5]] as Cell[], speed: 2.35 },
  { name: 'Reel Jack', cell: [14, 6] as Cell, patrol: [[14, 3], [11, 1], [8, 7], [14, 6]] as Cell[], speed: 2.1 },
]
export function open(x: number, z: number) { return FLOOR[z]?.[x] === '.' }
export function cellAt(x: number, z: number): Cell { return [Math.round(x / TILE), Math.round(z / TILE)] }
export function canStand(x: number, z: number, radius = 0.29) {
  return [-radius, radius].every(dx => [-radius, radius].every(dz => open(...cellAt(x + dx, z + dz))))
}
export function visible(ax: number, az: number, bx: number, bz: number) {
  const steps = Math.ceil(Math.hypot(bx - ax, bz - az) / 0.32)
  for (let n = 1; n <= steps; n++) {
    if (!open(...cellAt(ax + (bx - ax) * n / steps, az + (bz - az) * n / steps))) return false
  }
  return true
}
export function pathBetween(from: Cell, to: Cell): Cell[] {
  const w = FLOOR[0].length
  const key = (x: number, z: number) => z * w + x
  const start = key(...from), end = key(...to)
  const queue: Cell[] = [from]
  const parent = new Map<number, number>([[start, start]])
  for (let i = 0; i < queue.length && !parent.has(end); i++) {
    const [x, z] = queue[i]
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz, next = key(nx, nz)
      if (open(nx, nz) && !parent.has(next)) {
        parent.set(next, key(x, z))
        queue.push([nx, nz])
      }
    }
  }
  const path: Cell[] = []
  if (!parent.has(end)) return path
  for (let k = end; k !== start; k = parent.get(k)!) path.push([k % w, Math.floor(k / w)])
  return path.reverse()
}
