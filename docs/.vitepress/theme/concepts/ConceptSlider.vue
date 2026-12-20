<!-- Erwin Lejeune — 2026-12-20 -->
<script setup lang="ts">
/** A labelled range input with a monospaced readout of its value. */
import { computed, useId } from 'vue'

const props = withDefaults(
  defineProps<{
    label: string
    min: number
    max: number
    step?: number
    unit?: string
    digits?: number
  }>(),
  { step: 0.1, unit: '', digits: 1 },
)

const model = defineModel<number>({ required: true })
const id = useId()
const shown = computed(() => model.value.toFixed(props.digits))
</script>

<template>
  <div class="slider">
    <label :for="id" class="slider__label">
      <span>{{ label }}</span>
      <span class="slider__value">{{ shown }}{{ unit ? ` ${unit}` : '' }}</span>
    </label>
    <input
      :id="id"
      v-model.number="model"
      type="range"
      :min="min"
      :max="max"
      :step="step"
      class="slider__input"
    />
  </div>
</template>

<style scoped>
.slider__label {
  display: flex;
  justify-content: space-between;
  gap: 0.6rem;
  font-size: 0.84rem;
  color: var(--vp-c-text-2);
}

.slider__value {
  font-family: var(--uav-font-mono);
  color: var(--vp-c-text-1);
}

.slider__input {
  width: 100%;
  accent-color: var(--vp-c-brand-1);
}
</style>
