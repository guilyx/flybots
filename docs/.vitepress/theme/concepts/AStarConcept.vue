<!-- Erwin Lejeune — 2026-12-20 -->
<script setup lang="ts">
/**
 * Graph search, one expansion at a time: Dijkstra, A*, and greedy search
 * are the same loop with a different weight on the heuristic.
 *
 *     f(n) = g(n) + w · h(n)
 *
 * g is the cost from the start, h the Manhattan distance to the goal.
 * w = 0 is Dijkstra (no idea where the goal is), w = 1 is A* (optimal,
 * because Manhattan distance never overestimates on a 4-connected grid),
 * and w > 1 trades optimality for speed. The atlas runs the same search
 * on a 3D voxel grid.
 */
import { computed, ref, watch } from 'vue'
import ConceptFrame from './ConceptFrame.vue'
import ConceptSlider from './ConceptSlider.vue'
import { useLoop } from './useLoop'

const W = 30
const H = 16
const CELL = 20
const START = { x: 2, y: 8 }
const GOAL = { x: 27, y: 8 }
const RATE = 45 // expansions per second

const idx = (x: number, y: number) => y * W + x

const walls = new Uint8Array(W * H)
function wall(x: number, y0: number, y1: number) {
  for (let y = y0; y <= y1; y++) walls[idx(x, y)] = 1
}
wall(8, 0, 10)
wall(15, 5, 15)
wall(21, 0, 9)
wall(21, 12, 15)
wall(25, 6, 12)
for (const [x, y] of [[11, 3], [12, 3], [11, 4], [4, 3], [5, 3], [18, 12], [18, 13], [12, 12], [13, 12]]) {
  walls[idx(x, y)] = 1
}

const weight = ref(1)

// Search state lives in typed arrays; `version` tells Vue when to redraw.
const g = new Float64Array(W * H)
const parent = new Int32Array(W * H)
const closed = new Uint8Array(W * H)
const inOpen = new Uint8Array(W * H)
let open: number[] = []
const version = ref(0)
const expanded = ref(0)
const found = ref(false)
const path = ref<number[]>([])
let carry = 0
let doneFor = 0

const h = (i: number) => Math.abs((i % W) - GOAL.x) + Math.abs(Math.floor(i / W) - GOAL.y)

function reset() {
  g.fill(Infinity)
  parent.fill(-1)
  closed.fill(0)
  inOpen.fill(0)
  const s = idx(START.x, START.y)
  g[s] = 0
  open = [s]
  inOpen[s] = 1
  expanded.value = 0
  found.value = false
  path.value = []
  carry = 0
  doneFor = 0
  version.value += 1
}
reset()

function expandOne() {
  if (!open.length || found.value) return
  // Lowest f; among equals, the deepest (largest g) — it reaches the goal
  // sooner without changing what is optimal.
  let best = 0
  let bf = Infinity
  for (let k = 0; k < open.length; k++) {
    const i = open[k]
    const f = g[i] + weight.value * h(i)
    if (f < bf - 1e-9 || (Math.abs(f - bf) <= 1e-9 && g[i] > g[open[best]])) {
      bf = f
      best = k
    }
  }
  const cur = open[best]
  open.splice(best, 1)
  inOpen[cur] = 0
  closed[cur] = 1
  expanded.value += 1

  if (cur === idx(GOAL.x, GOAL.y)) {
    const p: number[] = []
    for (let i = cur; i !== -1; i = parent[i]) p.push(i)
    path.value = p.reverse()
    found.value = true
    return
  }

  const cx = cur % W
  const cy = Math.floor(cur / W)
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const nx = cx + dx
    const ny = cy + dy
    if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue
    const n = idx(nx, ny)
    if (walls[n] || closed[n]) continue
    const ng = g[cur] + 1
    if (ng < g[n]) {
      g[n] = ng
      parent[n] = cur
      if (!inOpen[n]) {
        inOpen[n] = 1
        open.push(n)
      }
    }
  }
}

function step(dt: number) {
  if (found.value || !open.length) {
    doneFor += dt
    if (doneFor > 3.2) reset()
    return
  }
  carry += dt * RATE
  while (carry >= 1 && !found.value) {
    expandOne()
    carry -= 1
  }
  version.value += 1
}

function stepOnce() {
  if (found.value) reset()
  else {
    expandOne()
    version.value += 1
  }
}

watch(weight, reset)

const root = ref<HTMLElement | null>(null)
const loop = useLoop(root, { step, dt: 1 / 60 })

// ── drawing ────────────────────────────────────────────────────────────
const OX = 20
const OY = 14

