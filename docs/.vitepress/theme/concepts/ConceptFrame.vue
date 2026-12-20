<!-- Erwin Lejeune — 2026-12-20 -->
<script setup lang="ts">
/**
 * The shell every concept explainer sits in: a title, the animated figure,
 * play / step / reset, the knobs, a live readout, a caption saying what to
 * watch for, and links onward.
 *
 * The explainer owns its simulation and its clock (useLoop); this component
 * only lays it out, so every explainer looks and behaves the same and a new
 * one is mostly the drawing.
 *
 * On the atlas page an explainer is embedded in, the "see it in the atlas"
 * link would point at the page you are on, so it is left out there.
 */
import { computed } from 'vue'
import { useData, withBase } from 'vitepress'
import { learnUrl, LEARN_TOPICS, type LearnTopicId } from './learnRobotics'

const props = defineProps<{
  title: string
  kicker: string
  playing: boolean
  /** Site-absolute link to the atlas page that runs this on an aircraft. */
  atlas?: string
  /** The learn.robotics topic this concept belongs to. */
  learn?: LearnTopicId
}>()

const emit = defineEmits<{ toggle: []; step: []; reset: [] }>()

const { page } = useData()

const showAtlas = computed(() => {
  if (!props.atlas) return false
  const here = '/' + page.value.relativePath.replace(/(index)?\.md$/, '')
  return here.replace(/\/$/, '') !== props.atlas.replace(/\/$/, '')
})
</script>

<template>
  <figure class="concept">
    <header class="concept__head">
      <div>
        <div class="concept__kicker">{{ kicker }}</div>
        <div class="concept__title">{{ title }}</div>
      </div>
      <div class="concept__transport" role="group" aria-label="Animation controls">
        <button
          type="button"
          class="concept__btn concept__btn--primary"
          :aria-pressed="playing"
          @click="emit('toggle')"
        >
          {{ playing ? 'Pause' : 'Play' }}
        </button>
        <button type="button" class="concept__btn" :disabled="playing" @click="emit('step')">
          Step
        </button>
        <button type="button" class="concept__btn" @click="emit('reset')">Reset</button>
      </div>
    </header>

    <div class="concept__stage">
      <slot />
    </div>

    <div v-if="$slots.readout" class="concept__readout">
      <slot name="readout" />
    </div>

    <div v-if="$slots.controls" class="concept__controls">
      <slot name="controls" />
    </div>

    <figcaption class="concept__caption">
      <slot name="caption" />
    </figcaption>

    <footer v-if="showAtlas || learn" class="concept__links">
      <a v-if="showAtlas && atlas" :href="withBase(atlas)">See it fly in the atlas →</a>
      <a v-if="learn" :href="learnUrl(learn)" target="_blank" rel="noopener">
        Learn the theory: {{ LEARN_TOPICS[learn].title }} on learn.robotics ↗
      </a>
    </footer>
  </figure>
</template>

<style scoped>
.concept {
  margin: 1.6rem 0;
  padding: 1rem 1.1rem 0.9rem;
  border: 1px solid var(--uav-panel-border);
  border-radius: var(--uav-radius);
  background: var(--uav-panel);
  box-shadow: var(--uav-shadow);
}

.concept__head {
  display: flex;
  flex-wrap: wrap;
  gap: 0.6rem 1rem;
  align-items: flex-end;
  justify-content: space-between;
  margin-bottom: 0.7rem;
}

.concept__kicker {
  font-family: var(--uav-font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--vp-c-brand-1);
}

.concept__title {
  font-weight: 650;
  font-size: 1.08rem;
  letter-spacing: -0.01em;
  color: var(--vp-c-text-1);
}

.concept__transport {
  display: flex;
  gap: 0.4rem;
}

.concept__btn {
  padding: 0.28rem 0.75rem;
  border: 1px solid var(--uav-panel-border);
  border-radius: var(--uav-radius-sm);
  background: var(--vp-c-bg-soft);
  color: var(--vp-c-text-1);
  font-size: 0.82rem;
  font-weight: 550;
  cursor: pointer;
  transition: border-color 0.15s ease;
}

.concept__btn:hover:not(:disabled) {
  border-color: var(--uav-panel-hover);
}

.concept__btn:focus-visible {
  outline: 2px solid var(--vp-c-brand-1);
  outline-offset: 2px;
}

.concept__btn:disabled {
  opacity: 0.45;
  cursor: default;
}

.concept__btn--primary {
  min-width: 4.6rem;
  border-color: var(--vp-c-brand-soft);
  background: var(--vp-c-brand-soft);
}

.concept__stage {
  border-radius: var(--uav-radius-sm);
  background: var(--vp-c-bg-alt);
  border: 1px solid var(--uav-panel-border);
  overflow: hidden;
}

.concept__stage :deep(svg) {
  display: block;
  width: 100%;
  height: auto;
}

.concept__readout {
  display: flex;
  flex-wrap: wrap;
  gap: 0.35rem 1.4rem;
  margin-top: 0.7rem;
  font-family: var(--uav-font-mono);
  font-size: 0.8rem;
  color: var(--vp-c-text-2);
}

.concept__readout :deep(b) {
  color: var(--vp-c-text-1);
  font-weight: 600;
}

.concept__controls {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(190px, 1fr));
  gap: 0.6rem 1.2rem;
  margin-top: 0.8rem;
}

.concept__caption {
  margin-top: 0.8rem;
  font-size: 0.92rem;
  line-height: 1.6;
  color: var(--vp-c-text-2);
}

.concept__caption :deep(p) {
  margin: 0.4rem 0;
}

.concept__links {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem 1.4rem;
  margin-top: 0.7rem;
  padding-top: 0.7rem;
  border-top: 1px solid var(--uav-panel-border);
  font-size: 0.86rem;
}

.concept__links a {
  font-weight: 550;
  text-decoration: none;
}

@media (prefers-reduced-motion: reduce) {
  .concept__btn {
    transition: none;
  }
}
</style>
