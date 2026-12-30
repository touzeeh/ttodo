import { Canvas, useFrame, useThree } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { getSubjectProgress } from '../lib/metrics'
import {
  getSubjectZoneSummary,
  getUnitMemoryZone,
  getUnitStageHeight,
  ZONE_META,
  type MemoryZoneKey,
} from '../lib/study-desk'
import { getSubjectAccent } from '../lib/subject-colors'
import type { SubjectRecord, ThemeMode } from '../types/tracker'

const MAX_TILT_RAD = (8 * Math.PI) / 180
const BASE_CAM_POS = new THREE.Vector3(0, 6.2, 8.6)
const Y_AXIS = new THREE.Vector3(0, 1, 0)
const X_AXIS = new THREE.Vector3(1, 0, 0)
const CARD_W = 1.62
const CARD_H = 0.068
const CARD_D = 1.06
const SPACING_X = 2.08
const SEM3_Z = -1.45
const SEM2_Z = 1.42

interface LabelEntry {
  key: string
  world: THREE.Vector3
  kind: 'semester' | 'subject'
}

function CameraPointerRig({
  pointerRef,
  deskWidth,
  labelEntries,
  labelDomRefs,
}: {
  pointerRef: React.MutableRefObject<{ x: number; y: number; active: boolean }>
  deskWidth: number
  labelEntries: readonly LabelEntry[]
  labelDomRefs: React.MutableRefObject<Map<string, HTMLDivElement>>
}) {
  const { camera, size, invalidate } = useThree()
  const curYaw = useRef(0)
  const curPitch = useRef(0)
  const lookTarget = useMemo(() => new THREE.Vector3(0, 0.25, 0.1), [])
  const scratchBase = useMemo(() => new THREE.Vector3(), [])
  const scratchOffset = useMemo(() => new THREE.Vector3(), [])
  const scratchProj = useMemo(() => new THREE.Vector3(), [])

  const baseDistance = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height)
    if (aspect < 0.72) return 14.4
    if (aspect < 1.05) return 12.2
    if (deskWidth > 9.5) return 9.4
    return 8.6
  }, [deskWidth, size.height, size.width])

  const projectLabels = useMemo(
    () => () => {
      camera.updateMatrixWorld()
      const show = size.width >= 560
      for (const entry of labelEntries) {
        const el = labelDomRefs.current.get(entry.key)
        if (!el) continue
        if (!show) {
          el.style.opacity = '0'
          continue
        }
        scratchProj.copy(entry.world).project(camera)
        const px = (scratchProj.x * 0.5 + 0.5) * size.width
        const py = (-scratchProj.y * 0.5 + 0.5) * size.height
        const alignX = entry.kind === 'semester' ? '-100%' : '-50%'
        el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(${alignX}, -50%)`
        el.style.opacity = '1'
      }
    },
    [camera, labelDomRefs, labelEntries, scratchProj, size.height, size.width],
  )

  useEffect(() => {
    camera.position.set(0, baseDistance * 0.72, baseDistance)
    camera.lookAt(lookTarget)
    projectLabels()
    invalidate()
  }, [baseDistance, camera, invalidate, lookTarget, projectLabels])

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, rawDelta)
    const targetYaw = pointerRef.current.active ? pointerRef.current.x * MAX_TILT_RAD : 0
    const targetPitch = pointerRef.current.active ? pointerRef.current.y * MAX_TILT_RAD : 0
    const k = 1 - Math.exp(-9 * dt)
    curYaw.current += (targetYaw - curYaw.current) * k
    curPitch.current += (targetPitch - curPitch.current) * k

    scratchBase.set(0, baseDistance * 0.72, baseDistance)
    scratchOffset.copy(scratchBase).sub(lookTarget)
    scratchOffset.applyAxisAngle(Y_AXIS, curYaw.current)
    scratchOffset.applyAxisAngle(X_AXIS, curPitch.current * 0.65)
    camera.position.copy(lookTarget).add(scratchOffset)
    camera.lookAt(lookTarget)
    projectLabels()

    if (
      Math.abs(targetYaw - curYaw.current) > 0.0008 ||
      Math.abs(targetPitch - curPitch.current) > 0.0008
    ) {
      invalidate()
    }
  })

  return null
}

function CardStackMesh({
  subject,
  position,
  theme,
  nowMs,
  sharedGeos,
  edgeMaterials,
  onOpen,
  onTriggerInvalidate,
}: {
  subject: SubjectRecord
  position: [number, number, number]
  theme: ThemeMode
  nowMs: number
  sharedGeos: {
    card: THREE.BoxGeometry
    edge: THREE.BoxGeometry
    tray: THREE.BoxGeometry
  }
  edgeMaterials: Record<MemoryZoneKey, THREE.MeshStandardMaterial>
  onOpen: () => void
  onTriggerInvalidate: () => void
}) {
  const groupRef = useRef<THREE.Group>(null)
  const [hovered, setHovered] = useState(false)
  const liftY = useRef(0)
  const { invalidate } = useThree()

  const accent = getSubjectAccent(subject.id, theme)

  const cardColor = useMemo(() => {
    const basePaper = new THREE.Color(theme === 'dark' ? '#2A2520' : '#FAF6EE')
    const tint = new THREE.Color(accent)
    return basePaper.lerp(tint, theme === 'dark' ? 0.62 : 0.58)
  }, [accent, theme])

  const cardMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: cardColor,
        roughness: 0.72,
        metalness: 0.04,
      }),
    [cardColor],
  )

  const trayMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: theme === 'dark' ? '#362F28' : '#E2D8C7',
        roughness: 0.9,
        metalness: 0.02,
      }),
    [theme],
  )

  useEffect(() => {
    return () => {
      cardMaterial.dispose()
      trayMaterial.dispose()
    }
  }, [cardMaterial, trayMaterial])

  useFrame((_, rawDelta) => {
    const dt = Math.min(0.05, rawDelta)
    const target = hovered ? 0.42 : 0
    const k = 1 - Math.exp(-14 * dt)
    liftY.current += (target - liftY.current) * k
    if (groupRef.current) {
      groupRef.current.position.y = liftY.current
    }
    if (Math.abs(target - liftY.current) > 0.002) {
      invalidate()
    }
  })

  const units = subject.units

  return (
    <group position={position}>
      <mesh
        geometry={sharedGeos.tray}
        material={trayMaterial}
        position={[0, 0.015, 0]}
        receiveShadow
      />

      <group
        ref={groupRef}
        onPointerOver={(e) => {
          e.stopPropagation()
          setHovered(true)
          document.body.style.cursor = 'pointer'
          onTriggerInvalidate()
        }}
        onPointerOut={(e) => {
          e.stopPropagation()
          setHovered(false)
          document.body.style.cursor = ''
          onTriggerInvalidate()
        }}
        onClick={(e) => {
          e.stopPropagation()
          document.body.style.cursor = ''
          onOpen()
        }}
      >
        {units.length === 0 ? (
          <mesh
            geometry={sharedGeos.card}
            material={trayMaterial}
            position={[0, 0.07, 0]}
            scale={[0.92, 0.5, 0.92]}
          />
        ) : (
          units.map((unit, idx) => {
            const stageStep = getUnitStageHeight(unit)
            const unitZone = getUnitMemoryZone(unit, nowMs)
            const yPos = 0.08 + idx * 0.095 + stageStep * 0.145
            const zStagger = (idx - (units.length - 1) / 2) * 0.045
            const xStagger = ((idx % 2) - 0.5) * 0.025
            return (
              <group key={unit.id} position={[xStagger, yPos, zStagger]}>
                <mesh
                  geometry={sharedGeos.card}
                  material={cardMaterial}
                  castShadow
                  receiveShadow
                />
                <mesh
                  geometry={sharedGeos.edge}
                  material={edgeMaterials[unitZone]}
                  position={[0, 0, CARD_D / 2 + 0.008]}
                />
              </group>
            )
          })
        )}
      </group>
    </group>
  )
}

function StudyDeskScene({
  subjects,
  theme,
  nowMs,
  onOpenSubject,
  pointerRef,
  labelEntries,
  labelDomRefs,
}: {
  subjects: readonly SubjectRecord[]
  theme: ThemeMode
  nowMs: number
  onOpenSubject: (subjectId: string) => void
  pointerRef: React.MutableRefObject<{ x: number; y: number; active: boolean }>
  labelEntries: readonly LabelEntry[]
  labelDomRefs: React.MutableRefObject<Map<string, HTMLDivElement>>
}) {
  const { invalidate } = useThree()

  const sharedGeos = useMemo(
    () => ({
      card: new THREE.BoxGeometry(CARD_W, CARD_H, CARD_D),
      edge: new THREE.BoxGeometry(CARD_W - 0.04, CARD_H * 0.72, 0.022),
      tray: new THREE.BoxGeometry(CARD_W + 0.14, 0.03, CARD_D + 0.14),
    }),
    [],
  )

  const edgeMaterials = useMemo<Record<MemoryZoneKey, THREE.MeshStandardMaterial>>(
    () => ({
      red: new THREE.MeshStandardMaterial({
        color: ZONE_META.red.edgeColor,
        emissive: ZONE_META.red.edgeColor,
        emissiveIntensity: 0.42,
        roughness: 0.45,
      }),
      blue: new THREE.MeshStandardMaterial({
        color: ZONE_META.blue.edgeColor,
        emissive: ZONE_META.blue.edgeColor,
        emissiveIntensity: 0.4,
        roughness: 0.45,
      }),
      green: new THREE.MeshStandardMaterial({
        color: ZONE_META.green.edgeColor,
        emissive: ZONE_META.green.edgeColor,
        emissiveIntensity: 0.36,
        roughness: 0.45,
      }),
      idle: new THREE.MeshStandardMaterial({
        color: ZONE_META.idle.edgeColor,
        emissive: ZONE_META.idle.edgeColor,
        emissiveIntensity: 0.04,
        roughness: 0.7,
      }),
    }),
    [],
  )

  useEffect(() => {
    return () => {
      sharedGeos.card.dispose()
      sharedGeos.edge.dispose()
      sharedGeos.tray.dispose()
      Object.values(edgeMaterials).forEach((m) => m.dispose())
    }
  }, [edgeMaterials, sharedGeos])

  useEffect(() => {
    invalidate()
  }, [invalidate, subjects, theme, nowMs])

  const sem3 = useMemo(() => subjects.filter((s) => s.semester === 3), [subjects])
  const sem2 = useMemo(() => subjects.filter((s) => s.semester === 2), [subjects])

  const deskColor = theme === 'dark' ? '#26201A' : '#EFE7D8'
  const deskBorderColor = theme === 'dark' ? '#3B3127' : '#D5C7B0'

  return (
    <>
      <color attach="background" args={[theme === 'dark' ? '#191512' : '#E9E0CF']} />
      <hemisphereLight
        args={[
          theme === 'dark' ? '#FFF0D6' : '#FFFDF7',
          theme === 'dark' ? '#3A3128' : '#C9BCA6',
          theme === 'dark' ? 0.95 : 1.25,
        ]}
      />
      <directionalLight
        position={[4.5, 9, 5.5]}
        intensity={theme === 'dark' ? 1.1 : 1.45}
        color={theme === 'dark' ? '#FFE6C2' : '#FFF9ED'}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-camera-left={-7}
        shadow-camera-right={7}
        shadow-camera-top={5}
        shadow-camera-bottom={-5}
      />

      <CameraPointerRig
        pointerRef={pointerRef}
        deskWidth={11.8}
        labelEntries={labelEntries}
        labelDomRefs={labelDomRefs}
      />

      <mesh position={[0, -0.06, 0]} receiveShadow>
        <boxGeometry args={[13.8, 0.12, 6.4]} />
        <meshStandardMaterial color={deskColor} roughness={0.94} metalness={0.01} />
      </mesh>
      <mesh position={[0, -0.14, 0]}>
        <boxGeometry args={[14.1, 0.1, 6.7]} />
        <meshStandardMaterial color={deskBorderColor} roughness={0.9} metalness={0.02} />
      </mesh>
      <mesh position={[0, 0.002, 0]}>
        <boxGeometry args={[12.2, 0.004, 0.02]} />
        <meshStandardMaterial color={deskBorderColor} roughness={0.85} />
      </mesh>

      {sem3.map((subject, idx) => {
        const x = (idx - (sem3.length - 1) / 2) * SPACING_X
        return (
          <CardStackMesh
            key={subject.id}
            subject={subject}
            position={[x, 0, SEM3_Z]}
            theme={theme}
            nowMs={nowMs}
            sharedGeos={sharedGeos}
            edgeMaterials={edgeMaterials}
            onOpen={() => onOpenSubject(subject.id)}
            onTriggerInvalidate={invalidate}
          />
        )
      })}

      {sem2.map((subject, idx) => {
        const x = (idx - (sem2.length - 1) / 2) * SPACING_X
        return (
          <CardStackMesh
            key={subject.id}
            subject={subject}
            position={[x, 0, SEM2_Z]}
            theme={theme}
            nowMs={nowMs}
            sharedGeos={sharedGeos}
            edgeMaterials={edgeMaterials}
            onOpen={() => onOpenSubject(subject.id)}
            onTriggerInvalidate={invalidate}
          />
        )
      })}
    </>
  )
}

interface StudyDesk3DProps {
  subjects: readonly SubjectRecord[]
  theme: ThemeMode
  nowMs: number
  onOpenSubject: (subjectId: string) => void
  onContextLost?: () => void
}

export default function StudyDesk3D({
  subjects,
  theme,
  nowMs,
  onOpenSubject,
  onContextLost,
}: StudyDesk3DProps) {
  const pointerRef = useRef({ x: 0, y: 0, active: false })
  const invalidatorRef = useRef<(() => void) | null>(null)
  const labelDomRefs = useRef<Map<string, HTMLDivElement>>(new Map())

  const sem3 = useMemo(() => subjects.filter((s) => s.semester === 3), [subjects])
  const sem2 = useMemo(() => subjects.filter((s) => s.semester === 2), [subjects])

  const labelEntries = useMemo<LabelEntry[]>(() => {
    const entries: LabelEntry[] = [
      { key: 'sem-3', world: new THREE.Vector3(-5.65, 0.12, SEM3_Z), kind: 'semester' },
      { key: 'sem-2', world: new THREE.Vector3(-5.65, 0.12, SEM2_Z), kind: 'semester' },
    ]
    sem3.forEach((subject, idx) => {
      const x = (idx - (sem3.length - 1) / 2) * SPACING_X
      entries.push({
        key: subject.id,
        world: new THREE.Vector3(x, 0.12, SEM3_Z + CARD_D / 2 + 0.38),
        kind: 'subject',
      })
    })
    sem2.forEach((subject, idx) => {
      const x = (idx - (sem2.length - 1) / 2) * SPACING_X
      entries.push({
        key: subject.id,
        world: new THREE.Vector3(x, 0.12, SEM2_Z + CARD_D / 2 + 0.38),
        kind: 'subject',
      })
    })
    return entries
  }, [sem2, sem3])

  const labelBg =
    theme === 'dark'
      ? 'rgba(28, 24, 20, 0.90)'
      : 'rgba(255, 252, 246, 0.94)'
  const labelInk = theme === 'dark' ? '#F3ECE2' : '#1E222B'

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect()
    const nx = ((e.clientX - rect.left) / Math.max(1, rect.width) - 0.5) * 2
    const ny = ((e.clientY - rect.top) / Math.max(1, rect.height) - 0.5) * 2
    pointerRef.current.x = Math.max(-1, Math.min(1, nx))
    pointerRef.current.y = Math.max(-1, Math.min(1, ny))
    pointerRef.current.active = true
    invalidatorRef.current?.()
  }

  const handlePointerLeave = () => {
    pointerRef.current.active = false
    invalidatorRef.current?.()
  }

  return (
    <div
      className="relative h-[320px] w-full overflow-hidden rounded-md border border-line-strong sm:h-[400px] lg:h-[430px]"
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      role="region"
      aria-label="3D paper study desk showing all 10 subject stacks"
    >
      <Canvas
        frameloop="demand"
        shadows
        dpr={[1, 1.5]}
        camera={{
          position: [BASE_CAM_POS.x, BASE_CAM_POS.y, BASE_CAM_POS.z],
          fov: 38,
          near: 0.5,
          far: 60,
        }}
        onCreated={({ gl, invalidate }) => {
          invalidatorRef.current = invalidate
          const canvas = gl.domElement
          canvas.addEventListener(
            'webglcontextlost',
            (e) => {
              e.preventDefault()
              onContextLost?.()
            },
            false,
          )
        }}
      >
        <StudyDeskScene
          subjects={subjects}
          theme={theme}
          nowMs={nowMs}
          onOpenSubject={onOpenSubject}
          pointerRef={pointerRef}
          labelEntries={labelEntries}
          labelDomRefs={labelDomRefs}
        />
      </Canvas>

      {/* Pure React projected HTML overlay labels (zero portal unmount errors, crisp typography) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div
          ref={(el) => {
            if (el) labelDomRefs.current.set('sem-3', el)
            else labelDomRefs.current.delete('sem-3')
          }}
          style={{
            color: theme === 'dark' ? '#CFC3B0' : '#574E42',
            opacity: 0,
          }}
          className="absolute left-0 top-0 whitespace-nowrap font-display text-xs font-bold tracking-wide"
        >
          Semester 3
        </div>
        <div
          ref={(el) => {
            if (el) labelDomRefs.current.set('sem-2', el)
            else labelDomRefs.current.delete('sem-2')
          }}
          style={{
            color: theme === 'dark' ? '#CFC3B0' : '#574E42',
            opacity: 0,
          }}
          className="absolute left-0 top-0 whitespace-nowrap font-display text-xs font-bold tracking-wide"
        >
          Semester 2
        </div>
        {subjects.map((subject) => {
          const prog = getSubjectProgress(subject)
          const zone = getSubjectZoneSummary(subject, nowMs)
          return (
            <div
              key={subject.id}
              ref={(el) => {
                if (el) labelDomRefs.current.set(subject.id, el)
                else labelDomRefs.current.delete(subject.id)
              }}
              style={{
                backgroundColor: labelBg,
                color: labelInk,
                borderColor: zone.edgeColor,
                boxShadow: '0 2px 8px rgba(30,24,18,0.14)',
                opacity: 0,
              }}
              className="absolute left-0 top-0 whitespace-nowrap rounded-[3px] border border-t-[2.5px] px-2 py-1 text-center leading-tight"
            >
              <div className="font-display text-[11px] font-bold tracking-tight">
                {subject.name}
              </div>
              <div className="mt-0.5 flex items-center justify-center gap-1.5 text-[9px] font-semibold tabular-nums opacity-90">
                <span>{prog.examReadyPercent}%</span>
                <span>·</span>
                <span style={{ color: zone.edgeColor }}>{zone.label}</span>
              </div>
            </div>
          )
        })}
      </div>

      {/* Subtle corner legend for memory zones (colour is never the only signal) */}
      <div
        className="pointer-events-none absolute bottom-2 left-2 flex flex-wrap items-center gap-2 rounded-[3px] border px-2.5 py-1 text-[10px] font-semibold"
        style={{
          backgroundColor:
            theme === 'dark' ? 'rgba(25,21,18,0.88)' : 'rgba(255,252,246,0.92)',
          borderColor:
            theme === 'dark' ? 'rgba(207,195,176,0.22)' : 'rgba(87,78,66,0.22)',
          color: theme === 'dark' ? '#E8DFD1' : '#3B342B',
        }}
      >
        <span>Edge zone:</span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 bg-[#DC2626]" aria-hidden="true" />
          Red (&lt; 60%)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 bg-[#2563EB]" aria-hidden="true" />
          Blue (60–75%)
        </span>
        <span className="inline-flex items-center gap-1">
          <span className="size-2 bg-[#16A34A]" aria-hidden="true" />
          Green (&gt; 75%)
        </span>
      </div>
    </div>
  )
}