const cells = computed(() => {
  void version.value
  const out: { x: number; y: number; cls: string }[] = []
  for (let i = 0; i < W * H; i++) {
    const cls = walls[i] ? 'wall' : closed[i] ? 'closed' : inOpen[i] ? 'open' : ''
    if (cls) out.push({ x: OX + (i % W) * CELL, y: OY + Math.floor(i / W) * CELL, cls })
  }
  return out
})

const pathD = computed(() =>
  path.value
    .map((i, k) => `${k ? 'L' : 'M'}${OX + (i % W) * CELL + CELL / 2},${OY + Math.floor(i / W) * CELL + CELL / 2}`)
    .join(''),
)

const mode = computed(() =>
  weight.value === 0
    ? 'Dijkstra: h ignored'
    : weight.value === 1
      ? 'A*: optimal'
      : weight.value < 1
        ? 'between Dijkstra and A*: still optimal'
        : 'weighted A*: faster, not guaranteed optimal',
)
</script>

<template>
  <ConceptFrame
    kicker="Concept · Path planning"
    title="Dijkstra, A* and greedy search are one loop"
    atlas="/simulations/path-planning/astar-3d"
    learn="graph-search"
    :playing="loop.playing.value"
    @toggle="loop.toggle"
    @step="stepOnce"
    @reset="reset"
  >
    <div ref="root">
      <svg :viewBox="`0 0 ${OX * 2 + W * CELL} ${OY * 2 + H * CELL}`" role="img" aria-label="A grid search expanding cells from a start toward a goal around walls">
        <rect :x="OX" :y="OY" :width="W * CELL" :height="H * CELL" class="board" />
        <rect
          v-for="c in cells"
          :key="`${c.x},${c.y}`"
          :x="c.x + 1"
          :y="c.y + 1"
          :width="CELL - 2"
          :height="CELL - 2"
          rx="3"
          :class="c.cls"
        />
        <path v-if="found" :d="pathD" class="path" />
        <circle :cx="OX + START.x * CELL + CELL / 2" :cy="OY + START.y * CELL + CELL / 2" r="7" class="start" />
        <circle :cx="OX + GOAL.x * CELL + CELL / 2" :cy="OY + GOAL.y * CELL + CELL / 2" r="7" class="goal" />
      </svg>
    </div>

    <template #readout>
      <span><b>{{ mode }}</b></span>
      <span>expanded <b>{{ expanded }}</b> cells</span>
      <span v-if="found">path <b>{{ path.length - 1 }}</b> steps</span>
    </template>

    <template #controls>
      <ConceptSlider v-model="weight" label="w, heuristic weight" :min="0" :max="3" :step="0.25" :digits="2" />
      <div class="legend">
        <span><i class="sw sw--closed" />expanded</span>
        <span><i class="sw sw--open" />frontier (open set)</span>
        <span><i class="sw sw--path" />path</span>
      </div>
    </template>

    <template #caption>
      <p>
        Every step takes the frontier cell with the lowest <b>f = g + w·h</b>, marks it
        expanded, and adds its neighbours. With <b>w = 0</b> the search spreads evenly in
        every direction, because nothing tells it where the goal is. At <b>w = 1</b> the
        heuristic pulls it toward the goal and it expands fewer cells, yet the path is still
        the shortest: Manhattan distance never overestimates the remaining cost. (The walls
        here force a long detour, so even A* has to explore a good part of the map.)
      </p>
      <p>
        Push <b>w</b> above 1 and the search rushes at the goal. It usually finishes sooner,
        but it can commit to a detour it will not reconsider, so the path is no longer
        guaranteed to be the shortest.
      </p>
    </template>
  </ConceptFrame>
</template>

<style scoped>
.board {
  fill: none;
  stroke: var(--uav-panel-border);
}
.wall {
  fill: var(--vp-c-text-2);
  opacity: 0.75;
}
.closed {
  fill: var(--uav-sky-400);
  opacity: 0.28;
}
.open {
  fill: none;
  stroke: var(--uav-amber);
  stroke-width: 1.6;
}
.path {
  fill: none;
  stroke: var(--uav-teal);
  stroke-width: 4;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.start {
  fill: var(--uav-sky-500);
}
.goal {
  fill: var(--uav-rose);
}
.legend {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.3rem 1rem;
  font-size: 0.82rem;
  color: var(--vp-c-text-2);
}
.legend span {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  white-space: nowrap;
}
.sw {
  display: inline-block;
  width: 12px;
  height: 12px;
  border-radius: 3px;
  box-sizing: border-box;
}
.sw--closed {
  background: var(--uav-sky-400);
  opacity: 0.45;
}
.sw--open {
  border: 2px solid var(--uav-amber);
}
.sw--path {
  background: var(--uav-teal);
}
</style>
