import React, { useRef, useEffect } from 'react';
import './CursorGrid.css';

const FALLOFF_CURVES = {
  linear: t => t,
  smooth: t => t * t * (3 - 2 * t),
  sharp: t => t * t * t
};

const hexToRgb = hex => {
  const h = hex.replace('#', '');
  const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const num = parseInt(v.slice(0, 6), 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
};

export const CursorGrid = ({
  cellSize = 64,
  color = '#222226',
  radius = 160,
  falloff = 'smooth',
  holdTime = 400,
  fadeDuration = 800,
  lineWidth = 1.3,
  maxOpacity = 0.85,
  fillOpacity = 0.08,
  gridOpacity = 0.055,
  cellRadius = 0,
  clickPulse = false,
  pulseSpeed = 600,
  reactToCursor = false,
  continuousMove = true,
  moveSpeed = 1,
  className = ''
}) => {
  const containerRef = useRef(null);
  const canvasRef = useRef(null);
  const propsRef = useRef({});

  propsRef.current = {
    cellSize,
    color,
    radius,
    falloff,
    holdTime,
    fadeDuration,
    lineWidth,
    maxOpacity,
    fillOpacity,
    gridOpacity,
    cellRadius,
    clickPulse,
    pulseSpeed,
    reactToCursor,
    continuousMove,
    moveSpeed
  };

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const ctx = canvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    let cols = 0;
    let rows = 0;
    let offX = 0;
    let offY = 0;
    let alphas = new Float32Array(0);
    let touched = new Float64Array(0);
    let w = 0;
    let h = 0;
    const pulses = [];
    const randomWaves = [];
    let lastSpawn = performance.now() - 1000;
    let nextSpawn = 500;
    let raf = 0;
    let lastPos = null;
    let lastFrame = performance.now();

    const rebuild = () => {
      const p = propsRef.current;
      w = container.offsetWidth || window.innerWidth;
      h = container.offsetHeight || window.innerHeight;
      canvas.width = Math.max(1, Math.round(w * dpr));
      canvas.height = Math.max(1, Math.round(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      cols = Math.ceil(w / p.cellSize) + 2;
      rows = Math.ceil(h / p.cellSize) + 2;
      offX = (w - cols * p.cellSize) / 2;
      offY = (h - rows * p.cellSize) / 2;
      alphas = new Float32Array(cols * rows);
      touched = new Float64Array(cols * rows);
    };

    const cellCenter = (i, driftX = 0, driftY = 0) => {
      const p = propsRef.current;
      const cCol = i % cols;
      const cRow = Math.floor(i / cols);
      const cx = offX + cCol * p.cellSize + p.cellSize / 2 + driftX;
      const cy = offY + cRow * p.cellSize + p.cellSize / 2 + driftY;
      return [cx, cy, cCol, cRow];
    };

    const energize = (x, y, boost) => {
      const p = propsRef.current;
      const r = Math.max(p.radius, 1);
      if (x < -r || x > w + r || y < -r || y > h + r) return;
      const ease = FALLOFF_CURVES[p.falloff] ?? FALLOFF_CURVES.linear;
      const now = performance.now();
      const minCol = Math.max(0, Math.floor((x - r - offX) / p.cellSize));
      const maxCol = Math.min(cols - 1, Math.floor((x + r - offX) / p.cellSize));
      const minRow = Math.max(0, Math.floor((y - r - offY) / p.cellSize));
      const maxRow = Math.min(rows - 1, Math.floor((y + r - offY) / p.cellSize));
      for (let cRow = minRow; cRow <= maxRow; cRow++) {
        for (let cCol = minCol; cCol <= maxCol; cCol++) {
          const i = cRow * cols + cCol;
          const [cx, cy] = cellCenter(i);
          const dist = Math.hypot(cx - x, cy - y);
          if (dist > r) continue;
          const level = ease(1 - dist / r) * p.maxOpacity * (boost ?? 1);
          if (level > alphas[i]) {
            alphas[i] = level;
            touched[i] = now;
          } else if (level > 0) {
            touched[i] = now;
          }
        }
      }
    };

    const draw = now => {
      const p = propsRef.current;
      const dt = Math.min(now - lastFrame, 50);
      lastFrame = now;
      ctx.clearRect(0, 0, w, h);
      const [cr, cg, cb] = hexToRgb(p.color);

      // Continuous subtle drift offsets
      const driftSpeed = p.continuousMove ? 0.007 * p.moveSpeed : 0;
      const driftX = p.continuousMove ? (now * driftSpeed) % p.cellSize : 0;
      const driftY = p.continuousMove ? (now * driftSpeed * 0.65) % p.cellSize : 0;

      // Faint lattice
      if (p.gridOpacity > 0) {
        ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${p.gridOpacity})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let cCol = -1; cCol <= cols + 1; cCol++) {
          const x = Math.round(offX + cCol * p.cellSize + driftX) + 0.5;
          ctx.moveTo(x, 0);
          ctx.lineTo(x, h);
        }
        for (let cRow = -1; cRow <= rows + 1; cRow++) {
          const y = Math.round(offY + cRow * p.cellSize + driftY) + 0.5;
          ctx.moveTo(0, y);
          ctx.lineTo(w, y);
        }
        ctx.stroke();
      }

      // Continuous ambient wave animation of subtle lit cells
      const half = p.cellSize / 2;
      const s = p.cellSize - 1;

      if (p.continuousMove) {
        // Spawn random wave pulses frequently (every 1.0 - 1.8s)
        if (now - lastSpawn > nextSpawn) {
          randomWaves.push({
            x: Math.random() * w,
            y: Math.random() * h,
            t0: now,
            speed: (90 + Math.random() * 80) * p.moveSpeed,
            width: 140 + Math.random() * 80,
            duration: 3400 + Math.random() * 1400,
            maxAlpha: 0.55 + Math.random() * 0.3,
            waveShape: Math.random() > 0.4 ? 'circle' : 'arc',
            arcAngle: Math.random() * Math.PI * 2,
            arcSpan: Math.PI * (0.8 + Math.random() * 0.8)
          });
          lastSpawn = now;
          nextSpawn = (900 + Math.random() * 800) / Math.max(0.4, p.moveSpeed);
        }

        // Clean up expired wave pulses
        for (let wi = randomWaves.length - 1; wi >= 0; wi--) {
          if (now - randomWaves[wi].t0 > randomWaves[wi].duration) {
            randomWaves.splice(wi, 1);
          }
        }

        // Fluid continuous organic background swell
        const timeNorm = now * 0.001 * p.moveSpeed;

        for (let i = 0; i < cols * rows; i++) {
          const [cx, cy, cCol, cRow] = cellCenter(i, driftX, driftY);

          let waveIntensity = 0;

          // 1. Organic undulating fluid wave bands (traveling gently across grid)
          const fWave1 = Math.sin(cCol * 0.11 + Math.cos(cRow * 0.08 + timeNorm * 0.7) * 2.2 - timeNorm * 0.85);
          const fWave2 = Math.cos(cRow * 0.10 + Math.sin(cCol * 0.09 - timeNorm * 0.6) * 1.8 + timeNorm * 0.75);
          const organicSwell = (fWave1 + fWave2) * 0.5;

          if (organicSwell > 0.40) {
            waveIntensity = (organicSwell - 0.40) * 1.35;
          }

          // 2. Active expanding ripple wave packets from random coordinates
          for (let wi = 0; wi < randomWaves.length; wi++) {
            const wv = randomWaves[wi];
            const age = now - wv.t0;
            const currentR = (age / 1000) * wv.speed;
            const dx = cx - wv.x;
            const dy = cy - wv.y;
            const dist = Math.hypot(dx, dy);
            const diff = Math.abs(dist - currentR);

            if (diff < wv.width) {
              if (wv.waveShape === 'arc') {
                const angle = Math.atan2(dy, dx);
                let angleDiff = Math.abs(angle - wv.arcAngle);
                if (angleDiff > Math.PI) angleDiff = 2 * Math.PI - angleDiff;
                if (angleDiff > wv.arcSpan / 2) continue;
              }

              const ringRatio = diff / wv.width;
              const radialShape = Math.cos(ringRatio * Math.PI * 0.5);
              const lifeRatio = age / wv.duration;
              const lifeFade = Math.sin(lifeRatio * Math.PI);
              const val = radialShape * radialShape * lifeFade * wv.maxAlpha;
              if (val > waveIntensity) {
                waveIntensity = val;
              }
            }
          }

          if (waveIntensity > 0.035) {
            const a = Math.min(1, waveIntensity) * p.maxOpacity;
            const x = cx - half + 0.5;
            const y = cy - half + 0.5;

            ctx.beginPath();
            if (p.cellRadius > 0) {
              ctx.roundRect(x, y, s, s, p.cellRadius);
            } else {
              ctx.rect(x, y, s, s);
            }
            if (p.fillOpacity > 0) {
              ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${a * p.fillOpacity * 1.4})`;
              ctx.fill();
            }
            ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${a * 0.8})`;
            ctx.lineWidth = p.lineWidth;
            ctx.stroke();
          }
        }
      }

      // Cursor-energized cells if reactToCursor is enabled
      if (p.reactToCursor) {
        // Expanding pulses
        for (let pi = pulses.length - 1; pi >= 0; pi--) {
          const pulse = pulses[pi];
          const age = (now - pulse.t0) / 1000;
          const ringR = age * p.pulseSpeed;
          if (ringR > Math.hypot(w, h)) {
            pulses.splice(pi, 1);
            continue;
          }
          const band = p.cellSize;
          const minCol = Math.max(0, Math.floor((pulse.x - ringR - band - offX) / p.cellSize));
          const maxCol = Math.min(cols - 1, Math.floor((pulse.x + ringR + band - offX) / p.cellSize));
          const minRow = Math.max(0, Math.floor((pulse.y - ringR - band - offY) / p.cellSize));
          const maxRow = Math.min(rows - 1, Math.floor((pulse.y + ringR + band - offY) / p.cellSize));
          for (let cRow = minRow; cRow <= maxRow; cRow++) {
            for (let cCol = minCol; cCol <= maxCol; cCol++) {
              const i = cRow * cols + cCol;
              const [cx, cy] = cellCenter(i);
              const dist = Math.hypot(cx - pulse.x, cy - pulse.y);
              if (Math.abs(dist - ringR) < band / 2 && p.maxOpacity > alphas[i]) {
                alphas[i] = p.maxOpacity;
                touched[i] = now;
              }
            }
          }
        }

        const fadeStep = dt / Math.max(p.fadeDuration, 16);
        for (let i = 0; i < alphas.length; i++) {
          let a = alphas[i];
          if (a <= 0) continue;
          if (now - touched[i] > p.holdTime) {
            a = Math.max(0, a - fadeStep);
            alphas[i] = a;
            if (a <= 0) continue;
          }

          const [cx, cy] = cellCenter(i);
          const x = cx - half + 0.5;
          const y = cy - half + 0.5;

          ctx.beginPath();
          if (p.cellRadius > 0) {
            ctx.roundRect(x, y, s, s, p.cellRadius);
          } else {
            ctx.rect(x, y, s, s);
          }
          if (p.fillOpacity > 0) {
            ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${a * p.fillOpacity})`;
            ctx.fill();
          }
          ctx.strokeStyle = `rgba(${cr}, ${cg}, ${cb}, ${a * 0.9})`;
          ctx.lineWidth = p.lineWidth;
          ctx.stroke();
        }
      }

      raf = requestAnimationFrame(draw);
    };

    const toLocal = e => {
      const rect = canvas.getBoundingClientRect();
      return [e.clientX - rect.left, e.clientY - rect.top];
    };

    const onPointerMove = e => {
      if (!propsRef.current.reactToCursor) return;
      const [x, y] = toLocal(e);
      lastPos = { x, y };
      energize(x, y);
    };

    const onPointerDown = e => {
      if (!propsRef.current.reactToCursor || !propsRef.current.clickPulse) return;
      const [x, y] = toLocal(e);
      pulses.push({ x, y, t0: performance.now() });
    };

    const onScroll = () => {
      if (propsRef.current.reactToCursor && lastPos) {
        energize(lastPos.x, lastPos.y);
      }
    };

    const ro = new ResizeObserver(() => {
      rebuild();
    });
    ro.observe(container);
    rebuild();
    raf = requestAnimationFrame(draw);

    if (propsRef.current.reactToCursor) {
      container.addEventListener('pointermove', onPointerMove);
      container.addEventListener('pointerdown', onPointerDown);
      window.addEventListener('pointermove', onPointerMove, { passive: true });
      window.addEventListener('pointerdown', onPointerDown, { passive: true });
      window.addEventListener('scroll', onScroll, { passive: true });
    }

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      if (propsRef.current.reactToCursor) {
        container.removeEventListener('pointermove', onPointerMove);
        container.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerdown', onPointerDown);
        window.removeEventListener('scroll', onScroll);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cellSize, reactToCursor, continuousMove]);


  return (
    <div ref={containerRef} className={`cursor-grid${className ? ` ${className}` : ''}`}>
      <canvas ref={canvasRef} className="cursor-grid__canvas" />
    </div>
  );
};

export default CursorGrid;
