<!-- Erwin Lejeune — 2026-12-20 -->
# Concepts

The [atlas](/simulations/) shows each algorithm flying a full aircraft
model: rendered offline, with every term in play at once. That is the
honest picture, and often too busy to show *why* the algorithm works.

These explainers strip each idea down to the one mechanism that makes it
work, and run it live in your browser. Pause, step through it, drag the
knobs, and watch the mechanism respond. Each one links to the atlas page
where the full version flies, and to the
[learn.robotics](https://github.com/guilyx/learn.robotics) course for the
theory behind it.

::: tip Reading them
Every explainer has a caption that says what to try. The quickest way to
understand a parameter is to set it to zero and see what breaks.
:::

## Feedback control: PID

<PidConcept />

## Estimation: the Kalman filter

<KalmanConcept />

## Graph search: Dijkstra, A*, greedy

<AStarConcept />

## Sampling: RRT and RRT*

<RrtConcept />

## Path following: pure pursuit

<PurePursuitConcept />

## Swarms: flocking

<FlockingConcept />

## Write an explainer

An explainer is a Vue component in `docs/.vitepress/theme/concepts/`. The
shared parts do the work that is the same for all of them, so a new one
is mostly its simulation and its drawing:

| Piece | What it gives you |
|---|---|
| `useLoop(root, { step, dt })` | A fixed-step clock: your `step(dt)` runs at the same rate on any display. It runs only while playing and on screen, and starts paused for visitors who ask for reduced motion. |
| `ConceptFrame` | The title, play / step / reset, the readout and controls rows, the caption, and the links to the atlas and learn.robotics. |
| `ConceptSlider` | A labelled range input with a live value. |
| `mulberry32`, `gaussian` | Seeded randomness, so every visitor sees the same run and a caption can say "watch the third measurement". |
| `learnRobotics.ts` | The learn.robotics topics and their URLs, in one place. |

The shape of one, in outline:

```vue
<script setup lang="ts">
import { ref } from 'vue'
import ConceptFrame from './ConceptFrame.vue'
import ConceptSlider from './ConceptSlider.vue'
import { useLoop } from './useLoop'

const gain = ref(1)
const x = ref(1)

function reset() { x.value = 1 }
function step(dt: number) { x.value += -gain.value * x.value * dt }

const root = ref<HTMLElement | null>(null)
const loop = useLoop(root, { step, dt: 1 / 120 })
</script>

<template>
  <ConceptFrame
    kicker="Concept · Feedback control"
    title="Exponential decay"
    atlas="/simulations/path-tracking/pid-hover"
    learn="feedback-control"
    :playing="loop.playing.value"
    @toggle="loop.toggle" @step="loop.stepOnce" @reset="reset"
  >
    <div ref="root"><svg viewBox="0 0 640 200"><!-- draw x --></svg></div>
    <template #controls>
      <ConceptSlider v-model="gain" label="gain" :min="0" :max="5" />
    </template>
    <template #caption>What to watch for, and what to try.</template>
  </ConceptFrame>
</template>
```

Then register it in `docs/.vitepress/theme/index.ts`, add it to this page,
and drop it into the "See It Move" section of the atlas page it explains.

A few rules keep them worth having:

- **One mechanism per explainer.** If a caption needs to explain two
  ideas, it is two explainers.
- **Simulate, don't fake it.** The motion comes from the same equations as
  the algorithm, stepped in time. A tween that only looks right teaches
  nothing when a knob moves.
- **Every knob changes something you can see**, and the caption says what.
- **Colours come from the theme tokens** (`--uav-sky-400`, `--uav-amber`,
  …), so the explainer works in light and dark mode.
