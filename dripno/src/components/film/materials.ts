'use client';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';
import type { Colorway } from '@/data/colorways';
import type { Tier } from '@/lib/quality';
import { tiled, useTextures, withBakedAO } from './assets';

type Std = THREE.MeshStandardMaterialParameters;
const n2 = (x: number) => new THREE.Vector2(x, x);
const std = (p: Std, ao = 0.8) => withBakedAO(new THREE.MeshStandardMaterial(p), ao);
/** Fabric nap: sheen is a physical-material feature, so phones get the cheaper model. */
const nap = (tier: Tier, p: Std, sheen: number) =>
  tier === 'low'
    ? std(p)
    : withBakedAO(new THREE.MeshPhysicalMaterial({ ...p, sheen, sheenRoughness: 0.5, sheenColor: new THREE.Color(p.color).lerp(new THREE.Color('#ffffff'), 0.25) }));
const decal = (map: THREE.Texture, color: string) =>
  new THREE.MeshStandardMaterial({ map, color, transparent: true, depthWrite: false, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 });

export type MaterialSet = Record<string, THREE.Material>;

function useDisposable(make: () => MaterialSet, deps: unknown[]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const set = useMemo(make, deps);
  useEffect(() => () => Object.values(set).forEach((m) => m.dispose()), [set]);
  return set;
}

export function useSneakerMaterials(c: Colorway, tier: Tier): MaterialSet {
  const t = useTextures();
  return useDisposable(() => {
    const suedeN = tiled(t.suede, 2), suedeC = tiled(t.suedeColor, 1), knit = tiled(t.weave, 4.5);
    const suede = (color: string) => {
      // the nap map is mid-grey, so lift the tint to compensate
      const m = nap(tier, { color, map: suedeC, normalMap: suedeN, normalScale: n2(0.75), roughness: 0.94 }, 0.35) as THREE.MeshStandardMaterial;
      m.color.multiplyScalar(4.2);
      return m;
    };
    return {
      leather: std({ color: c.leather, normalMap: tiled(t.leather, 2), normalScale: n2(0.5), roughness: 0.46 }),
      suede_primary: suede(c.primary),
      suede_accent: suede(c.accent),
      lining: std({ color: c.lining, normalMap: knit, normalScale: n2(0.5), roughness: 0.96, side: THREE.DoubleSide }),
      stitch: std({ color: c.thread, roughness: 0.7 }, 0.3),
      metal: std({ color: '#b9bcc0', metalness: 1, roughness: 0.28 }, 0.4),
      hole: new THREE.MeshBasicMaterial({ color: '#020202' }),
      lace: std({ color: c.lace, normalMap: tiled(t.weave, 5), normalScale: n2(0.9), roughness: 0.86 }, 0.7),
      insole: std({ color: c.insole, normalMap: knit, normalScale: n2(0.35), roughness: 0.92 }, 0.5),
      midsole: std({ color: c.midsole, normalMap: tiled(t.rubber, 2.2), normalScale: n2(0.12), roughness: 0.58 }, 0.6),
      foam: std({ color: c.foam, normalMap: tiled(t.rubber, 4), normalScale: n2(0.25), roughness: 0.62 }, 0.7),
      rubber: std({ color: c.outsole, normalMap: tiled(t.rubber, 2.6), normalScale: n2(0.3), roughness: 0.62 }, 0.7),
      decal_side: decal(t.side, c.logo),
      decal_tongue: decal(t.tongue, c.tongueLogo),
      decal_insole: decal(t.mark, '#8c8a85'),
    };
  }, [c, tier, t]);
}

export function useFigureMaterials(tier: Tier): MaterialSet {
  const t = useTextures();
  return useDisposable(
    () => ({
      shell: std({ color: '#1c1c1e', normalMap: tiled(t.twill, 1.35), normalScale: n2(0.42), roughness: 0.5, side: THREE.DoubleSide }),
      trim: std({ color: '#131314', normalMap: tiled(t.weave, 3), normalScale: n2(0.5), roughness: 0.82 }, 0.5),
      thread: std({ color: '#4d4c4a', roughness: 0.7 }, 0.2),
      zip: std({ color: '#c9ccd0', metalness: 1, roughness: 0.26 }, 0.3),
      metal: std({ color: '#c9ccd0', metalness: 1, roughness: 0.22 }, 0.3),
      red: nap(tier, { color: '#a30f14', normalMap: tiled(t.twill, 1.35), normalScale: n2(0.6), roughness: 0.86 }, 0.3),
      patch: decal(t.mark, '#e8e4da'),
      cargo: std({ color: '#29292b', normalMap: tiled(t.ripstop, 0.8), normalScale: n2(0.4), roughness: 0.86, side: THREE.DoubleSide }),
      strap: std({ color: '#131313', normalMap: tiled(t.weave, 3), normalScale: n2(0.5), roughness: 0.8 }, 0.5),
      knit: std({ color: '#0d0d0e', normalMap: tiled(t.weave, 5), normalScale: n2(0.4), roughness: 0.95 }, 0.5),
      visor: new THREE.MeshStandardMaterial({ color: '#050506', metalness: 0.6, roughness: 0.08, envMapIntensity: 2.2 }),
    }),
    [tier, t],
  );
}
