<!-- Erwin Lejeune — 2026-12-20 -->
<script setup lang="ts">
/**
 * RRT and RRT*: grow a tree of random, collision-free motions.
 *
 * Each iteration samples a random point (or the goal, with probability
 * b), finds the nearest node in the tree, and steps toward the sample by
 * at most η. If that short edge is collision-free, it joins the tree.
 *
 * RRT* changes two things: the new node picks the parent, among its
 * neighbours, that gives it the cheapest path from the start; then each
 * neighbour switches to the new node if that makes *its* path cheaper
 * ("rewiring"). Plain RRT stops at its first, wandering path. RRT* keeps
 * going and the path straightens, toward the shortest one as samples grow.
 */
import { computed, ref, watch } from 'vue'
import ConceptFrame from './ConceptFrame.vue'
import ConceptSlider from './ConceptSlider.vue'
import { mulberry32 } from './rng'
import { useLoop } from './useLoop'

type P = [number, number]

const WX = 30
const WY = 16
const START: P = [2, 2.5]
const GOAL: P = [27.5, 13]
const RATE = 70 // iterations per second
const STAR_BUDGET = 1600 // RRT* keeps improving until this many iterations
const OBSTACLES = [
  { x: 6, y: 0, w: 2.2, h: 10 },
  { x: 12, y: 6, w: 2.2, h: 10 },
  { x: 18, y: 0, w: 2.2, h: 9 },
  { x: 18, y: 12, w: 2.2, h: 4 },
  { x: 23.5, y: 5, w: 4, h: 2.2 },
]

const eta = ref(1.4)
const bias = ref(0.06)
const star = ref(true)

let rand = mulberry32(3)
let seed = 3
const nodes: P[] = []
const parent: number[] = []
const cost: number[] = []
const children: number[][] = []
let goalParent = -1
let iterations = 0
let doneFor = 0
let carry = 0
const version = ref(0)
const lastSample = ref<P | null>(null)
const lastNear = ref<P | null>(null)

const d = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1])

function inObstacle(p: P) {
  return OBSTACLES.some((o) => p[0] >= o.x && p[0] <= o.x + o.w && p[1] >= o.y && p[1] <= o.y + o.h)
}

function free(a: P, b: P) {
  const n = Math.max(2, Math.ceil(d(a, b) / 0.15))
  for (let k = 0; k <= n; k++) {
    const s = k / n
    if (inObstacle([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s])) return false
  }
  return true
}

function reset() {
  rand = mulberry32(seed)
  nodes.length = 0
  parent.length = 0
  cost.length = 0
  children.length = 0
  nodes.push(START)
  parent.push(-1)
  cost.push(0)
  children.push([])
  goalParent = -1
  iterations = 0
  doneFor = 0
  carry = 0
  lastSample.value = null
  lastNear.value = null
  version.value += 1
}
reset()

function nextRun() {
  seed += 1
  reset()
}

function setParent(i: number, p: number) {
  const old = parent[i]
  if (old >= 0) children[old] = children[old].filter((c) => c !== i)
  parent[i] = p
  children[p].push(i)
  const delta = cost[p] + d(nodes[p], nodes[i]) - cost[i]
  // Everything below i gets cheaper by the same amount.
  const stack = [i]
  while (stack.length) {
    const k = stack.pop()!
    cost[k] += delta
    stack.push(...children[k])
  }
}

const finished = () => (star.value ? iterations >= STAR_BUDGET : goalParent >= 0)

function iterate() {
  iterations += 1
  const sample: P = rand() < bias.value ? GOAL : [rand() * WX, rand() * WY]
  let near = 0
  let nd = Infinity
  for (let k = 0; k < nodes.length; k++) {
    const dk = d(nodes[k], sample)
    if (dk < nd) {
      nd = dk
      near = k
    }
  }
  const s = Math.min(1, eta.value / Math.max(nd, 1e-9))
  const q: P = [nodes[near][0] + (sample[0] - nodes[near][0]) * s, nodes[near][1] + (sample[1] - nodes[near][1]) * s]
  lastSample.value = sample
  lastNear.value = nodes[near]
  if (inObstacle(q) || !free(nodes[near], q)) return

  const i = nodes.length
  nodes.push(q)
  cost.push(cost[near] + d(nodes[near], q))
  parent.push(-1)
  children.push([])

  if (star.value) {
    const radius = Math.max(eta.value * 1.6, Math.min(6, 22 * Math.sqrt(Math.log(i + 1) / (i + 1))))
    const neighbours = []
    for (let k = 0; k < i; k++) if (d(nodes[k], q) <= radius) neighbours.push(k)
    // Choose the cheapest parent...
    let best = near
    let bc = cost[near] + d(nodes[near], q)
    for (const k of neighbours) {
      const c = cost[k] + d(nodes[k], q)
      if (c < bc - 1e-9 && free(nodes[k], q)) {
        best = k
        bc = c
      }
    }
    cost[i] = bc
    parent[i] = best
    children[best].push(i)
    // ...then offer every neighbour a cheaper way home through q.
    for (const k of neighbours) {
      if (k === best) continue
      if (cost[i] + d(q, nodes[k]) < cost[k] - 1e-9 && free(q, nodes[k])) setParent(k, i)
    }
  } else {
    parent[i] = near
    children[near].push(i)
  }

  if (d(q, GOAL) <= eta.value && free(q, GOAL)) {
    if (goalParent < 0 || cost[i] + d(q, GOAL) < cost[goalParent] + d(nodes[goalParent], GOAL)) goalParent = i
  }
}

function step(dt: number) {
  if (finished()) {
    doneFor += dt
    if (doneFor > 2.8) nextRun()
    return
  }
  carry += dt * RATE
  while (carry >= 1 && !finished()) {
    iterate()
    carry -= 1
  }
  version.value += 1
}

