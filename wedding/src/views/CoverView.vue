<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import gsap from 'gsap'
import { SkinStage, applyRigid } from '@/skin/stage'
import { createActor, findPart, loadCast, type StageBox } from '@/skin/actor'
import type { DrawItem, SkinActor, SkinSprite } from '@/skin/types'

/**
 * 01 迎宾剧场 · L3 网格蒙皮
 *
 * 与上一版（L2 剪纸骨骼）的根本区别：
 *   L2  每个可动部件是一张刚性 PNG，绕关节整体旋转 → 关节处皮肤断裂、露出底图
 *   L3  每个可动部件被三角网格化，顶点带骨骼权重 → 关节处皮肤连续弯曲
 *       权重在关节两侧平滑过渡，链首端是「锚定骨」，部件根部始终粘在身体上
 *
 * 渲染：单张 WebGL 画布绘制全部角色（under 底色 → body → 蒙皮部件），
 *       顶点位置在 CPU 端做双四元数蒙皮，画布只负责贴图。
 *       单画布是为了自控遮挡顺序 —— 点狗时新娘的手臂要画在狗的上面。
 *
 * 静止态：蒙皮权重全在锚定骨上，逐像素等于原始立绘，不需要任何补丁。
 */
const base = import.meta.env.BASE_URL
const info = { date: '2027.06.12', groom: '姜健', bride: '易静', cat: 'COCO', dog: 'JOJO' }

type ActorName = 'groom' | 'bride' | 'cat' | 'dog'
type Spot = ActorName | 'heart'

interface Actor { key: ActorName; role: string; name: string; text: string }

/** 台词按交互交接文档；动作按用户指定，并吸收设计稿微动作 */
const cast: Actor[] = [
  { key: 'cat', role: '猫猫', name: info.cat, text: '座位给你留好啦。' },
  { key: 'groom', role: '新郎', name: info.groom, text: '等你来呀！' },
  { key: 'bride', role: '新娘', name: info.bride, text: '见到你真好！' },
  { key: 'dog', role: '狗狗', name: info.dog, text: '婚礼见！' },
]

/** 角色在舞台上的位置（比例），与设计稿 390×844 一致 */
const BOXES: Record<ActorName, StageBox> = {
  groom: { left: 0.27692, top: 0.42654, width: 0.21538, height: 0.31398 },
  bride: { left: 0.45641, top: 0.41469, width: 0.24872, height: 0.32583 },
  cat: { left: 0.09744, top: 0.5628, width: 0.21538, height: 0.16943 },
  dog: { left: 0.67949, top: 0.55687, width: 0.24872, height: 0.17772 },
}

/** 默认绘制顺序 = 遮挡顺序（后者在上） */
const ORDER: ActorName[] = ['cat', 'groom', 'bride', 'dog']

const router = useRouter()
const rootEl = ref<HTMLElement | null>(null)
const canvasEl = ref<HTMLCanvasElement | null>(null)
const leaving = ref(false)
const bubble = ref('')
const bubbleAt = ref<Spot>('groom')
const dogGlow = ref(false)
const reduced = ref(false)
const ready = ref(false)
const fallback = ref(false)

const actors = new Map<ActorName, SkinActor>()
let stage: SkinStage | null = null
let thumb: SkinSprite | null = null
let idleTweens: gsap.core.Tween[] = []
let activeTl: gsap.core.Timeline | null = null
let bubbleTimer = 0
let glowTimer = 0
let touchStartY = 0
let resizeObserver: ResizeObserver | null = null
let liftBrideArm = false
let liftGroomArm = false
/** 竖拇指精灵相对前臂方向的附加偏转（弧度）。0 = 袖口严格贴合前臂 */
const thumbPose = { bias: 0 }
const items: DrawItem[] = []

const D = Math.PI / 180
const deg = (v: number) => v * D

function dismissBoot() {
  const boot = document.getElementById('boot')
  if (!boot) return
  boot.classList.add('is-out')
  window.setTimeout(() => boot.remove(), 650)
}

function enter() {
  if (leaving.value) return
  leaving.value = true
  window.setTimeout(() => void router.push({ name: 'home' }), 420)
}

function onWheel(e: WheelEvent) { if (e.deltaY > 28) enter() }
function onTouchStart(e: TouchEvent) { touchStartY = e.touches[0]?.clientY ?? 0 }
function onTouchEnd(e: TouchEvent) { if (touchStartY - (e.changedTouches[0]?.clientY ?? 0) > 45) enter() }

function showBubble(at: Spot, text: string) {
  window.clearTimeout(bubbleTimer)
  bubbleAt.value = at
  bubble.value = text
  bubbleTimer = window.setTimeout(() => { bubble.value = '' }, 2100)
}

