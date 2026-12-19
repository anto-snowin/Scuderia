"use client";

import {
  Component,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
  type ReactNode,
} from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Float } from "@react-three/drei";
import * as THREE from "three";
import { useReducedMotion } from "@/hooks/useReducedMotion";
import { useWebGLSupport } from "@/hooks/useWebGLSupport";
import { EcosystemFallback } from "./EcosystemFallback";

interface AgentOrbitConfig {
  id: string;
  radius: number;
  speed: number;
  tiltX: number;
  tiltZ: number;
  phase: number;
  accentHex: string;
  scale: number;
}

const AGENT_ORBITS: AgentOrbitConfig[] = [
  {
    id: "research",
    radius: 3.1,
    speed: 0.28,
    tiltX: 0.34,
    tiltZ: 0.14,
    phase: 0.2,
    accentHex: "#f5f3ef",
    scale: 1.0,
  },
  {
    id: "architecture",
    radius: 3.55,
    speed: -0.22,
    tiltX: -0.42,
    tiltZ: 0.24,
    phase: 1.35,
    accentHex: "#e10600",
    scale: 1.08,
  },
  {
    id: "planning",
    radius: 2.85,
    speed: 0.34,
    tiltX: 0.18,
    tiltZ: -0.45,
    phase: 2.4,
    accentHex: "#adb5c2",
    scale: 0.92,
  },
  {
    id: "execution",
    radius: 3.85,
    speed: 0.19,
    tiltX: -0.22,
    tiltZ: -0.32,
    phase: 3.55,
    accentHex: "#e10600",
    scale: 1.12,
  },
  {
    id: "review",
    radius: 3.3,
    speed: -0.26,
    tiltX: 0.52,
    tiltZ: -0.1,
    phase: 4.65,
    accentHex: "#f5f3ef",
    scale: 0.96,
  },
  {
    id: "verification",
    radius: 3.0,
    speed: 0.24,
    tiltX: -0.48,
    tiltZ: -0.2,
    phase: 5.5,
    accentHex: "#adb5c2",
    scale: 0.94,
  },
];

const CORE_VERTEX_SHADER = /* glsl */ `
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main() {
    vNormal = normalize(normalMatrix * normal);
    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
    vViewPosition = -mvPosition.xyz;
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const CORE_FRAGMENT_SHADER = /* glsl */ `
  uniform float uTime;
  uniform vec3 uColorCore;
  uniform vec3 uColorRim;
  varying vec3 vNormal;
  varying vec3 vViewPosition;
  void main() {
    vec3 normal = normalize(vNormal);
    vec3 viewDir = normalize(vViewPosition);
    float fresnel = pow(1.0 - max(dot(normal, viewDir), 0.0), 2.8);
    float pulse = 0.85 + 0.15 * sin(uTime * 2.1);
    vec3 color = mix(uColorCore * 0.35, uColorRim, fresnel * pulse);
    color += uColorCore * (0.28 * pulse);
    gl_FragColor = vec4(color, 0.94);
  }
