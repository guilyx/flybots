<!-- Erwin Lejeune — 2026-12-20 -->
<script setup lang="ts">
/**
 * One Kalman filter cycle at a time, in one dimension.
 *
 * An aircraft moves along a line. Its estimate is a Gaussian belief, and
 * every cycle has the two halves every Kalman-family filter in the atlas
 * has (EKF, UKF, GPS–IMU fusion):
 *
 *   predict   x̂⁻ = x̂ + u            P⁻ = P + Q      the belief moves and widens
 *   update    K  = P⁻ / (P⁻ + R)
 *             x̂  = x̂⁻ + K (z − x̂⁻)   P = (1 − K) P⁻  and narrows again
 *
 * Each phase is animated on its own so you can watch the variance grow and
 * shrink. Noise comes from a seeded generator: everyone sees the same run.
 */
import { computed, ref } from 'vue'
import ConceptFrame from './ConceptFrame.vue'
import ConceptSlider from './ConceptSlider.vue'
import { gaussian, mulberry32 } from './rng'
import { useLoop } from './useLoop'

const U = 1.6 // commanded motion per cycle, metres
const PHASES = [
  { until: 1.3, name: 'predict', text: '1 · Predict: move by u, and grow the uncertainty by Q' },
  { until: 2.2, name: 'measure', text: '2 · Measure: a noisy reading z arrives, with variance R' },
  { until: 3.3, name: 'update', text: '3 · Update: blend prediction and measurement by the gain K' },
  { until: 4.1, name: 'hold', text: '3 · Update: the new belief is narrower than either alone' },
] as const
const CYCLE = PHASES[PHASES.length - 1].until

const q = ref(0.4)
const r = ref(1.5)

let rand = mulberry32(7)
const truth = ref(3)
const prev = ref({ m: 3, p: 1 })
const prior = ref({ m: 3, p: 1 })
const meas = ref(3)
const post = ref({ m: 3, p: 1 })
const gain = ref(0)
const phaseT = ref(0)
const cycles = ref(0)

function newCycle() {
  prev.value = { ...post.value }
  // Keep everything on screen: shift the world back when it runs off.
  if (truth.value > 19) {
    const shift = 16
    truth.value -= shift
    prev.value.m -= shift
  }
  truth.value += U + Math.sqrt(q.value) * gaussian(rand)
  const pm = prev.value.m + U
  const pp = prev.value.p + q.value
  prior.value = { m: pm, p: pp }
  meas.value = truth.value + Math.sqrt(r.value) * gaussian(rand)
  const k = pp / (pp + r.value)
  gain.value = k
  post.value = { m: pm + k * (meas.value - pm), p: (1 - k) * pp }
  cycles.value += 1
}

function reset() {
  rand = mulberry32(7)
  truth.value = 3
  post.value = { m: 3, p: 1 }
  phaseT.value = 0
  cycles.value = 0
  newCycle()
}
reset()

function step(dt: number) {
  phaseT.value += dt
  if (phaseT.value >= CYCLE) {
    phaseT.value -= CYCLE
    newCycle()
  }
}

const root = ref<HTMLElement | null>(null)
const loop = useLoop(root, { step, dt: 1 / 60 })

// ── what to show at this instant ───────────────────────────────────────
const phase = computed(() => PHASES.find((p) => phaseT.value < p.until) ?? PHASES[PHASES.length - 1])

function ease(a: number) {
  const s = Math.min(Math.max(a, 0), 1)
  return s * s * (3 - 2 * s)
}

function lerp(a: { m: number; p: number }, b: { m: number; p: number }, s: number) {
  return { m: a.m + (b.m - a.m) * s, p: a.p + (b.p - a.p) * s }
}

const belief = computed(() => {
  const t = phaseT.value
  if (t < PHASES[0].until) return lerp(prev.value, prior.value, ease(t / PHASES[0].until))
  if (t < PHASES[1].until) return prior.value
  if (t < PHASES[2].until)
    return lerp(prior.value, post.value, ease((t - PHASES[1].until) / (PHASES[2].until - PHASES[1].until)))
  return post.value
})

const measOpacity = computed(() => {
  const t = phaseT.value
  if (t < PHASES[0].until) return 0
  return ease((t - PHASES[0].until) / 0.4)
})
const showGhosts = computed(() => phaseT.value >= PHASES[1].until)
const updating = computed(() => phaseT.value >= PHASES[1].until)

// ── drawing ────────────────────────────────────────────────────────────
const X0 = 30
const X1 = 610
const SPAN = 24
const BASE = 214
const HEIGHT = 170 // px for a density of 1.0

const xOf = (x: number) => X0 + (x / SPAN) * (X1 - X0)

function curve(m: number, p: number) {
  const pts: string[] = []
  const s = Math.sqrt(p)
  for (let k = 0; k <= 160; k++) {
    const x = m - 4.5 * s + (9 * s * k) / 160
    const d = Math.exp(-((x - m) ** 2) / (2 * p)) / Math.sqrt(2 * Math.PI * p)
    const y = Math.max(BASE - d * HEIGHT, 26)
    pts.push(`${k ? 'L' : 'M'}${xOf(x).toFixed(1)},${y.toFixed(1)}`)
  }
  return pts.join('')
}
</script>

