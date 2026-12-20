'use strict';

// All crops and paths use a common design grid per sheet. size is the original pixel size.
const stationery = [
  {
    id: 'mushroom', size: [1024, 1536], grid: [439, 658],
    label: '蘑菇屋', ink: '#b24e36', art: [1, 136, 225, 286], stamp: [155, 446, 157, 129],
    crop: 'M1 136H139L226 188V386L180 422H1Z',
    notes: ['这封信走得慢，\n沿途的每一朵蘑菇，\n它都进去坐了一会儿。', '下雨了。\n要是碰见一只蜗牛，\n请替我亲它三下。']
  },
  {
    id: 'orange', size: [1086, 1448], grid: [493, 658],
    label: '分橘子', ink: '#b46524', art: [9, 6, 272, 206], stamp: [182, 381, 192, 107],
    stampCrop: 'M182 381H271L310 398H374V488H182Z',
    notes: ['我把橘子分了两半。\n多出来的那一瓣，\n趁你没看，放你那边了。', '剥完橘子才想起你。\n这张纸的右下角，\n闻起来应该很甜。']
  },
  {
    id: 'lotus', size: [1080, 1440], grid: [493, 658],
    label: '荷花', ink: '#a74e63', art: [40, 407, 204, 231], stamp: [144, 127, 82, 77],
    crop: 'M40 446H104L136 407H244V544L217 574L204 638H40Z',
    notes: ['把夏天借给你几天。\n还的时候，\n带一阵晚风就好。', '有一滴雨没落进池塘。\n荷叶把它留下来，\n等你照镜子。']
  },
  {
    id: 'ants', size: [1080, 1182], grid: [601, 658],
    label: '小蚂蚁', ink: '#526749', art: [428, 49, 168, 116], stamp: [220, 31, 95, 135],
    notes: ['搬家那天，\n我俩抬着一块饼干，\n一路吃到了新家。', '你说路太远。\n我就从这头出发，\n替你走一半。']
  }
];

function writeLink(id, text) {
  const link = document.createElement('a');
  link.href = '#postcard';
  link.className = 'write';
  link.textContent = text + ' ↗';
  link.onclick = () => {
    lastTrigger = $('#post-title');
    viewer.close();
    $('#themes [data-theme="' + id + '"]').click();
  };
  paper.append(link);
}

function drawCard(ctx, sheet, image, title, lines, date) {
  const pen = getComputedStyle(document.body).getPropertyValue('--pen').trim();
  const ink = '#493627';
  const red = '#ab5138';
  function text(value, x, y, font, color, maxWidth) {
    ctx.fillStyle = color;
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.fillText(value, x, y, maxWidth);
  }
  function line(x, y, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, w, h);
  }
  const sx = image.naturalWidth / sheet.grid[0], sy = image.naturalHeight / sheet.grid[1];
  ctx.imageSmoothingQuality = 'high';
  function picture(rect, x, y, w, h, crop) {
    const [left, top, rw, rh] = rect;
    if (left < 0 || top < 0 || rw <= 0 || rh <= 0 ||
        left + rw > sheet.grid[0] || top + rh > sheet.grid[1]) throw Error('Invalid crop');
    // Fit within the layout and never enlarge a source pixel.
    const scale = Math.min(w / rw, h / rh, sx, sy);
    const width = rect[2] * scale, height = rect[3] * scale;
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.filter = sheet.id === 'mushroom' ? 'brightness(104%)' : 'brightness(101%)';
    ctx.translate(x + (w - width) / 2, y + (h - height) / 2);
    ctx.scale(scale, scale);
    ctx.translate(-rect[0], -rect[1]);
    if (crop) ctx.clip(new Path2D(crop));
    ctx.drawImage(image, left * sx, top * sy, rw * sx, rh * sy, ...rect);
    ctx.restore();
  }

  line(0, 0, 1440, 900, '#fffaf0');
  for (let i = 0; i < 24; i++) {
    const color = i % 2 ? '#537465' : red;
    for (const y of [14, 872]) line(30 + i * 58, y, 46, 14, color);
    if (i < 14) {
      for (const x of [14, 1412]) line(x, 38 + i * 60, 14, 44, color);
    }
  }
  line(669, 95, 2, 710, '#dacbb6');
  if (sheet.id === 'ants') {
    picture([5, 4, 196, 181], 84, 82, 314, 290);
    picture(sheet.art, 314, 361, 302, 209);
    picture([20, 330, 565, 88], 65, 587, 566, 90);
  } else {
    picture(sheet.art, 76, 87, 544, 598, sheet.crop);
  }
  text(title, 348, 773, 'bold 45px ' + pen, sheet.ink, 510);
  line(310, 802, 76, 3, sheet.ink);

  // A perforated stamp and a dated cancellation.
  ctx.save();
  ctx.translate(1266, 182);
  ctx.rotate(.07);
  line(-92, -110, 184, 220, '#fffef7');
  ctx.strokeStyle = '#ccb695';
  ctx.setLineDash([7, 7]);
  ctx.lineWidth = 4;
  ctx.strokeRect(-92, -110, 184, 220);
  line(-79, -96, 158, 192, '#f3edd6');
  picture(sheet.stamp, -75, -92, 150, 145, sheet.stampCrop);
  text('小晴的阁楼', 0, 81, 'bold 25px ' + pen, sheet.ink, 147);
  ctx.restore();

  ctx.save();
  ctx.translate(1085, 204);
  ctx.rotate(-.16);
  ctx.strokeStyle = red;
  ctx.lineWidth = 4;
  ctx.globalAlpha = .87;
  for (const radius of [106, 94]) {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (let y = -33; y <= 33; y += 22) {
    ctx.beginPath();
    ctx.moveTo(-302, y);
    ctx.bezierCurveTo(-225, y - 40, -193, y + 40, -117, y);
    ctx.stroke();
  }
  text('蜗牛邮局', 0, -38, 'bold 29px ' + pen, red, 136);
  line(-79, -24, 158, 2, red);
  text(date, 0, 10, 'bold 28px Georgia, serif', red, 163);
  line(-79, 23, 158, 2, red);
  text('雨 水 路', 0, 63, 'bold 25px ' + pen, red, 125);
  ctx.restore();

  for (let i = 0; i < 4; i++) line(745, 467 + i * 105, 602, 2, '#dacbb6');
  ctx.font = '52px ' + pen;
  ctx.fillStyle = ink;
  ctx.textAlign = 'left';
  lines.forEach((line, i) => ctx.fillText(line, 754, 440 + i * 105, 585));
}

