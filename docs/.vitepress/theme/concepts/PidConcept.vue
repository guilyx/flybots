<!-- Erwin Lejeune — 2026-12-20 -->
<script setup lang="ts">
/**
 * PID altitude hold, term by term.
 *
 * A multirotor's height under a PID thrust law, with the three terms drawn
 * as bars so you can see which one is doing the work at each moment. The
 * aircraft carries a payload the controller does not know about: its
 * feed-forward assumes 1.0 kg while it weighs 1.3 kg. That is what makes
 * the integral term necessary, rather than a box to tick.
 *
 * Model (vertical axis only, the same law as the pid_hover simulation's
 * outer loop):
 *     u = Kp e + Ki ∫e dt − Kd ż          e = z_ref − z
 *     T = m̂ (g + u),  clamped to [0, 2 m̂ g]
 *     z̈ = T / m − g
 * The integrator stops while the thrust is saturated (anti-windup), and
 * the derivative acts on the measurement, not the error, so a setpoint
 * step does not kick the thrust.
 */
import { computed, ref, shallowRef } from 'vue'
import ConceptFrame from './ConceptFrame.vue'
import ConceptSlider from './ConceptSlider.vue'
import { useLoop } from './useLoop'

const G = 9.81
const M_HAT = 1.0 // what the controller assumes
const WINDOW = 10 // seconds of history on the plot
const T_MAX = 2 * M_HAT * G

const kp = ref(4)
const ki = ref(0.6)
const kd = ref(2.6)
const payload = ref(true)

const mass = computed(() => (payload.value ? 1.3 : 1.0))

interface Sample {
  t: number
  z: number
  ref: number
}

const t = ref(0)
const z = ref(0)
const vz = ref(0)
const integ = ref(0)
const terms = ref({ p: 0, i: 0, d: 0 })
const thrust = ref(0)
const saturated = ref(false)
const history = shallowRef<Sample[]>([])
let sinceSample = 0

function reference(time: number) {
  // A step up, a step down, repeat: long enough to settle each way.
  return time % 12 < 6 ? 3 : 1.2
}

function reset() {
  t.value = 0
  z.value = 0
  vz.value = 0
  integ.value = 0
  terms.value = { p: 0, i: 0, d: 0 }
  thrust.value = 0
  history.value = []
  sinceSample = 0
}

function step(dt: number) {
  const zr = reference(t.value)
  const e = zr - z.value
  const p = kp.value * e
  const i = ki.value * integ.value
  const d = -kd.value * vz.value
  const raw = M_HAT * (G + p + i + d)
  const T = Math.min(Math.max(raw, 0), T_MAX)
  const sat = T !== raw
  // Anti-windup: only integrate while the actuator can still respond.
  if (!sat) integ.value = Math.min(Math.max(integ.value + e * dt, -8), 8)

  let acc = T / mass.value - G
  vz.value += acc * dt
  z.value += vz.value * dt
  if (z.value <= 0) {
    // On the ground: the floor pushes back.
    z.value = 0
    if (vz.value < 0) vz.value = 0
    acc = 0
  }
  t.value += dt
  terms.value = { p, i, d }
  thrust.value = T
  saturated.value = sat

  sinceSample += dt
  if (sinceSample >= 1 / 30) {
    sinceSample = 0
    const h = history.value.filter((s) => s.t >= t.value - WINDOW)
    h.push({ t: t.value, z: z.value, ref: zr })
    history.value = h
  }
}

const root = ref<HTMLElement | null>(null)
const loop = useLoop(root, { step, dt: 1 / 240 })

// Nothing resets when a knob moves: changing a gain or dropping the
// payload mid-flight, and watching the loop respond, is the point.

// ── drawing ────────────────────────────────────────────────────────────
const PLOT_X0 = 132
const PLOT_X1 = 620
const Y0 = 196 // z = 0
const SCALE = 42 // px per metre

const yOf = (h: number) => Y0 - h * SCALE
const xOf = (time: number) => PLOT_X0 + ((time - (t.value - WINDOW)) / WINDOW) * (PLOT_X1 - PLOT_X0)

const zPath = computed(() =>
  history.value.map((s, k) => `${k ? 'L' : 'M'}${xOf(s.t).toFixed(1)},${yOf(s.z).toFixed(1)}`).join(''),
)
const refPath = computed(() =>
  history.value.map((s, k) => `${k ? 'L' : 'M'}${xOf(s.t).toFixed(1)},${yOf(s.ref).toFixed(1)}`).join(''),
)

const BAR_MAX = 12 // m/s² at full bar length
const barW = (v: number) => (Math.max(-BAR_MAX, Math.min(BAR_MAX, v)) / BAR_MAX) * 150
const bars = computed(() => [
  { key: 'P', label: 'P  Kp·e', value: terms.value.p, cls: 'bar--p' },
  { key: 'I', label: 'I  Ki·∫e', value: terms.value.i, cls: 'bar--i' },
  { key: 'D', label: 'D  −Kd·ż', value: terms.value.d, cls: 'bar--d' },
])

const error = computed(() => reference(t.value) - z.value)
</script>