/** 只归位动作层；待机呼吸不受影响 */
function reset() {
  activeTl?.kill()
  activeTl = null
  liftBrideArm = false
  liftGroomArm = false
  gsap.killTweensOf(thumbPose)
  thumbPose.bias = 0
  actors.forEach((a) => {
    gsap.killTweensOf([a.root, ...a.parts.map((p) => p.angles), ...a.parts.map((p) => p.offset)])
    a.parts.forEach((p) => {
      p.angles.fill(0)
      p.opacity = 1
      p.offset[0] = 0
      p.offset[1] = 0
    })
    a.root.x = 0
    a.root.y = 0
    a.root.rotation = 0
    a.root.scaleX = 1
    a.root.scaleY = 1
  })
  if (thumb) {
    gsap.killTweensOf(thumb)
    thumb.opacity = 0
    thumb.scale = 0.6
    thumb.rotation = 0
  }
}

/** 预备动作：先向发力反方向微沉，给主动作一个起势 */
function anticipate(tl: gsap.core.Timeline, a: SkinActor, at = 0) {
  tl.to(a.root, { y: 2.2, scaleY: 0.988, duration: 0.13, ease: 'sine.in' }, at)
    .to(a.root, { y: 0, scaleY: 1, duration: 0.32, ease: 'sine.out' }, at + 0.13)
}

