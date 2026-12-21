import { Component, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { useLoader } from '@react-three/fiber';
import { BackSide, InstancedMesh, Object3D, TextureLoader } from 'three';

// useLoader suspends by throwing a promise, so it must not sit inside try/catch: the promise would be
// swallowed and React would never re-render when the texture arrives. Load inside <Suspense> (App.tsx)
// and fall back to a plain dark sky only if the texture genuinely fails, via this boundary.
class SkyFallback extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    console.warn('Milky Way texture failed; using a plain sky.');
  }
  render() {
    if (this.state.failed) {
      return (
        <mesh>
          <sphereGeometry args={[90000, 64, 64]} />
          <meshBasicMaterial color="#020205" side={BackSide} depthWrite={false} />
        </mesh>
      );
    }
    return this.props.children;
  }
}

function MilkyWay() {
  const texture = useLoader(TextureLoader, 'textures/2k_stars_milky_way.jpg');
  return (
    <mesh>
      <sphereGeometry args={[90000, 64, 64]} />
      <meshBasicMaterial map={texture} side={BackSide} depthWrite={false} />
    </mesh>
  );
}

export function UniverseBackground() {
  return (
    <group>
      {/* 1. Milky Way Sphere (Massive) */}
      <SkyFallback>
        <MilkyWay />
      </SkyFallback>

      {/* 2. Procedural starfield: spheres rather than points (no "squares"), one draw call */}
      <StarField count={1500} radius={60000} />
    </group>
  );
}

// Deterministic generator, so the sky is the same on every render and every visit.
function mulberry32(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function StarField({ count, radius }: { count: number; radius: number }) {
  const ref = useRef<InstancedMesh>(null);
  const stars = useMemo(() => {
    const rand = mulberry32(1932);
    return Array.from({ length: count }, () => {
      const r = radius * (0.5 + rand() * 0.5);
      const theta = 2 * Math.PI * rand();
      const phi = Math.acos(2 * rand() - 1);
      return {
        pos: [r * Math.sin(phi) * Math.cos(theta), r * Math.sin(phi) * Math.sin(theta), r * Math.cos(phi)] as const,
        size: rand() * 150 + 50,
      };
    });
  }, [count, radius]);

  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const o = new Object3D();
    stars.forEach((s, i) => {
      o.position.set(s.pos[0], s.pos[1], s.pos[2]);
      o.scale.setScalar(s.size);
      o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  }, [stars]);

  return (
    <instancedMesh ref={ref} args={[undefined, undefined, count]} frustumCulled={false}>
      <sphereGeometry args={[1, 4, 4]} />
      <meshBasicMaterial color="white" transparent opacity={0.6} />
    </instancedMesh>
  );
}
