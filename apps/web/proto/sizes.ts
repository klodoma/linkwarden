// @ts-nocheck Copied unchanged, but for this line, from standards' shared/proto/sizes.ts at 229f646a60394e69d30b6430b77c989c10e24c5d (this app's ES5 target refuses its Map loop).
// The prototype's size switch: Desktop, Tablet and Phone, as a web component, `<proto-sizes>`,
// with no framework and no imports. Vendored from standards (`shared/proto/sizes.ts`, landing in
// `.agents/proto/sizes.ts`): never edited in a project, which imports it from there
// (`.agents/prototype.md`, "The size switch"). First built in gtab (#2531).
//
// Tablet and Phone show the same page in an iframe of the device's size, never in a narrower box:
// media queries, `dvh` and fixed elements follow the window, and a frame is a window of its own.
// The frame's page carries `?frame=1`; the project hides its prototype bar there (isFramed below).
//
// What it reads and writes is the page's address: `?size=tablet|phone`, `&landscape=1` for the
// device on its side, and `&w=<px>&h=<px>` once its edges were dragged (Reset drops them).
// Navigation in the frame updates the outer address, by a `proto-sizes:navigate` event whose
// default (when no listener calls preventDefault) is history.replaceState; a project with a
// router listens, calls preventDefault and moves its router there, so its route stays true.
// A change of size is `proto-sizes:change`, the same way.
//
// What a project gives it: `--proto-strip`, the height of the strip it sits in (the frame's area
// starts below it), a page that works in the frame with `?frame=1` (no bar there), and the same
// storage for both pages where the theme lives. The frame's `<html class="dark">` is mirrored back
// to the outer page (attribute `theme-class` to name another class).

export type Size = 'desktop' | 'tablet' | 'phone'

export interface SizeState {
  size: Size
  landscape: boolean
  /** A size dragged to, as shown (already turned); none is the device's own. */
  width?: number
  height?: number
}

/** Each device's CSS size, upright: an iPad Air and an iPhone 14. */
export const DEVICES: Record<Exclude<Size, 'desktop'>, { width: number; height: number; label: string }> = {
  tablet: { width: 820, height: 1180, label: 'Tablet' },
  phone: { width: 390, height: 844, label: 'Phone' },
}

export const SIZE_PARAM = 'size'
export const LANDSCAPE_PARAM = 'landscape'
export const FRAME_PARAM = 'frame'
export const WIDTH_PARAM = 'w'
export const HEIGHT_PARAM = 'h'

/** The smallest and largest size an edge can be dragged to. */
export const MIN_SIDE = 240
export const MAX_SIDE = 2560

const clampSide = (n: number) => Math.round(Math.min(MAX_SIDE, Math.max(MIN_SIDE, n)))
const side = (v: string | null) => {
  const n = Number(v)
  return v && Number.isFinite(n) && n > 0 ? clampSide(n) : undefined
}

/** What a frame does not show, said in the switch's tooltip. */
export const NOT_COVERED =
  'The page at the device’s width, in a frame of its own. Not covered: touch (a mouse still hovers), and the browser’s own bars.'

/** The size the address asks for; anything unknown is Desktop. */
export function readSize(url: URL): SizeState {
  const asked = url.searchParams.get(SIZE_PARAM)
  const size: Size = asked === 'tablet' || asked === 'phone' ? asked : 'desktop'
  if (size === 'desktop') return { size, landscape: false }
  const state: SizeState = { size, landscape: url.searchParams.get(LANDSCAPE_PARAM) === '1' }
  const width = side(url.searchParams.get(WIDTH_PARAM))
  const height = side(url.searchParams.get(HEIGHT_PARAM))
  if (width && height) Object.assign(state, { width, height })
  return state
}

/** The address with this size in it: Desktop is no parameter at all. */
export function withSize(url: URL, state: SizeState): URL {
  const out = new URL(url)
  out.searchParams.delete(SIZE_PARAM)
  out.searchParams.delete(LANDSCAPE_PARAM)
  out.searchParams.delete(WIDTH_PARAM)
  out.searchParams.delete(HEIGHT_PARAM)
  if (state.size !== 'desktop') {
    out.searchParams.set(SIZE_PARAM, state.size)
    if (state.landscape) out.searchParams.set(LANDSCAPE_PARAM, '1')
    if (state.width && state.height) {
      out.searchParams.set(WIDTH_PARAM, String(state.width))
      out.searchParams.set(HEIGHT_PARAM, String(state.height))
    }
  }
  return out
}