function play(name: ActorName) {
  if (leaving.value || !stage) return
  reset()
  const a = actors.get(name)!
  const actor = cast.find((c) => c.key === name)!

  // 狗的台词由设计稿自带的「婚礼见！」气泡承载，点击时高亮该气泡，不叠第二个气泡
  if (name === 'dog') {
    bubble.value = ''
    dogGlow.value = true
    glowTimer = window.setTimeout(() => (dogGlow.value = false), 1800)
  } else {
    showBubble(name, actor.text)
  }
  if (reduced.value) return

  const tl = gsap.timeline()
  activeTl = tl

  if (name === 'bride') {
    // 新娘挥手：预备微沉 → 上臂外展 → 前臂绕肘抬起 → 递减幅度往复 → 弹性回位
    const arm = findPart(a, 'arm')
    anticipate(tl, a)
    tl.to(a.root, { rotation: deg(-2.6), x: -1.8, duration: 0.26, ease: 'power2.out' }, 0.13)
    // 上臂外展 48°、前臂绕肘 112°、手腕 14°：前臂举到头侧竖直向上，
    // 肘部皮肤由蒙皮连续弯曲，不出现断缝
    tl.to(arm.angles, { 0: deg(-48), duration: 0.3, ease: 'power2.out' }, 0.12)
      .to(arm.angles, { 1: deg(-112), duration: 0.44, ease: 'power2.out' }, 0.16)
      .to(arm.angles, { 2: deg(-14), duration: 0.3, ease: 'power2.out' }, 0.3)
    // 挥手：前臂与手腕错相往复，幅度递减
    tl.to(arm.angles, {
      keyframes: [
        { 1: deg(-98), 2: deg(-30), duration: 0.17, ease: 'sine.inOut' },
        { 1: deg(-124), 2: deg(-2), duration: 0.17, ease: 'sine.inOut' },
        { 1: deg(-102), 2: deg(-26), duration: 0.17, ease: 'sine.inOut' },
        { 1: deg(-120), 2: deg(-6), duration: 0.17, ease: 'sine.inOut' },
        { 1: deg(-108), 2: deg(-16), duration: 0.17, ease: 'sine.inOut' },
      ],
    }, 0.62)
    tl.to(a.root, { rotation: deg(-1.1), x: -0.8, duration: 0.5, ease: 'sine.inOut' }, 0.68)
      .to(a.root, { rotation: 0, x: 0, duration: 0.62, ease: 'elastic.out(1, 0.8)' }, 1.42)
    // 收势：先平滑放下大角度，再由小幅度弹性余震归位
    tl.to(arm.angles, { 1: deg(-26), 2: deg(-4), duration: 0.4, ease: 'power2.inOut' }, 1.46)
      .to(arm.angles, { 0: 0, duration: 0.46, ease: 'elastic.out(1, 0.7)' }, 1.5)
      .to(arm.angles, { 1: 0, duration: 0.46, ease: 'elastic.out(1, 0.62)' }, 1.86)
      .to(arm.angles, { 2: 0, duration: 0.46, ease: 'elastic.out(1, 0.62)' }, 1.92)
  } else if (name === 'groom') {
    // 新郎点赞：预备收手 → 肘部内收、前臂折到胸前 → 手型换成竖拇指并轻脉冲 → 弹性回位
    // 整条手臂都留在自己的立绘范围内（肘 x≈130、腕 x≈124），不伸进新娘的区域；
    // 前臂方向对准正上方（偏内 4°），竖拇指精灵的袖口才能贴合前臂、拇指朝上。
    const arm = findPart(a, 'arm')
    const hand = findPart(a, 'hand')
    liftGroomArm = true
    anticipate(tl, a)
    tl.to(arm.angles, { 0: deg(-6), duration: 0.12, ease: 'sine.in' }, 0)
      .to(arm.angles, { 0: deg(20), duration: 0.34, ease: 'power2.out' }, 0.13)
      .to(arm.angles, { 1: deg(156), duration: 0.56, ease: 'power1.out' }, 0.16)
      .to(a.root, { rotation: deg(-1.6), y: -1.8, duration: 0.22, ease: 'power2.out' }, 0.16)
      .to(a.root, { rotation: 0, y: 0, duration: 0.5, ease: 'elastic.out(1, 0.8)' }, 0.4)
    // 手型切换：原手在同一根腕骨上退场，竖拇指手同时弹出 —— 两者挂点相同，不会产生重影
    if (thumb) {
      tl.to(hand, { opacity: 0, duration: 0.09, ease: 'sine.in' }, 0.56)
      tl.to(thumb, { opacity: 1, scale: 1, duration: 0.22, ease: 'back.out(2.2)' }, 0.58)
        .to(thumb, { scale: 1.14, duration: 0.16, yoyo: true, repeat: 1, ease: 'sine.inOut' }, 0.82)
        .to(thumb, { opacity: 0, scale: 0.7, duration: 0.14, ease: 'sine.in' }, 1.16)
      tl.to(hand, { opacity: 1, duration: 0.12, ease: 'sine.out' }, 1.22)
    }
    tl.to(arm.angles, { 1: deg(26), duration: 0.44, ease: 'power1.inOut' }, 1.24)
      .to(arm.angles, { 0: 0, duration: 0.46, ease: 'elastic.out(1, 0.62)' }, 1.62)
      .to(arm.angles, { 1: 0, duration: 0.46, ease: 'elastic.out(1, 0.62)' }, 1.68)
    tl.call(() => { liftGroomArm = false }, [], 2.16)
  } else if (name === 'cat') {
    // 猫咪低头舔爪：头颈压低 + 前爪抬到胸前 + 舔的错相往复 + 尾巴延迟慢摆
    const head = findPart(a, 'head')
    const paw = findPart(a, 'paw')
    const tail = findPart(a, 'tail')
    anticipate(tl, a)
    tl.to(a.root, { rotation: deg(2.6), scaleY: 0.982, duration: 0.3, ease: 'power2.out' }, 0.13)
    // 头：绕颈骨前倾 + 整条链下沉，锚定带被拉伸成「脖子压低」而不是脱开
    tl.to(head.angles, { 0: deg(20), duration: 0.38, ease: 'power2.out' }, 0.14)
      .to(head.offset, { 1: 13, duration: 0.38, ease: 'power2.out' }, 0.14)
    // 前爪：上段外摆、下段回折，爪子抬到胸前
    tl.to(paw.angles, { 0: deg(-40), duration: 0.34, ease: 'power3.out' }, 0.16)
      .to(paw.angles, { 1: deg(102), duration: 0.38, ease: 'power3.out' }, 0.2)
    // 舔：头与爪以不同周期小幅往复，幅度递减
    tl.to(head.angles, {
      keyframes: [
        { 0: deg(24), duration: 0.14, ease: 'sine.inOut' },
        { 0: deg(17), duration: 0.14, ease: 'sine.inOut' },
        { 0: deg(22), duration: 0.14, ease: 'sine.inOut' },
        { 0: deg(18), duration: 0.14, ease: 'sine.inOut' },
      ],
    }, 0.56)
    tl.to(paw.angles, {
      keyframes: [
        { 1: deg(110), duration: 0.14, ease: 'sine.inOut' },
        { 1: deg(98), duration: 0.14, ease: 'sine.inOut' },
        { 1: deg(108), duration: 0.14, ease: 'sine.inOut' },
        { 1: deg(100), duration: 0.14, ease: 'sine.inOut' },
      ],
    }, 0.6)
    // 尾巴二次运动：三节骨骼依次延迟，整条尾巴弯曲摆动而不是刚性转动
    tl.to(tail.angles, {
      keyframes: [
        { 0: deg(-7), duration: 0.24, ease: 'sine.out' },
        { 0: deg(6), duration: 0.3, ease: 'sine.inOut' },
        { 0: deg(-5), duration: 0.3, ease: 'sine.inOut' },
        { 0: deg(3), duration: 0.28, ease: 'sine.inOut' },
        { 0: 0, duration: 0.34, ease: 'power2.out' },
      ],
    }, 0.32)
    tl.to(tail.angles, {
      keyframes: [
        { 1: deg(-10), duration: 0.26, ease: 'sine.out' },
        { 1: deg(9), duration: 0.32, ease: 'sine.inOut' },
        { 1: deg(-7), duration: 0.3, ease: 'sine.inOut' },
        { 1: deg(4), duration: 0.28, ease: 'sine.inOut' },
        { 1: 0, duration: 0.34, ease: 'power2.out' },
      ],
    }, 0.4)
    tl.to(tail.angles, {
      keyframes: [
        { 2: deg(-13), duration: 0.28, ease: 'sine.out' },
        { 2: deg(12), duration: 0.34, ease: 'sine.inOut' },
        { 2: deg(-9), duration: 0.3, ease: 'sine.inOut' },
        { 2: deg(5), duration: 0.28, ease: 'sine.inOut' },
        { 2: 0, duration: 0.34, ease: 'power2.out' },
      ],
    }, 0.48)
    tl.to(head.angles, { 0: 0, duration: 0.6, ease: 'elastic.out(1, 0.74)' }, 1.2)
      .to(head.offset, { 1: 0, duration: 0.6, ease: 'elastic.out(1, 0.74)' }, 1.2)
      .to(paw.angles, { 0: 0, duration: 0.6, ease: 'elastic.out(1, 0.7)' }, 1.2)
      .to(paw.angles, { 1: 0, duration: 0.6, ease: 'elastic.out(1, 0.7)' }, 1.24)
      .to(a.root, { rotation: 0, scaleY: 1, duration: 0.6, ease: 'elastic.out(1, 0.8)' }, 1.2)
  } else {
    // 点狗狗：新娘侧身伸手摸狗头 → 狗头下压回弹 + 摇尾 → 弹性归位
    const bp = actors.get('bride')!
    const bArm = findPart(bp, 'arm')
    const head = findPart(a, 'head')
    const tail = findPart(a, 'tail')
    anticipate(tl, bp)
    // 新娘的手臂要画在狗的上面
    liftBrideArm = true
    tl.to(bp.root, { rotation: deg(4.2), x: 8, duration: 0.32, ease: 'power2.out' }, 0.13)
    tl.to(bArm.angles, { 0: deg(-46), duration: 0.34, ease: 'power3.out' }, 0.15)
      .to(bArm.angles, { 1: deg(-14), duration: 0.36, ease: 'power3.out' }, 0.2)
      .to(bArm.angles, { 2: deg(-12), duration: 0.36, ease: 'power3.out' }, 0.24)
    tl.to(a.root, { y: 2, scaleY: 0.99, duration: 0.22, ease: 'sine.out' }, 0.3)
    tl.to(head.angles, { 0: deg(9), duration: 0.24, ease: 'power2.out' }, 0.34)
      .to(head.offset, { 1: 5, duration: 0.24, ease: 'power2.out' }, 0.34)
    // 摇尾：两节骨骼错相，尾巴整条弯曲
    tl.to(tail.angles, {
      keyframes: [
        { 0: deg(16), duration: 0.16, ease: 'sine.out' },
        { 0: deg(-12), duration: 0.18, ease: 'sine.inOut' },
        { 0: deg(13), duration: 0.18, ease: 'sine.inOut' },
        { 0: deg(-8), duration: 0.18, ease: 'sine.inOut' },
        { 0: 0, duration: 0.26, ease: 'power2.out' },
      ],
    }, 0.36)
    tl.to(tail.angles, {
      keyframes: [
        { 1: deg(22), duration: 0.18, ease: 'sine.out' },
        { 1: deg(-18), duration: 0.2, ease: 'sine.inOut' },
        { 1: deg(18), duration: 0.2, ease: 'sine.inOut' },
        { 1: deg(-10), duration: 0.2, ease: 'sine.inOut' },
        { 1: 0, duration: 0.26, ease: 'power2.out' },
      ],
    }, 0.42)
    tl.to(head.angles, { 0: 0, duration: 0.55, ease: 'elastic.out(1, 0.62)' }, 0.62)
      .to(head.offset, { 1: 0, duration: 0.55, ease: 'elastic.out(1, 0.62)' }, 0.62)
      .to(a.root, { y: 0, scaleY: 1, duration: 0.55, ease: 'elastic.out(1, 0.8)' }, 0.62)
      .to(bArm.angles, { 0: 0, duration: 0.58, ease: 'elastic.out(1, 0.74)' }, 0.98)
      .to(bArm.angles, { 1: 0, duration: 0.58, ease: 'elastic.out(1, 0.74)' }, 1.0)
      .to(bArm.angles, { 2: 0, duration: 0.58, ease: 'elastic.out(1, 0.74)' }, 1.02)
      .to(bp.root, { rotation: 0, x: 0, duration: 0.58, ease: 'elastic.out(1, 0.8)' }, 0.98)
    tl.call(() => { liftBrideArm = false }, [], 1.6)
  }
}

