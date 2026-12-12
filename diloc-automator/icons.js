const PMR_ICON_PATHS = {
  folder: '<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  edit: '<path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/>',
  externalLink: '<path d="M7 17 17 7"/><path d="M7 7h10v10"/>',
  dice: '<rect width="12" height="12" x="2" y="10" rx="2" ry="2"/><path d="m17.92 14 3.5-3.5a2.24 2.24 0 0 0 0-3l-5-4.92a2.24 2.24 0 0 0-3 0L10 6"/><path d="M6 18h.01"/><path d="M10 14h.01"/><path d="M15 6h.01"/><path d="M18 9h.01"/>',
  play: '<polygon points="6 3 20 12 6 21 6 3"/>',
  stop: '<rect width="14" height="14" x="5" y="5" rx="2"/>',
  settings: '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  xCircle: '<circle cx="12" cy="12" r="10"/><path d="m15 9-6 6"/><path d="m9 9 6 6"/>',
  checkSquare: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/>',
  reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  userCheck: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><polyline points="16 11 18 13 22 9"/>',
  search: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  warn: '<path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z"/><path d="M12 9v4"/><path d="M12 17h.01"/>',
  file: '<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7Z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2"/><path d="M12 20v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="m17.66 17.66 1.41 1.41"/><path d="M2 12h2"/><path d="M20 12h2"/><path d="m6.34 17.66-1.41 1.41"/><path d="m19.07 4.93-1.41 1.41"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  zap: '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>',
  timer: '<line x1="10" x2="14" y1="2" y2="2"/><line x1="12" x2="15" y1="14" y2="11"/><circle cx="12" cy="14" r="8"/>',
  coffee: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  layers: '<path d="m12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83Z"/><path d="m22 17.65-9.17 4.16a2 2 0 0 1-1.66 0L2 17.65"/><path d="m22 12.65-9.17 4.16a2 2 0 0 1-1.66 0L2 12.65"/>',
  filter: '<polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3"/>',
  sliders: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>',
  gauge: '<path d="m12 14 4-4"/><path d="M3.34 19a10 10 0 1 1 17.32 0"/>',
  shieldAlert: '<path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="M12 8v4"/><path d="M12 16h.01"/>',
  x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  loader: '<path d="M21 12a9 9 0 1 1-6.219-8.56"/>',
  clock: '<circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>',
  upload: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="17 8 12 3 7 8"/><line x1="12" x2="12" y1="3" y2="15"/>',
  refreshCw: '<path d="M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/><path d="M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16"/><path d="M8 16H3v5"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  lock: '<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>',
  shuffle: '<polyline points="16 3 21 3 21 8"/><line x1="4" x2="21" y1="20" y2="3"/><polyline points="21 16 21 21 16 21"/><line x1="15" x2="21" y1="15" y2="21"/><line x1="4" x2="9" y1="4" y2="9"/>',
  keyboard: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h.001"/><path d="M10 8h.001"/><path d="M14 8h.001"/><path d="M18 8h.001"/><path d="M8 12h.001"/><path d="M12 12h.001"/><path d="M16 12h.001"/><path d="M7 16h10"/>',
  download: '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" x2="12" y1="15" y2="3"/>',
  onlineDoc: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z"/><polyline points="14 2 14 8 20 8"/><line x1="8" y1="12.5" x2="14" y2="12.5"/><line x1="8" y1="16" x2="11.5" y2="16"/><circle cx="15.8" cy="16.5" r="2.1"/>',
  logOut: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" x2="9" y1="12" y2="12"/>'
};

const PMR_ROBOT_RED_SVG_INNER =
  '<line x1="12" y1="2.8" x2="12" y2="6.1" stroke="#dc2626" stroke-width="2" stroke-linecap="round"/>' +
  '<circle cx="12" cy="2.5" r="1.5" fill="#f87171"/>' +
  '<rect x="1.5" y="10.2" width="2.5" height="5.6" rx="1.1" fill="#b91c1c"/>' +
  '<rect x="20" y="10.2" width="2.5" height="5.6" rx="1.1" fill="#b91c1c"/>' +
  '<rect x="4" y="6" width="16" height="14.8" rx="3.4" fill="#ef4444" stroke="#991b1b" stroke-width="1.3"/>' +
  '<rect x="6.6" y="9.3" width="10.8" height="5" rx="1.6" fill="#0f172a"/>' +
  '<circle cx="9.6" cy="11.8" r="1.25" fill="#38bdf8"/>' +
  '<circle cx="14.4" cy="11.8" r="1.25" fill="#38bdf8"/>' +
  '<line x1="8.8" y1="17.3" x2="15.2" y2="17.3" stroke="#fee2e2" stroke-width="1.6" stroke-linecap="round"/>';

function renderIcon(name, options = {}) {
  const size = Number(options.size) || 15;
  const baseClass = options.className ? `svg-icon ${options.className}` : 'svg-icon';
  const ariaHidden = options.ariaHidden !== false ? ' aria-hidden="true"' : '';
  if (name === 'robotRed') {
    return `<svg class="${baseClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"${ariaHidden} style="flex-shrink:0">${PMR_ROBOT_RED_SVG_INNER}</svg>`;
  }
  const inner = PMR_ICON_PATHS[name] || '';
  return `<svg class="${baseClass}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"${ariaHidden} style="flex-shrink:0">${inner}</svg>`;
}