/** The frame's address for an outer one: the same page, without the size, with `?frame=1`. */
export function frameSrc(outer: URL): URL {
  const out = withSize(outer, { size: 'desktop', landscape: false })
  out.searchParams.set(FRAME_PARAM, '1')
  return out
}

/** The outer address for where the frame is now: its page, without `frame`, with the size. */
export function outerFromFrame(frame: URL, state: SizeState): URL {
  const out = new URL(frame)
  out.searchParams.delete(FRAME_PARAM)
  return withSize(out, state)
}

/** Copies the size from one address to another (a scene switch building a new address). */
export function keepSize(from: URL, to: URL): URL {
  return withSize(to, readSize(from))
}

/** The size shown for a state: the one dragged to, else the device's, turned for landscape. */
export function deviceSize(state: SizeState): { width: number; height: number } | null {
  if (state.size === 'desktop') return null
  if (state.width && state.height) return { width: state.width, height: state.height }
  const { width, height } = DEVICES[state.size]
  return state.landscape ? { width: height, height: width } : { width, height }
}

/** The state turned on its side: a dragged size turns with it. */
export function turned(state: SizeState): SizeState {
  const out: SizeState = { size: state.size, landscape: !state.landscape }
  if (state.width && state.height) Object.assign(out, { width: state.height, height: state.width })
  return out
}

/** The size after dragging an edge by (dx, dy) screen pixels, at a scale: the frame's own pixels. */
export function dragged(
  start: { width: number; height: number },
  dx: number,
  dy: number,
  scale: number,
): { width: number; height: number } {
  return { width: clampSide(start.width + dx / scale), height: clampSide(start.height + dy / scale) }
}

/** The scale that fits a device into the room there is, never above 1. */
export function fitScale(device: { width: number; height: number }, room: { width: number; height: number }): number {
  if (room.width <= 0 || room.height <= 0) return 1
  return Math.min(1, room.width / device.width, room.height / device.height)
}

/** Whether this page is the frame's: the address says so, or it is in a frame at all. */
export function isFramed(
  win: { location: { search: string }; top: unknown; self: unknown } = globalThis as never,
): boolean {
  if (new URLSearchParams(win.location.search).has(FRAME_PARAM)) return true
  try {
    return win.top !== win.self
  } catch {
    return true
  }
}

/** A real phone or tablet shows no switch: a touch screen without hover. */
export function isTouchDevice(): boolean {
  return globalThis.matchMedia?.('(hover: none) and (pointer: coarse)').matches ?? false
}

const PAD = 16

const STYLE = `
:host { display: inline-flex; align-items: center; gap: 2px; font: inherit; color: inherit; pointer-events: auto; }
:host([hidden]) { display: none; }
button { display: inline-grid; place-items: center; width: 28px; height: 20px; padding: 0; color: inherit;
  background: none; border: 0; border-radius: 4px; cursor: pointer; }
button:hover { background: rgb(255 255 255 / 0.15); }
button[aria-pressed='true'] { background: #fff; color: var(--proto-violet, #7c3aed); }
button.orient { margin-left: 8px; }
/* Kept in its place at Desktop, so the switch never moves when it is clicked. */
button.orient.off { visibility: hidden; }
svg { width: 15px; height: 15px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round;
  stroke-linejoin: round; }
svg.filled { fill: currentColor; stroke: none; }
.room { position: fixed; inset: var(--proto-strip, 0px) 0 0 0; display: flex; flex-direction: column;
  align-items: center; justify-content: center; gap: 14px; background: #3f3f46; overflow: hidden; }
.room[hidden] { display: none; }
.box { position: relative; }
.grip { position: absolute; z-index: 1; }
.grip.x { top: 0; right: -16px; width: 12px; height: 100%; cursor: ew-resize; }
.grip.y { left: 0; bottom: -16px; width: 100%; height: 12px; cursor: ns-resize; }
.grip.xy { right: -18px; bottom: -18px; width: 18px; height: 18px; cursor: nwse-resize; }
.grip.x::after, .grip.y::after { content: ''; position: absolute; inset: 0; margin: auto; border-radius: 3px;
  background: rgb(255 255 255 / 0.35); }
.grip.x::after { width: 4px; height: 40px; }
.grip.y::after { width: 40px; height: 4px; }
.grip:hover::after { background: rgb(255 255 255 / 0.7); }
.dragging iframe { pointer-events: none; }
.readout { display: flex; align-items: center; gap: 8px; height: 24px; color: #e4e4e7;
  font: 12px/1 ui-sans-serif, system-ui, sans-serif; font-variant-numeric: tabular-nums; }
.readout button { width: auto; height: 22px; padding: 0 8px; background: rgb(255 255 255 / 0.12); }
.readout button:hover { background: rgb(255 255 255 / 0.25); }
.readout button[hidden] { display: none; }
iframe { position: absolute; top: 0; left: 0; border: 0; background: #fff; transform-origin: 0 0;
  box-shadow: 0 0 0 8px #111, 0 10px 40px rgb(0 0 0 / 0.5); border-radius: 4px; }
`

