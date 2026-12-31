'use client';
import { Bloom, DepthOfField, EffectComposer, N8AO, Noise, SMAA, ToneMapping, Vignette } from '@react-three/postprocessing';
import { useFrame, useThree } from '@react-three/fiber';
import { BlendFunction, ToneMappingMode, type DepthOfFieldEffect } from 'postprocessing';
import { useRef } from 'react';
import type { Tier } from '@/lib/quality';
import { lens } from './CameraRig';

export function Effects({ tier }: { tier: Tier }) {
  const dof = useRef<DepthOfFieldEffect>(null);
  const height = useThree((s) => s.size.height);
  useFrame(() => {
    const d = dof.current;
    if (!d) return;
    d.cocMaterial.focusDistance = lens.focus;
    d.cocMaterial.focusRange = lens.dof;
    d.bokehScale = lens.bokeh * (height / 900) * (tier === 'high' ? 1 : 0.7);
  });
  const common = [
    <DepthOfField key="dof" ref={dof} focusDistance={40} focusRange={10} bokehScale={2} resolutionScale={tier === 'high' ? 0.6 : 0.4} />,
    <Bloom key="bloom" mipmapBlur intensity={0.32} luminanceThreshold={1.1} luminanceSmoothing={0.3} />,
    <ToneMapping key="tone" mode={ToneMappingMode.NEUTRAL} />,
    <Vignette key="vig" offset={0.22} darkness={0.62} />,
    <Noise key="grain" premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.22} />,
  ];
  return tier === 'high' ? (
    <EffectComposer multisampling={0} enableNormalPass={false}>
      <N8AO aoRadius={1.1} distanceFalloff={0.6} intensity={2.2} halfRes quality="medium" />
      <>{common}</>
      <SMAA />
    </EffectComposer>
  ) : (
    <EffectComposer multisampling={2} enableNormalPass={false}>
      <>{common}</>
    </EffectComposer>
  );
}