`;

function computeOrbitPosition(cfg: AgentOrbitConfig, angle: number, out: THREE.Vector3): THREE.Vector3 {
  const x = Math.cos(angle) * cfg.radius;
  const z = Math.sin(angle) * cfg.radius;
  const y = 0;
  out.set(x, y, z);
  const euler = new THREE.Euler(cfg.tiltX, 0, cfg.tiltZ, "XYZ");
  out.applyEuler(euler);
  return out;
}

function TelemetryTicks() {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const count = 48;

  useEffect(() => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const dummy = new THREE.Object3D();
    for (let i = 0; i < count; i += 1) {
      const angle = (i / count) * Math.PI * 2;
      const radius = 2.02;
      dummy.position.set(Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
      dummy.rotation.set(0, -angle, 0);
      const isMajor = i % 6 === 0;
      dummy.scale.set(isMajor ? 1.8 : 1.0, isMajor ? 1.6 : 1.0, 1.0);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, []);

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <boxGeometry args={[0.09, 0.025, 0.018]} />
      <meshStandardMaterial color="#adb5c2" metalness={0.85} roughness={0.28} />
    </instancedMesh>
  );
}

function AmbientParticles({ count = 180 }: { count?: number }) {
  const meshRef = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const seeds = useMemo(() => {
    const list: Array<{ r: number; theta: number; phi: number; speed: number; size: number }> = [];
    for (let i = 0; i < count; i += 1) {
      const seed = (i * 9301 + 49297) % 233280;
      const n1 = seed / 233280;
      const n2 = ((seed * 7 + 13) % 233280) / 233280;
      const n3 = ((seed * 19 + 71) % 233280) / 233280;
      list.push({
        r: 4.5 + n1 * 6.5,
        theta: n2 * Math.PI * 2,
        phi: Math.acos(2 * n3 - 1),
        speed: 0.018 + n1 * 0.032,
        size: 0.012 + n3 * 0.02,
      });
    }
    return list;
  }, [count]);

  useFrame((state) => {
    const mesh = meshRef.current;
    if (!mesh) return;
    const t = state.clock.getElapsedTime();
    for (let i = 0; i < count; i += 1) {
      const p = seeds[i];
      if (!p) continue;
      const theta = p.theta + t * p.speed;
      const sinPhi = Math.sin(p.phi);
      dummy.position.set(
        p.r * sinPhi * Math.cos(theta),
        p.r * Math.cos(p.phi) * 0.68,
        p.r * sinPhi * Math.sin(theta),
      );
      dummy.scale.setScalar(p.size);
      dummy.updateMatrix();
      mesh.setMatrixAt(i, dummy.matrix);
    }
    mesh.instanceMatrix.needsUpdate = true;
  });

  return (
    <instancedMesh ref={meshRef} args={[undefined, undefined, count]}>
      <octahedronGeometry args={[1, 0]} />
      <meshBasicMaterial color="#adb5c2" transparent opacity={0.42} />
    </instancedMesh>
  );
}

function CentralCore() {
  const coreMeshRef = useRef<THREE.Mesh>(null);
  const outerRingRef = useRef<THREE.Group>(null);
  const innerRingRef = useRef<THREE.Group>(null);
  const latticeRef = useRef<THREE.Mesh>(null);

  const shaderMaterial = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: CORE_VERTEX_SHADER,
        fragmentShader: CORE_FRAGMENT_SHADER,
        uniforms: {
          uTime: { value: 0 },
          uColorCore: { value: new THREE.Color("#e10600") },
          uColorRim: { value: new THREE.Color("#f5f3ef") },
        },
        transparent: true,
      }),
    [],
  );

  useEffect(() => {
    return () => shaderMaterial.dispose();
  }, [shaderMaterial]);

  useFrame((state, delta) => {
    const coreMat = coreMeshRef.current?.material;
    if (coreMat instanceof THREE.ShaderMaterial && coreMat.uniforms.uTime) {
      coreMat.uniforms.uTime.value = state.clock.getElapsedTime();
    }
    if (outerRingRef.current) {
      outerRingRef.current.rotation.y += delta * 0.18;
      outerRingRef.current.rotation.x = Math.sin(state.clock.getElapsedTime() * 0.25) * 0.14;
    }
    if (innerRingRef.current) {
      innerRingRef.current.rotation.z -= delta * 0.26;
      innerRingRef.current.rotation.y -= delta * 0.12;
    }
    if (latticeRef.current) {
      latticeRef.current.rotation.y += delta * 0.15;
      latticeRef.current.rotation.x += delta * 0.08;
    }
  });

  return (
    <group>
      {/* Inner energy sphere */}
      <mesh ref={coreMeshRef} material={shaderMaterial}>
        <icosahedronGeometry args={[0.76, 3]} />
      </mesh>

      {/* Precision wireframe containment */}
      <mesh ref={latticeRef}>
        <icosahedronGeometry args={[1.08, 1]} />
        <meshBasicMaterial color="#f5f3ef" wireframe transparent opacity={0.18} />
      </mesh>

      {/* Calibrated horizontal gimbal ring */}
      <group ref={outerRingRef}>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.65, 0.032, 16, 96]} />
          <meshStandardMaterial color="#1f232b" metalness={0.9} roughness={0.22} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[1.65, 0.008, 8, 96]} />
          <meshBasicMaterial color="#e10600" transparent opacity={0.75} />
        </mesh>
        <TelemetryTicks />
      </group>

      {/* Inclined secondary gimbal */}
      <group ref={innerRingRef} rotation={[Math.PI / 3, 0.4, 0]}>
        <mesh>
          <torusGeometry args={[1.38, 0.022, 12, 80]} />
          <meshStandardMaterial color="#3c434f" metalness={0.88} roughness={0.26} />
        </mesh>
      </group>
    </group>
  );
}

function OrbitSystem({ scrollProgressRef }: { scrollProgressRef: MutableRefObject<number> }) {
  const rootRef = useRef<THREE.Group>(null);
  const nodeGroupRefs = useRef<Array<THREE.Group | null>>([]);
  const packetMeshRef = useRef<THREE.InstancedMesh>(null);
  const { pointer, camera } = useThree();

  const tempPos = useMemo(() => new THREE.Vector3(), []);
  const tempMid = useMemo(() => new THREE.Vector3(), []);
  const tempZero = useMemo(() => new THREE.Vector3(0, 0, 0), []);
  const tempPacket = useMemo(() => new THREE.Vector3(), []);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const targetCamPos = useMemo(() => new THREE.Vector3(), []);

  // Build orbit path lines and dynamic core-to-node connection lines
  const orbitLines = useMemo(() => {
    return AGENT_ORBITS.map((cfg) => {
      const points: THREE.Vector3[] = [];
      const segments = 96;
      for (let i = 0; i <= segments; i += 1) {
        const angle = (i / segments) * Math.PI * 2;
        const p = computeOrbitPosition(cfg, angle, new THREE.Vector3());
        points.push(p);
      }
      const geometry = new THREE.BufferGeometry().setFromPoints(points);
      const material = new THREE.LineBasicMaterial({
        color: cfg.accentHex === "#e10600" ? "#e10600" : "#ffffff",
        transparent: true,
        opacity: cfg.accentHex === "#e10600" ? 0.24 : 0.1,
      });
      return new THREE.Line(geometry, material);
    });
  }, []);

  const linkLines = useMemo(() => {
    return AGENT_ORBITS.map((cfg) => {
      const geometry = new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(),
        new THREE.Vector3(),
        new THREE.Vector3(),
      ]);
      const material = new THREE.LineBasicMaterial({
        color: cfg.accentHex === "#e10600" ? "#e10600" : "#adb5c2",
        transparent: true,
        opacity: cfg.accentHex === "#e10600" ? 0.48 : 0.22,
      });
      return new THREE.Line(geometry, material);
    });
  }, []);

  useEffect(() => {
    return () => {
      orbitLines.forEach((line) => {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      });
      linkLines.forEach((line) => {
        line.geometry.dispose();
        (line.material as THREE.Material).dispose();
      });
    };
  }, [orbitLines, linkLines]);

  const packetsPerNode = 2;
  const totalPackets = AGENT_ORBITS.length * packetsPerNode;

  useFrame((state, delta) => {
    const t = state.clock.getElapsedTime();
    const scrollProgress = scrollProgressRef.current;

    // Smooth camera response to pointer and scroll progress
    targetCamPos.set(
      pointer.x * 0.95 + Math.sin(scrollProgress * Math.PI * 0.6) * 1.4,
      1.35 + pointer.y * 0.55 - scrollProgress * 1.2,
      8.9 - scrollProgress * 2.1,
    );
    camera.position.lerp(targetCamPos, Math.min(1, delta * 3.5));
    camera.lookAt(0, -scrollProgress * 0.35, 0);

    if (rootRef.current) {
      rootRef.current.rotation.y = THREE.MathUtils.lerp(
        rootRef.current.rotation.y,
        pointer.x * 0.12 + scrollProgress * 0.55,
        Math.min(1, delta * 2.5),
      );
    }

    let packetIndex = 0;

    AGENT_ORBITS.forEach((cfg, idx) => {
      const angle = cfg.phase + t * cfg.speed;
      computeOrbitPosition(cfg, angle, tempPos);

      const group = nodeGroupRefs.current[idx];
      if (group) {
        group.position.copy(tempPos);
        group.rotation.y = t * 0.65 + idx;
        group.rotation.x = t * 0.25;
      }

      const line = linkLines[idx];
      if (line) {
        const posAttr = line.geometry.getAttribute("position") as THREE.BufferAttribute;
        tempMid.copy(tempPos).multiplyScalar(0.5);
        tempMid.y += Math.sin(t * 1.1 + idx) * 0.35 + 0.32;
        posAttr.setXYZ(0, 0, 0, 0);
        posAttr.setXYZ(1, tempMid.x, tempMid.y, tempMid.z);
        posAttr.setXYZ(2, tempPos.x, tempPos.y, tempPos.z);
        posAttr.needsUpdate = true;

        const mesh = packetMeshRef.current;
        if (mesh) {
          for (let p = 0; p < packetsPerNode; p += 1) {
            const rawU = (t * (0.34 + idx * 0.03) + p * 0.5 + idx * 0.17) % 1;
            const u = p === 0 ? rawU : 1 - rawU;
            // Quadratic Bezier interpolation: (1-u)^2 * P0 + 2(1-u)u * P1 + u^2 * P2
            const inv = 1 - u;
            tempPacket
              .set(0, 0, 0)
              .addScaledVector(tempZero, inv * inv)
              .addScaledVector(tempMid, 2 * inv * u)
              .addScaledVector(tempPos, u * u);
            dummy.position.copy(tempPacket);
            dummy.scale.setScalar(0.055 + (1 - Math.abs(u - 0.5) * 2) * 0.035);
            dummy.updateMatrix();
            mesh.setMatrixAt(packetIndex, dummy.matrix);
            packetIndex += 1;
          }
        }
      }
    });

    if (packetMeshRef.current) {
      packetMeshRef.current.instanceMatrix.needsUpdate = true;
    }
  });

  return (
    <group ref={rootRef}>
      <Float speed={1.2} rotationIntensity={0.08} floatIntensity={0.18}>
        <CentralCore />
      </Float>

      {orbitLines.map((line, idx) => (
        <primitive key={`orbit-${AGENT_ORBITS[idx]!.id}`} object={line} />
      ))}
      {linkLines.map((line, idx) => (
        <primitive key={`link-${AGENT_ORBITS[idx]!.id}`} object={line} />
      ))}

      {AGENT_ORBITS.map((cfg, idx) => (
        <group
          key={cfg.id}
          ref={(el) => {
            nodeGroupRefs.current[idx] = el;
          }}
          scale={cfg.scale}
        >
          {/* Outer faceted housing */}
          <mesh>
            <octahedronGeometry args={[0.24, 0]} />
            <meshStandardMaterial
              color="#191d24"
              metalness={0.85}
              roughness={0.22}
              emissive={cfg.accentHex === "#e10600" ? "#e10600" : "#ffffff"}
              emissiveIntensity={cfg.accentHex === "#e10600" ? 0.35 : 0.08}
            />
          </mesh>
          {/* Precision equator ring */}
          <mesh rotation={[Math.PI / 2, 0, 0]}>
            <torusGeometry args={[0.34, 0.014, 10, 32]} />
            <meshBasicMaterial
              color={cfg.accentHex}
              transparent
              opacity={cfg.accentHex === "#e10600" ? 0.85 : 0.45}
            />
          </mesh>
        </group>
      ))}

      {/* Traveling data packets */}
      <instancedMesh ref={packetMeshRef} args={[undefined, undefined, totalPackets]}>
        <octahedronGeometry args={[1, 0]} />
        <meshBasicMaterial color="#e10600" />
      </instancedMesh>

      <AmbientParticles count={160} />
    </group>
  );
}

class SceneErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { hasError: boolean }
> {
  override state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  override componentDidCatch(): void {
    // Graceful fallback already rendered
  }

  override render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

export function HeroEcosystemScene({
  scrollProgressRef,
}: {
  scrollProgressRef: MutableRefObject<number>;
}) {
  const reducedMotion = useReducedMotion();
  const webglSupported = useWebGLSupport();
  const [contextLost, setContextLost] = useState(false);

  if (reducedMotion || webglSupported === false || contextLost) {
    return <EcosystemFallback />;
  }

  if (webglSupported === null) {
    return <EcosystemFallback className="opacity-45" />;
  }

  return (
    <SceneErrorBoundary fallback={<EcosystemFallback />}>
      <Canvas
        dpr={[1, 1.75]}
        camera={{ position: [0, 1.35, 8.9], fov: 38, near: 0.1, far: 60 }}
        gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
        onCreated={({ gl }) => {
          gl.domElement.addEventListener("webglcontextlost", (e) => {
            e.preventDefault();
            setContextLost(true);
          });
        }}
        className="h-full w-full"
        role="img"
        aria-label="Interactive 3D Scuderia multi-agent coordination core with orbiting specialized agent nodes"
      >
        <ambientLight intensity={0.45} />
        <directionalLight position={[6, 8, 5]} intensity={1.8} color="#f5f3ef" />
        <pointLight position={[0, 0, 0]} intensity={2.2} distance={8} color="#e10600" />
        <pointLight position={[-6, -3, -4]} intensity={0.85} color="#72809b" />
        <OrbitSystem scrollProgressRef={scrollProgressRef} />
      </Canvas>
    </SceneErrorBoundary>
  );
}
