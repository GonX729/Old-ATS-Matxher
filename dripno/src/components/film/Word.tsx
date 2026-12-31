'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { film, type WordId } from '@/animations/film';
import adv from '../../../public/models/type.json';
import { useModel } from './assets';

const ADV = adv as Record<string, number>;
const TRACK = 0.012;
const measure = (s: string) => [...s].reduce((w, c) => w + (c === ' ' ? 0.24 : ADV[c]) + TRACK, -TRACK);

export type Move = 'rise' | 'depth' | 'drop' | 'paint';

/**
 * A headline built from real letterforms standing in the set, so it takes light,
 * casts shadow, blurs with distance and is hidden by whatever stands in front.
 */
export function Word({ id, lines, height, leading = 1.08, move, material, depth = 1, align = 'center', ...props }: {
  id: WordId; lines: string[]; height: number; leading?: number; move: Move; material: THREE.Material; depth?: number; align?: 'center' | 'left';
} & Omit<React.ComponentProps<'group'>, 'id'>) {
  const { nodes } = useModel('/models/type.glb') as unknown as { nodes: Record<string, THREE.Mesh> };
  const group = useRef<THREE.Group>(null);
  const key = lines.join('|');
  const letters = useMemo(() => {
    const out: { ch: string; x: number; y: number }[] = [];
    key.split('|').forEach((line, row, all) => {
      let x = align === 'center' ? -measure(line) / 2 : 0;
      for (const ch of line) {
        if (ch !== ' ') out.push({ ch, x, y: (all.length - 1 - row) * leading });
        x += (ch === ' ' ? 0.24 : ADV[ch]) + TRACK;
      }
    });
    return out;
  }, [key, leading, align]);

  useFrame(() => {
    const g = group.current!;
    const w = film.words[id];
    g.visible = w > 0.001 && w < 1.999;
    if (!g.visible) return;
    const n = letters.length, spread = 0.55;
    g.children.forEach((o, i) => {
      const d = (i / Math.max(1, n - 1)) * spread;
      const a = THREE.MathUtils.clamp((w - d) / (1 - spread), 0, 1);
      const b = THREE.MathUtils.clamp((w - 1 - d) / (1 - spread), 0, 1);
      const inn = 1 - Math.pow(1 - a, 3), out = b * b * b;
      const L = letters[i];
      o.visible = a > 0 && b < 1;
      o.position.set(L.x, L.y, 0);
      o.rotation.set(0, 0, 0);
      o.scale.set(1, 1, depth);
      if (move === 'rise') {
        o.position.y = L.y - (1 - inn) * 1.6 - out * (L.y + 1.7);
      } else if (move === 'drop') {
        o.position.y = L.y + (1 - inn) * 3.2 + out * 3.4;
      } else if (move === 'depth') {
        o.position.z = -(1 - inn) * 5 - out * 6;
        o.rotation.y = (1 - inn) * 1.1 - out * 1.1;
      } else {
        o.scale.set(1, Math.max(0.0001, inn * (1 - out)), depth);
      }
    });
  });

  return (
    <group {...props}>
      <group ref={group} scale={height}>
        {letters.map((l, i) => (
          <group key={`${i}${l.ch}`}>
            <mesh
              geometry={nodes[`g_${l.ch}`].geometry}
              position={nodes[`g_${l.ch}`].position}
              scale={nodes[`g_${l.ch}`].scale}
              material={material}
              castShadow={move !== 'paint'}
              receiveShadow
            />
          </group>
        ))}
      </group>
    </group>
  );
}