function playHeart() {
  if (leaving.value || !stage) return
  reset()
  showBubble('heart', '我们结婚啦！')
  const mark = rootEl.value?.querySelector<HTMLElement>('.cover__heart-mark')
  if (mark && !reduced.value) {
    gsap.fromTo(mark, { opacity: 0, scale: 0.9 }, { opacity: 1, scale: 1.5, duration: 0.3, yoyo: true, repeat: 1, ease: 'sine.inOut' })
    gsap.to(mark, { opacity: 0, duration: 0.3, delay: 0.72 })
  }
  if (reduced.value) return
  const g = actors.get('groom')!, b = actors.get('bride')!
  const tl = gsap.timeline()
  activeTl = tl
  tl.to(g.root, { y: 1.8, scaleY: 0.99, duration: 0.12, ease: 'sine.in' }, 0)
    .to(b.root, { y: 1.8, scaleY: 0.99, duration: 0.12, ease: 'sine.in' }, 0)
    .to(g.root, { y: 0, scaleY: 1, duration: 0.3, ease: 'sine.out' }, 0.12)
    .to(b.root, { y: 0, scaleY: 1, duration: 0.3, ease: 'sine.out' }, 0.12)
    .to(g.root, { x: 9, rotation: deg(-2.4), scaleY: 1.01, duration: 0.36, ease: 'power2.out' }, 0.12)
    .to(b.root, { x: -9, rotation: deg(2.4), scaleY: 1.01, duration: 0.36, ease: 'power2.out' }, 0.12)
    .to(g.root, { x: 0, rotation: 0, scaleY: 1, duration: 0.62, ease: 'elastic.out(1, 0.76)' }, 0.72)
    .to(b.root, { x: 0, rotation: 0, scaleY: 1, duration: 0.62, ease: 'elastic.out(1, 0.76)' }, 0.72)
}

