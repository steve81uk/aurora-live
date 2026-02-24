import { useRef, useState, useMemo, useEffect, Suspense } from 'react';
import { useScreenShake } from '../hooks/useScreenShake';
import { useFrame, useLoader, useThree, useThree as useFiberThree } from '@react-three/fiber';
import { Html } from '@react-three/drei';
import { EffectComposer, Bloom } from '@react-three/postprocessing';
import * as THREE from 'three';
import { hitTest } from '../utils/raycast';

// worker for ML tasks (dynamically loaded)
let mlWorker: Worker | null = null;
function getMLWorker() {
  if (!mlWorker) {
    mlWorker = new Worker(new URL('../workers/mlWorker.ts', import.meta.url));
  }
  return mlWorker;
}
import * as Astronomy from 'astronomy-engine';
import { TextureLoader } from 'three';
import { RealisticSun } from './RealisticSun';
import { SolarLighting } from './SolarLighting';
import { useLiveSpaceWeather } from '../hooks/useLiveSpaceWeather';
import { isSolarFlareActive } from '../services/liveDataService';
import { SolarFlareParticles } from './SolarFlareParticles';
import { PLANETS } from '../data/celestial';
import type { Planet } from '../data/celestial';
import { getBodyPosition } from '../utils/astronomy';
import UFO from './UFO';
import TeslaRoadster from './TeslaRoadster';
import AsteroidBelt from './AsteroidBelt';
// missing helper components will be defined later as minimal stubs

const AU_TO_SCREEN_UNITS = 50;

// axial tilts (approx degrees) used for rendering planet axes
const AXIAL_TILTS: Record<string, number> = {
  Mercury: 0.034,
  Venus: 177.4,
  Earth: 23.44,
  Mars: 25.19,
  Jupiter: 3.13,
  Saturn: 26.73,
  Uranus: 97.77,
  Neptune: 28.32,
};

// --- UPDATED GEOGRAPHIC MATH ---
// This ensures your UserBeacon and city markers sit precisely on the 3D surface
function latLonToVector3(lat: number, lon: number, radius: number) {
  const phi = (90 - lat) * (Math.PI / 180);
  const theta = (lon + 180) * (Math.PI / 180);
  const x = -(radius * Math.sin(phi) * Math.cos(theta));
  const z = (radius * Math.sin(phi) * Math.sin(theta));
  const y = (radius * Math.cos(phi));
  return new THREE.Vector3(x, y, z);
}

// === BASIC RENDER HELPERS ===
// These simple versions ensure planets are visible while full components are rebuilt.

interface PlanetProps {
  config: Planet;
  currentDate: Date;
  kpValue?: number;
  onBodyFocus?: (name: string) => void;
  clickable?: React.MutableRefObject<THREE.Object3D[]>;
}

