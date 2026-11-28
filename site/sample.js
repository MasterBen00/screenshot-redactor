export function sampleReceipt() {
  const image = document.createElement('canvas');
  image.width = 1040;
  image.height = 560;
  const pen = image.getContext('2d');

  pen.fillStyle = '#fff';
  pen.fillRect(0, 0, image.width, image.height);
  pen.fillStyle = '#4c5367';
  pen.font = '700 30px system-ui, sans-serif';
  pen.fillText('SAMPLE RECEIPT', 60, 95);
  pen.fillStyle = '#11121b';
  pen.font = '750 66px system-ui, sans-serif';
  pen.fillText('Order confirmed', 60, 190);

  pen.fillStyle = '#d6dae5';
  pen.fillRect(60, 246, 920, 3);
  pen.fillRect(60, 377, 920, 2);

  pen.fillStyle = '#4c5367';
  pen.font = '650 31px system-ui, sans-serif';
  pen.fillText('Email', 60, 329);
  pen.fillText('Order ID', 60, 446);
  pen.fillStyle = '#1d2130';
  pen.font = '34px system-ui, sans-serif';
  pen.fillText('alex.morgan@example.com', 321, 330);
  pen.fillText('RCT-2026-001842', 321, 447);

  return {
    image,
    name: 'sample-receipt.png',
    boxes: [
      { x: 311, y: 296, width: 482, height: 48 },
      { x: 311, y: 413, width: 376, height: 48 },
    ],
  };
}