/** Lucide's icons (ISC) and one of Material's (Apache-2.0), inline so the file imports nothing. */
const ICONS: Record<Size | 'rotate', string> = {
  desktop:
    '<rect width="20" height="14" x="2" y="3" rx="2"/><line x1="8" x2="16" y1="21" y2="21"/><line x1="12" x2="12" y1="17" y2="21"/>',
  tablet: '<rect width="16" height="20" x="4" y="2" rx="2"/><line x1="12" x2="12.01" y1="18" y2="18"/>',
  phone: '<rect width="14" height="20" x="5" y="2" rx="2"/><path d="M12 18h.01"/>',
  // Android's own: Material Icons' screen_rotation, outlined (Google, Apache-2.0).
  rotate:
    '<path d="M16.48 2.52c3.27 1.55 5.61 4.72 5.97 8.48h1.5C23.44 4.84 18.29 0 12 0l-.66.03 3.81 3.81 1.33-1.32zm-6.25-.77a1.49 1.49 0 0 0-2.12 0L1.75 8.11a1.49 1.49 0 0 0 0 2.12l12.02 12.02c.59.59 1.54.59 2.12 0l6.36-6.36c.59-.59.59-1.54 0-2.12L10.23 1.75zm4.6 19.44L2.81 9.17l6.36-6.36 12.02 12.02-6.36 6.36zm-7.31.29A10.487 10.487 0 0 1 1.55 13H.05C.56 19.16 5.71 24 12 24l.66-.03-3.81-3.81-1.33 1.32z"/>',
}
const icon = (name: keyof typeof ICONS) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"${name === 'rotate' ? ' class="filled"' : ''}>${ICONS[name]}</svg>`

const Base = (globalThis.HTMLElement ?? class {}) as typeof HTMLElement

/**
 * `<proto-sizes>`: the switch, and the frame it opens. Place it in the prototype's strip; it takes
 * the page's address when it connects and on every change of size.
 */
export class ProtoSizes extends Base {
  private state: SizeState = { size: 'desktop', landscape: false }
  private root!: ShadowRoot
  private room!: HTMLDivElement
  private box!: HTMLDivElement
  private frame: HTMLIFrameElement | null = null
  private buttons = new Map<Size, HTMLButtonElement>()
  private orient!: HTMLButtonElement
  private readout!: HTMLSpanElement
  private reset!: HTMLButtonElement
  private scale = 1
  private themeObserver: MutationObserver | null = null
  private savedOverflow = ''
  private readonly onResize = () => this.fit()

  connectedCallback(): void {
    if (isTouchDevice()) {
      this.hidden = true
      return
    }
    this.render()
    this.state = readSize(new URL(location.href))
    this.show()
    addEventListener('resize', this.onResize)
  }

  disconnectedCallback(): void {
    removeEventListener('resize', this.onResize)
    this.close()
  }

  /** The size shown now. */
  get size(): SizeState {
    return { ...this.state }
  }

