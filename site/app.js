import { imagePoint, redactionBox } from './geometry.js';
import { sampleReceipt } from './sample.js';
import { findSuggestions } from './detection.js';

const fileInput = document.querySelector('#file');
const stage = document.querySelector('#stage');
const empty = document.querySelector('#empty');
const preview = document.querySelector('#preview');
const drawButton = document.querySelector('#draw');
const undoButton = document.querySelector('#undo');
const redoButton = document.querySelector('#redo');
const clearButton = document.querySelector('#clear');
const downloadButton = document.querySelector('#download');
const filename = document.querySelector('#filename');
const dimensions = document.querySelector('#dimensions');
const count = document.querySelector('#count');
const tip = document.querySelector('#tip');
const feedback = document.querySelector('#feedback');
const detectionPanel = document.querySelector('#text-detection');
const scanButton = document.querySelector('#scan-text');
const detectionTerms = document.querySelector('#detection-terms');
const detectionReview = document.querySelector('#detection-review');
const suggestionList = document.querySelector('#suggestion-list');
const applySuggestions = document.querySelector('#apply-suggestions');
const detectionStatus = document.querySelector('#detection-status');

const previewContext = preview.getContext('2d');
const supportedFormat = /^(image\/(png|jpeg|webp))$/i;
let current = null;
let pendingImage = 0;
let exporting = false;
let gesture = null;
let cursor = null;
let keyboardStart = null;
let scanning = false;
let suggestions = [];
const selectedSuggestions = new Set();

function report(message = '', isError = false) {
  feedback.textContent = message;
  feedback.toggleAttribute('data-error', isError);
  feedback.hidden = !message;
}

function paint(context, image, boxes) {
  context.clearRect(0, 0, image.width, image.height);
  context.drawImage(image, 0, 0);
  context.fillStyle = '#000';
  for (const box of boxes) {
    if (box) context.fillRect(box.x, box.y, box.width, box.height);
  }
}

function drawPreview() {
  if (!current) return;
  const { image, boxes } = current;
  const unfinished = gesture && redactionBox(gesture.start, gesture.end);
  const keyboardBox = keyboardStart && cursor && redactionBox(keyboardStart, cursor);
  const scaleX = preview.width / image.width;
  const scaleY = preview.height / image.height;

  previewContext.setTransform(scaleX, 0, 0, scaleY, 0, 0);
  paint(previewContext, image, [...boxes, unfinished, keyboardBox]);
  if (detectionPanel.open && suggestions.length) {
    previewContext.save();
    previewContext.resetTransform();
    previewContext.font = 'bold 13px system-ui';
    previewContext.textBaseline = 'top';
    for (const [i, { box }] of suggestions.entries()) {
      const [x, y, w, h] = [box.x * scaleX, box.y * scaleY, box.width * scaleX, box.height * scaleY];
      const selected = selectedSuggestions.has(i);
      previewContext.strokeStyle = selected ? '#f6bd50' : '#a1a5ff';
      previewContext.lineWidth = 2;
      previewContext.setLineDash(selected ? [] : [5, 3]);
      previewContext.strokeRect(x, y, w, h);
      const number = String(i + 1);
      previewContext.fillStyle = '#171921';
      previewContext.fillRect(x, y, previewContext.measureText(number).width + 8, 17);
      previewContext.fillStyle = '#fff';
      previewContext.fillText(number, x + 4, y + 1);
    }
    previewContext.restore();
  }

  if (cursor) {
    const x = cursor.x * scaleX;
    const y = cursor.y * scaleY;
    previewContext.resetTransform();
    previewContext.beginPath();
    previewContext.moveTo(x - 8, y);
    previewContext.lineTo(x + 8, y);
    previewContext.moveTo(x, y - 8);
    previewContext.lineTo(x, y + 8);
    previewContext.strokeStyle = '#181a24';
    previewContext.lineWidth = 4;
    previewContext.stroke();
    previewContext.strokeStyle = '#b8bbff';
    previewContext.lineWidth = 2;
    previewContext.stroke();
  }
}