function TexturedPlanet({ config, currentDate, kpValue, onBodyFocus, clickable, solarWindSpeed, jplVectors }: PlanetProps & { solarWindSpeed?: number; jplVectors?: JPLRecord[] }) {
  // lazy load texture via Suspense
  const texture = useLoader(TextureLoader, config.texture);
  const astroPosition = useMemo(() => getBodyPosition(config.name, currentDate), [config.name, currentDate]);
  // jpl override/lerp
  const [targetPos, setTargetPos] = useState(astroPosition.clone());
  useEffect(() => {
    if (jplVectors) {
      // find nearest record for this body at or after currentDate
      const recs = jplVectors.filter(r => r.body === config.name).sort((a,b) => new Date(a.datetime_str).getTime() - new Date(b.datetime_str).getTime());
      if (recs.length) {
        const nowMs = currentDate.getTime();
        let chosen = recs[0];
        for (const r of recs) {
          if (new Date(r.datetime_str).getTime() >= nowMs) {
            chosen = r;
            break;
          }
        }
        setTargetPos(new THREE.Vector3(chosen.x, chosen.y, chosen.z));
      }
    } else {
      setTargetPos(astroPosition.clone());
    }
  }, [currentDate, jplVectors, astroPosition, config.name]);

  // animate towards targetPos
  const meshRef = useRef<THREE.Group>(null);
  useFrame(() => {
    if (meshRef.current) {
      meshRef.current.position.lerp(targetPos, 0.02);
    }
  });

  // compute glow intensity based on solar wind
  const glow = solarWindSpeed ? Math.min(Math.max(solarWindSpeed / 1000, 0), 1) : 0;

  // compute a tiny forward vector for velocity direction (used for arrow)
  const velocity = useMemo(() => {
    const dtMs = 1000 * 60 * 60 * 6; // 6 hours
    const future = getBodyPosition(config.name, new Date(currentDate.getTime() + dtMs));
    const vec = future.clone().sub(astroPosition).normalize();
    return vec;
  }, [config.name, currentDate, astroPosition]);

  const baseTilt = AXIAL_TILTS[config.name] ?? 0;
  const [hoveredCity, setHoveredCity] = useState<string | null>(null);
  // small oscillation over geological timescales
  const tilt = baseTilt + Math.sin(currentDate.getFullYear() / 1e6) * 5;
  const axisQuat = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(0, 0, 1),
    THREE.MathUtils.degToRad(tilt)
  );

  // register mesh for raycast
  useEffect(() => {
    if (meshRef.current) {
      meshRef.current.userData = { name: config.name, radius: config.radius * 1.5 };
      if (clickable && clickable.current) {
        clickable.current.push(meshRef.current);
      }
    }
  }, [config.name, config.radius, clickable]);

  return (
    <group ref={meshRef} position={astroPosition} onClick={(e) => { e.stopPropagation(); onBodyFocus?.(config.name); }}>
      {/* planet body */}
      <mesh>
        <sphereGeometry args={[config.radius * 1.5, 32, 32]} />
        {config.name === 'Earth' ? (
          <meshPhysicalMaterial
            ref={(mat: any) => {
              if (mat) {
                mat.onBeforeCompile = (shader: any) => {
                  shader.uniforms.sunDir = { value: new THREE.Vector3() };
                  shader.vertexShader = 'uniform vec3 sunDir;\n' + shader.vertexShader;
                  shader.fragmentShader = shader.fragmentShader.replace(
                    /gl_FragColor = vec4\( outgoingLight, diffuseColor.a \);/,
                    `float scatter = pow(max(dot(normalize(normal), normalize(sunDir)),0.0), 1.5);
                     vec3 rayleigh = mix(vec3(0.2,0.5,1.0), outgoingLight, scatter);
                     gl_FragColor = vec4(rayleigh, diffuseColor.a );`
                  );
                };
              }
            }}
            map={texture}
            color="#ffffff"
            emissive="#444444"
            emissiveIntensity={glow}
            roughness={0.7}
            clearcoat={0.5}
            clearcoatRoughness={0.1}
          />
        ) : (
          <meshStandardMaterial
            map={texture}
            color="#ffffff"
            emissive="#444444"
            emissiveIntensity={glow}
            roughness={0.7}
          />
        )}
      </mesh>

      {/* axial line rendered as dashed blueprint-style line */}
      <group quaternion={axisQuat}>
        <line>
          <bufferGeometry>
            <bufferAttribute
              attach="attributes-position"
              args={[new Float32Array([0, 0, 0, 0, config.radius * 3, 0]), 3]}
            />
          </bufferGeometry>
          <lineDashedMaterial color="#eeeeee" dashSize={config.radius * 0.1} gapSize={config.radius * 0.1} />
        </line>
      </group>

      {/* velocity arrow */}
      <mesh position={velocity.clone().multiplyScalar(config.radius * 1.8)}>
        <coneGeometry args={[0.2, 0.6, 6]} />
        <meshBasicMaterial color="yellow" />
      </mesh>

      {/* auroral ring for this planet based on KP value */}
      {kpValue !== undefined && kpValue >= 6 && (
        <mesh rotation={[Math.PI/2,0,0]}>
          <ringGeometry args={[config.radius * 1.6, config.radius * 1.8, 64]} />
          <meshBasicMaterial color="#33ffdd" transparent opacity={0.15} side={THREE.DoubleSide} />
        </mesh>
      )}
      {/* special rings (Saturn) */}
      {config.name === 'Saturn' && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>  
          <ringGeometry args={[config.radius * 1.4, config.radius * 2.2, 128, 1]} />
          <meshBasicMaterial
            map={useLoader(TextureLoader, '/textures/2k_saturn_ring_alpha.png')}
            side={THREE.DoubleSide}
            transparent={true}
            opacity={0.8}
          />
        </mesh>
      )}
      {/* label HUD */}
      <Html distanceFactor={10} center>
        <div className="text-xs font-mono bg-black/60 text-white px-1 rounded text-center">
          <div>{config.name}</div>
          <div className="text-[8px]">{config.temp}</div>
        </div>
      </Html>

      {config.name === 'Earth' && (
        <>
          {[
            { name: 'Cambridge', lat: 52.2053, lon: 0.1218 },
            { name: 'Tokyo', lat: 35.6762, lon: 139.6503 },
          ].map((city) => {
            const p = latLonToVector3(city.lat, city.lon, config.radius * 1.55);
            return (
              <group key={city.name} position={p}>
                <mesh
                  onPointerOver={(e) => {
                    e.stopPropagation();
                    setHoveredCity(city.name);
                  }}
                  onPointerOut={() => setHoveredCity((v) => (v === city.name ? null : v))}
                >
                  <sphereGeometry args={[0.07, 10, 10]} />
                  <meshBasicMaterial color="#22d3ee" transparent opacity={0.85} />
                </mesh>
                {hoveredCity === city.name && (
                  <Html distanceFactor={8} center>
                    <div className="text-[9px] font-mono px-2 py-1 rounded border bg-black/70 border-cyan-500/40 text-cyan-300">
                      {city.name}
                    </div>
                  </Html>
                )}
              </group>
            );
          })}
        </>
      )}
    </group>
  );
}