function setUpPostOffice() {
  const preview = $('#preview');
  const message = $('#message');
  const save = $('#save');
  const status = $('#status');
  const canvas = document.createElement('canvas');
  canvas.width = 1440;
  canvas.height = 900;
  const ctx = canvas.getContext('2d');
  const segmenter = Intl.Segmenter && new Intl.Segmenter('zh', {granularity: 'grapheme'});
  const buttons = stationery.map(sheet => {
    const button = document.createElement('button');
    button.textContent = sheet.label;
    button.dataset.theme = sheet.id;
    button.onclick = () => {
      selected = sheet;
      suggestion = 0;
      render();
    };
    $('#themes').append(button);
    return button;
  });
  let selected = stationery[0];
  let suggestion = 0;
  let revision = 0;
  let url;
  let image;
  let imageSheet;

  function render() {
    const version = ++revision;
    const sheet = selected;
    const note = message.value.trim();
    message.placeholder = sheet.notes[suggestion];
    $('#suggest').hidden = !!note;
    $('#count').hidden = !note;
    $('#count').textContent = message.value.length + ' / 40';
    buttons.forEach(button => button.setAttribute('aria-pressed', button.dataset.theme === sheet.id));
    const lines = (note || message.placeholder).split('\n').flatMap(row => {
      const letters = segmenter ? Array.from(segmenter.segment(row), part => part.segment) : Array.from(row);
      const chunks = [];
      do { chunks.push(letters.splice(0, 11).join('')); } while (letters.length);
      return chunks;
    });
    save.removeAttribute('href');
    save.setAttribute('aria-disabled', 'true');
    status.textContent = '';
    message.setAttribute('aria-invalid', lines.length > 4);
    if (lines.length > 4) {
      preview.removeAttribute('src');
      preview.alt = '请把留言缩短到四行以内';
      status.textContent = '这张卡最多写四行，每行约 11 个字。请缩短留言或减少换行。';
      return;
    }
    const original = sheets.find(item => item.id === sheet.id);
    if (sheet !== imageSheet || (image.complete && !image.naturalWidth)) {
      preview.removeAttribute('src');
      preview.alt = '正在印制明信片';
      imageSheet = sheet;
      image = new Image();
      image.src = sheetSource(sheet);
    }
    const now = new Date();
    const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()].map(n => String(n).padStart(2, '0')).join('.');
    const fail = () => {
      if (version !== revision) return;
      preview.removeAttribute('src');
      preview.alt = '预览暂时不可用';
      status.textContent = '高清原图暂时无法使用，请刷新网页或换一幅画试试。';
    };
    image.decode().then(() => {
      if (version !== revision) return;
      if (image.naturalWidth !== sheet.size[0] || image.naturalHeight !== sheet.size[1]) return fail();
      drawCard(ctx, sheet, image, original.title, lines, date);
      canvas.toBlob(blob => {
        if (!blob) return fail();
        if (version !== revision) return;
        const previous = url;
        url = URL.createObjectURL(blob);
        preview.src = save.href = url;
        preview.alt = original.title + '明信片。' + lines.join('');
        save.download = '蜗牛邮局-' + sheet.label + '-' + date + '.png';
        save.removeAttribute('aria-disabled');
        if (previous) URL.revokeObjectURL(previous);
      });
    }).catch(fail);
  }
  $('#suggest').onclick = () => {
    suggestion = (suggestion + 1) % selected.notes.length;
    render();
  };
  message.oninput = render;
  render();
}

setUpPostOffice();
