'use client';
import { useGLTF, useTexture } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';
import type { Tier } from '@/lib/quality';

export const modelUrl = (name: 'sneaker' | 'figure', tier: Tier) => `/models/${name}${tier === 'low' ? '-lite' : ''}.glb`;
/** Draco off, meshopt on: the decoder ships with three, so nothing loads from a CDN. */
export const useModel = (url: string) => useGLTF(url, false, true);

const T = (n: string) => `/textures/${n}.webp`;
const TEX = {
  leather: T('leather_n'), suede: T('suede_n'), suedeColor: T('suede_c'), twill: T('twill_n'), ripstop: T('ripstop_n'), weave: T('weave_n'), rubber: T('rubber_n'),
  concrete: T('concrete_c'), concreteN: T('concrete_n'), floor: T('floor_c'), floorN: T('floor_n'), floorR: T('floor_r'),
  side: T('decal_side'), tongue: T('decal_tongue'), mark: T('decal_mark'),
};
type TexKey = keyof typeof TEX;
const COLOR = new Set<TexKey>(['suedeColor', 'concrete', 'floor', 'side', 'tongue', 'mark']);

export function useTextures(): Record<TexKey, THREE.Texture> {
  const t = useTexture(TEX) as Record<TexKey, THREE.Texture>;
  return useMemo(() => {
    for (const k of Object.keys(t) as TexKey[]) {
      t[k].wrapS = t[k].wrapT = THREE.RepeatWrapping;
      t[k].anisotropy = 8;
      t[k].colorSpace = COLOR.has(k) ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      // Decals follow the glTF UV convention (origin top-left).
      if (k === 'side' || k === 'tongue' || k === 'mark') t[k].flipY = false;
      t[k].needsUpdate = true;
    }
    return t;
  }, [t]);
}

/** Same image, different tiling, without another GPU upload. */
export function tiled(t: THREE.Texture, x: number, y = x) {
  const c = t.clone();
  c.repeat.set(x, y);
  c.needsUpdate = true;
  return c;
}

/**
 * Vertex colours carry ambient occlusion baked in Blender. Blend it in with a
 * strength control and let it bite harder on ambient-only areas.
 */
export function withBakedAO<M extends THREE.Material>(m: M, strength = 0.8): M {
  (m as M & { vertexColors: boolean }).vertexColors = true;
  m.onBeforeCompile = (s) => {
    s.uniforms.uAo = { value: strength };
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uAo;')
      .replace('#include <color_fragment>', 'float bakedAo = mix(1.0, smoothstep(0.0, 0.72, vColor.r), uAo);\ndiffuseColor.rgb *= bakedAo;');
  };
  m.customProgramCacheKey = () => 'baked-ao';
  return m;
}