// EarthGroup simply delegates to TexturedPlanet for now
function EarthGroup(props: PlanetProps & { magnetopauseImpact?: boolean; userLocation?: any; onClick?: (coords: { lat: number; lon: number }) => void; solarWindSpeed?: number; cmeAlert?: boolean; }) {
  // render belt animation
  const { config, solarWindSpeed = 400 } = props as any;
  const beltRef = useRef<THREE.Mesh>(null);
  useFrame(() => {
    if (beltRef.current) {
      // simple rotation
      beltRef.current.rotation.z += 0.002;
    }
  });

  return (
    <>
      <TexturedPlanet {...props} />
      <mesh ref={beltRef} rotation={[Math.PI/2,0,0]} scale={[1 + solarWindSpeed/1000,1,1]}>
        <torusGeometry args={[config.radius * 2, config.radius * 0.15, 16, 100]} />
        <meshBasicMaterial color="#88ccff" transparent opacity={0.3} />
      </mesh>
    </>
  );
}

// OrbitTrail renders the orbital path plus a directional arrow
function OrbitTrail({ body, color, phase }: { body: any; color: string; phase: number }) {
  const now = new Date(Date.now() + phase * 1000 * 60 * 60);
  const pos = getBodyPosition(PLANETS.find(p => p.body === body)?.name || '', now);
  const radius = pos.length();
  const segments = 128;
  const points: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const theta = (i / segments) * Math.PI * 2;
    points.push(new THREE.Vector3(Math.cos(theta) * radius, 0, Math.sin(theta) * radius));
  }
  const geometry = new THREE.BufferGeometry().setFromPoints(points);

  // compute small forward vector for arrow orientation
  const dtMs = 1000 * 60 * 60 * 6; // 6 hours
  const future = getBodyPosition(PLANETS.find(p => p.body === body)?.name || '', new Date(now.getTime() + dtMs));
  const dir = future.clone().sub(pos).normalize();

  return (
    <group>
      <lineLoop geometry={geometry}>
        <lineBasicMaterial color={color} transparent opacity={0.3} />
      </lineLoop>
      {/* arrow marker at current position */}
      <mesh position={pos.clone().add(dir.clone().multiplyScalar(0.1 * radius))}>
        <coneGeometry args={[0.2, 0.6, 6]} />
        <meshBasicMaterial color={color} />
      </mesh>
    </group>
  );
}