function resizePreview() {
  if (!current) return;
  const { width, height } = current.image;
  const layout = getComputedStyle(stage);
  const availableWidth = stage.clientWidth - parseFloat(layout.paddingLeft) - parseFloat(layout.paddingRight);
  const availableHeight = stage.clientHeight - parseFloat(layout.paddingTop) - parseFloat(layout.paddingBottom);
  const zoom = Math.min(current.sample ? 0.667 : 1, availableWidth / width, availableHeight / height);
  const pixels = Math.min(window.devicePixelRatio || 1, 2);
  const scaledWidth = Math.max(1, width * zoom);
  const scaledHeight = Math.max(1, height * zoom);
  preview.style.width = `${scaledWidth}px`;
  preview.style.height = `${scaledHeight}px`;
  preview.width = Math.round(scaledWidth * pixels);
  preview.height = Math.round(scaledHeight * pixels);
  drawPreview();
}

function updateControls() {
  const total = current?.boxes.length ?? 0;
  drawButton.disabled = !current;
  undoButton.disabled = !current?.history.length;
  redoButton.disabled = !current?.future.length;
  clearButton.disabled = total === 0;
  downloadButton.disabled = total === 0 || exporting;
  scanButton.disabled = !current || scanning;
  scanButton.textContent = scanning ? 'Scanning text…' : 'Scan text on device';
  count.textContent = `${total} ${total === 1 ? 'redaction' : 'redactions'}`;
}

function showImage(image, name, boxes = [], sample = false) {
  current?.image.close?.();
  current = { image, name, boxes, sample, history: [], future: [] };
  detectionPanel.hidden = false;
  setSuggestions([]);
  detectionStatus.textContent = '';
  gesture = null;
  keyboardStart = null;
  cursor = null;
  filename.textContent = name;
  filename.title = name;
  dimensions.textContent = `· ${image.width} × ${image.height}`;
  dimensions.hidden = false;
  empty.hidden = true;
  preview.hidden = false;
  tip.textContent = 'Drag to draw a box. Ctrl+Z or ⌘Z to undo. Add Shift to redo.';
  report();
  updateControls();
  resizePreview();
  preview.focus({ preventScroll: true });
}

async function loadImage(file) {
  if (!file) return;
  const attempt = ++pendingImage;
  report();

  if (file.type && !supportedFormat.test(file.type)) {
    report('Choose a PNG, JPEG, or WebP screenshot.', true);
    return;
  }
  if (!file.type && !/\.(png|jpe?g|webp)$/i.test(file.name)) {
    report('Choose a PNG, JPEG, or WebP screenshot.', true);
    return;
  }
  if (file.size > 30 * 1024 * 1024) {
    report('Choose an image under 30 MB.', true);
    return;
  }

  try {
    const image = await createImageBitmap(file);
    if (attempt !== pendingImage) {
      image.close();
      return;
    }
    if (image.width > 8192 || image.height > 8192 || image.width * image.height > 24_000_000) {
      image.close();
      report('Choose an image under 24 megapixels and no more than 8,192 pixels on either side.', true);
      return;
    }
    showImage(image, file.name || 'screenshot.png');
  } catch {
    if (attempt === pendingImage) report('This image could not be opened. Try another screenshot.', true);
  }
}

function replaceBoxes(boxes) {
  current.history.push(current.boxes);
  current.future.length = 0;
  current.boxes = boxes;
  report();
  updateControls();
  drawPreview();
}

function addBox(first, second) {
  const box = redactionBox(first, second);
  if (box) replaceBoxes([...current.boxes, box]);
  else drawPreview();
}

function undo() {
  if (!current?.history.length) return;
  current.future.push(current.boxes);
  current.boxes = current.history.pop();
  report();
  updateControls();
  drawPreview();
}

function redo() {
  if (!current?.future.length) return;
  current.history.push(current.boxes);
  current.boxes = current.future.pop();
  report();
  updateControls();
  drawPreview();
}

