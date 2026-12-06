import * as THREE from 'three'
import { gsap } from 'gsap'
import { createCharacter, type CharacterKind, type CharacterRig } from './characters'

export interface StageHandle {
  greet: (kind: CharacterKind) => void
  together: () => void
  dispose: () => void
}

interface StageOptions {
  reducedMotion?: boolean
  lowEnd?: boolean
}

function radialTexture(stops: Array<[number, string]>): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 256
  const ctx = c.getContext('2d')!
  const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128)
  stops.forEach(([at, color]) => g.addColorStop(at, color))
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 256, 256)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

function heartTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  ctx.font = '112px "Times New Roman", serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#ffffff'
  ctx.fillText('♥', 64, 72)
  const tex = new THREE.CanvasTexture(c)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}

/** 用几块自发光板烘焙一张轻量环境贴图，避免加载外部 HDRI */
function buildEnvironment(renderer: THREE.WebGLRenderer): THREE.WebGLRenderTarget {
  const pmrem = new THREE.PMREMGenerator(renderer)
  const env = new THREE.Scene()
  env.background = new THREE.Color(0x241a16)
  const box = new THREE.BoxGeometry(1, 1, 1)
  const board = (color: number, power: number, pos: [number, number, number], size: [number, number, number]) => {
    const m = new THREE.Mesh(
      box,
      new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power) }),
    )
    m.position.set(...pos)
    m.scale.set(...size)
    env.add(m)
  }
  board(0xffe8c8, 3.2, [0, 5, 1], [9, 0.4, 9]) // 顶部柔光箱
  board(0xffc489, 2.4, [-5, 1.6, 2], [0.4, 5, 7]) // 左侧暖光
  board(0x9fb6d8, 1.5, [5, 1.6, -2], [0.4, 5, 7]) // 右侧冷光
  board(0xffd3a0, 2.8, [0, 1.6, -6], [7, 4, 0.4]) // 背后轮廓光
  const rt = pmrem.fromScene(env, 0.04)
  box.dispose()
  env.traverse((o) => {
    const mesh = o as THREE.Mesh
    if (mesh.isMesh) (mesh.material as THREE.Material).dispose()
  })
  pmrem.dispose()
  return rt
}

function disposeMaterial(material: THREE.Material) {
  const rec = material as unknown as Record<string, unknown>
  for (const key of Object.keys(rec)) {
    const value = rec[key]
    if (value && (value as THREE.Texture).isTexture) (value as THREE.Texture).dispose()
  }
  material.dispose()
}

