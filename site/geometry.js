export function imagePoint(clientX, clientY, bounds, width, height) {
  return {
    x: Math.max(0, Math.min(width, (clientX - bounds.left) * width / bounds.width)),
    y: Math.max(0, Math.min(height, (clientY - bounds.top) * height / bounds.height)),
  };
}

export function redactionBox(first, second) {
  if (first.x === second.x || first.y === second.y) return null;

  const x = Math.floor(Math.min(first.x, second.x));
  const y = Math.floor(Math.min(first.y, second.y));
  return {
    x,
    y,
    width: Math.ceil(Math.max(first.x, second.x)) - x,
    height: Math.ceil(Math.max(first.y, second.y)) - y,
  };
}
