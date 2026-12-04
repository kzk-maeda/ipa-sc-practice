const idle = 60 * 60 * 1000
export const activityTag = 'StudyLastActivity'

// Only the FIFO consumer updates ECS. Both the timer and authenticated visits
// use the same message group so a pending stop cannot overtake a fresh wake.
export async function reconcile(kind, sent, now, service, changeCount, mark) {
  const previous = Number(service.tags?.find(t => t.key === activityTag)?.value || 0)
  if (kind === 'visit') {
    if (now - sent >= idle) return
    if (sent > previous) await mark(sent)
    if (service.desiredCount === 0) await changeCount(1)
  } else if (kind === 'tick' && service.desiredCount > 0) {
    if (!previous) await mark(now)
    else if (sent - previous >= idle) await changeCount(0)
  }
}