  /** Shows another size, as the buttons do. */
  setSize(next: SizeState): void {
    const state: SizeState =
      next.size === 'desktop' ? { size: 'desktop', landscape: false } : { ...next, landscape: next.landscape }
    // A size dragged back to the device's own is the device's: no `w`/`h`, no Reset.
    const own = deviceSize({ size: state.size, landscape: state.landscape })
    if (own && state.width === own.width && state.height === own.height) {
      delete state.width
      delete state.height
    }
    const same = (a: SizeState, b: SizeState) =>
      a.size === b.size && a.landscape === b.landscape && a.width === b.width && a.height === b.height
    if (same(state, this.state)) return
    this.state = state
    const url = withSize(new URL(location.href), state)
    const go = this.dispatchEvent(
      new CustomEvent('proto-sizes:change', { detail: { ...state, url: url.href }, cancelable: true }),
    )
    if (go) history.replaceState(history.state, '', url)
    this.show()
  }

  private render(): void {
    if (this.root) return
    this.root = this.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent = STYLE
    this.root.append(style)
    this.setAttribute('role', 'group')
    this.setAttribute('aria-label', 'The page at a device’s size')
    this.title = NOT_COVERED
    const sizes: [Size, string][] = [
      ['desktop', 'Desktop'],
      ['tablet', DEVICES.tablet.label],
      ['phone', DEVICES.phone.label],
    ]
    for (const [size, label] of sizes) {
      const b = document.createElement('button')
      b.type = 'button'
      b.innerHTML = icon(size)
      b.title = size === 'desktop' ? label : `${label}, ${DEVICES[size].width} px`
      b.setAttribute('aria-label', label)
      b.dataset.size = size
      b.addEventListener('click', () => this.setSize({ size, landscape: this.state.landscape }))
      this.buttons.set(size, b)
      this.root.append(b)
    }
    // One button turns the device: pressed while it is on its side.
    this.orient = document.createElement('button')
    this.orient.type = 'button'
    this.orient.className = 'orient'
    this.orient.innerHTML = icon('rotate')
    this.orient.addEventListener('click', () => this.setSize(turned(this.state)))
    this.root.append(this.orient)
    this.room = document.createElement('div')
    this.room.className = 'room'
    this.room.hidden = true
    this.box = document.createElement('div')
    this.box.className = 'box'
    for (const axis of ['x', 'y', 'xy'] as const) {
      const grip = document.createElement('div')
      grip.className = `grip ${axis}`
      grip.title = 'Drag to resize'
      this.drag(grip, axis)
      this.box.append(grip)
    }
    const readout = document.createElement('div')
    readout.className = 'readout'
    this.readout = document.createElement('span')
    this.reset = document.createElement('button')
    this.reset.type = 'button'
    this.reset.textContent = 'Reset'
    this.reset.title = 'Back to the device’s own size'
    this.reset.addEventListener('click', () => this.setSize({ size: this.state.size, landscape: this.state.landscape }))
    readout.append(this.readout, this.reset)
    this.room.append(this.box, readout)
    this.root.append(this.room)
  }

  /** Marks the buttons, and opens, turns or closes the frame for the state. */
  private show(): void {
    for (const [size, b] of this.buttons) b.setAttribute('aria-pressed', String(size === this.state.size))
    // Kept in its place at Desktop, so the switch never moves.
    this.orient.classList.toggle('off', this.state.size === 'desktop')
    this.orient.disabled = this.state.size === 'desktop'
    this.orient.setAttribute('aria-pressed', String(this.state.landscape))
    this.orient.title = this.state.landscape ? 'Turn upright (portrait)' : 'Turn on its side (landscape)'
    this.orient.setAttribute('aria-label', this.orient.title)
    const device = deviceSize(this.state)
    if (!device) return this.close()
    if (!this.frame) this.open()
    this.resizeFrame(device)
    this.fit()
  }

  private resizeFrame(device: { width: number; height: number }): void {
    this.frame!.style.width = `${device.width}px`
    this.frame!.style.height = `${device.height}px`
    const custom = !!(this.state.width && this.state.height)
    const name = this.state.size === 'desktop' ? '' : DEVICES[this.state.size].label
    this.readout.textContent = `${device.width} × ${device.height}${custom ? '' : ` · ${name}`}`
    this.reset.hidden = !custom
  }