<template>
  <ConceptFrame
    kicker="Concept · State estimation"
    title="The Kalman filter: predict, then correct"
    atlas="/simulations/estimation/ekf"
    learn="state-estimation"
    :playing="loop.playing.value"
    @toggle="loop.toggle"
    @step="loop.stepOnce"
    @reset="reset"
  >
    <div ref="root">
      <svg viewBox="0 0 640 270" role="img" aria-label="Gaussian beliefs about an aircraft's position widening when it moves and narrowing when a measurement arrives">
        <text x="30" y="18" class="phase">{{ phase.text }}</text>

        <line :x1="X0" :x2="X1" :y1="BASE" :y2="BASE" class="axis-line" />
        <g v-for="m in [0, 4, 8, 12, 16, 20, 24]" :key="m">
          <line :x1="xOf(m)" :x2="xOf(m)" :y1="BASE" :y2="BASE + 4" class="axis-line" />
          <text :x="xOf(m)" :y="BASE + 16" class="axis" text-anchor="middle">{{ m }} m</text>
        </g>

        <!-- what we believed before this update, and what we measured -->
        <path v-if="showGhosts" :d="curve(prior.m, prior.p)" class="ghost ghost--prior" />
        <path :d="curve(meas, r)" class="meas" :style="{ opacity: measOpacity * (updating ? 0.55 : 1) }" />
        <line :x1="xOf(meas)" :x2="xOf(meas)" :y1="BASE - 6" :y2="BASE + 6" class="meas-tick" :style="{ opacity: measOpacity }" />

        <!-- the belief -->
        <path :d="curve(belief.m, belief.p)" :class="['belief', { 'belief--post': updating }]" />
        <line :x1="xOf(belief.m)" :x2="xOf(belief.m)" :y1="BASE" y2="40" class="mean" />

        <!-- where the aircraft really is (the filter never sees this) -->
        <g :transform="`translate(${xOf(truth)} ${BASE + 36})`">
          <line x1="-12" x2="12" y1="0" y2="0" class="arm" />
          <ellipse cx="-12" cy="-3" rx="6" ry="2" class="rotor" />
          <ellipse cx="12" cy="-3" rx="6" ry="2" class="rotor" />
          <rect x="-5" y="-4" width="10" height="7" rx="2" class="body" />
        </g>
        <text :x="xOf(truth) + 20" :y="BASE + 40" class="axis">true position</text>

        <g transform="translate(470 40)" class="legend">
          <line x1="0" x2="18" y1="0" y2="0" class="belief" /><text x="24" y="4">prediction</text>
          <line x1="0" x2="18" y1="16" y2="16" class="meas" /><text x="24" y="20">measurement</text>
          <line x1="0" x2="18" y1="32" y2="32" class="belief belief--post" /><text x="24" y="36">updated belief</text>
        </g>
      </svg>
    </div>

    <template #readout>
      <span>gain K <b>{{ gain.toFixed(2) }}</b></span>
      <span>P⁻ <b>{{ prior.p.toFixed(2) }}</b> → P <b>{{ post.p.toFixed(2) }}</b> m²</span>
      <span>error <b>{{ Math.abs(post.m - truth).toFixed(2) }} m</b></span>
      <span>cycle <b>{{ cycles }}</b></span>
    </template>

    <template #controls>
      <ConceptSlider v-model="q" label="Q, process noise" :min="0.05" :max="3" :step="0.05" unit="m²" :digits="2" />
      <ConceptSlider v-model="r" label="R, measurement noise" :min="0.05" :max="4" :step="0.05" unit="m²" :digits="2" />
    </template>

    <template #caption>
      <p>
        Predicting can only lose certainty: the belief moves by the commanded motion and
        its variance grows by <b>Q</b>. A measurement wins it back. The gain
        <b>K = P⁻ / (P⁻ + R)</b> is how far the estimate moves toward the reading: trust the
        sensor (small <b>R</b>) and K approaches 1; trust the model (small <b>Q</b>) and K
        falls toward 0.
      </p>
      <p>
        After a few cycles P⁻ and P stop changing: the filter has reached the steady state
        where what prediction loses, the update wins back. The EKF and UKF in the atlas do
        exactly this for the whole aircraft state, with a nonlinear model, and with
        covariance matrices where this has a single variance.
      </p>
    </template>
  </ConceptFrame>
</template>

<style scoped>
.phase {
  font-size: 13px;
  font-weight: 600;
  fill: var(--vp-c-text-1);
}
.axis {
  font-family: var(--uav-font-mono);
  font-size: 11px;
  fill: var(--vp-c-text-2);
}
.axis-line {
  stroke: var(--vp-c-text-3, var(--vp-c-text-2));
  stroke-width: 1;
  opacity: 0.6;
}
.belief {
  fill: none;
  stroke: var(--uav-sky-400);
  stroke-width: 2.4;
}
.belief--post {
  stroke: var(--uav-teal);
}
.ghost {
  fill: none;
  stroke-width: 1.4;
  stroke-dasharray: 4 4;
  opacity: 0.5;
}
.ghost--prior {
  stroke: var(--uav-sky-400);
}
.meas {
  fill: none;
  stroke: var(--uav-amber);
  stroke-width: 2;
}
.meas-tick {
  stroke: var(--uav-amber);
  stroke-width: 3;
}
.mean {
  stroke: var(--vp-c-text-2);
  stroke-width: 1;
  stroke-dasharray: 2 4;
}
.legend text {
  font-size: 11px;
  fill: var(--vp-c-text-2);
}
.arm {
  stroke: var(--vp-c-text-2);
  stroke-width: 2;
  stroke-linecap: round;
}
.rotor {
  fill: var(--uav-sky-400);
  opacity: 0.55;
}
.body {
  fill: var(--uav-sky-500);
}
</style>
