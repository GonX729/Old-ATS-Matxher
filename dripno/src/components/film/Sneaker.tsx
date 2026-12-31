'use client';
import { useFrame } from '@react-three/fiber';
import { useMemo, useRef } from 'react';
import * as THREE from 'three';
import { film } from '@/animations/film';
import { PARTS } from '@/data/components';
import type { Tier } from '@/lib/quality';
import { modelUrl, useModel } from './assets';
import type { MaterialSet } from './materials';

/** Clone the node tree (geometry stays shared) and dress it by material name. */
export function useDressed(url: string, mats: MaterialSet, shadows = true) {
  const { scene } = useModel(url);
  return useMemo(() => {
    const root = scene.clone(true);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const name = (m.material as THREE.Material).name;
      m.material = mats[name] ?? m.material;
      const flat = name.startsWith('decal') || name === 'hole' || name === 'patch';
      m.castShadow = shadows && !flat && name !== 'stitch' && name !== 'thread';
      m.receiveShadow = !flat;
      m.renderOrder = flat ? 2 : 0;
    });
    return root;
  }, [scene, mats, shadows]);
}

export function Sneaker({ mats, tier, mirror, lite, ...props }: { mats: MaterialSet; tier: Tier; mirror?: boolean; lite?: boolean } & React.ComponentProps<'group'>) {
  const root = useDressed(modelUrl('sneaker', lite ? 'low' : tier), mats);
  return (
    <group {...props}>
      <group scale={[1, 1, mirror ? -1 : 1]}>
        <primitive object={root} />
      </group>
    </group>
  );
}

const smooth = (x: number) => x * x * (3 - 2 * x);
/** Current lift of a part, including the viewer's Assemble override. */
export const partLift = (i: number) => PARTS[i].lift * film.parts[PARTS[i].id] * (1 - film.assembled);

const RED = new THREE.Color('#a30f14').multiplyScalar(4.2);
const tmp = new THREE.Color();

export function HeroSneaker({ mats, tier }: { mats: MaterialSet; tier: Tier }) {
  const root = useDressed(modelUrl('sneaker', tier), mats);
  const rig = useRef<THREE.Group>(null);
  const nodes = useMemo(() => PARTS.map((p) => root.getObjectByName(p.id)!), [root]);
  // Quantised GLBs keep part of the placement on the node, so lifts are added to it.
  const home = useMemo(() => nodes.map((n) => n.position.y), [nodes]);
  const base = useMemo(() => (mats.suede_primary as THREE.MeshStandardMaterial).color.clone(), [mats]);

  useFrame(({ clock }) => {
    if (!rig.current || !film.studio) return;
    const t = clock.elapsedTime;
    const f = film.float * (1 - 0.6 * film.parts.upper);
    rig.current.position.y = f * (0.16 + 0.05 * Math.sin(t * 0.9));
    rig.current.rotation.set(0.03 * f * Math.sin(t * 0.7), 0, -0.34 * smooth(film.tilt) + 0.02 * f * Math.sin(t * 0.55));
    nodes.forEach((n, i) => {
      const k = film.parts[PARTS[i].id] * (1 - film.assembled);
      n.position.y = home[i] + partLift(i) + k * 0.045 * Math.sin(t * 0.8 + i * 1.7);
      n.rotation.z = k * 0.012 * Math.sin(t * 0.6 + i * 2.1);
      n.rotation.x = k * 0.018 * Math.sin(t * 0.5 + i);
    });
    (mats.suede_primary as THREE.MeshStandardMaterial).color.copy(tmp.copy(base).lerp(RED, film.redshift));
  });
  return (
    <group ref={rig}>
      <primitive object={root} />
    </group>
  );
}
