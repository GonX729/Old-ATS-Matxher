'use client';
import { useFrame } from '@react-three/fiber';
import { useRef } from 'react';
import * as THREE from 'three';
import { film } from '@/animations/film';
import type { Tier } from '@/lib/quality';
import { modelUrl } from './assets';
import { useFigureMaterials, type MaterialSet } from './materials';
import { Sneaker, useDressed } from './Sneaker';

const R_SHOE = { p: [0.58, 0, 1.52] as const, a: -0.14 };
const L_SHOE = { p: [1.28, 0, -1.74] as const, a: 0.245 };

export function Figure({ shoes, tier }: { shoes: MaterialSet; tier: Tier }) {
  const mats = useFigureMaterials(tier);
  const root = useDressed(modelUrl('figure', tier), mats);
  const align = useRef<THREE.Group>(null);

  useFrame(() => {
    // In the arrival the right shoe sits exactly where the hero sneaker will be,
    // so the blackout cut lands on the same object in the same place.
    const arrival = film.p < 0.4 ? 1 : 0;
    (mats.patch as THREE.MeshStandardMaterial).opacity = arrival ? 1 : film.mark;
    align.current!.rotation.y = -R_SHOE.a * arrival;
    align.current!.children[0].position.set(-R_SHOE.p[0] * arrival, 0, -R_SHOE.p[2] * arrival);
  });
  return (
    <group ref={align}>
      <group>
        <primitive object={root} />
        <Sneaker mats={shoes} tier={tier} position={R_SHOE.p} rotation={[0, R_SHOE.a, 0]} />
        <Sneaker mats={shoes} tier={tier} lite mirror position={L_SHOE.p} rotation={[0, L_SHOE.a, 0]} />
      </group>
    </group>
  );
}
