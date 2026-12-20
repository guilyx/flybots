// Erwin Lejeune — 2026-12-20
/**
 * The clock every concept explainer runs on.
 *
 * Simulations advance in fixed steps (`dt`), whatever the display's frame
 * rate, so an explainer behaves the same on a 60 Hz laptop and a 120 Hz
 * phone, and the physics never depends on how fast the browser draws.
 *
 * The loop only runs while it is playing *and* on screen: a page with six
 * explainers costs nothing for the five you are not looking at. Visitors
 * who ask for reduced motion get a paused explainer with its first frame
 * drawn; pressing play is their choice.
 */
import { onMounted, onUnmounted, ref, watch, type Ref } from 'vue'

export interface LoopOptions {
  /** Advance the simulation by `dt` seconds. */
  step: (dt: number) => void
  /** Fixed simulation step in seconds. */
  dt?: number
  /** Start playing on mount (ignored under prefers-reduced-motion). */
  autoplay?: boolean
}

export function useLoop(root: Ref<HTMLElement | null>, options: LoopOptions) {
  const dt = options.dt ?? 1 / 60
  const playing = ref(false)
  const speed = ref(1)
  const reducedMotion = ref(false)
  const visible = ref(false)

  let raf: number | undefined
  let last: number | undefined
  let carry = 0
  let observer: IntersectionObserver | undefined

  function frame(now: number) {
    if (last === undefined) last = now
    // Clamp the gap so a background tab does not come back and replay
    // minutes of simulation in one frame.
    carry += Math.min((now - last) / 1000, 0.1) * speed.value
    last = now
    let steps = 0
    while (carry >= dt && steps < 600) {
      options.step(dt)
      carry -= dt
      steps += 1
    }
    raf = requestAnimationFrame(frame)
  }

  function start() {
    if (raf !== undefined) return
    last = undefined
    raf = requestAnimationFrame(frame)
  }

  function stop() {
    if (raf !== undefined) cancelAnimationFrame(raf)
    raf = undefined
  }

  watch([playing, visible], ([p, v]) => (p && v ? start() : stop()))

  onMounted(() => {
    reducedMotion.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    playing.value = (options.autoplay ?? true) && !reducedMotion.value
    if (root.value && 'IntersectionObserver' in window) {
      observer = new IntersectionObserver(
        (entries) => (visible.value = entries.some((e) => e.isIntersecting)),
        { rootMargin: '80px' },
      )
      observer.observe(root.value)
    } else {
      visible.value = true
    }
  })

  onUnmounted(() => {
    stop()
    observer?.disconnect()
  })

  return {
    playing,
    speed,
    reducedMotion,
    toggle: () => (playing.value = !playing.value),
    /** Advance one step while paused, for walking through by hand. */
    stepOnce: () => options.step(dt),
  }
}
