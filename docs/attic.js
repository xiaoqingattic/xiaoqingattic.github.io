'use strict';

const sheets = [
  {
    id: 'bookbinder', title: '冬日装帧修书人', alt: '冬日装帧修书人三页手帐预览：人物与工具、雪窗旧书猫、书脊红线边框',
    caption: '红线穿书脊，睡猫当压书机。把一页冬日阅读留在纸边。',
    colors: [['孔雀绿', '#285B56'], ['书脊红', '#B84A39'], ['旧黄铜', '#C89B54'], ['纸页米', '#F4EAD6'], ['墨棕', '#4A362C']]
  },
  {
    id: 'cloud-laundry', title: '今天是袜子在下雨', alt: '云朵晒衣绳与雨天小袜子三页手帐预览',
    caption: '云朵晒衣绳上晾着一整排小袜子，雨天也要把心情晒干。',
    colors: [['晴空蓝', '#7EA9C4'], ['云朵白', '#F7F3EA'], ['毛线橙', '#D97C4A'], ['雨靴黄', '#E8BD5B'], ['深灰蓝', '#4B5B6B']]
  },
  {
    id: 'sun-patch', title: '窗边一块晒太阳', alt: '午后窗边晒太阳三页手帐预览',
    caption: '午后斜进来的一小块光，刚好够泡一杯茶、贴三张便签。',
    colors: [['暖日黄', '#EFC26B'], ['藤椅棕', '#A9784F'], ['奶杏', '#F6E5CA'], ['盆栽绿', '#6E8E68'], ['红茶', '#8F4832']]
  },
  {
    id: 'snow-ears', title: '雪兔的耳朵', alt: '雪兔的耳朵冬日三页手帐预览',
    caption: '下雪天的耳朵尖有点凉，给周记本加一圈软乎乎的冬日边框。',
    colors: [['雪绒白', '#F4F1EA'], ['围巾红', '#C45447'], ['松果棕', '#8C6245'], ['冰蓝', '#98B4C4'], ['松叶绿', '#526D58']]
  },
  {
    id: 'attic-first-day', title: '搬进阁楼的第一天', alt: '搬进阁楼的第一天三页手帐预览',
    caption: '纸箱、小狗和刚挂上的小灯，阁楼从这一页开始亮起来。',
    colors: [['木阁楼', '#C78E59'], ['纸箱褐', '#B48252'], ['暖灯光', '#F3CE7A'], ['窗台绿', '#789472'], ['深褐', '#543C2E']]
  },
  {
    id: 'orange', title: '分你一半橘子', alt: '两个女孩分享橘子，橘猫睡在绿格子垫上',
    caption: '沿着橘子皮剪一圈，给今天的日期镶一朵小花。',
    colors: [['橘皮', '#EB943A'], ['柑肉', '#F8BC65'], ['奶糖', '#F7DDC4'], ['毛衣', '#8DAB9A'], ['叶尖', '#506D5B']]
  },
  {
    id: 'mushroom', title: '雨后蘑菇邮局', alt: '戴叶子帽的蚂蚁在蘑菇屋里寄信，蜗牛背着邮包',
    caption: '把蜗牛贴在页脚吧。等你写到下一页，它就送到啦。',
    colors: [['邮筒', '#B33828'], ['红靴', '#DC6041'], ['信纸', '#F4DEAE'], ['苔藓', '#97A358'], ['松针', '#4F5D34']]
  },
  {
    id: 'lotus', title: '留一点夏天给荷花', alt: '几朵粉荷、莲蓬、蜻蜓和青花瓷缸',
    caption: '给蜻蜓留一段空白，算作一小块水面。',
    colors: [['花尖', '#CD6579'], ['薄粉', '#F2B1BC'], ['莲心', '#E6CD77'], ['荷叶', '#89A274'], ['青花', '#455B71']]
  },
  {
    id: 'ants', title: '小蚂蚁搬家', alt: '乌云下，小蚂蚁们扛着坚果、树叶和饼干搬家',
    caption: '顺着横线排好队。搬家的头等大事，是别把饼干落下。',
    colors: [['乌云', '#697282'], ['小旗', '#BF533D'], ['饼干', '#DFAD65'], ['草芽', '#92A661'], ['墨点', '#383636']]
  }
];
const $ = selector => document.querySelector(selector);
const viewer = $('#viewer');
const paper = $('#paper');
let current = 0;
let paging = null;
let lastTrigger;

const root = document.documentElement;
const paletteButtons = document.querySelectorAll('[data-palette]');
const paletteKey = 'attic.palette';
let activePalette = 'attic';
let paletteTransition;

