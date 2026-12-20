<!-- Erwin Lejeune — 2026-12-20 -->
<script setup lang="ts">
/**
 * Reynolds flocking: three local rules, one global behaviour.
 *
 * Each agent only sees neighbours within its perception radius and steers
 * by the weighted sum of three rules:
 *
 *   separation  move away from neighbours that are too close
 *   alignment   match the neighbours' average heading
 *   cohesion    move toward the neighbours' average position
 *
 * No agent knows where the flock is going. The order parameter
 *     φ = | Σ vᵢ / |vᵢ| | / N
 * is 1 when every agent flies the same way and near 0 when they scatter.
 * The amber agent shows what one of them can see.
 */
import { computed, ref, shallowRef } from 'vue'
import ConceptFrame from './ConceptFrame.vue'
import ConceptSlider from './ConceptSlider.vue'
import { mulberry32 } from './rng'
import { useLoop } from './useLoop'

const W = 640
const H = 340
const N = 70
const VIEW = 52 // perception radius, px
const PERSONAL = 20 // separation radius, px
const V_MAX = 110
const A_MAX = 240

const wSep = ref(1.6)
const wAli = ref(1.0)
const wCoh = ref(0.9)

interface Boid {
  x: number
  y: number
  vx: number
  vy: number
}

const boids = shallowRef<Boid[]>([])
const order = ref(0)

function reset() {
  const rand = mulberry32(11)
  boids.value = Array.from({ length: N }, () => {
    const a = rand() * 2 * Math.PI
    const s = V_MAX * (0.5 + 0.5 * rand())
    return { x: rand() * W, y: rand() * H, vx: s * Math.cos(a), vy: s * Math.sin(a) }
  })
  order.value = 0
}
reset()

// Shortest offset on the wrap-around world.
function wrap(d: number, size: number) {
  if (d > size / 2) return d - size
  if (d < -size / 2) return d + size
  return d
}

function limit(x: number, y: number, max: number): [number, number] {
  const m = Math.hypot(x, y)
  return m > max ? [(x / m) * max, (y / m) * max] : [x, y]
}

function steer(dx: number, dy: number, b: Boid): [number, number] {
  // Reynolds: desired velocity at full speed in that direction, minus the
  // current velocity, is the steering force.
  const m = Math.hypot(dx, dy)
  if (m < 1e-9) return [0, 0]
  return limit((dx / m) * V_MAX - b.vx, (dy / m) * V_MAX - b.vy, A_MAX)
}

function step(dt: number) {
  const old = boids.value
  const next: Boid[] = []
  let sx = 0
  let sy = 0
  for (const b of old) {
    let sepX = 0, sepY = 0, aliX = 0, aliY = 0, cohX = 0, cohY = 0, n = 0
    for (const o of old) {
      if (o === b) continue
      const dx = wrap(o.x - b.x, W)
      const dy = wrap(o.y - b.y, H)
      const dist = Math.hypot(dx, dy)
      if (dist > VIEW) continue
      n += 1
      aliX += o.vx
      aliY += o.vy
      cohX += dx
      cohY += dy
      if (dist < PERSONAL && dist > 1e-6) {
        // Closer neighbours push harder.
        sepX -= dx / (dist * dist)
        sepY -= dy / (dist * dist)
      }
    }
    let ax = 0
    let ay = 0
    if (n) {
      const [s1, s2] = steer(sepX, sepY, b)
      const [a1, a2] = steer(aliX / n, aliY / n, b)
      const [c1, c2] = steer(cohX / n, cohY / n, b)
      ax = wSep.value * s1 + wAli.value * a1 + wCoh.value * c1
      ay = wSep.value * s2 + wAli.value * a2 + wCoh.value * c2
    }
    ;[ax, ay] = limit(ax, ay, A_MAX)
    let [vx, vy] = limit(b.vx + ax * dt, b.vy + ay * dt, V_MAX)
    // A minimum speed: these are aircraft, not birds that can hover.
    const sp = Math.hypot(vx, vy)
    if (sp < V_MAX * 0.4) {
      vx = (vx / (sp || 1)) * V_MAX * 0.4
      vy = (vy / (sp || 1)) * V_MAX * 0.4
    }
    next.push({ x: (b.x + vx * dt + W) % W, y: (b.y + vy * dt + H) % H, vx, vy })
    const s = Math.hypot(vx, vy) || 1
    sx += vx / s
    sy += vy / s
  }
  boids.value = next
  order.value = Math.hypot(sx, sy) / N
}