function setSuggestions(items) {
  suggestions = items;
  selectedSuggestions.clear();
  applySuggestions.disabled = true;
  detectionReview.hidden = !items.length;
  suggestionList.replaceChildren(...items.map(({ kind }, i) => {
    const row = document.createElement('li');
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.addEventListener('change', () => {
      if (checkbox.checked) selectedSuggestions.add(i);
      else selectedSuggestions.delete(i);
      applySuggestions.disabled = !selectedSuggestions.size;
      drawPreview();
    });
    label.append(checkbox, String(i + 1) + '. ' + kind);
    row.append(label);
    return row;
  }));
}

async function scanForSuggestions() {
  if (!current || scanning) return;
  const source = current;
  const terms = detectionTerms.value.split(/\r?\n/).slice(0, 25);
  scanning = true;
  setSuggestions([]);
  drawPreview();
  updateControls();
  detectionStatus.textContent = 'Reading your screenshot on this device…';
  try {
    const { recognizeLines } = await import('./ocr.js');
    if (source !== current) return;
    const lines = await recognizeLines(source.image);
    if (source !== current) return;
    const matches = findSuggestions(lines, terms, source.image.width, source.image.height);
    const visible = matches.filter(({ box }) => !source.boxes.some(cover =>
      cover.x <= box.x && cover.y <= box.y && cover.x + cover.width >= box.x + box.width && cover.y + cover.height >= box.y + box.height,
    ));
    setSuggestions(visible);
    detectionStatus.textContent = visible.length
      ? visible.length + (visible.length === 1 ? ' suggestion' : ' suggestions') + (matches.length === 100 ? ' in the first 100 matches.' : ' to review.')
      : 'No uncovered matches found. You can still draw boxes by hand.';
    drawPreview();
  } catch {
    if (source === current) detectionStatus.textContent = 'Text detection could not finish. Try again or draw boxes by hand.';
  } finally {
    scanning = false;
    updateControls();
  }
}

scanButton.addEventListener('click', scanForSuggestions);
detectionPanel.addEventListener('toggle', drawPreview);
document.querySelector('#clear-suggestions').addEventListener('click', () => {
  setSuggestions([]);
  detectionStatus.textContent = 'Suggestions dismissed.';
  drawPreview();
  scanButton.focus();
});
applySuggestions.addEventListener('click', () => {
  if (!current || !selectedSuggestions.size) return;
  const applied = suggestions.filter((_, i) => selectedSuggestions.has(i));
  const rest = suggestions.filter((_, i) => !selectedSuggestions.has(i));
  setSuggestions(rest);
  replaceBoxes([...current.boxes, ...applied.map(({ box }) => box)]);
  detectionStatus.textContent = applied.length + (applied.length === 1 ? ' redaction applied.' : ' redactions applied.');
  (suggestionList.querySelector('input') ?? scanButton).focus();
});

function pointerPosition(event) {
  return imagePoint(event.clientX, event.clientY, preview.getBoundingClientRect(), current.image.width, current.image.height);
}