function applyPalette(id) {
  const sheet = sheets.find(item => item.id === id);
  activePalette = sheet ? id : id === 'blue' ? 'blue' : 'attic';
  root.dataset.palette = activePalette;
  paletteButtons.forEach(button => {
    button.setAttribute('aria-pressed', button.dataset.palette === activePalette);
  });
  sheet?.colors.forEach(([, hex], index) => root.style.setProperty('--paint' + index, hex));
  $('meta[name="theme-color"]').content = getComputedStyle(document.body).backgroundColor;
}

let savedPalette;
try { savedPalette = localStorage.getItem(paletteKey); } catch { /* 本地存储不可用 */ }
applyPalette(savedPalette);

function changePalette(event, id) {
  paletteTransition?.skipTransition();
  paletteTransition = null;
  if (id === activePalette) return;
  const rect = event.currentTarget.getBoundingClientRect();
  const x = event.detail ? event.clientX : rect.left + rect.width / 2;
  const y = event.detail ? event.clientY : rect.top + rect.height / 2;
  const update = () => {
    if (viewer.open) viewer.close();
    applyPalette(id);
    try { localStorage.setItem(paletteKey, id); } catch { /* 临时浏览也可以换色 */ }
  };
  if (!document.startViewTransition || matchMedia('(prefers-reduced-motion: reduce)').matches) {
    update();
    return;
  }
  const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  root.style.setProperty('--x', x + 'px');
  root.style.setProperty('--y', y + 'px');
  root.style.setProperty('--radius', Math.ceil(radius) + 'px');
  // 快速连点时，被跳过的动画也会执行回调，只应用最后一次选择。
  const transition = document.startViewTransition(() => {
    if (paletteTransition === transition) update();
  });
  paletteTransition = transition;
  transition.finished.finally(() => {
    if (paletteTransition === transition) paletteTransition = null;
  });
}

paletteButtons.forEach(button => {
  button.onclick = event => changePalette(event, button.dataset.palette);
});

function openPaper(place, title, body, page = null) {
  paging = page;
  $('#place').textContent = place;
  paper.innerHTML = '<h2 id="title" tabindex="-1"></h2>' + body;
  $('#title').textContent = title;
  if (!viewer.open) {
    lastTrigger = document.activeElement;
    viewer.showModal();
  }
  viewer.scrollTop = 0;
  $('#title').focus({preventScroll: true});
}

$('#close').onclick = () => viewer.close();
viewer.addEventListener('close', () => {
  paging = null;
  lastTrigger?.focus({preventScroll: true});
  paper.replaceChildren();
});
viewer.addEventListener('click', event => {
  if (event.target !== viewer) return;
  const rect = viewer.getBoundingClientRect();
  if (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom) viewer.close();
});
viewer.addEventListener('keydown', event => {
  if (!paging || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'ArrowRight') paging(1);
  if (event.key === 'ArrowLeft') paging(-1);
});

function turn(step) {
  current = (current + step + sheets.length) % sheets.length;
  return sheets[current];
}
function sheetSource(sheet) {
  return 'art/' + sheet.id + '.webp?v=hd1';
}
function sheetArt(sheet, className) {
  return '<img src="' + sheetSource(sheet) + '" alt="' + sheet.alt + '" class="' + className + '">';
}
function journal(step = 0) {
  const sheet = turn(step);
  openPaper('手帐铺  ·  ' + (current + 1) + ' / ' + sheets.length, sheet.title,
    sheetArt(sheet, 'full') + '<p>' + sheet.caption + '</p>' +
    '<div class="pager"><button id="prev">← 上一页</button><button id="palette">看这页配色</button><button id="next">下一页 →</button></div>', journal);
  $('#prev').onclick = () => journal(-1);
  $('#next').onclick = () => journal(1);
  $('#palette').onclick = () => lab();
  writeLink(sheet.id, '用这幅画写明信片');
}
sheets.forEach((sheet, index) => {
  const card = document.createElement('button');
  card.className = 'sheet';
  card.innerHTML = sheetArt(sheet, 'thumb') + '<b>' + sheet.title + '</b>';
  card.onclick = () => {
    current = index;
    journal();
  };
  $('#sheets').append(card);
});