const root = ref<HTMLElement | null>(null)
const loop = useLoop(root, { step, dt: 1 / 60 })

// ── drawing ────────────────────────────────────────────────────────────
const shapes = computed(() =>
  boids.value.map((b) => `translate(${b.x.toFixed(1)} ${b.y.toFixed(1)}) rotate(${((Math.atan2(b.vy, b.vx) * 180) / Math.PI).toFixed(1)})`),
)

const focus = computed(() => {
  const b = boids.value[0]
  if (!b) return null
  const lines = boids.value.slice(1).flatMap((o) => {
    const dx = wrap(o.x - b.x, W)
    const dy = wrap(o.y - b.y, H)
    return Math.hypot(dx, dy) <= VIEW ? [{ x: b.x + dx, y: b.y + dy }] : []
  })
  return { b, lines }
})
</script>

<template>
  <ConceptFrame
    kicker="Concept · Swarms"
    title="Flocking from three local rules"
    atlas="/simulations/swarm/reynolds-flocking"
    learn="multi-robot"
    :playing="loop.playing.value"
    @toggle="loop.toggle"
    @step="loop.stepOnce"
    @reset="reset"
  >
    <div ref="root">
      <svg :viewBox="`0 0 ${W} ${H}`" role="img" aria-label="Seventy agents flocking on a wrap-around field, one highlighted with its perception radius">
        <template v-if="focus">
          <circle :cx="focus.b.x" :cy="focus.b.y" :r="VIEW" class="view" />
          <circle :cx="focus.b.x" :cy="focus.b.y" :r="PERSONAL" class="personal" />
          <line
            v-for="(p, k) in focus.lines"
            :key="k"
            :x1="focus.b.x"
            :y1="focus.b.y"
            :x2="p.x"
            :y2="p.y"
            class="link"
          />
        </template>
        <path
          v-for="(tf, k) in shapes"
          :key="k"
          :transform="tf"
          d="M7,0 L-5,4 L-2.5,0 L-5,-4 Z"
          :class="k === 0 ? 'boid boid--focus' : 'boid'"
        />
      </svg>
    </div>

    <template #readout>
      <span>order φ <b>{{ order.toFixed(2) }}</b> (1 = all aligned)</span>
      <span>amber agent sees <b>{{ focus?.lines.length ?? 0 }}</b> neighbours</span>
    </template>

    <template #controls>
      <ConceptSlider v-model="wSep" label="separation" :min="0" :max="4" :step="0.1" />
      <ConceptSlider v-model="wAli" label="alignment" :min="0" :max="4" :step="0.1" />
      <ConceptSlider v-model="wCoh" label="cohesion" :min="0" :max="4" :step="0.1" />
    </template>

    <template #caption>
      <p>
        Every agent reacts only to what is inside its circle, yet the group turns, splits
        and merges like one flock. Set <b>alignment</b> to zero and φ collapses: the agents
        still bunch up, but every cluster mills about with no common heading. Set
        <b>separation</b> to zero and they pile onto each other; set <b>cohesion</b> to zero
        and they stream in parallel lanes that never gather.
      </p>
      <p>
        That locality is the point for a drone swarm: each aircraft needs only its
        neighbours' positions and velocities, so the swarm scales without a central planner
        or a global radio link.
      </p>
    </template>
  </ConceptFrame>
</template>

<style scoped>
.boid {
  fill: var(--uav-sky-400);
}
.boid--focus {
  fill: var(--uav-amber);
}
.view {
  fill: var(--vp-c-brand-soft);
  stroke: var(--uav-amber);
  stroke-dasharray: 3 4;
  opacity: 0.7;
}
.personal {
  fill: none;
  stroke: var(--uav-rose);
  stroke-dasharray: 2 3;
  opacity: 0.7;
}
.link {
  stroke: var(--uav-amber);
  stroke-width: 0.8;
  opacity: 0.6;
}
</style>
