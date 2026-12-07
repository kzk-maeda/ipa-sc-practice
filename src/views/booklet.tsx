export function BookletPreview({ localPdf, source, page, title = '公式問題冊子' }: {
  localPdf: string; source: string; page: number; title?: string
}) {
  const fragment = `#page=${page}&view=FitH`
  return <section id="question-booklet" class="panel booklet-preview" data-booklet={localPdf} data-page={page} aria-label={title}>
    <div class="booklet-header">
      <h2>{title}</h2>
      <a href={`${source}#page=${page}`}>IPAの原本を開く</a>
    </div>
    <div class="booklet-controls inline-actions" data-pdf-controls hidden>
      <button class="secondary" type="button" data-previous disabled>前のページ</button>
      <span data-page-label></span>
      <button class="secondary" type="button" data-next disabled>次のページ</button>
    </div>
    <div class="booklet-sheet">
      <p role="status" class="booklet-status"></p>
      <canvas role="img" hidden></canvas>
      <noscript><iframe title={`${title} PDFの${page}ページ目`} src={`${localPdf}${fragment}`}></iframe></noscript>
    </div>
    <script type="module" src="/booklet.js"></script>
  </section>
}