export function createWeddingStage(container: HTMLElement, options: StageOptions = {}): StageHandle {
  const reduceMotion =
    options.reducedMotion ??
    window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ??
    false
  const lowEnd =
    options.lowEnd ??
    (typeof navigator !== 'undefined' && (navigator.hardwareConcurrency ?? 8) <= 4)

  // ---------- renderer / scene / camera ----------
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: !lowEnd,
    powerPreference: 'high-performance',
  })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, lowEnd ? 1.5 : 2))
  renderer.outputColorSpace = THREE.SRGBColorSpace
  renderer.toneMapping = THREE.ACESFilmicToneMapping
  renderer.toneMappingExposure = 1.2
  renderer.setClearColor(0x000000, 0)
  const canvas = renderer.domElement
  canvas.style.display = 'block'
  canvas.style.width = '100%'
  canvas.style.height = '100%'
  canvas.style.touchAction = 'none'
  container.appendChild(canvas)

  const scene = new THREE.Scene()
  const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100)
  camera.position.set(0, 1.55, 10)
  camera.lookAt(0, 1.35, 0)
  const envRT = buildEnvironment(renderer)
  scene.environment = envRT.texture

  // ---------- lights ----------
  const ambient = new THREE.AmbientLight(0xffe9d6, 0.5)
  const key = new THREE.DirectionalLight(0xffe9cf, 0)
  key.position.set(3, 5, 5)
  const fill = new THREE.DirectionalLight(0xbcd0e8, 1.0)
  fill.position.set(-4, 2, 3)
  const rim = new THREE.DirectionalLight(0xffb066, 0)
  rim.position.set(0, 3.6, -5)
  const warm = new THREE.PointLight(0xffc98a, 4, 14)
  warm.position.set(0, 1.8, 2.2)
  scene.add(ambient, key, fill, rim, warm)

  // ---------- 舞台（整体可拖拽旋转） ----------
  const stageGroup = new THREE.Group()
  scene.add(stageGroup)
  const groom = createCharacter('groom')
  const bride = createCharacter('bride')
  stageGroup.add(groom.root, bride.root)

  const glowTex = radialTexture([
    [0, 'rgba(255,214,164,0.95)'],
    [0.28, 'rgba(255,183,116,0.45)'],
    [0.65, 'rgba(214,142,86,0.12)'],
    [1, 'rgba(0,0,0,0)'],
  ])
  const shadowTex = radialTexture([
    [0, 'rgba(28,16,10,0.75)'],
    [0.55, 'rgba(28,16,10,0.24)'],
    [1, 'rgba(0,0,0,0)'],
  ])
  const heartTex = heartTexture()

  const glowMat = new THREE.SpriteMaterial({
    map: glowTex,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })
  const glow = new THREE.Sprite(glowMat)
  glow.position.set(0, 1.55, -1.9)
  glow.scale.set(7, 7, 1)
  scene.add(glow)

  const floorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 7),
    new THREE.MeshBasicMaterial({
      map: glowTex,
      transparent: true,
      opacity: 0.22,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  )
  floorGlow.rotation.x = -Math.PI / 2
  floorGlow.position.y = 0.006
  scene.add(floorGlow)

  for (const rig of [groom, bride]) {
    const x = rig.root.position.x
    // 脚下用柔和地面光斑 + 接触阴影，不用硬边圆环，避免与裙摆形成生硬交线
    const footGlow = new THREE.Mesh(
      new THREE.CircleGeometry(0.85, 32),
      new THREE.MeshBasicMaterial({
        map: glowTex,
        transparent: true,
        opacity: 0.42,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    )
    footGlow.rotation.x = -Math.PI / 2
    footGlow.position.set(x, 0.012, 0)
    stageGroup.add(footGlow)
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1.7, 1.7),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        opacity: 0.6,
        depthWrite: false,
      }),
    )
    shadow.rotation.x = -Math.PI / 2
    shadow.position.set(x, 0.014, 0)
    stageGroup.add(shadow)
  }

  // ---------- 悬浮微光粒子 ----------
  const particleCount = reduceMotion ? 0 : 68
  const particlePos = new Float32Array(particleCount * 3)
  for (let i = 0; i < particleCount; i++) {
    particlePos[i * 3] = (Math.random() - 0.5) * 6
    particlePos[i * 3 + 1] = Math.random() * 4
    particlePos[i * 3 + 2] = (Math.random() - 0.5) * 3
  }
  const particleGeo = new THREE.BufferGeometry()
  particleGeo.setAttribute('position', new THREE.BufferAttribute(particlePos, 3))
  const particles = new THREE.Points(
    particleGeo,
    new THREE.PointsMaterial({
      size: 0.035,
      color: 0xffd7a0,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      sizeAttenuation: true,
    }),
  )
  scene.add(particles)

  // ---------- 交互状态 ----------
  const pointer = new THREE.Vector2()
  const raycaster = new THREE.Raycaster()
  const look = { x: 0, y: 0 }
  const intro = { groom: -0.55, bride: -0.55 }
  let currentRot = 0
  let targetRot = 0
  let dragging = false
  let downX = 0
  let downY = 0
  let downTime = 0
  let lastX = 0
  let lastInteraction = 0
  let blinkAt = 1.4
  let blinkStart = -10
  let nextAutoWave = 9
  let raf = 0
  let disposed = false

  const gctx = gsap.context(() => {}, container)

  function fitCamera() {
    const w = container.clientWidth || window.innerWidth
    const h = container.clientHeight || window.innerHeight
    const aspect = w / h
    camera.aspect = aspect
    const vFov = THREE.MathUtils.degToRad(camera.fov)
    const distV = 4.05 / 2 / Math.tan(vFov / 2)
    const hFov = 2 * Math.atan(Math.tan(vFov / 2) * aspect)
    const distH = 3.35 / 2 / Math.tan(hFov / 2)
    camera.position.z = Math.max(distV, distH) * 1.02
    camera.lookAt(0, 1.35, 0)
    camera.updateProjectionMatrix()
    renderer.setSize(w, h, false)
  }
  fitCamera()
  const resizeObserver = new ResizeObserver(fitCamera)
  resizeObserver.observe(container)
  window.addEventListener('orientationchange', fitCamera)

  function pick(clientX: number, clientY: number): CharacterKind | null {
    const rect = canvas.getBoundingClientRect()
    pointer.set(
      ((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1,
    )
    raycaster.setFromCamera(pointer, camera)
    const hits = raycaster.intersectObjects([groom.root, bride.root], true)
    for (const hit of hits) {
      let o: THREE.Object3D | null = hit.object
      while (o) {
        if (o.userData.character) return o.userData.character as CharacterKind
        o = o.parent
      }
    }
    return null
  }

  function updateLook(clientX: number, clientY: number) {
    const rect = canvas.getBoundingClientRect()
    look.x = THREE.MathUtils.clamp(((clientX - rect.left) / rect.width) * 2 - 1, -1, 1)
    look.y = THREE.MathUtils.clamp(((clientY - rect.top) / rect.height) * 2 - 1, -1, 1)
    lastInteraction = performance.now()
  }

  function onPointerDown(e: PointerEvent) {
    dragging = true
    downX = lastX = e.clientX
    downY = e.clientY
    downTime = performance.now()
    updateLook(e.clientX, e.clientY)
    canvas.setPointerCapture?.(e.pointerId)
  }
  function onPointerMove(e: PointerEvent) {
    updateLook(e.clientX, e.clientY)
    if (dragging) {
      targetRot += (e.clientX - lastX) * 0.007
      targetRot = THREE.MathUtils.clamp(targetRot, -1.15, 1.15)
      lastX = e.clientX
    }
  }
  function onPointerUp(e: PointerEvent) {
    if (!dragging) return
    dragging = false
    const moved = Math.abs(e.clientX - downX) + Math.abs(e.clientY - downY)
    if (moved < 12 && performance.now() - downTime < 500) {
      const hit = pick(e.clientX, e.clientY)
      if (hit) greet(hit)
      else together()
    }
    // 松手后缓慢回正
    const state = { v: targetRot }
    gctx.add(() => {
      gsap.to(state, {
        v: 0,
        duration: 1.5,
        ease: 'power2.out',
        overwrite: true,
        onUpdate: () => {
          targetRot = state.v
        },
      })
    })
  }
  function onPointerCancel() {
    dragging = false
  }
  canvas.addEventListener('pointerdown', onPointerDown)
  canvas.addEventListener('pointermove', onPointerMove)
  canvas.addEventListener('pointerup', onPointerUp)
  canvas.addEventListener('pointercancel', onPointerCancel)
  canvas.addEventListener('pointerleave', onPointerCancel)

  // ---------- 动作 ----------
  function wave(rig: CharacterRig, delay = 0) {
    gctx.add(() => {
      gsap.killTweensOf(rig.armWave.rotation)
      gsap
        .timeline({ delay })
        .to(rig.armWave.rotation, { z: 2.05, duration: 0.34, ease: 'back.out(2.2)' })
        .to(rig.armWave.rotation, {
          z: 1.68,
          duration: 0.13,
          repeat: 5,
          yoyo: true,
          ease: 'sine.inOut',
        })
        .to(rig.armWave.rotation, { z: -0.3, duration: 0.5, ease: 'power2.inOut' })
      gsap.killTweensOf(rig.root.position)
      gsap.fromTo(
        rig.root.position,
        { y: rig.root.position.y },
        { y: rig.root.position.y + 0.11, duration: 0.2, repeat: 1, yoyo: true, ease: 'sine.out' },
      )
    })
  }

  function greet(kind: CharacterKind) {
    const rig = kind === 'groom' ? groom : bride
    wave(rig)
    lastInteraction = performance.now()
  }

  function spawnHearts() {
    if (reduceMotion) return
    for (let i = 0; i < 12; i++) {
      const mat = new THREE.SpriteMaterial({
        map: heartTex,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        color: i % 2 ? 0xffc7bd : 0xffe0b0,
      })
      const sprite = new THREE.Sprite(mat)
      sprite.position.set((Math.random() - 0.5) * 1.7, 1.05 + Math.random() * 0.3, 0.7)
      sprite.scale.setScalar(0.001)
      scene.add(sprite)
      gctx.add(() => {
        gsap
          .timeline({
            delay: i * 0.07,
            onComplete: () => {
              scene.remove(sprite)
              mat.dispose()
            },
          })
          .to(sprite.position, {
            y: 3.1 + Math.random() * 0.8,
            x: sprite.position.x + (Math.random() - 0.5) * 0.9,
            duration: 1.9 + Math.random() * 0.7,
            ease: 'power1.out',
          }, 0)
          .to(sprite.scale, { x: 0.2, y: 0.2, z: 0.2, duration: 0.5, ease: 'back.out(2)' }, 0)
          .to(mat, { opacity: 0.9, duration: 0.25 }, 0)
          .to(mat, { opacity: 0, duration: 0.8 }, 1.15)
      })
    }
  }

  function together() {
    lastInteraction = performance.now()
    gctx.add(() => {
      gsap.killTweensOf(groom.root.position)
      gsap.killTweensOf(bride.root.position)
      gsap.to(groom.root.position, { x: -0.58, duration: 0.65, repeat: 1, yoyo: true, ease: 'sine.inOut' })
      gsap.to(bride.root.position, { x: 0.58, duration: 0.65, repeat: 1, yoyo: true, ease: 'sine.inOut' })
      gsap.to(groom.body.rotation, { y: 0.26, duration: 0.6, repeat: 1, yoyo: true, ease: 'sine.inOut' })
      gsap.to(bride.body.rotation, { y: -0.26, duration: 0.6, repeat: 1, yoyo: true, ease: 'sine.inOut' })
      gsap.fromTo(glowMat, { opacity: 0.6 }, { opacity: 1, duration: 0.35, repeat: 1, yoyo: true })
    })
    wave(groom)
    wave(bride, 0.1)
    spawnHearts()
  }

  // ---------- 入场 ----------
  gctx.add(() => {
    const tl = gsap.timeline({ delay: 0.12 })
    tl.fromTo(key, { intensity: 0 }, { intensity: 2.3, duration: 1.3, ease: 'power2.out' }, 0)
      .fromTo(rim, { intensity: 0 }, { intensity: 3.1, duration: 1.45, ease: 'power2.out' }, 0.08)
      .fromTo(glow.scale, { x: 2, y: 2 }, { x: 7, y: 7, duration: 1.6, ease: 'power2.out' }, 0)
      .to(intro, { groom: 0, bride: 0, duration: 1.05, ease: 'back.out(1.7)' }, 0.18)
      .call(() => {
        wave(groom)
        wave(bride, 0.14)
      }, [], 1.05)
  })

  // ---------- 渲染循环 ----------
  let lastFrame = performance.now()
  let t = 0
  function tick() {
    if (disposed) return
    raf = requestAnimationFrame(tick)
    const now = performance.now()
    const dt = Math.min((now - lastFrame) / 1000, 0.05)
    lastFrame = now
    t += dt

    for (const rig of [groom, bride]) {
      const phase = rig.kind === 'groom' ? 0 : 0.9
      const floatY = reduceMotion ? 0 : Math.sin(t * 1.15 + phase) * 0.018
      rig.body.position.y = floatY + intro[rig.kind]
      rig.body.scale.y = reduceMotion ? 1 : 1 + Math.sin(t * 1.7 + phase) * 0.012
      rig.root.rotation.z = reduceMotion ? 0 : Math.sin(t * 0.8 + phase) * 0.008

      // 视线跟随（头部 + 瞳孔），带阻尼
      const yaw = look.x * 0.34
      const pitch = -look.y * 0.15
      const k = Math.min(1, dt * 4.5)
      rig.head.rotation.y += (yaw - rig.head.rotation.y) * k
      rig.head.rotation.x += (pitch - rig.head.rotation.x) * k
      rig.pupilL.position.x += (look.x * 0.019 - rig.pupilL.position.x) * k
      rig.pupilR.position.x += (look.x * 0.019 - rig.pupilR.position.x) * k
      rig.pupilL.position.y += (-look.y * 0.012 - rig.pupilL.position.y) * k
      rig.pupilR.position.y += (-look.y * 0.012 - rig.pupilR.position.y) * k
    }

    // 待机时偶尔自己挥个手，让首屏一直「活」着
    if (!reduceMotion && t > nextAutoWave) {
      nextAutoWave = t + 9 + Math.random() * 6
      wave(Math.random() > 0.5 ? groom : bride)
    }

    // 眨眼
    if (t > blinkAt) {
      blinkStart = t
      blinkAt = t + 2.1 + Math.random() * 2.8
    }
    const blinkP = (t - blinkStart) / 0.17
    const lid = blinkP >= 0 && blinkP < 1 ? 1 - Math.sin(blinkP * Math.PI) * 0.92 : 1
    groom.eyeL.scale.y = groom.eyeR.scale.y = lid
    bride.eyeL.scale.y = bride.eyeR.scale.y = lid

    // 拖拽阻尼 + 极缓的自动摆动
    currentRot += (targetRot - currentRot) * Math.min(1, dt * 5)
    const idle = performance.now() - lastInteraction > 3500
    const sway = reduceMotion ? 0 : Math.sin(t * 0.24) * (idle ? 0.085 : 0.03)
    stageGroup.rotation.y = currentRot + sway

    if (particleCount > 0) {
      const arr = particleGeo.attributes.position as THREE.BufferAttribute
      for (let i = 0; i < particleCount; i++) {
        let y = arr.getY(i) + dt * (0.1 + (i % 5) * 0.018)
        if (y > 4) y = 0
        arr.setY(i, y)
        arr.setX(i, arr.getX(i) + Math.sin(t * 0.5 + i) * dt * 0.012)
      }
      arr.needsUpdate = true
    }

    renderer.render(scene, camera)
  }
  tick()

  // ---------- 释放：路由切走必须调用，否则显存泄漏 ----------
  function dispose() {
    if (disposed) return
    disposed = true
    cancelAnimationFrame(raf)
    resizeObserver.disconnect()
    window.removeEventListener('orientationchange', fitCamera)
    canvas.removeEventListener('pointerdown', onPointerDown)
    canvas.removeEventListener('pointermove', onPointerMove)
    canvas.removeEventListener('pointerup', onPointerUp)
    canvas.removeEventListener('pointercancel', onPointerCancel)
    canvas.removeEventListener('pointerleave', onPointerCancel)
    gctx.kill()
    scene.traverse((obj) => {
      const o = obj as THREE.Mesh & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] }
      if (o.geometry) o.geometry.dispose()
      if (o.material) {
        const list = Array.isArray(o.material) ? o.material : [o.material]
        list.forEach(disposeMaterial)
      }
    })
    heartTex.dispose()
    glowTex.dispose()
    shadowTex.dispose()
    envRT.dispose()
    renderer.dispose()
    renderer.forceContextLoss()
    canvas.remove()
  }

  return { greet, together, dispose }
}