// helper component performs frustum culling on its parent planet
function PlanetCuller({ planetName }: { planetName: string }) {
  const meshRef = useRef<THREE.Group>(null);
  const { camera } = useThree();
  const worldPos = useMemo(() => new THREE.Vector3(), []);
  useFrame(() => {
    if (meshRef.current) {
      const frustum = new THREE.Frustum();
      const projScreenMatrix = new THREE.Matrix4();
      projScreenMatrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      frustum.setFromProjectionMatrix(projScreenMatrix);
      meshRef.current.getWorldPosition(worldPos);
      meshRef.current.visible = frustum.containsPoint(worldPos);
    }
  });
  return <group ref={meshRef} />;
}

// PlanetMoonsGroup renders simple moon(s) for a given planet
function PlanetMoonsGroup({ planetName, currentDate, onBodyFocus, kpValue }: any) {
  if (planetName === 'Earth') {
    // approximate lunar orbit (period ≈ 27.3 days, radius ≈0.0026 AU)
    const moonPos = useMemo(() => {
      const astroTime = Astronomy.MakeTime(currentDate);
      const jd = astroTime.tt;
      const period = 27.3;
      const radius = 0.0026;
      const angle = ((jd / period) * 2 * Math.PI) % (2 * Math.PI);
      const x = Math.cos(angle) * radius * AU_TO_SCREEN_UNITS;
      const z = Math.sin(angle) * radius * AU_TO_SCREEN_UNITS;
      return new THREE.Vector3(x, 0, z);
    }, [currentDate]);

    return (
      <mesh position={moonPos} onClick={(e) => { e.stopPropagation(); onBodyFocus?.('Moon'); }}>
        <sphereGeometry args={[0.27, 16, 16]} />
        <meshStandardMaterial color={kpValue && kpValue >= 6 ? '#33ffdd' : '#888888'} />
        <Html distanceFactor={8} center>
          <div className="text-[8px] font-mono bg-black/60 text-white px-1 rounded">Moon</div>
        </Html>
      </mesh>
    );
  }
  return null;
}

// aurora geojson overlay fetcher
function AuroralOverlay({ kpValue, liveKp }: { kpValue: number; liveKp?: number }) {
  const [coords, setCoords] = useState<number[][]>([]);

  const buildFallbackAuroraRing = (kp: number): number[][] => {
    const clamped = Math.max(0, Math.min(9, kp || 3));
    const lat = Math.max(45, 68 - clamped * 2.5);
    const points: number[][] = [];
    for (let lon = -180; lon <= 180; lon += 6) {
      points.push([lon, lat]);
    }
    return points;
  };

  useEffect(() => {
    const fetchGeo = async () => {
      try {
        const res = await fetch('/aurora.geojson', { cache: 'no-store' });
        const isJson = (res.headers.get('content-type') || '').includes('application/json');
        if (!res.ok || !isJson) {
          setCoords(buildFallbackAuroraRing(liveKp ?? kpValue));
          return;
        }
        const geo = await res.json();
        const line = geo.features?.[0]?.geometry?.coordinates || [];
        setCoords(line.length ? line : buildFallbackAuroraRing(liveKp ?? kpValue));
      } catch {
        setCoords(buildFallbackAuroraRing(liveKp ?? kpValue));
      }
    };

    fetchGeo();
    const iv = setInterval(fetchGeo, 10 * 60 * 1000);
    return () => {
      clearInterval(iv);
    };
  }, [kpValue, liveKp]);

  if (!coords.length) return null;
  const points = coords.map(c => {
    const lon = c[0];
    const lat = c[1];
    const v = latLonToVector3(lat, lon, 2.15);
    return new THREE.Vector3(40 + v.x, v.y, v.z);
  });
  return (
    <line>
      <bufferGeometry attach="geometry" setFromPoints={points} />
      <lineBasicMaterial color="#33ffdd" linewidth={2} />
    </line>
  );
}

