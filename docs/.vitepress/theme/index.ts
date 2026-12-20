// Erwin Lejeune — 2026-02-23
import DefaultTheme from 'vitepress/theme'
import type { Theme } from 'vitepress'

import Layout from './Layout.vue'
import AttitudeIndicator from './components/AttitudeIndicator.vue'
import CardGrid from './components/CardGrid.vue'
import StatBand from './components/StatBand.vue'
import AStarConcept from './concepts/AStarConcept.vue'
import FlockingConcept from './concepts/FlockingConcept.vue'
import KalmanConcept from './concepts/KalmanConcept.vue'
import PidConcept from './concepts/PidConcept.vue'
import PurePursuitConcept from './concepts/PurePursuitConcept.vue'
import RrtConcept from './concepts/RrtConcept.vue'
import './style.css'

export default {
  extends: DefaultTheme,
  Layout,
  enhanceApp({ app }) {
    // Registered globally so any markdown page can drop them in.
    app.component('AttitudeIndicator', AttitudeIndicator)
    app.component('CardGrid', CardGrid)
    app.component('StatBand', StatBand)
    // Animated concept explainers (see docs/concepts/). Each one also
    // appears in the "See it move" section of the atlas page it explains.
    app.component('AStarConcept', AStarConcept)
    app.component('FlockingConcept', FlockingConcept)
    app.component('KalmanConcept', KalmanConcept)
    app.component('PidConcept', PidConcept)
    app.component('PurePursuitConcept', PurePursuitConcept)
    app.component('RrtConcept', RrtConcept)
  },
} satisfies Theme