/** 每帧：把精灵挂到骨骼上，重建绘制列表，渲染 */
function frame() {
  if (!stage || !ready.value) return
  const g = actors.get('groom')
  if (g && thumb) {
    const arm = findPart(g, 'arm')
    // 竖拇指手挂在腕骨上，随前臂一起运动；袖口朝向肘部，拇指朝上
    const rig = stage.boneTransform(arm, arm.mesh.chain.length - 1)
    const [x, y] = applyRigid(rig, 157, 341)
    thumb.x = x
    thumb.y = y
    const fore = stage.boneTransform(arm, 2)
    const [ex, ey] = applyRigid(fore, arm.mesh.chain[1][0], arm.mesh.chain[1][1])
    const [wx, wy] = applyRigid(fore, arm.mesh.chain[2][0], arm.mesh.chain[2][1])
    // 精灵贴图的袖口在下方、拇指在上方：转 90° 让袖口对准前臂，拇指顺着前臂指出去
    thumb.rotation = Math.atan2(wy - ey, wx - ex) + Math.PI / 2 + thumbPose.bias
  }
  items.length = 0
  // 需要抬到最上层的手臂：新郎点赞时压在最上面；点狗时新娘的手臂要盖住狗
  const lifted: DrawItem[] = []
  const liftedTop: DrawItem[] = []
  for (const name of ORDER) {
    const a = actors.get(name)
    if (!a) continue
    items.push({ kind: 'quad', actor: a, layer: 'under' })
    items.push({ kind: 'quad', actor: a, layer: 'body' })
    for (const p of a.parts) {
      p.dirty = true
      if (liftGroomArm && name === 'groom' && (p.id === 'arm' || p.id === 'hand')) {
        liftedTop.push({ kind: 'part', actor: a, part: p })
        continue
      }
      if (liftBrideArm && name === 'bride' && p.id === 'arm') {
        lifted.push({ kind: 'part', actor: a, part: p })
        continue
      }
      items.push({ kind: 'part', actor: a, part: p })
    }
    if (name === 'groom' && thumb) {
      const sp: DrawItem = { kind: 'sprite', actor: a, sprite: thumb }
      if (liftGroomArm) liftedTop.push(sp)
      else items.push(sp)
    }
  }
  for (const it of lifted) items.push(it)
  for (const it of liftedTop) items.push(it)
  stage.render(items)
}

