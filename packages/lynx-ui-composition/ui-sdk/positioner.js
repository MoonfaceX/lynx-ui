// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import { detail, flush, listen, measure } from './elements.js'

function position(anchor, size, side, gap, fraction) {
  const { left, top, width, height } = anchor
  const centerX = left + (width - size.width) * fraction
  const centerY = top + (height - size.height) * fraction
  switch (side) {
    case 'top':
      return [centerX, top - size.height - gap]
    case 'left':
      return [left - size.width - gap, centerY]
    case 'right':
      return [left + width + gap, centerY]
    default:
      return [centerX, top + height + gap]
  }
}

// The aligned edge stays fixed when content is remeasured. A centered
// position can grow by twice the distance to the nearer viewport edge.
function available(start, length, limit, fraction) {
  const fixed = start + fraction * length
  const span = fraction === 0 ? limit - fixed : (fraction === 1
    ? fixed
    : 2 * Math.min(fixed, limit - fixed))
  return Math.max(0, Math.min(limit, span))
}

// Both nodes belong to the caller. In absolute mode the anchor is also
// the floating node's coordinate origin. A portal uses viewport coordinates.
export function createPositioner({ anchor, floating, ...options }) {
  const page = __GetPageElement()
  let props = { enabled: false, fixed: true }
  let side = 'bottom'
  let alignment
  let bounds, size, timer, origin
  let revision = 0
  let destroyed = false
  let placed = false

  function cancel() {
    revision++
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
  }
  function invalidatePlacement() {
    if (!placed) return
    placed = false
    __AddInlineStyle(floating, 'visibility', 'hidden')
    flush()
  }
  function place() {
    if (!props.enabled || !bounds?.width || !size?.width || !size.height) return
    cancel()
    const { gap = 5, crossAxisOffset = 0 } = props
    const vertical = side === 'top' || side === 'bottom'
    const mirror = vertical && props.enableRTL
    const fraction = alignment === 'start' ? 0 : (alignment === 'end' ? 1 : .5)
    const aligned = mirror ? 1 - fraction : fraction
    let [x, y] = position(bounds, size, side, gap, aligned)
    if (vertical) x += mirror ? -crossAxisOffset : crossAxisOffset
    else y += crossAxisOffset
    if (
      props.fixed || props.autoAdjust === 'shift' || props.autoAdjust === 'size'
    ) {
      const screen = LynxRuntime.getSystemInfo()
      if (screen?.pixelRatio) {
        const left = props.fixed ? 0 : origin?.left ?? 0
        const top = props.fixed ? 0 : origin?.top ?? 0
        const width = screen.pixelWidth / screen.pixelRatio
        const height = screen.pixelHeight / screen.pixelRatio
        if (props.autoAdjust === 'size') {
          const maxWidth = available(
            left + x,
            size.width,
            width,
            vertical ? aligned : Number(side === 'left'),
          )
          const maxHeight = available(
            top + y,
            size.height,
            height,
            vertical ? Number(side === 'top') : aligned,
          )
          __AddInlineStyle(floating, 'max-width', maxWidth + 'px')
          __AddInlineStyle(floating, 'max-height', maxHeight + 'px')
        }
        x = Math.max(-left, Math.min(x, -left + width - size.width))
        y = Math.max(-top, Math.min(y, -top + height - size.height))
      }
    }
    __AddInlineStyle(
      floating,
      'transform',
      'translate(' + x + 'px,' + y + 'px)',
    )
    if (!placed) __AddInlineStyle(floating, 'visibility', 'visible')
    placed = true
    flush()
  }
  // A retained node can reopen without another layoutchange. Bound native retries
  // and reject late callbacks if the trigger changes or the page closes.
  function retryMeasurement(attempt = 0) {
    if (destroyed || !props.enabled) return
    if (attempt >= 5) {
      cancel()
      invalidatePlacement()
      return
    }
    timer = setTimeout(() => retryMeasurement(attempt + 1), 250)
    measureMissing()
  }
  function measureMissing() {
    const token = ++revision
    if (!size) {
      measure(floating, rect => {
        if (token !== revision || size || !rect.width || !rect.height) return
        size = rect
        place()
      })
    }
    if (bounds) return
    if (!props.fixToId) {
      measure(anchor, rect => {
        if (token !== revision || bounds || !rect.width) return
        origin = rect
        bounds = props.fixed ? rect : { ...rect, left: 0, top: 0 }
        place()
      })
      return
    }
    const selector = '#' + props.fixToId.replace(/^#/, '')
    const target = __QuerySelector(page, selector, {})
    if (!target) return invalidatePlacement()
    const id = __GetElementUniqueID(target)
    measure(anchor, rootRect => {
      if (token !== revision) return
      origin = rootRect
      measure(target, rect => {
        if (token !== revision || !rect.width) return
        // The same ID may now refer to a different item in a recycled list.
        const current = __QuerySelector(page, selector, {})
        if (!current || __GetElementUniqueID(current) !== id) {
          return invalidatePlacement()
        }
        bounds = props.fixed ? rect : {
          ...rect,
          left: rect.left - origin.left,
          top: rect.top - origin.top,
        }
        place()
      })
    })
  }
  // layoutchange positions are parent-relative. Correct the initial
  // placement with viewport coordinates, including after a scroll.
  function measureOrigin() {
    const current = bounds
    measure(anchor, rect => {
      if (destroyed || current !== bounds || !props.enabled || !rect.width) {
        return
      }
      origin = rect
      place()
    })
  }
  function refreshAnchor() {
    bounds = null
    // A newer scroll measurement supersedes the old reply without extending
    // the retry window indefinitely when native measurements keep failing.
    if (timer !== undefined) return measureMissing()
    cancel()
    retryMeasurement()
  }
  const off = [
    listen(anchor, 'layoutchange', event => {
      if (props.fixToId || !detail(event).width) return
      if (props.fixed) {
        // The trigger's first layout can precede the rest of its ancestors.
        // Let the scheduled first read measure the completed page.
        if (props.enabled && placed) refreshAnchor()
        return
      }
      origin = detail(event)
      bounds = { ...origin, top: 0, left: 0 }
      place()
      if (
        props.enabled
        && (props.autoAdjust === 'shift' || props.autoAdjust === 'size')
      ) measureOrigin()
    }),
    listen(floating, 'layoutchange', event => {
      if (!props.enabled) return
      const next = detail(event)
      if (!next.width || !next.height) return
      if (next.width === size?.width && next.height === size?.height) return
      size = next
      place()
    }),
  ]
  function update(changes, reset = false) {
    if (destroyed) return
    const prev = props
    props = { ...prev, ...changes }
    if (props.placement !== prev.placement) {
      const parts = (props.placement ?? 'bottom').split('-')
      side = parts[0]
      alignment = parts[1]
    }
    if (prev.autoAdjust === 'size' && props.autoAdjust !== 'size') {
      __AddInlineStyle(floating, 'max-width', undefined)
      __AddInlineStyle(floating, 'max-height', undefined)
    }
    if (reset || prev.fixed !== props.fixed || prev.fixToId !== props.fixToId) {
      bounds = origin = null
    } else if (prev.enabled === props.enabled) {
      place()
      return
    }
    cancel()
    placed = false
    size = null
    // Leave the last painted frame intact for a caller-owned exit animation.
    if (!props.enabled) return
    if (props.fixToId || props.fixed) bounds = null
    else if (
      bounds && (props.autoAdjust === 'shift' || props.autoAdjust === 'size')
    ) {
      measureOrigin()
    }
    // Set the positioning mode before mounting. Switching during measurement
    // can leave Android with a pending insert into the old render parent.
    __AddInlineStyle(floating, 'position', props.fixed ? 'fixed' : 'absolute')
    __AddInlineStyle(floating, 'top', '0')
    __AddInlineStyle(floating, 'left', '0')
    __AddInlineStyle(floating, 'visibility', 'hidden')
    timer = setTimeout(retryMeasurement, 32)
  }
  update({ enabled: true, ...options })
  return {
    update,
    isPositioned: () => placed,
    remeasure() {
      if (destroyed || !props.enabled) return
      // Scroll events can arrive faster than the first layout. Keep its
      // deadline instead of postponing the first read until scrolling stops.
      if (!placed && timer !== undefined) return
      if (props.fixed && placed) return refreshAnchor()
      update({}, true)
      flush()
    },
    measureFloating(callback) {
      if (!placed) return
      const token = revision
      measure(floating, rect => {
        if (token === revision && placed) callback(rect)
      })
    },
    destroy() {
      if (destroyed) return
      destroyed = true
      placed = false
      cancel()
      off.forEach(stop => stop())
    },
  }
}