function lab(step = 0) {
  const sheet = turn(step);
  openPaper('实验室  ·  口袋调色盘', sheet.title,
    '<p>照着这页手帐配的五种颜色。点一下就能复制色号。</p>' +
    sheetArt(sheet, 'sample') + '<div id="swatches"></div><output id="hint"></output>' +
    '<button id="apply-palette" class="primary"></button>' +
    '<div class="pager"><button id="prev">← 上一组</button><button id="original">看手帐</button><button id="next">下一组 →</button></div>', lab);
  const apply = $('#apply-palette');
  apply.disabled = activePalette === sheet.id;
  apply.textContent = apply.disabled ? '阁楼正在用这组颜色' : '给阁楼换上这组颜色';
  apply.onclick = event => changePalette(event, sheet.id);
  const hint = $('#hint');
  for (const [name, hex] of sheet.colors) {
    const button = document.createElement('button');
    button.innerHTML = '<i></i>' + name + '<span>' + hex + '</span>';
    button.querySelector('i').style.backgroundColor = hex;
    button.onclick = async () => {
      try {
        await navigator.clipboard.writeText(hex);
        hint.textContent = '已复制「' + name + '」' + hex;
      } catch {
        hint.textContent = '请手动复制色号 ' + hex;
        const range = document.createRange();
        range.selectNodeContents(button.querySelector('span'));
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
      }
    };
    $('#swatches').append(button);
  }
  $('#prev').onclick = () => lab(-1);
  $('#next').onclick = () => lab(1);
  $('#original').onclick = () => journal();
}

function shuffle() {
  const pieces = Array.from({length: 9}, (_, i) => i);
  for (let i = pieces.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
  }
  if (pieces.every((piece, i) => piece === i)) [pieces[0], pieces[1]] = [1, 0];
  return pieces;
}

function game() {
  openPaper('游乐室  ·  九格拼图', '拼回一个午后',
    '<p>依次点两块，交换它们的位置。再点同一块可以取消。</p>' +
    '<div id="board" role="group" aria-label="交换拼图"></div><output id="counter"></output>' +
    '<div class="tools"><button id="peek" aria-pressed="false">看看原画</button><button id="again">重新打乱</button></div>');
  const board = $('#board');
  const peek = $('#peek');
  const pieces = shuffle();
  let selected = -1;
  let moves = 0;
  let preview = false;
  const cells = pieces.map((_, i) => {
    const cell = document.createElement('button');
    cell.onclick = () => {
      if (preview) return;
      if (selected === -1) selected = i;
      else {
        if (i !== selected) {
          [pieces[i], pieces[selected]] = [pieces[selected], pieces[i]];
          moves++;
        }
        selected = -1;
      }
      draw();
    };
    board.append(cell);
    return cell;
  });

  function draw() {
    const done = pieces.every((piece, i) => piece === i);
    board.classList.toggle('done', done);
    board.classList.toggle('peek', preview);
    cells.forEach((cell, i) => {
      const tile = preview ? i : pieces[i];
      // The center square of the 3:2 illustration starts 0.75 tiles from the left.
      cell.style.setProperty('--x', ((tile % 3 + .75) / 3.5 * 100) + '%');
      cell.style.setProperty('--y', Math.floor(tile / 3) * 50 + '%');
      cell.setAttribute('aria-label', '位置 ' + (i + 1) + '，原图第 ' + (tile + 1) + ' 块');
      cell.setAttribute('aria-pressed', !preview && selected === i);
      cell.disabled = done || preview;
    });
    peek.hidden = done;
    peek.textContent = preview ? '继续拼图' : '看看原画';
    peek.setAttribute('aria-pressed', preview);
    $('#counter').textContent = done ? '拼好了！用了 ' + moves + ' 步，猫又睡着了。' :
      preview ? '这是原画，刚才的进度还在。' : '已交换 ' + moves + ' 次' + (selected < 0 ? '' : ' · 再选一块');
    if (done) {
      $('#again').textContent = '再玩一次';
      $('#again').focus({preventScroll: true});
    }
  }
  peek.onclick = () => { preview = !preview; draw(); };
  $('#again').onclick = game;
  draw();
}

document.querySelectorAll('[data-open]').forEach(button => {
  button.onclick = button.dataset.open === 'lab' ? () => lab() : game;
});
document.querySelectorAll('[data-story]').forEach(button => {
  button.onclick = () => {
    openPaper('书房  ·  小晴短篇', button.querySelector('b').textContent, '<article></article>');
    $('#paper article').append($('#' + button.dataset.story).content.cloneNode(true));
    if (button.dataset.story !== 'door') {
      writeLink(button.dataset.story === 'post' ? 'mushroom' : 'orange', '去蜗牛邮局写张明信片');
    }
  };
});
const choices = [...document.querySelectorAll('.sheet, [data-story], .play button')];
let previous = -1;
$('#random').onclick = () => {
  const available = choices.filter((_, i) => i !== previous);
  const picked = available[Math.floor(Math.random() * available.length)];
  previous = choices.indexOf(picked);
  picked.click();
};
let nap;
let pets = 0;
$('#cat').onclick = () => {
  const replies = ['呼噜噜……', '再摸一下。', '椅子分你一半。'];
  clearTimeout(nap);
  $('#purr').textContent = replies[pets++ % replies.length];
  nap = setTimeout(() => { $('#purr').textContent = ''; }, 2600);
};