function measure() {
  const canvas = canvasEl.value
  const host = canvas?.parentElement
  if (!stage || !canvas || !host) return
  const r = host.getBoundingClientRect()
  stage.resize(r.width, r.height, Math.min(window.devicePixelRatio || 1, 3))
  for (const [name, a] of actors) {
    const box = BOXES[name]
    a.boxX = box.left * stage.stageW
    a.boxY = box.top * stage.stageH
    a.boxW = box.width * stage.stageW
    a.boxH = box.height * stage.stageH
  }
}

onMounted(async () => {
  reduced.value = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  dismissBoot()

  const canvas = canvasEl.value
  if (!canvas) return
  try {
    stage = new SkinStage(canvas)
  } catch {
    fallback.value = true
    return
  }

  try {
    const names = ORDER
    const loaded = await Promise.all(names.map((n) => loadCast(base, n)))
    const host = canvas.parentElement!
    const r = host.getBoundingClientRect()
    stage.resize(r.width, r.height, Math.min(window.devicePixelRatio || 1, 3))
    names.forEach((n, i) => {
      actors.set(n, createActor(loaded[i], BOXES[n], stage!.stageW, stage!.stageH))
    })

    const texJobs: Promise<void>[] = []
    for (const n of names) {
      texJobs.push(stage.loadTexture(`${n}/under`, `${base}cover/skin/${n}-under.png`))
      texJobs.push(stage.loadTexture(`${n}/body`, `${base}cover/skin/${n}-body.png`))
      for (const p of loaded[names.indexOf(n)].manifest.parts) {
        texJobs.push(stage.loadTexture(`${n}/${p.id}`, `${base}cover/skin/${p.tex}`))
      }
    }
    texJobs.push(stage.loadTexture('thumb-hand', `${base}cover/rig/thumb-hand.png`))
    await Promise.all(texJobs)

    thumb = { tex: 'thumb-hand', w: 34, h: 42, x: 157, y: 341, scale: 0.6, rotation: 0, opacity: 0 }
  } catch (e) {
    console.error('[cover] L3 蒙皮资源加载失败，回退到静态立绘', e)
    stage?.dispose()
    stage = null
    fallback.value = true
    return
  }

  ready.value = true
  measure()
  resizeObserver = new ResizeObserver(() => measure())
  resizeObserver.observe(canvas.parentElement!)
  gsap.ticker.add(frame)

  if (!reduced.value) {
    const root = rootEl.value
    if (root) {
      gsap.fromTo(root.querySelector('.cover__canvas'), { opacity: 0 }, { opacity: 1, duration: 0.6, ease: 'power1.out' })
    }
    // 呼吸式待机：四只角色周期与相位刻意错开，避免机械同频
    ORDER.forEach((name, i) => {
      const a = actors.get(name)!
      idleTweens.push(gsap.to(a.root, {
        y: -1.4, scaleY: 1.006, rotation: deg(i % 2 ? 0.35 : -0.35),
        duration: 3.2 + i * 0.41, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: i * 0.31,
      }))
      idleTweens.push(gsap.to(a.root, {
        x: i % 2 ? 0.7 : -0.7,
        duration: 4.6 + i * 0.33, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 0.6 + i * 0.24,
      }))
    })
    // 尾巴待机：三节骨骼依次错相，尾巴持续轻摆（蒙皮弯曲，不是刚性转动）
    const catTail = findPart(actors.get('cat')!, 'tail')
    ;[0, 1, 2].forEach((k) => {
      idleTweens.push(gsap.to(catTail.angles, {
        [k]: deg(k === 0 ? 5 : k === 1 ? 8 : 11),
        duration: 2.5 + k * 0.21, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 0.2 + k * 0.19,
      }))
    })
    const dogTail = findPart(actors.get('dog')!, 'tail')
    ;[0, 1].forEach((k) => {
      idleTweens.push(gsap.to(dogTail.angles, {
        [k]: deg(k === 0 ? 9 : 13),
        duration: 1.7 + k * 0.23, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 0.15 + k * 0.16,
      }))
    })
    // 猫头待机：轻微歪头
    idleTweens.push(gsap.to(findPart(actors.get('cat')!, 'head').angles, {
      0: deg(2.2), duration: 3.9, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 0.5,
    }))
    idleTweens.push(gsap.to(findPart(actors.get('dog')!, 'head').angles, {
      0: deg(-2.4), duration: 4.3, repeat: -1, yoyo: true, ease: 'sine.inOut', delay: 0.8,
    }))
  }
})