interface JPLRecord {
  body: string;
  x: number;
  y: number;
  z: number;
  datetime_str: string;
}

interface SolarSystemSceneProps {
  kpValue?: number;
  currentDate?: Date;
  focusedBody?: string | null;
  focusedBodyPosition?: THREE.Vector3 | null;
  onBodyFocus?: (body: string) => void;
  onLocationClick?: (coords: { lat: number; lon: number; name: string }) => void;
  userLocation?: any;
  onVehicleBoard?: (vehicle: string) => void;
  onEarthClick?: (coords: { lat: number; lon: number }) => void;
  overlay?: React.ReactNode; // optional HUD/UI to layer inside canvas
  solarWindSpeed?: number;
  cmeAlert?: boolean;
  jplVectors?: JPLRecord[];
  cinematicMode?: boolean;
  orbitSpeed?: number;
  shakeIntensity?: number;
  enablePostprocessing?: boolean;
  showAuroraOverlay?: boolean;
}

export default function SolarSystemScene({ 
  kpValue = 0,
  currentDate = new Date(),
  focusedBody,
  focusedBodyPosition,
  onBodyFocus,
  onLocationClick,
  userLocation, // New Prop for Personal Mission Control
  onVehicleBoard,
  onEarthClick,  // Callback for Drop-a-Beacon
  overlay,
  solarWindSpeed = 400,
  cmeAlert = false,
  jplVectors = [],
  cinematicMode = false,
  orbitSpeed = 0.1,
  shakeIntensity = 0,
  enablePostprocessing = true,
  showAuroraOverlay = true
}: SolarSystemSceneProps) {
  const liveData = useLiveSpaceWeather();
  const [magnetopauseImpact, setMagnetopauseImpact] = useState(false);
  // orbit parameters
  const orbitAngle = useRef(0);
  const smoothedTemporalStep = useRef(0);

  // when using frameloop="demand" we need to tell the renderer to draw when relevant props change
  const { invalidate } = useThree();
  useEffect(() => {
    invalidate();
  }, [kpValue, currentDate, focusedBody, liveData, userLocation, solarWindSpeed, cmeAlert]);

  useFrame((_, delta) => {
    const warp = Math.max(0.1, Math.min(200, Math.abs(orbitSpeed) * 200));
    const subSteps = Math.max(1, Math.ceil(warp / 40));
    let integrated = 0;
    for (let i = 0; i < subSteps; i++) {
      integrated += (delta * warp) / subSteps;
    }
    smoothedTemporalStep.current = THREE.MathUtils.lerp(smoothedTemporalStep.current, integrated, 0.25);
    orbitAngle.current += smoothedTemporalStep.current;
  });

  // apply screen shake if needed
  useScreenShake(shakeIntensity);
  // ML trajectory calculations offloaded to worker
  useEffect(() => {
    const worker = getMLWorker();
    worker.postMessage({ type: 'simulate', payload: { jd: Astronomy.MakeTime(currentDate).tt } });
    worker.onmessage = (e) => {
      if (e.data.type === 'result') {
        // could store or visualize trajectories
        // console.log('worker positions', e.data.positions);
      }
    };
  }, [currentDate]);

function EarthShield({ solarWindSpeed, cmeAlert }: { solarWindSpeed: number; cmeAlert: boolean }) {
  const material = useMemo(() => {
    const vertexShader = `
      uniform float uTime;
      uniform float uWind;
      uniform float uImpact;
      varying float vStretch;

      void main() {
        vec3 n = normalize(normal);
        float sunward = max(0.0, dot(n, vec3(-1.0, 0.0, 0.0)));
        float darkward = max(0.0, dot(n, vec3(1.0, 0.0, 0.0)));
        float squash = sunward * uImpact * 0.28;
        float tail = darkward * uImpact * 0.65;
        float wave = sin(uTime * 1.9 + position.y * 4.0) * 0.03 * (uWind / 800.0);
        vec3 displaced = position;
        displaced += n * (tail - squash + wave);
        vStretch = tail - squash;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(displaced, 1.0);
      }
    `;

    const fragmentShader = `
      varying float vStretch;
      void main() {
        float glow = 0.25 + max(0.0, vStretch) * 0.9;
        vec3 base = mix(vec3(0.1, 0.5, 0.9), vec3(0.4, 0.9, 1.0), glow);
        gl_FragColor = vec4(base, 0.22 + glow * 0.2);
      }
    `;

    return new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uWind: { value: solarWindSpeed },
        uImpact: { value: cmeAlert ? 1 : Math.min(1, solarWindSpeed / 700) },
      },
      vertexShader,
      fragmentShader,
    });
  }, []);

  useEffect(() => {
    material.uniforms.uWind.value = solarWindSpeed;
    material.uniforms.uImpact.value = cmeAlert ? 1 : Math.min(1, solarWindSpeed / 700);
  }, [material, solarWindSpeed, cmeAlert]);

  useFrame((state) => {
    material.uniforms.uTime.value = state.clock.getElapsedTime();
  });

  return (
    <mesh position={[40, 0, 0]} material={material}>
      <sphereGeometry args={[2.8, 72, 72]} />
    </mesh>
  );
}

