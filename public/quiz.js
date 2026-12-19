function initQuiz(quiz) {
  const options = quiz.querySelector('.check-options')
  const feedback = quiz.querySelector('.check-feedback')
  const reason = quiz.querySelector('[data-why]').textContent
  options.hidden = false
  quiz.querySelector('[data-static-check]').hidden = true
  for (const [i, button] of [...options.children].entries()) {
    button.addEventListener('click', () => {
      for (const choice of options.children) choice.setAttribute('aria-pressed', String(choice === button))
      const correct = i === Number(quiz.dataset.quiz)
      feedback.dataset.correct = String(correct)
      feedback.textContent = (correct ? '正解です。' : 'もう一度考えてみましょう。') + reason
    })
  }
}

initQuiz(document.querySelector('[data-quiz]'))
