// The server renders a readable sequence of stills. Enhance it in place so
// the diagram, explanation and control labels always refer to the same frame.
function initPlayer(root) {
  const motion = matchMedia('(prefers-reduced-motion: reduce)')
  const controls = root.querySelector('[data-controls]')
  const modes = root.querySelector('[data-modes]')
  const frames = [...root.querySelectorAll('[data-frame]')]
  const play = controls.querySelector('[data-play]')
  const back = controls.querySelector('[data-back]')
  const next = controls.querySelector('[data-next]')
  const speed = controls.querySelector('[data-speed]')
  const timeline = [...controls.querySelectorAll('[data-jump]')]
  const announcement = root.querySelector('[data-announcement]')
  const duration = 6500
  let mode = 'attack'
  let index = 0
  let progress = 0
  let current, path, packet, halo, meter, distance, change, waves, blocked
  let animation = 0
  let previousTime = 0

  function draw() {
    meter.value = progress
    if (motion.matches || !animation) {
      // Stills show a complete diagram, even after pausing midway or seeking.
      packet.setAttribute('transform', packet.dataset.still)
      change?.removeAttribute('opacity')
      halo.setAttribute('opacity', '.23')
      halo.setAttribute('r', '27')
      return
    }
    // Make two journeys during the caption's reading time. On rejection the
    // signal stops midway, and never reaches the protected destination.
    const t = Math.min(1, progress * 2 - (progress > 0.5 ? 1 : 0))
    const ease = (1 - Math.cos(Math.PI * t)) / 2
    if (path) {
      const point = path.getPointAtLength(distance * ease)
      packet.setAttribute('transform', `translate(${point.x} ${point.y})`)
      if (!blocked) path.setAttribute('stroke-dashoffset', String(-t * 55))
      waves?.setAttribute('stroke-dashoffset', String(-t * 110))
    }
    change?.setAttribute('opacity', String(Math.min(1, Math.max(0, progress * 6 - 1.8))))
    halo.setAttribute('r', String(21 + 17 * t))
    halo.setAttribute('opacity', String(0.5 * (1 - t)))
  }

  function display(announce) {
    const sequence = frames.filter(frame => frame.dataset.frame === mode)
    current = sequence[index]
    for (const frame of frames) frame.hidden = frame !== current
    for (const button of modes.querySelectorAll('button')) {
      button.setAttribute('aria-pressed', String(button.dataset.mode === mode))
    }
    back.disabled = index === 0
    next.disabled = index === sequence.length - 1
    timeline.forEach((button, i) => {
      const name = `場面${i + 1}　${sequence[i].querySelector('h3').textContent}`
      button.setAttribute('aria-label', name)
      button.title = name
      if (i === index) button.setAttribute('aria-current', 'step')
      else button.removeAttribute('aria-current')
      button.querySelector('progress').value = i < index ? 1 : 0
    })
    meter = timeline[index].querySelector('progress')
    path = current.querySelector('[data-path]')
    packet = current.querySelector('[data-packet]')
    packet.dataset.still ??= packet.getAttribute('transform')
    halo = packet.querySelector('.packet-halo')
    change = current.querySelector('[data-change]')
    waves = current.querySelector('.scene-waves')
    blocked = current.querySelector('[data-signal]').dataset.signal === 'stop'
    distance = path ? path.getTotalLength() * (blocked ? 0.5 : 1) : 0
    if (announce) announcement.textContent = current.querySelector('figcaption').textContent
    draw()
  }

  function updatePlay() {
    const state = animation ? 'pause' : progress === 1 ? 'replay' : 'play'
    const label = { pause: '一時停止', play: '再生', replay: '最初から再生' }[state]
    play.setAttribute('aria-label', label)
    play.title = label
    for (const icon of play.children) icon.hidden = icon.dataset.playIcon !== state
  }

  function pause() {
    cancelAnimationFrame(animation)
    animation = 0
    updatePlay()
  }

  function tick(now) {
    progress += Math.max(0, Math.min(100, now - previousTime)) * Number(speed.value) / duration
    previousTime = now
    if (progress >= 1) {
      if (next.disabled) {
        progress = 1
        pause()
        draw()
        return
      }
      index++
      progress = 0
      display(false)
    } else draw()
    animation = requestAnimationFrame(tick)
  }

  function start() {
    if (progress === 1) {
      index = 0
      progress = 0
      display(false)
    }
    previousTime = performance.now()
    animation = requestAnimationFrame(tick)
    updatePlay()
  }

  function jump(to) {
    index = to
    progress = 0
    pause()
    display(true)
  }

  for (const button of modes.querySelectorAll('button')) {
    button.addEventListener('click', () => {
      if (button.dataset.mode === mode) return
      mode = button.dataset.mode
      // Stay at the matching step for comparison, even at the end.
      progress = 0
      display(true)
      updatePlay()
    })
  }
  for (const button of root.querySelectorAll('[data-compare]')) {
    button.addEventListener('click', () => {
      pause()
      mode = mode === 'attack' ? 'defense' : 'attack'
      index = 0
      progress = 0
      display(true)
      start()
      play.focus()
    })
  }
  play.addEventListener('click', () => animation ? pause() : start())
  back.addEventListener('click', () => jump(index - 1))
  next.addEventListener('click', () => jump(index + 1))
  timeline.forEach((button, i) => button.addEventListener('click', () => jump(i)))
  document.addEventListener('visibilitychange', () => { if (document.hidden) pause() })
  motion.addEventListener('change', () => {
    pause()
    display(false)
  })

  root.dataset.enhanced = ''
  controls.hidden = modes.hidden = false
  display(false)
  if (!motion.matches && !document.hidden) start()
  else updatePlay()
  return pause
}

function initQuiz(quiz, pause) {
  const options = quiz.querySelector('.check-options')
  const feedback = quiz.querySelector('.check-feedback')
  const reason = quiz.querySelector('[data-why]').textContent
  options.hidden = false
  quiz.querySelector('[data-static-check]').hidden = true
  for (const [i, button] of [...options.children].entries()) {
    button.addEventListener('click', () => {
      pause()
      for (const choice of options.children) choice.setAttribute('aria-pressed', String(choice === button))
      const correct = i === Number(quiz.dataset.quiz)
      feedback.dataset.correct = String(correct)
      feedback.textContent = (correct ? '正解です。' : 'もう一度考えてみましょう。') + reason
    })
  }
}

const pauseLesson = initPlayer(document.querySelector('[data-player]'))
initQuiz(document.querySelector('[data-quiz]'), pauseLesson)