function RedshiftField({ warpFactor }: { warpFactor: number }) {
  const material = useMemo(() => {
    const vertexShader = `
      varying vec3 vWorldPos;
      void main() {
        vec4 world = modelMatrix * vec4(position, 1.0);
        vWorldPos = world.xyz;
        gl_Position = projectionMatrix * viewMatrix * world;
      }
    `;

    const fragmentShader = `
      uniform vec3 uCam;
      uniform float uWarp;
      varying vec3 vWorldPos;

      void main() {
        vec3 dir = normalize(vWorldPos - uCam);
        float f = clamp(dir.z * 0.5 + 0.5, 0.0, 1.0);
        vec3 blue = vec3(0.15, 0.45, 1.0);
        vec3 red = vec3(1.0, 0.2, 0.2);
        vec3 col = mix(red, blue, f);
        float alpha = uWarp * 0.14;
        gl_FragColor = vec4(col, alpha);
      }
    `;

    return new THREE.ShaderMaterial({
      side: THREE.BackSide,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uCam: { value: new THREE.Vector3() },
        uWarp: { value: 0 },
      },
      vertexShader,
      fragmentShader,
    });
  }, []);

  const { camera } = useThree();
  useFrame(() => {
    material.uniforms.uCam.value.copy(camera.position);
    material.uniforms.uWarp.value = Math.min(1, Math.abs(warpFactor));
  });

  return (
    <mesh position={camera.position} material={material}>
      <sphereGeometry args={[1200, 32, 32]} />
    </mesh>
  );
}

