

(() => {
  'use strict';


  const CANVAS_SIZE = 1200;
  const CIRCLE_CX = 600;
  const CIRCLE_CY = 599;
  const CIRCLE_R  = 534;

  const canvas      = document.getElementById('canvas');
  const ctx         = canvas.getContext('2d');
  const fileInput   = document.getElementById('fileInput');
  const resetBtn    = document.getElementById('resetBtn');
  const downloadBtn = document.getElementById('downloadBtn');
  const zoomSlider  = document.getElementById('zoom');
  const zoomValue   = document.getElementById('zoomValue');
  const emptyHint   = document.getElementById('emptyHint');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';


  const state = {
    frame: null,
    user: null,
    baseScale: 1,
    scale: 1,
    tx: CIRCLE_CX,
    ty: CIRCLE_CY,
    dragging: false,
    lastX: 0,
    lastY: 0,
    // Pinch
    pinchActive: false,
    pinchStartDist: 0,
    pinchStartScale: 1,
    pinchStartMidX: 0,
    pinchStartMidY: 0,
    pinchStartTx: 0,
    pinchStartTy: 0,
  };

  
  const frameImg = new Image();
  frameImg.crossOrigin = 'anonymous';
  frameImg.src = 'frame.png';
  frameImg.onload = () => { state.frame = frameImg; render(); };
  frameImg.onerror = () => toast('Could not load frame.png');

  function render() {
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE);

    if (state.user) {
      const w = state.user.width;
      const h = state.user.height;
      const s = state.baseScale * state.scale;
      const dw = w * s;
      const dh = h * s;
      ctx.drawImage(state.user, state.tx - dw / 2, state.ty - dh / 2, dw, dh);
    } else {
      // placeholder disc so the frame cutout is visible
      ctx.fillStyle = '#2a2e2c';
      ctx.beginPath();
      ctx.arc(CIRCLE_CX, CIRCLE_CY, CIRCLE_R, 0, Math.PI * 2);
      ctx.fill();
    }

    if (state.frame) {
      ctx.drawImage(state.frame, 0, 0, CANVAS_SIZE, CANVAS_SIZE);
    }
  }

  
  async function loadUserPhoto(file) {
    if (!file || !file.type.startsWith('image/')) {
      toast('Please pick an image file');
      return;
    }
    let bitmap;
    try {
      bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    } catch (e) {
      bitmap = await loadAsImage(file);
    }

    state.user = bitmap;
    const minSide = Math.min(bitmap.width, bitmap.height);
    state.baseScale = (CIRCLE_R * 2) / minSide;
    state.scale = 1;
    state.tx = CIRCLE_CX;
    state.ty = CIRCLE_CY;

    zoomSlider.value = 100;
    zoomValue.textContent = '100%';
    zoomSlider.disabled = false;
    resetBtn.disabled = false;
    downloadBtn.disabled = false;
    emptyHint.classList.add('hidden');
    canvas.classList.remove('empty');
    render();
  }

  function loadAsImage(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
      img.src = url;
    });
  }

  
  function clientToCanvas(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const ratio = CANVAS_SIZE / rect.width;
    return {
      x: (clientX - rect.left) * ratio,
      y: (clientY - rect.top) * ratio,
    };
  }

  
  canvas.addEventListener('touchstart', (e) => {
    if (!state.user) {
      fileInput.click();
      return;
    }
    if (e.touches.length === 1) {
      state.dragging = true;
      state.pinchActive = false;
      canvas.classList.add('dragging');
      state.lastX = e.touches[0].clientX;
      state.lastY = e.touches[0].clientY;
    } else if (e.touches.length === 2) {
      state.dragging = false;
      state.pinchActive = true;
      const t1 = e.touches[0], t2 = e.touches[1];
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      state.pinchStartDist = Math.hypot(dx, dy);
      state.pinchStartScale = state.scale;

      const midX = (t1.clientX + t2.clientX) / 2;
      const midY = (t1.clientY + t2.clientY) / 2;
      const mid = clientToCanvas(midX, midY);
      state.pinchStartMidX = mid.x;
      state.pinchStartMidY = mid.y;
      state.pinchStartTx = state.tx;
      state.pinchStartTy = state.ty;
    }
  }, { passive: true });

  canvas.addEventListener('touchmove', (e) => {
    if (!state.user) return;
    if (state.pinchActive && e.touches.length === 2) {
      e.preventDefault();
      const t1 = e.touches[0], t2 = e.touches[1];
      const dx = t1.clientX - t2.clientX;
      const dy = t1.clientY - t2.clientY;
      const dist = Math.hypot(dx, dy);
      const factor = dist / (state.pinchStartDist || 1);
      const newScale = clamp(state.pinchStartScale * factor, 0.2, 3.0);

     
      const ratio = newScale / state.pinchStartScale;
      state.tx = state.pinchStartMidX + (state.pinchStartTx - state.pinchStartMidX) * ratio;
      state.ty = state.pinchStartMidY + (state.pinchStartTy - state.pinchStartMidY) * ratio;

      setScale(newScale);
    } else if (state.dragging && e.touches.length === 1) {
      e.preventDefault();
      const p = e.touches[0];
      const cur = clientToCanvas(p.clientX, p.clientY);
      const last = clientToCanvas(state.lastX, state.lastY);
      state.tx += cur.x - last.x;
      state.ty += cur.y - last.y;
      state.lastX = p.clientX;
      state.lastY = p.clientY;
      render();
    }
  }, { passive: false });

  canvas.addEventListener('touchend', (e) => {
    if (e.touches.length === 0) {
      state.dragging = false;
      state.pinchActive = false;
      canvas.classList.remove('dragging');
    } else if (e.touches.length === 1 && state.pinchActive) {
      
      state.pinchActive = false;
      state.dragging = true;
      state.lastX = e.touches[0].clientX;
      state.lastY = e.touches[0].clientY;
    }
  });

  canvas.addEventListener('touchcancel', () => {
    state.dragging = false;
    state.pinchActive = false;
    canvas.classList.remove('dragging');
  });

  
  canvas.addEventListener('mousedown', (e) => {
    if (!state.user) { fileInput.click(); return; }
    state.dragging = true;
    canvas.classList.add('dragging');
    state.lastX = e.clientX;
    state.lastY = e.clientY;
  });

  window.addEventListener('mousemove', (e) => {
    if (!state.dragging || !state.user) return;
    const cur = clientToCanvas(e.clientX, e.clientY);
    const last = clientToCanvas(state.lastX, state.lastY);
    state.tx += cur.x - last.x;
    state.ty += cur.y - last.y;
    state.lastX = e.clientX;
    state.lastY = e.clientY;
    render();
  });

  window.addEventListener('mouseup', () => {
    state.dragging = false;
    canvas.classList.remove('dragging');
  });

  canvas.addEventListener('wheel', (e) => {
    if (!state.user) return;
    e.preventDefault();
    setScale(state.scale * (1 + (-e.deltaY * 0.0015)));
  }, { passive: false });


  fileInput.addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    if (f) loadUserPhoto(f);
  });

  canvas.classList.add('empty');
  canvas.addEventListener('click', () => {
    if (!state.user) fileInput.click();
  });

  ['dragenter', 'dragover'].forEach(ev => {
    canvas.addEventListener(ev, (e) => { e.preventDefault(); e.stopPropagation(); });
  });
  canvas.addEventListener('drop', (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) loadUserPhoto(f);
  });


  zoomSlider.addEventListener('input', () => {
    setScale(parseInt(zoomSlider.value, 10) / 100);
  });

  resetBtn.addEventListener('click', () => {
    if (!state.user) return;
    state.scale = 1;
    state.tx = CIRCLE_CX;
    state.ty = CIRCLE_CY;
    zoomSlider.value = 100;
    zoomValue.textContent = '100%';
    render();
  });

  downloadBtn.addEventListener('click', () => {
    if (!state.user) return;
    canvas.toBlob((blob) => {
      if (!blob) { toast('Export failed'); return; }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'awami-league-frame.png';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast('Downloaded');
    }, 'image/png');
  });


  function setScale(newScale) {
    state.scale = clamp(newScale, 0.2, 3.0);
    const pct = Math.round(state.scale * 100);
    zoomSlider.value = pct;
    zoomValue.textContent = pct + '%';
    render();
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }


  let toastEl = null, toastTimer = 0;
  function toast(msg) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.className = 'toast';
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove('show'), 2200);
  }

  document.addEventListener('dblclick', (e) => e.preventDefault(), { passive: false });


  render();
})();