function createSvgElement(name, options = {}) {
  const template = document.createElement('template');
  template.innerHTML = renderIcon(name, options).trim();
  return template.content.firstElementChild;
}

function hydrateDataIcons(root = document) {
  const placeholders = root.querySelectorAll('[data-icon]');
  placeholders.forEach((el) => {
    const name = el.getAttribute('data-icon');
    const className = el.getAttribute('data-icon-class') || '';
    const size = Number(el.getAttribute('data-icon-size')) || 15;
    const svgEl = createSvgElement(name, { className, size });
    if (svgEl) {
      el.replaceWith(svgEl);
    }
  });
}

function setElementTooltip(wrapEl, text) {
  if (!wrapEl) return;
  const cleanText = String(text || '').trim();
  wrapEl.setAttribute('data-tooltip', cleanText);

  let bubble = Array.from(wrapEl.children).find(ch => ch.classList && ch.classList.contains('custom-tooltip'));
  if (!cleanText) {
    if (bubble) bubble.remove();
    return;
  }

  if (!bubble) {
    bubble = document.createElement('span');
    bubble.className = 'custom-tooltip';
    bubble.setAttribute('role', 'tooltip');
    bubble.setAttribute('aria-hidden', 'true');
    bubble.innerHTML = `${renderIcon('info', { size: 12, className: 'tooltip-info-icon' })}<span class="custom-tooltip-text"></span>`;
    wrapEl.appendChild(bubble);
  }
  const textNode = bubble.querySelector('.custom-tooltip-text');
  if (textNode) {
    textNode.textContent = cleanText;
  }
}

function adjustTooltipAlignment(wrapEl) {
  if (!wrapEl || typeof wrapEl.getBoundingClientRect !== 'function') return;
  const bubble = Array.from(wrapEl.children).find(ch => ch.classList && ch.classList.contains('custom-tooltip'));
  if (!bubble) return;

  const vw = window.innerWidth || document.documentElement.clientWidth || 360;
  const vh = window.innerHeight || document.documentElement.clientHeight || 480;
  const rect = wrapEl.getBoundingClientRect();
  const estWidth = Math.min(240, Math.max(110, bubble.offsetWidth || 180));
  const estHeight = bubble.offsetHeight || 34;

  const defaultAlign = wrapEl.getAttribute('data-tooltip-default-align') || wrapEl.getAttribute('data-tooltip-align') || 'center';
  const defaultPos = wrapEl.getAttribute('data-tooltip-default-pos') || wrapEl.getAttribute('data-tooltip-pos') || 'top';

  if (!wrapEl.hasAttribute('data-tooltip-default-align')) {
    wrapEl.setAttribute('data-tooltip-default-align', defaultAlign);
  }
  if (!wrapEl.hasAttribute('data-tooltip-default-pos')) {
    wrapEl.setAttribute('data-tooltip-default-pos', defaultPos);
  }

  let nextAlign = defaultAlign;
  const centerLeft = rect.left + (rect.width / 2) - (estWidth / 2);
  const centerRight = rect.left + (rect.width / 2) + (estWidth / 2);

  if (nextAlign === 'center') {
    if (centerRight > vw - 8 && rect.right - estWidth >= 8) {
      nextAlign = 'right';
    } else if (centerLeft < 8 && rect.left + estWidth <= vw - 8) {
      nextAlign = 'left';
    }
  } else if (nextAlign === 'left' && rect.left + estWidth > vw - 8) {
    nextAlign = 'right';
  } else if (nextAlign === 'right' && rect.right - estWidth < 8) {
    nextAlign = 'left';
  }

  let nextPos = defaultPos;
  if (nextPos === 'top' && rect.top - estHeight - 10 < 4 && rect.bottom + estHeight + 10 <= vh - 4) {
    nextPos = 'bottom';
  } else if (nextPos === 'bottom' && rect.bottom + estHeight + 10 > vh - 4 && rect.top - estHeight - 10 >= 4) {
    nextPos = 'top';
  }

  wrapEl.setAttribute('data-tooltip-align', nextAlign);
  wrapEl.setAttribute('data-tooltip-pos', nextPos);
}

function initCustomTooltips(root = document) {
  const wraps = root.querySelectorAll('.tooltip-wrap');
  wraps.forEach((wrapEl) => {
    const initial = wrapEl.getAttribute('data-tooltip') || '';
    if (initial) {
      setElementTooltip(wrapEl, initial);
    }
    if (wrapEl.dataset.tooltipBound === 'true') return;
    wrapEl.dataset.tooltipBound = 'true';
    wrapEl.addEventListener('mouseenter', () => adjustTooltipAlignment(wrapEl));
    wrapEl.addEventListener('focusin', () => adjustTooltipAlignment(wrapEl));
  });
}