// --- CHRONOS ENGINE: INTERNAL LOOP UPDATE ---
  // We move MakeTime out of the loop and use useMemo to prevent re-calculations
  const astroTime = useMemo(() => Astronomy.MakeTime(currentDate), [currentDate]);

  // Is the userLocation in the hemisphere currently facing the Sun?
  // Approximate: positive lon means day side during solar noon.
  const userInImpactedHemisphere = useMemo(() => {
    if (!userLocation) return false;
    // Northern hemisphere (lat > 0) is roughly sunward during CME events originating on the equatorial plane
    return userLocation.lat > -60; // most latitudes are impacted — exclude deep south
  }, [userLocation]);

  // maintain list of clickable objects
  const clickable = useRef<THREE.Object3D[]>([]);
  const { camera, gl } = useThree();

  // on pointer down perform hit test
  const handlePointerDown = (e: MouseEvent) => {
    const data = hitTest(e, camera, gl.domElement, clickable.current);
    if (data && data.name) {
      onBodyFocus?.(data.name);
    }
  };

  useEffect(() => {
    const dom = gl.domElement;
    dom.addEventListener('pointerdown', handlePointerDown as any);
    return () => dom.removeEventListener('pointerdown', handlePointerDown as any);
  }, [camera, gl.domElement]);

  return (
    <>
      {overlay && (
        <Html fullscreen className="pointer-events-none">
          {overlay}
        </Html>
      )}
      {/* aurora oval overlay (geojson) */}
      {showAuroraOverlay && (
        <AuroralOverlay kpValue={kpValue} liveKp={liveData.data?.kpIndex} />
      )}
      <EarthShield solarWindSpeed={solarWindSpeed} cmeAlert={cmeAlert} />
      <RedshiftField warpFactor={orbitSpeed} />
      <SolarLighting sunPosition={new THREE.Vector3(0, 0, 0)} intensity={3.5} />
      <RealisticSun onBodyFocus={onBodyFocus ?? (() => {})} kpValue={kpValue} />
      {/* postprocessing to give sun and auroras a glow */}
      {enablePostprocessing && (
        <EffectComposer>
          <Bloom luminanceThreshold={0} luminanceSmoothing={0.9} height={300} radius={0.5} intensity={1.2} />
        </EffectComposer>
      )}

      {/* ELECTRONIC HANDSHAKE: Linking Flare Emitter to Ripple Receiver */}
      {/* Determine flare activity and numeric flux from live data */}
      {(() => {
        // liveData.data.solar.xrayFlux is a string like "A1.0" or "M2.5"
        let fluxNum = 0;
        const raw = liveData.data?.solar?.xrayFlux;
        if (raw) {
          const letter = raw.charAt(0);
          const magnitude = parseFloat(raw.slice(1)) || 1;
          const baseMap: Record<string, number> = { A: 1e-8, B: 1e-7, C: 1e-6, M: 1e-5, X: 1e-4 };
          fluxNum = (baseMap[letter] || 0) * magnitude;
        }
        const flareActive = isSolarFlareActive(liveData.data);
        return (
          <SolarFlareParticles
            sunPosition={new THREE.Vector3(0, 0, 0)}
            earthPosition={new THREE.Vector3(40, 0, 0)}
            xrayFlux={fluxNum}
            isActive={flareActive}
            onImpact={() => {
              setMagnetopauseImpact(true);
              setTimeout(() => setMagnetopauseImpact(false), 5000); // 5s ripple duration
            }}
          />
        );
      })()}

      {/* spatial collection for raycasts & culling */}
      {PLANETS.map((planet: any) => (
        <group key={planet.name}>
          {/* accumulate clickable meshes */}
          <OrbitTrail body={planet.body} color={planet.name === 'Earth' ? '#22d3ee' : 'gray'} phase={orbitAngle.current} />
          {/* frustum culling: hide planets outside camera */}
          <PlanetCuller planetName={planet.name} />
          
          {planet.name === 'Earth' ? (
            <EarthGroup 
               config={planet} 
               kpValue={kpValue} 
               currentDate={currentDate} 
               magnetopauseImpact={magnetopauseImpact} // Pass the handshake signal
               userLocation={userLocation} // Pass personal ground station
               onClick={onEarthClick}     // Beacon drop callback
               clickable={clickable}
            />
          ) : (
            <Suspense fallback={null}>
              <TexturedPlanet 
                 config={planet} 
                 currentDate={currentDate} 
                 kpValue={kpValue}
                 onBodyFocus={onBodyFocus}
                 
                 clickable={clickable}
              />
            </Suspense>
          )}
          
          {/* REAL-TIME MOONS: Calculated in place based on astroTime */}
          <PlanetMoonsGroup planetName={planet.name} currentDate={currentDate} onBodyFocus={onBodyFocus ?? (() => {})} kpValue={kpValue} />
        </group>
      ))}

      {userLocation && (
        <UserBeacon
          lat={userLocation.lat}
          lon={userLocation.lon}
          radius={2.0}              // Earth display radius (approx)
          earthPosition={new THREE.Vector3(40, 0, 0)}
          pulse={magnetopauseImpact && userInImpactedHemisphere}
          name={userLocation.name}
        />
      )}
      {/* simple auroral glow ring around Sun when KP high */}
      {kpValue >= 5 && (
        <mesh>
          <ringGeometry args={[15, 17, 64]} />
          <meshBasicMaterial color="#33ffdd" transparent opacity={0.2} side={THREE.DoubleSide} />
        </mesh>
      )}

      {/* Maintain all original high-fidelity assets */}
      <UFO onBodyFocus={onBodyFocus ?? (() => {})} focusedBody={focusedBody ?? null} currentDate={currentDate} onVehicleBoard={onVehicleBoard} />
      <TeslaRoadster onBodyFocus={onBodyFocus ?? (() => {})} focusedBody={focusedBody ?? null} currentDate={currentDate} />
      <AsteroidBelt visible={true} />
    </>
  );
}

