'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo } from 'react';
import * as THREE from 'three';
import { film } from '@/animations/film';
import { PARTS } from '@/data/components';
import { useFilm } from '@/lib/store';
import { partLift } from './Sneaker';

/**
 * Pins the HTML annotations to the exploded model. The labels are real buttons
 * in the overlay; this only moves them and redraws their leader lines.
 */
export function Notes() {
  const v = useMemo(() => new THREE.Vector3(), []);
  useFrame(({ camera, size }) => {
    const root = document.getElementById('notes');
    if (!root) return;
    const show = film.notes * (1 - film.assembled);
    root.style.visibility = show > 0.01 ? 'visible' : 'hidden';
    if (show <= 0.01) return;
    const active = useFilm.getState().part;
    const portrait = size.width / size.height < 0.8;
    const placed: Record<string, number> = { left: -1e4, right: -1e4 };
    PARTS.forEach((p, i) => {
      const label = document.getElementById(`note-${p.id}`), line = document.getElementById(`line-${p.id}`), dot = document.getElementById(`dot-${p.id}`);
      if (!label || !line || !dot) return;
      v.set(p.anchor[0], p.anchor[1] + partLift(i), p.anchor[2]).project(camera);
      const x = (v.x * 0.5 + 0.5) * size.width, y = (-v.y * 0.5 + 0.5) * size.height;
      const inView = v.z < 1 && y > size.height * 0.13 && y < size.height * 0.84 && x > 0 && x < size.width;
      const stagger = THREE.MathUtils.clamp(show * (1 + PARTS.length * 0.35) - i * 0.35, 0, 1);
      const on = inView && (!active || active === p.id) ? stagger : 0;
      const left = p.side === 'left';
      const gutter = portrait ? 20 : Math.max(40, size.width * 0.045);
      const lx = left ? gutter : size.width - gutter;
      let ly = y - (portrait ? 64 : 46);
      const gap = portrait ? 66 : 78;
      if (on) {
        ly = Math.max(ly, placed[p.side] + gap);
        placed[p.side] = ly;
      }
      const w = label.offsetWidth;
      const ex = left ? lx + w : lx - w;
      const base = ly + 26;
      const px = (n: number) => n.toFixed(1);
      label.style.transform = `translate(${px(left ? lx : lx - w)}px, ${px(ly)}px)`;
      label.style.opacity = String(on);
      label.style.pointerEvents = on > 0.5 ? 'auto' : 'none';
      label.style.visibility = on > 0.01 ? 'visible' : 'hidden';
      line.setAttribute('d', `M${px(x)} ${px(y)} L${px(ex + (left ? 14 : -14))} ${px(base)} L${px(left ? lx : lx)} ${px(base)}`);
      line.style.strokeDashoffset = String(1 - on);
      line.style.opacity = on > 0 ? '1' : '0';
      dot.setAttribute('cx', px(x));
      dot.setAttribute('cy', px(y));
      dot.style.opacity = String(on);
    });
  });
  return null;
}