function stepOnce() {
  if (finished()) nextRun()
  else {
    iterate()
    version.value += 1
  }
}

watch([eta, bias, star], reset)

const root = ref<HTMLElement | null>(null)
const loop = useLoop(root, { step, dt: 1 / 60 })

// ── drawing ────────────────────────────────────────────────────────────
const S = 20
const OX = 20
const OY = 15
const sx = (x: number) => OX + x * S
const sy = (y: number) => OY + (WY - y) * S

const edgesD = computed(() => {
  void version.value
  let out = ''
  for (let k = 1; k < nodes.length; k++) {
    const p = nodes[parent[k]]
    out += `M${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}L${sx(nodes[k][0]).toFixed(1)},${sy(nodes[k][1]).toFixed(1)}`
  }
  return out
})

const solution = computed(() => {
  void version.value
  if (goalParent < 0) return { d: '', cost: 0 }
  const pts: P[] = [GOAL]
  for (let k = goalParent; k !== -1; k = parent[k]) pts.push(nodes[k])
  return {
    d: pts.map((p, k) => `${k ? 'L' : 'M'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join(''),
    cost: cost[goalParent] + d(nodes[goalParent], GOAL),
  }
})

const stats = computed(() => {
  void version.value
  return { nodes: nodes.length, iterations }
})

const straightLine = d(START, GOAL)
</script>

<template>
  <ConceptFrame
    kicker="Concept · Sampling-based planning"
    :title="star ? 'RRT*: a random tree that keeps improving' : 'RRT: a random tree that finds a way'"
    atlas="/simulations/path-planning/rrt-star-3d"
    learn="sampling-planning"
    :playing="loop.playing.value"
    @toggle="loop.toggle"
    @step="stepOnce"
    @reset="reset"
  >
    <div ref="root">
      <svg :viewBox="`0 0 ${OX * 2 + WX * S} ${OY * 2 + WY * S}`" role="img" aria-label="A tree of random branches growing from a start point around obstacles until it reaches the goal">
        <rect :x="OX" :y="OY" :width="WX * S" :height="WY * S" class="board" />
        <rect
          v-for="(o, k) in OBSTACLES"
          :key="k"
          :x="sx(o.x)"
          :y="sy(o.y + o.h)"
          :width="o.w * S"
          :height="o.h * S"
          rx="3"
          class="obstacle"
        />
        <path :d="edgesD" class="edges" />
        <template v-if="lastSample && lastNear">
          <line :x1="sx(lastNear[0])" :y1="sy(lastNear[1])" :x2="sx(lastSample[0])" :y2="sy(lastSample[1])" class="probe" />
          <circle :cx="sx(lastSample[0])" :cy="sy(lastSample[1])" r="3.5" class="sample" />
        </template>
        <path v-if="solution.d" :d="solution.d" class="solution" />
        <circle :cx="sx(START[0])" :cy="sy(START[1])" r="7" class="start" />
        <circle :cx="sx(GOAL[0])" :cy="sy(GOAL[1])" :r="eta * S" class="goal-zone" />
        <circle :cx="sx(GOAL[0])" :cy="sy(GOAL[1])" r="7" class="goal" />
      </svg>
    </div>

    <template #readout>
      <span>nodes <b>{{ stats.nodes }}</b></span>
      <span>iterations <b>{{ stats.iterations }}</b></span>
      <span v-if="solution.d">path cost <b>{{ solution.cost.toFixed(1) }}</b> (straight line {{ straightLine.toFixed(1) }})</span>
      <span v-else>searching…</span>
    </template>

    <template #controls>
      <ConceptSlider v-model="eta" label="η, step size" :min="0.5" :max="3" :step="0.1" />
      <ConceptSlider v-model="bias" label="b, goal bias" :min="0" :max="0.3" :step="0.01" :digits="2" />
      <label class="toggle">
        <input v-model="star" type="checkbox" />
        RRT* (choose parent and rewire)
      </label>
    </template>

    <template #caption>
      <p>
        The amber dot is the latest random sample; the tree reaches toward it by at most
        <b>η</b>. Because samples land everywhere, the tree is pulled into the biggest empty
        regions first, which is what makes RRT good at escaping a cluttered start: it never
        needs a map of free space, only a way to check one short edge at a time.
      </p>
      <p>
        Untick <b>RRT*</b> and the first path is the answer, kinks and all. With it on, watch
        the path cost fall after the first solution as rewiring pulls branches straight. A
        little <b>goal bias</b> finds the goal sooner; too much and the tree keeps running
        into the obstacle in front of it.
      </p>
    </template>
  </ConceptFrame>
</template>

<style scoped>
.board {
  fill: none;
  stroke: var(--uav-panel-border);
}
.obstacle {
  fill: var(--vp-c-text-2);
  opacity: 0.7;
}
.edges {
  fill: none;
  stroke: var(--uav-sky-400);
  stroke-width: 1.1;
  opacity: 0.7;
}
.probe {
  stroke: var(--uav-amber);
  stroke-width: 1;
  stroke-dasharray: 2 3;
}
.sample {
  fill: var(--uav-amber);
}
.solution {
  fill: none;
  stroke: var(--uav-teal);
  stroke-width: 3.5;
  stroke-linejoin: round;
  stroke-linecap: round;
}
.start {
  fill: var(--uav-sky-500);
}
.goal {
  fill: var(--uav-rose);
}
.goal-zone {
  fill: none;
  stroke: var(--uav-rose);
  stroke-dasharray: 3 4;
  opacity: 0.6;
}
.toggle {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  font-size: 0.84rem;
  color: var(--vp-c-text-2);
  accent-color: var(--vp-c-brand-1);
}
</style>
