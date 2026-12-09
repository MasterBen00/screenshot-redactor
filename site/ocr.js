const asset = name => new URL('./vendor/ocr/' + name, import.meta.url).href;

/** OCR assets come from this origin. Only the local worker receives image pixels. */
export async function recognizeLines(image) {
  const { default: { createWorker } } = await import('./vendor/ocr/tesseract.esm.min.js');
  const canvas = document.createElement('canvas');
  const scale = Math.min(1, 2600 / Math.max(image.width, image.height));
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const sx = image.width / canvas.width;
  const sy = image.height / canvas.height;

  let timer;
  let worker;
  let finished = false;
  let reportFailure;
  const failure = new Promise((_, reject) => {
    reportFailure = reject;
    timer = setTimeout(() => reject(new Error('Text detection timed out')), 50_000);
  });
  try {
    // The initialization promise needs to be raced too, since OCR asset requests can stall.
    const data = await Promise.race([failure, (async () => {
      const ready = await createWorker('eng', 1, {
        workerPath: asset('worker.min.js'), workerBlobURL: false,
        corePath: asset('.'), langPath: asset('.').replace(/\/$/, ''),
        errorHandler: reportFailure,
      });
      if (finished) {
        await ready.terminate();
        return null;
      }
      worker = ready;
      return (await worker.recognize(canvas, {}, { blocks: true, text: false })).data;
    })()]);
    return (data?.blocks ?? []).flatMap(block => block.paragraphs.flatMap(paragraph => paragraph.lines.map(line => ({
      words: line.words.map(({ text, bbox }) => ({
        text,
        bbox: { x0: bbox.x0 * sx, x1: bbox.x1 * sx, y0: bbox.y0 * sy, y1: bbox.y1 * sy },
      })),
    }))));
  } finally {
    finished = true;
    clearTimeout(timer);
    canvas.width = 0;
    canvas.height = 0;
    if (worker) await worker.terminate();
  }
}
