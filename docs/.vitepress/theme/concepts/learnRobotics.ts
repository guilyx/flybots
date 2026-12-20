// Erwin Lejeune — 2026-12-20
/**
 * Where "go deeper" points: the learn.robotics course.
 *
 * flybots shows an algorithm running on an aircraft; learn.robotics teaches
 * the idea underneath it from the ground up. Each explainer names the
 * learn.robotics topic it belongs to, and this file is the only place that
 * knows how those topics map to URLs. When a lesson moves, or the course
 * gets its own domain, this is the one file to change.
 *
 * A topic with no `path` yet links to the course home rather than to a
 * page that does not exist.
 */
export const LEARN_ROBOTICS_HOME = 'https://github.com/guilyx/learn.robotics'

export interface LearnTopic {
  /** Shown on the link, e.g. "Feedback control". */
  title: string
  /** Path under LEARN_ROBOTICS_HOME, once the lesson exists. */
  path?: string
}

export const LEARN_TOPICS = {
  'feedback-control': { title: 'Feedback control' },
  'state-estimation': { title: 'State estimation and the Kalman filter' },
  'graph-search': { title: 'Graph search' },
  'sampling-planning': { title: 'Sampling-based planning' },
  'path-following': { title: 'Path following' },
  'multi-robot': { title: 'Multi-robot systems' },
} satisfies Record<string, LearnTopic>

export type LearnTopicId = keyof typeof LEARN_TOPICS

export function learnUrl(id: LearnTopicId): string {
  const topic: LearnTopic = LEARN_TOPICS[id]
  if (!topic.path) return LEARN_ROBOTICS_HOME
  return `${LEARN_ROBOTICS_HOME.replace(/\/$/, '')}/${topic.path.replace(/^\//, '')}`
}