async function download() {
  if (exporting || !current?.boxes.length) return;
  const source = current;
  const imageAttempt = pendingImage;
  const { image, name, boxes } = source;
  const output = document.createElement('canvas');
  exporting = true;
  updateControls();
  report();

  try {
    output.width = image.width;
    output.height = image.height;
    paint(output.getContext('2d'), image, boxes);
    const png = await new Promise((resolve) => output.toBlob(resolve, 'image/png'));
    if (source !== current || imageAttempt !== pendingImage) return;
    if (boxes !== current.boxes) {
      report('Redactions changed. Download the PNG again.', true);
      return;
    }
    if (!png) throw new Error('PNG encoding failed');

    const url = URL.createObjectURL(png);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name.replace(/\.[^.]+$/, '') || 'screenshot'}-redacted.png`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    report('Redacted PNG downloaded.');
  } catch {
    if (source === current && imageAttempt === pendingImage) report('The PNG could not be exported. Try again or use a smaller image.', true);
  } finally {
    output.width = 0;
    output.height = 0;
    exporting = false;
    updateControls();
  }
}

for (const id of ['#choose', '#open']) {
  document.querySelector(id).addEventListener('click', () => fileInput.click());
}
fileInput.addEventListener('change', () => {
  loadImage(fileInput.files[0]);
  fileInput.value = '';
});
document.querySelector('#sample').addEventListener('click', () => {
  pendingImage++;
  const { image, name, boxes } = sampleReceipt();
  showImage(image, name, boxes, true);
});
drawButton.addEventListener('click', () => {
  preview.focus();
  report('Drag on the image, or use the arrow keys and Enter to draw a box.');
});
undoButton.addEventListener('click', undo);
redoButton.addEventListener('click', redo);
clearButton.addEventListener('click', () => replaceBoxes([]));
downloadButton.addEventListener('click', download);

document.addEventListener('paste', (event) => {
  const image = [...(event.clipboardData?.files ?? [])].find((file) => supportedFormat.test(file.type));
  if (image) {
    event.preventDefault();
    loadImage(image);
  }
});
window.addEventListener('dragover', (event) => {
  if (!event.dataTransfer.types.includes('Files')) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'copy';
  stage.classList.add('dragging');
});
window.addEventListener('dragleave', (event) => {
  if (!event.relatedTarget) stage.classList.remove('dragging');
});
window.addEventListener('drop', (event) => {
  if (!event.dataTransfer.files.length) return;
  event.preventDefault();
  stage.classList.remove('dragging');
  loadImage(event.dataTransfer.files[0]);
});

preview.addEventListener('pointerdown', (event) => {
  if (!current || gesture || !event.isPrimary || event.button !== 0) return;
  const start = pointerPosition(event);
  cursor = null;
  keyboardStart = null;
  gesture = { id: event.pointerId, start, end: start };
  preview.setPointerCapture(event.pointerId);
  drawPreview();
});
preview.addEventListener('pointermove', (event) => {
  if (gesture?.id !== event.pointerId) return;
  gesture.end = pointerPosition(event);
  drawPreview();
});
preview.addEventListener('pointerup', (event) => {
  if (gesture?.id !== event.pointerId) return;
  const { start } = gesture;
  gesture = null;
  addBox(start, pointerPosition(event));
});
for (const type of ['pointercancel', 'lostpointercapture']) {
  preview.addEventListener(type, (event) => {
    if (gesture?.id !== event.pointerId) return;
    gesture = null;
    drawPreview();
  });
}

const directions = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
preview.addEventListener('keydown', (event) => {
  if (!current || gesture || event.ctrlKey || event.metaKey || event.altKey) return;
  const direction = Object.hasOwn(directions, event.key) && directions[event.key];
  if (!direction && event.key !== 'Enter' && event.key !== 'Escape') return;
  event.preventDefault();
  const { width, height } = current.image;

  if (event.key === 'Escape') {
    cursor = null;
    keyboardStart = null;
  } else {
    cursor ??= { x: Math.floor(width / 2), y: Math.floor(height / 2) };
    if (direction) {
      const step = event.shiftKey ? 32 : 4;
      cursor = {
        x: Math.max(0, Math.min(width, cursor.x + direction[0] * step)),
        y: Math.max(0, Math.min(height, cursor.y + direction[1] * step)),
      };
    } else if (keyboardStart) {
      const start = keyboardStart;
      keyboardStart = null;
      addBox(start, cursor);
    } else {
      keyboardStart = cursor;
    }
  }
  drawPreview();
});
preview.addEventListener('blur', () => {
  cursor = null;
  keyboardStart = null;
  drawPreview();
});
document.addEventListener('keydown', (event) => {
  if (!current || (!event.ctrlKey && !event.metaKey) || event.altKey || event.defaultPrevented
      || event.target.closest?.('input, textarea, [contenteditable]')) return;
  const key = event.key.toLowerCase();
  if (key === 'z' && !event.shiftKey && current.history.length) {
    event.preventDefault();
    undo();
  } else if (((key === 'z' && event.shiftKey) || (key === 'y' && !event.shiftKey)) && current.future.length) {
    event.preventDefault();
    redo();
  }
});
new ResizeObserver(resizePreview).observe(stage);
