// Match the Worker's daily 03:00 JST cleanup without waking Aurora on task startup.
export function scheduleDailyCleanup(cleanup: () => Promise<void>) {
  function schedule() {
    const now = Date.now()
    const next = new Date(now)
    next.setUTCHours(18, 0, 0, 0)
    if (next.getTime() <= now) next.setUTCDate(next.getUTCDate() + 1)
    return setTimeout(() => {
      timer = schedule()
      void cleanup().catch(() => console.error('AI retention cleanup failed'))
    }, next.getTime() - now)
  }
  let timer = schedule()
  return () => clearTimeout(timer)
}