// --- PERSONAL GROUND STATION BEACON ---
// A cyan ring that pulses when a CME impact reaches the user's hemisphere.
function UserBeacon({ lat, lon, radius, earthPosition, pulse, name }: any) {
  const meshRef = useRef<THREE.Mesh>(null!);
  const outerRef = useRef<THREE.Mesh>(null!);
  const localOffset = useMemo(() => latLonToVector3(lat, lon, radius * 1.02), [lat, lon, radius]);
  // World position = Earth position + local surface offset
  const worldPos = useMemo(
    () => new THREE.Vector3(earthPosition.x + localOffset.x, earthPosition.y + localOffset.y, earthPosition.z + localOffset.z),
    [earthPosition, localOffset]
  );

  useFrame((state) => {
    if (!meshRef.current) return;
    const t = state.clock.getElapsedTime();
    // Constant gentle breathe
    const base = 0.6 + Math.sin(t * 1.5) * 0.2;
    // Extra pulse when impact detected
    const impact = pulse ? 0.4 + Math.abs(Math.sin(t * 8)) * 0.6 : 0;
    if (meshRef.current.material && 'opacity' in meshRef.current.material) {
      (meshRef.current.material as any).opacity = Math.min(1, base + impact);
    }

    if (outerRef.current) {
      const scale = pulse ? 1 + Math.abs(Math.sin(t * 4)) * 0.6 : 1;
      outerRef.current.scale.setScalar(scale);
      if (outerRef.current.material && 'opacity' in outerRef.current.material) {
        (outerRef.current.material as any).opacity = pulse ? 0.3 + Math.abs(Math.sin(t * 4)) * 0.4 : 0.15;
      }
    }
  });

  return (
    <group position={worldPos}>
      {/* Outer expanding ring — extra pulse on impact */}
      <mesh ref={outerRef} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.14, 0.18, 48]} />
        <meshBasicMaterial color={pulse ? '#ff6600' : '#00ffff'} transparent opacity={0.15} side={THREE.DoubleSide} />
      </mesh>
      {/* Core ring */}
      <mesh ref={meshRef} rotation={[Math.PI / 2, 0, 0]}>
        <ringGeometry args={[0.06, 0.10, 48]} />
        <meshBasicMaterial color="#00ffff" transparent opacity={0.8} side={THREE.DoubleSide} />
      </mesh>
      {/* Label */}
      <Html distanceFactor={10}>
        <div className={`text-[10px] font-mono px-2 py-1 rounded border whitespace-nowrap uppercase tracking-widest ${pulse ? 'text-orange-300 bg-orange-900/60 border-orange-500/50 animate-pulse' : 'text-cyan-400 bg-black/50 border-cyan-500/30'}`}>
          {pulse ? '⚠ CME IMPACT DETECTED' : `⊕ ${name ?? 'Ground Station'}`}
        </div>
      </Html>
    </group>
  );
}