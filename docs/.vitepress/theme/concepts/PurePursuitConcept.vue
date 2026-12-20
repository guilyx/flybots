<!-- Erwin Lejeune — 2026-12-20 -->
<script setup lang="ts">
/**
 * Pure pursuit: chase a point a fixed distance ahead on the path.
 *
 * Each step, find the point on the path one lookahead distance L away,
 * and steer onto the circle that is tangent to the current heading and
 * passes through it:
 *
 *     κ = 2 sin α / L        ω = v κ
 *
 * where α is the angle to that point in the body frame. The vehicle's
 * turn rate follows the command through a first-order lag (τ = 0.35 s),
 * as a real aircraft's does; without it, any L would look perfect and the
 * one knob pure pursuit has would teach nothing.
 */
import { computed, ref, shallowRef } from 'vue'
import ConceptFrame from './ConceptFrame.vue'
import ConceptSlider from './ConceptSlider.vue'
import { useLoop } from './useLoop'

const TAU = 0.35
const OMEGA_MAX = 2.6
const TRAIL = 5 // seconds

// A figure-of-eight: two tight lobes joined by gentle crossings.
const N = 720
const PATH: [number, number][] = Array.from({ length: N }, (_, k) => {
  const s = (2 * Math.PI * k) / N
  return [9 * Math.sin(s), 5 * Math.sin(2 * s)]
})

const lookahead = ref(2.2)
const speed = ref(3)

const pos = ref<[number, number]>([0, 0])
const heading = ref(0)
const omega = ref(0)
const nearest = ref(0)
const target = ref<[number, number]>([0, 0])
const kappa = ref(0)
const trail = shallowRef<{ p: [number, number]; t: number; e: number }[]>([])
const t = ref(0)
let sinceSample = 0

function dist(a: [number, number], b: [number, number]) {
  return Math.hypot(a[0] - b[0], a[1] - b[1])
}

function reset() {
  // Start beside the path, pointing the wrong way a little, so there is
  // something to converge from.
  pos.value = [-1.2, -1.6]
  heading.value = 0.2
  omega.value = 0
  nearest.value = 0
  t.value = 0
  trail.value = []
  sinceSample = 0
  locate()
}

function locate() {
  // Search forward from the last nearest point only: the path crosses
  // itself, and a global search would jump to the other branch.
  let best = nearest.value
  let bd = Infinity
  for (let k = -6; k < 90; k++) {
    const i = (nearest.value + k + N) % N
    const d = dist(PATH[i], pos.value)
    if (d < bd) {
      bd = d
      best = i
    }
  }
  nearest.value = best
  let j = best
  for (let k = 0; k < N / 2; k++) {
    j = (best + k) % N
    if (dist(PATH[j], pos.value) >= lookahead.value) break
  }
  target.value = PATH[j]
  return bd
}

function step(dt: number) {
  const err = locate()
  const dx = target.value[0] - pos.value[0]
  const dy = target.value[1] - pos.value[1]
  const d = Math.max(Math.hypot(dx, dy), 1e-6)
  const alpha = Math.atan2(dy, dx) - heading.value
  kappa.value = (2 * Math.sin(alpha)) / d
  const cmd = Math.max(-OMEGA_MAX, Math.min(OMEGA_MAX, speed.value * kappa.value))
  omega.value += ((cmd - omega.value) * dt) / TAU
  heading.value += omega.value * dt
  pos.value = [
    pos.value[0] + speed.value * Math.cos(heading.value) * dt,
    pos.value[1] + speed.value * Math.sin(heading.value) * dt,
  ]
  t.value += dt

  sinceSample += dt
  if (sinceSample >= 1 / 30) {
    sinceSample = 0
    const kept = trail.value.filter((s) => s.t >= t.value - TRAIL)
    kept.push({ p: pos.value, t: t.value, e: err })
    trail.value = kept
  }
}

reset()
const root = ref<HTMLElement | null>(null)
const loop = useLoop(root, { step, dt: 1 / 120 })

// ── drawing ────────────────────────────────────────────────────────────
const S = 25
const sx = (x: number) => 320 + x * S
const sy = (y: number) => 175 - y * S

const pathD = PATH.map((p, k) => `${k ? 'L' : 'M'}${sx(p[0]).toFixed(1)},${sy(p[1]).toFixed(1)}`).join('') + 'Z'
const trailD = computed(() =>
  trail.value.map((s, k) => `${k ? 'L' : 'M'}${sx(s.p[0]).toFixed(1)},${sy(s.p[1]).toFixed(1)}`).join(''),
)