  /** An edge or the corner: dragging it resizes the frame, in the frame's own pixels. */
  private drag(grip: HTMLElement, axis: 'x' | 'y' | 'xy'): void {
    grip.addEventListener('pointerdown', (down) => {
      const start = deviceSize(this.state)
      if (!start || !this.frame) return
      down.preventDefault()
      grip.setPointerCapture(down.pointerId)
      this.room.classList.add('dragging')
      const scale = this.scale
      const before = this.state
      const move = (e: PointerEvent) => {
        // The frame stays centred, so it grows on both sides: twice the pointer's move keeps the
        // edge under the pointer.
        const next = dragged(
          start,
          axis === 'y' ? 0 : 2 * (e.clientX - down.clientX),
          axis === 'x' ? 0 : 2 * (e.clientY - down.clientY),
          scale,
        )
        // Shown as it moves; written to the address once, on release.
        this.state = { ...this.state, ...next }
        this.resizeFrame(next)
        this.fit()
      }
      const up = () => {
        grip.removeEventListener('pointermove', move)
        this.room.classList.remove('dragging')
        const size = deviceSize(this.state)!
        this.state = before
        if (size.width === start.width && size.height === start.height) return this.show()
        this.setSize({ ...before, ...size })
      }
      grip.addEventListener('pointermove', move)
      grip.addEventListener('lostpointercapture', up, { once: true })
    })
  }

  private open(): void {
    const frame = document.createElement('iframe')
    frame.title = 'The page at the device’s size'
    frame.addEventListener('load', () => this.hook(frame))
    frame.src = frameSrc(new URL(location.href)).href
    this.frame = frame
    this.box.append(frame)
    this.room.hidden = false
    // The outer page stays under the frame's room: it does not scroll behind it.
    this.savedOverflow = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
  }

  private close(): void {
    this.themeObserver?.disconnect()
    this.themeObserver = null
    if (!this.frame) return
    this.frame.remove()
    this.frame = null
    this.room.hidden = true
    document.documentElement.style.overflow = this.savedOverflow
  }

  /** Scales the device down where the window is smaller than it, at its full size otherwise. */
  private fit(): void {
    const device = deviceSize(this.state)
    if (!device || !this.frame) return
    const rect = this.room.getBoundingClientRect()
    // Room for the frame's bezel and grips around it, and the size read out under it.
    const scale = fitScale(device, { width: rect.width - 2 * PAD - 40, height: rect.height - 2 * PAD - 60 })
    this.scale = scale
    this.frame.style.transform = scale < 1 ? `scale(${scale})` : ''
    this.box.style.width = `${device.width * scale}px`
    this.box.style.height = `${device.height * scale}px`
  }

  /** On each page the frame loads: follow its navigation, and its theme. */
  private hook(frame: HTMLIFrameElement): void {
    const win = frame.contentWindow
    if (!win || frame !== this.frame) return
    let doc: Document
    try {
      doc = win.document
    } catch {
      return // another origin: nothing to follow
    }
    const follow = () => this.followFrame(win)
    for (const name of ['pushState', 'replaceState'] as const) {
      const original = win.history[name]
      win.history[name] = function (this: History, ...args: Parameters<History['pushState']>) {
        original.apply(this, args)
        follow()
      }
    }
    win.addEventListener('popstate', follow)
    win.addEventListener('hashchange', follow)
    follow()
    const cls = this.getAttribute('theme-class') || 'dark'
    const mirror = () => document.documentElement.classList.toggle(cls, doc.documentElement.classList.contains(cls))
    this.themeObserver?.disconnect()
    this.themeObserver = new MutationObserver(mirror)
    this.themeObserver.observe(doc.documentElement, { attributes: true, attributeFilter: ['class'] })
    mirror()
  }

  private followFrame(win: Window): void {
    if (this.state.size === 'desktop') return
    const url = outerFromFrame(new URL(win.location.href), this.state)
    if (url.href === location.href) return
    const go = this.dispatchEvent(
      new CustomEvent('proto-sizes:navigate', { detail: { url: url.href }, cancelable: true }),
    )
    if (go) history.replaceState(history.state, '', url)
  }
}

if (globalThis.customElements && !customElements.get('proto-sizes')) customElements.define('proto-sizes', ProtoSizes)