<template>
  <ConceptFrame
    kicker="Concept · Feedback control"
    title="PID altitude hold, term by term"
    atlas="/simulations/path-tracking/pid-hover"
    learn="feedback-control"
    :playing="loop.playing.value"
    @toggle="loop.toggle"
    @step="loop.stepOnce"
    @reset="reset"
  >
    <div ref="root">
      <svg viewBox="0 0 640 300" role="img" aria-label="A drone climbing to a target height, with a plot of its height over time and bars for the P, I and D terms">
        <!-- metre grid -->
        <g class="grid">
          <line v-for="h in [0, 1, 2, 3, 4]" :key="h" x1="20" :x2="PLOT_X1" :y1="yOf(h)" :y2="yOf(h)" />
          <text v-for="h in [0, 1, 2, 3, 4]" :key="`l${h}`" :x="PLOT_X1 + 6" :y="yOf(h) + 4" class="axis">{{ h }} m</text>
        </g>

        <!-- the aircraft, on its own lane at the left -->
        <line x1="20" x2="112" :y1="yOf(reference(t))" :y2="yOf(reference(t))" class="ref" />
        <g :transform="`translate(66 ${yOf(z)})`">
          <line x1="0" y1="6" x2="0" :y2="6 + (thrust / T_MAX) * 34" class="thrust" :class="{ 'thrust--sat': saturated }" />
          <line x1="-26" y1="-4" x2="26" y2="-4" class="arm" />
          <ellipse cx="-26" cy="-8" rx="12" ry="3" class="rotor" />
          <ellipse cx="26" cy="-8" rx="12" ry="3" class="rotor" />
          <rect x="-11" y="-9" width="22" height="13" rx="4" class="body" :class="{ 'body--load': payload }" />
          <rect v-if="payload" x="-6" y="4" width="12" height="8" rx="2" class="load" />
        </g>
        <line :x1="PLOT_X0 - 10" :x2="PLOT_X0 - 10" y1="20" :y2="Y0" class="divider" />

        <!-- height over the last ten seconds -->
        <path :d="refPath" class="ref" fill="none" />
        <path :d="zPath" class="trace" fill="none" />
        <text :x="PLOT_X0" y="16" class="axis">height z(t), last {{ WINDOW }} s</text>

        <!-- the three terms -->
        <g transform="translate(0 222)">
          <line x1="380" x2="380" y1="-4" y2="72" class="divider" />
          <g v-for="(b, k) in bars" :key="b.key" :transform="`translate(0 ${k * 24})`">
            <text x="170" y="12" class="term-label">{{ b.label }}</text>
            <rect
              :x="b.value >= 0 ? 380 : 380 + barW(b.value)"
              y="2"
              :width="Math.abs(barW(b.value))"
              height="14"
              rx="3"
              :class="['bar', b.cls]"
            />
            <text :x="545" y="13" class="axis">{{ b.value >= 0 ? '+' : '' }}{{ b.value.toFixed(2) }} m/s²</text>
          </g>
        </g>
      </svg>
    </div>

    <template #readout>
      <span>error <b>{{ error.toFixed(3) }} m</b></span>
      <span>thrust <b>{{ thrust.toFixed(1) }} N</b><template v-if="saturated"> (saturated)</template></span>
      <span>mass <b>{{ mass.toFixed(1) }} kg</b>, controller assumes <b>{{ M_HAT.toFixed(1) }} kg</b></span>
    </template>

    <template #controls>
      <ConceptSlider v-model="kp" label="Kp, proportional" :min="0" :max="12" :step="0.1" />
      <ConceptSlider v-model="ki" label="Ki, integral" :min="0" :max="4" :step="0.05" :digits="2" />
      <ConceptSlider v-model="kd" label="Kd, derivative" :min="0" :max="8" :step="0.1" />
      <label class="toggle">
        <input v-model="payload" type="checkbox" />
        Unmodelled 0.3 kg payload
      </label>
    </template>

    <template #caption>
      <p>
        <b>P</b> pulls toward the target in proportion to the error. <b>D</b> pushes against
        the climb rate, so the aircraft brakes before it arrives instead of after.
        <b>I</b> accumulates whatever error is left: here, the payload the controller does
        not know about. Set <b>Ki</b> to zero and the aircraft settles short of the line,
        by Δm·g / (m̂·Kp): about 0.7 m at Kp = 4. Untick the payload and the gap closes.
      </p>
      <p>
        Try <b>Kd</b> = 0 to see the overshoot D was preventing, or a large <b>Kp</b> to see
        the thrust saturate and the integrator stop (anti-windup).
      </p>
    </template>
  </ConceptFrame>
</template>

<style scoped>
.grid line {
  stroke: var(--uav-grid-line);
  stroke-width: 1;
}
.axis,
.term-label {
  font-family: var(--uav-font-mono);
  font-size: 11px;
  fill: var(--vp-c-text-2);
}
.term-label {
  fill: var(--vp-c-text-1);
}
.divider {
  stroke: var(--uav-panel-border);
}
.ref {
  stroke: var(--uav-amber);
  stroke-width: 1.6;
  stroke-dasharray: 5 4;
}
.trace {
  stroke: var(--uav-sky-400);
  stroke-width: 2.2;
  stroke-linejoin: round;
}
.arm {
  stroke: var(--vp-c-text-2);
  stroke-width: 3;
  stroke-linecap: round;
}
.rotor {
  fill: var(--uav-sky-400);
  opacity: 0.55;
}
.body {
  fill: var(--uav-sky-500);
}
.load {
  fill: var(--uav-rose);
}
.thrust {
  stroke: var(--uav-teal);
  stroke-width: 4;
  stroke-linecap: round;
  opacity: 0.8;
}
.thrust--sat {
  stroke: var(--uav-rose);
}
.bar--p {
  fill: var(--uav-sky-400);
}
.bar--i {
  fill: var(--uav-violet);
}
.bar--d {
  fill: var(--uav-teal);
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