onUnmounted(() => {
  gsap.ticker.remove(frame)
  resizeObserver?.disconnect()
  idleTweens.forEach((t) => t.kill())
  idleTweens = []
  activeTl?.kill()
  stage?.dispose()
  stage = null
  window.clearTimeout(bubbleTimer)
  window.clearTimeout(glowTimer)
})

/** 调试探针：供验收脚本读取蒙皮后的真实顶点坐标 */
function probe(): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [name, a] of actors) {
    out[name] = {
      root: { x: a.root.x, y: a.root.y, rotation: a.root.rotation, scaleX: a.root.scaleX, scaleY: a.root.scaleY },
      parts: a.parts.map((p) => ({
        id: p.id,
        angles: Array.from(p.angles),
        offset: [p.offset[0], p.offset[1]],
        positions: Array.from(p.positions),
        rest: p.mesh.vertices.flatMap((v) => [v.x, v.y]),
      })),
    }
  }
  out.thumb = thumb ? { x: thumb.x, y: thumb.y, scale: thumb.scale, rotation: thumb.rotation, opacity: thumb.opacity } : null
  out.liftBrideArm = liftBrideArm
  out.liftGroomArm = liftGroomArm
  return out
}
if (typeof window !== 'undefined') {
  const w = window as unknown as Record<string, unknown>
  w.__coverProbe = probe
  /** 验收用：冻结待机动画并归位，得到严格的静止姿态 */
  w.__coverFreeze = () => {
    idleTweens.forEach((t) => t.kill())
    idleTweens = []
    reset()
    return true
  }
}
</script>

<template>
  <div
    ref="rootEl"
    class="cover"
    :class="{ 'is-leaving': leaving }"
    @wheel.passive="onWheel"
    @touchstart.passive="onTouchStart"
    @touchend.passive="onTouchEnd"
  >
    <div class="cover__canvas">
      <img class="cover__bg" :src="base + 'cover/bg-clean.webp'" alt="我们结婚啦 · 2027.06.12 迎宾剧场" />

      <!-- L3 蒙皮舞台：全部角色画在这一张画布上，遮挡顺序由脚本控制 -->
      <canvas v-show="!fallback" ref="canvasEl" class="cover__stage" aria-hidden="true"></canvas>

      <!-- WebGL 不可用时的降级：静态立绘，交互与台词照常 -->
      <template v-if="fallback">
        <img
          v-for="item in cast"
          :key="'fb-' + item.key"
          class="cover__fallback"
          :style="{
            left: BOXES[item.key].left * 100 + '%',
            top: BOXES[item.key].top * 100 + '%',
            width: BOXES[item.key].width * 100 + '%',
            height: BOXES[item.key].height * 100 + '%',
          }"
          :src="base + 'cover/cast/' + item.key + '.png'"
          :alt="item.role + item.name"
          draggable="false"
        />
      </template>

      <button
        v-for="item in cast"
        :key="item.key"
        type="button"
        class="actor"
        :data-actor="item.key"
        :style="{
          left: BOXES[item.key].left * 100 + '%',
          top: BOXES[item.key].top * 100 + '%',
          width: BOXES[item.key].width * 100 + '%',
          height: BOXES[item.key].height * 100 + '%',
        }"
        :aria-label="item.role + item.name + '，点一下打招呼'"
        @click="play(item.key)"
      >
        <span class="actor__tag"><i>{{ item.role }}</i><b>{{ item.name }}</b></span>
      </button>

      <button type="button" class="cover__heart" aria-label="点一点，我们结婚啦" @click="playHeart">
        <svg class="cover__heart-mark" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 20.4S4.6 15.6 4.6 10.4C4.6 7.2 6.9 5.3 9.4 5.3c1.6 0 2.9.9 3.6 2.1.7-1.2 2-2.1 3.6-2.1 2.5 0 4.8 1.9 4.8 5.1 0 5.2-7.4 10-7.4 10z" fill="none" stroke="#773438" stroke-width="1.8" stroke-linejoin="round" />
        </svg>
      </button>

      <div v-if="dogGlow" class="cover__dog-glow" aria-hidden="true"></div>

      <Transition name="bubble">
        <div v-if="bubble" class="cover__bubble" :class="'cover__bubble--' + bubbleAt" role="status">{{ bubble }}</div>
      </Transition>

      <button
        type="button"
        class="cover__enter"
        :aria-label="'参加婚礼，' + info.date"
        @click="enter"
      ></button>
    </div>
  </div>
</template>

<style scoped>
.cover {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 100%;
  height: 100vh;
  height: 100dvh;
  overflow: hidden;
  background: #f7f1e7;
  transition: opacity 0.42s ease, transform 0.42s ease;
}
.cover.is-leaving { opacity: 0; transform: scale(1.04); }