// The arc pure pursuit is steering onto, from the vehicle to the target.
const arcD = computed(() => {
  const [x0, y0] = [sx(pos.value[0]), sy(pos.value[1])]
  const [x1, y1] = [sx(target.value[0]), sy(target.value[1])]
  if (Math.abs(kappa.value) < 1e-3) return `M${x0},${y0}L${x1},${y1}`
  const r = Math.abs(1 / kappa.value) * S
  // SVG measures the sweep in its y-down frame, so a left
  // (counter-clockwise) turn as seen on screen is sweep-flag 0.
  return `M${x0},${y0}A${r},${r} 0 0 ${kappa.value > 0 ? 0 : 1} ${x1},${y1}`
})

const vehicle = computed(() => `translate(${sx(pos.value[0])} ${sy(pos.value[1])}) rotate(${(-heading.value * 180) / Math.PI})`)

const rmsError = computed(() => {
  const tr = trail.value
  if (!tr.length) return 0
  return Math.sqrt(tr.reduce((a, s) => a + s.e * s.e, 0) / tr.length)
})
</script>

<template>
  <ConceptFrame
    kicker="Concept · Path following"
    title="Pure pursuit: steer for a point ahead"
    atlas="/simulations/path-tracking/pure-pursuit"
    learn="path-following"
    :playing="loop.playing.value"
    @toggle="loop.toggle"
    @step="loop.stepOnce"
    @reset="reset"
  >
    <div ref="root">
      <svg viewBox="0 0 640 350" role="img" aria-label="A vehicle following a figure-of-eight path by steering toward a point a fixed distance ahead">
        <path :d="pathD" class="track" />
        <path :d="trailD" class="trail" />
        <circle :cx="sx(pos[0])" :cy="sy(pos[1])" :r="lookahead * S" class="look" />
        <path :d="arcD" class="arc" />
        <line :x1="sx(pos[0])" :y1="sy(pos[1])" :x2="sx(target[0])" :y2="sy(target[1])" class="chord" />
        <circle :cx="sx(target[0])" :cy="sy(target[1])" r="5.5" class="target" />
        <g :transform="vehicle">
          <path d="M11,0 L-7,6.5 L-3.5,0 L-7,-6.5 Z" class="vehicle" />
        </g>
      </svg>
    </div>

    <template #readout>
      <span>cross-track error (RMS, last {{ TRAIL }} s) <b>{{ rmsError.toFixed(2) }} m</b></span>
      <span>curvature command <b>{{ kappa.toFixed(2) }} 1/m</b></span>
    </template>

    <template #controls>
      <ConceptSlider v-model="lookahead" label="L, lookahead distance" :min="0.9" :max="5" :step="0.1" unit="m" />
      <ConceptSlider v-model="speed" label="v, speed" :min="1" :max="6" :step="0.1" unit="m/s" />
    </template>

    <template #caption>
      <p>
        The dashed circle is the lookahead distance <b>L</b>; the red point is where it meets
        the path ahead, and the curved line is the arc the vehicle is steering onto. That one
        distance is the whole tuning.
      </p>
      <p>
        Shorten <b>L</b> and the vehicle reacts to every small error, faster than its own
        turning lag lets it follow through, so it overshoots and weaves; at the bottom of the
        range it barely recovers. Lengthen <b>L</b> and the ride is smooth, but it cuts the
        inside of every lobe, because it is aiming at a point it will not reach for a while.
        Faster speeds need a longer L for the same reason, which is why practical controllers
        scale L with v.
      </p>
    </template>
  </ConceptFrame>
</template>

<style scoped>
.track {
  fill: none;
  stroke: var(--vp-c-text-2);
  stroke-width: 1.4;
  stroke-dasharray: 6 5;
  opacity: 0.55;
}
.trail {
  fill: none;
  stroke: var(--uav-sky-400);
  stroke-width: 2.6;
  stroke-linecap: round;
  stroke-linejoin: round;
}
.look {
  fill: var(--vp-c-brand-soft);
  stroke: var(--uav-sky-400);
  stroke-dasharray: 3 4;
  opacity: 0.8;
}
.arc {
  fill: none;
  stroke: var(--uav-teal);
  stroke-width: 2;
}
.chord {
  stroke: var(--uav-rose);
  stroke-width: 1;
  stroke-dasharray: 2 3;
}
.target {
  fill: var(--uav-rose);
}
.vehicle {
  fill: var(--uav-amber);
  stroke: var(--vp-c-bg);
  stroke-width: 1;
}
</style>
