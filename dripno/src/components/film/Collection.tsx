'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { film } from '@/animations/film';
import { COLLECTION_ROW as ROW } from '@/animations/shots';
import { COLORWAYS } from '@/data/colorways';
import type { Tier } from '@/lib/quality';
import { useTextures } from './assets';
import { useSneakerMaterials } from './materials';
import { Sneaker } from './Sneaker';

const PAIR = ['mono', 'red', 'butter'] as const;

/** Three pairs on cast blocks. A row on wide screens, a tower on phones. */
export function Collection({ tier, portrait }: { tier: Tier; portrait: boolean }) {
  const t = useTextures();
  const root = useRef<THREE.Group>(null);
  const red = useSneakerMaterials(COLORWAYS.red, tier);
  const mono = useSneakerMaterials(COLORWAYS.mono, tier);
  const butter = useSneakerMaterials(COLORWAYS.butter, tier);
  const sets = { red, mono, butter };
  const block = useMemo(() => new THREE.MeshStandardMaterial({ map: t.concrete, normalMap: t.concreteN, color: '#77787c', roughness: 0.82 }), [t]);
  useFrame(() => {
    root.current!.visible = film.collection > 0.5;
  });
  return (
    <group ref={root} position={[ROW[0], 0, ROW[2]]} rotation-y={(40 * Math.PI) / 180}>
      {PAIR.map((id, i) => {
        const at: [number, number, number] = portrait ? [i === 1 ? 0.25 : i === 0 ? -0.3 : -0.15, 0.55 + (2 - i) * 2.75, (i - 1) * 0.5] : [(i - 1) * 4.5, i === 1 ? 1.25 : 1.9, i === 1 ? 1.2 : -0.6];
        return (
          <group key={id} position={at}>
            <Sneaker mats={sets[id]} tier={tier} lite={i !== 1} rotation={[0, i === 0 ? 0.28 : i === 1 ? 0.1 : -0.18, 0]} />
            <mesh material={block} position={[0, portrait ? -0.16 : -at[1] / 2, 0]} castShadow receiveShadow>
              <boxGeometry args={[portrait ? 5.2 : 4.1, portrait ? 0.32 : at[1], 2]} />
            </mesh>
            {portrait && (
              <mesh material={block} position={[0, -at[1] / 2 - 0.16, -1.5]} receiveShadow>
                <boxGeometry args={[4.4, at[1], 1]} />
              </mesh>
            )}
          </group>
        );
      })}
    </group>
  );
}