.cover__canvas {
  position: relative;
  flex: none;
  width: min(var(--app-width, 100%), calc(100dvh * 0.4621));
  aspect-ratio: 390 / 844;
  container-type: inline-size;
  user-select: none;
  -webkit-user-select: none;
}
.cover__bg { position: absolute; inset: 0; display: block; width: 100%; height: 100%; }

.cover__stage {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  pointer-events: none;
}

.cover__fallback { position: absolute; display: block; object-fit: fill; pointer-events: none; }

/* 角色热区：只负责点击与无障碍，形象由画布绘制 */
.actor {
  position: absolute;
  z-index: 2;
  display: block;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.actor:focus-visible { outline: 2px solid #8b543e; outline-offset: 2px; border-radius: 8px; }

/* 名牌：极简压印纸签，常驻但不遮挡角色 */
.actor__tag {
  position: absolute;
  z-index: 4;
  left: 50%;
  bottom: -5.2%;
  display: flex;
  align-items: baseline;
  gap: 0.4em;
  white-space: nowrap;
  transform: translateX(-50%);
  color: #25342c;
  text-shadow: 0 1px 0 rgba(251, 246, 236, 0.95);
  pointer-events: none;
}
.actor__tag i { font-size: 7px; font-size: 1.9cqw; font-style: normal; color: #59665a; }
.actor__tag b { font-size: 10px; font-size: 2.5cqw; font-weight: 500; letter-spacing: 0.04em; }
.actor__tag::after {
  position: absolute;
  left: 12%;
  right: 12%;
  bottom: -1px;
  height: 1px;
  background: #8b543e;
  opacity: 0.55;
  content: '';
}

.cover__heart {
  position: absolute;
  z-index: 3;
  left: 41%;
  top: 39.5%;
  width: 12%;
  height: 5.5%;
  padding: 0;
  border: 0;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.cover__heart:focus-visible { outline: 2px solid #773438; outline-offset: 2px; border-radius: 50%; }
.cover__heart-mark { display: block; width: 100%; height: 100%; opacity: 0; transform-origin: 50% 50%; }

/* 设计稿自带「婚礼见！」气泡；点狗时以脉冲高亮承载反馈，不叠第二个气泡 */
.cover__dog-glow {
  position: absolute;
  z-index: 3;
  left: 74%;
  top: 50.2%;
  width: 21%;
  height: 6.2%;
  border: 2px solid #773438;
  border-radius: 14px;
  pointer-events: none;
  animation: dog-pulse 0.6s ease-in-out 2;
}
@keyframes dog-pulse {
  0%, 100% { opacity: 0; transform: scale(0.94); }
  40% { opacity: 0.85; transform: scale(1.06); }
}

.cover__enter {
  position: absolute;
  z-index: 4;
  left: 10.2%;
  top: 86%;
  width: 79.6%;
  height: 7.6%;
  padding: 0;
  border: 0;
  border-radius: 999px;
  background: transparent;
  cursor: pointer;
  -webkit-tap-highlight-color: transparent;
}
.cover__enter:focus-visible { outline: 2px solid #25342c; outline-offset: 3px; }
.cover__enter:active { background: rgba(37, 52, 44, 0.08); }

.cover__bubble {
  position: absolute;
  z-index: 6;
  max-width: 56%;
  padding: 7px 11px;
  border: 1px solid #d9ccbb;
  border-radius: 12px;
  background: #fbf6ec;
  box-shadow: 0 4px 14px rgba(37, 52, 44, 0.16);
  color: #25342c;
  font-size: 13px;
  font-size: 3.4cqw;
  line-height: 1.4;
  white-space: nowrap;
}
.cover__bubble::after {
  position: absolute;
  bottom: -5px;
  left: 22px;
  width: 8px;
  height: 8px;
  border-right: 1px solid #d9ccbb;
  border-bottom: 1px solid #d9ccbb;
  background: #fbf6ec;
  content: '';
  transform: rotate(45deg);
}
.cover__bubble--groom { left: 18%; top: 36.5%; }
.cover__bubble--bride { right: 5%; top: 35.5%; }
.cover__bubble--cat { left: 2%; top: 49%; }
.cover__bubble--heart { left: 30%; top: 32%; }

.bubble-enter-active { transition: opacity 0.22s ease, transform 0.22s ease; }
.bubble-leave-active { transition: opacity 0.2s ease; }
.bubble-enter-from { opacity: 0; transform: translateY(6px) scale(0.94); }
.bubble-leave-to { opacity: 0; }

@media (prefers-reduced-motion: reduce) {
  .cover, .cover__canvas { transition: none; }
  .cover__dog-glow { animation-duration: 0.01ms; }
}
</style>
