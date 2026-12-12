const site = document.getElementById('site');

async function setupPreview() {
  const page = site.contentDocument;
  const name = page?.getElementById('name');
  if (!name) return;

  await page.fonts.ready;
  if (page !== site.contentDocument || page.getElementById('name-editor')) return;

  const win = page.defaultView;
  const intro = name.parentElement;
  const menu = page.querySelector('.resource-card');
  const stacked = win.matchMedia('(max-width: 50rem)');
  page.head.append(document.getElementById('editor-style').cloneNode(true));
  page.body.append(document.getElementById('editor').content.cloneNode(true));
  const editor = page.getElementById('name-editor');
  const box = page.getElementById('name-box');
  const move = page.getElementById('name-move');
  const resize = page.getElementById('name-resize');
  const slider = page.getElementById('name-size');
  const output = page.getElementById('name-size-value');
  const view = page.getElementById('name-view');
  const clamp = (value, min, max) => Math.max(min, Math.min(value, max));

  // Keep the preview open when inspecting a resource.
  for (const link of menu.querySelectorAll('a')) {
    link.target = '_blank';
    link.rel = 'noopener';
  }

  let bounds, initial, layout, drag;
  // Keep drafts from the old viewport-scaled heading separate from this layout.
  const storageKey = 'osource-name-preview-v2';
  let saved = {};
  try {
    const data = JSON.parse(localStorage.getItem(storageKey));
    if (data && typeof data === 'object' && !Array.isArray(data)) saved = data;
  } catch {
    // The editor also works in memory when storage is unavailable.
  }

  function render({ x, y, size }) {
    size = clamp(size, Number(slider.min), Number(slider.max));
    name.style.fontSize = `${size}px`;
    const { width, height } = name.getBoundingClientRect();
    const roomX = Math.max(0, bounds.right - bounds.left - width);
    const roomY = Math.max(0, bounds.bottom - bounds.top - height);
    x = clamp(x, bounds.left, bounds.left + roomX);
    y = clamp(y, bounds.top, bounds.top + roomY);
    layout = { x, y, size, width, height, roomX, roomY };

    for (const element of [name, box]) {
      element.style.left = `${x}px`;
      element.style.top = `${y}px`;
    }
    box.style.width = `${width}px`;
    box.style.height = `${height}px`;
    if (stacked.matches) {
      // Extend the coloured field rather than covering the stacked menu.
      intro.style.height = `${Math.max(initial.fieldHeight, y + height + 12 - initial.fieldTop)}px`;
    }
    slider.value = String(Math.round(size));
    output.value = `${slider.value} px`;
  }

  function save(reset = false) {
    const { x, y, size, roomX, roomY } = layout;
    if (reset) {
      delete saved[bounds.mode];
    } else {
      // Position is a fraction of the available travel, not a fixed screen coordinate.
      saved[bounds.mode] = {
        x: roomX ? (x - bounds.left) / roomX : 0,
        y: roomY ? (y - bounds.top) / roomY : 0,
        scale: size / initial.size
      };
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(saved));
    } catch {
      // Keep the in-memory settings for this tab.
    }
  }

  function measure() {
    // Read the real page at its current breakpoint before positioning the editor.
    name.style.cssText = 'width: max-content';
    intro.style.removeProperty('height');
    const field = intro.getBoundingClientRect();
    const rect = name.getBoundingClientRect();
    const area = page.querySelector('.spread').getBoundingClientRect();
    const scroll = win.scrollY;
    const mobile = stacked.matches;
    const nameStyle = win.getComputedStyle(name);
    const size = parseFloat(nameStyle.fontSize);
    initial = {
      x: rect.left, y: rect.top + scroll, size,
      fieldTop: field.top + scroll, fieldHeight: field.height
    };
    bounds = {
      mode: mobile ? 'mobile' : 'desktop',
      left: 16, top: area.top + scroll + 16,
      right: (mobile ? area.right : menu.getBoundingClientRect().left) - 16,
      bottom: mobile
        ? initial.fieldTop + Math.max(field.height, win.innerHeight / 2) - 12
        : area.bottom + scroll - 16
    };
    slider.min = '28';
    const availableSize = Math.floor(size * Math.min(
      (bounds.right - bounds.left) / rect.width,
      (bounds.bottom - bounds.top) / rect.height
    ));
    slider.max = mobile
      ? Math.min(availableSize, parseFloat(nameStyle.maxWidth) / Number(nameStyle.getPropertyValue('--name-line-em')))
      : availableSize;
    slider.step = '1';
    name.style.position = 'absolute';
    const stored = saved[bounds.mode];
    if (stored && [stored.x, stored.y, stored.scale].every(Number.isFinite)) {
      render({ ...initial, size: size * stored.scale });
      render({ ...layout, x: bounds.left + stored.x * layout.roomX, y: bounds.top + stored.y * layout.roomY });
    } else {
      render(initial);
    }
  }

  function startDrag(event) {
    if (drag || event.button !== 0 || !event.isPrimary) return;
    const handle = event.currentTarget;
    handle.setPointerCapture(event.pointerId);
    drag = { start: layout, id: event.pointerId, x: event.clientX, y: event.clientY };
    editor.dataset.drag = handle === move ? 'move' : 'resize';
  }

  box.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const { start } = drag;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    if (editor.dataset.drag === 'move') {
      render({ ...start, x: start.x + dx, y: start.y + dy });
    } else {
      // Project the pointer onto the diagonal to keep the lettering proportional.
      const growth = (dx * start.width + dy * start.height) / (start.width ** 2 + start.height ** 2);
      render({ ...start, size: Math.round(start.size * (1 + growth)) });
    }
  });
  box.addEventListener('lostpointercapture', event => {
    if (drag?.id !== event.pointerId) return;
    drag = null;
    delete editor.dataset.drag;
    save();
  });
  move.addEventListener('pointerdown', startDrag);
  resize.addEventListener('pointerdown', startDrag);

  box.addEventListener('keydown', event => {
    const step = event.shiftKey ? 10 : 1;
    const dx = event.key === 'ArrowRight' ? step : event.key === 'ArrowLeft' ? -step : 0;
    const dy = event.key === 'ArrowDown' ? step : event.key === 'ArrowUp' ? -step : 0;
    const zoom = ['+', '='].includes(event.key) ? step : ['-', '_'].includes(event.key) ? -step : 0;
    if (event.metaKey || event.ctrlKey || !(dx || dy || zoom)) return;
    event.preventDefault();
    if (event.target === resize || zoom) {
      render({ ...layout, size: layout.size + (zoom || dx || -dy) });
    } else {
      render({ ...layout, x: layout.x + dx, y: layout.y + dy });
    }
    save();
  });
  slider.addEventListener('input', () => {
    render({ ...layout, size: slider.valueAsNumber });
    save();
  });
  page.getElementById('name-reset').addEventListener('click', () => {
    render(initial);
    save(true);
  });
  view.addEventListener('click', () => {
    const viewing = editor.toggleAttribute('data-viewing');
    view.querySelector('[data-label]').textContent = viewing ? 'Edit name' : 'Preview';
  });
  page.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !editor.hasAttribute('data-viewing')) {
      view.click();
      view.focus();
    }
  });
  win.addEventListener('resize', measure);
  measure();
}

site.addEventListener('load', setupPreview);
if (site.contentDocument?.readyState === 'complete') setupPreview();
