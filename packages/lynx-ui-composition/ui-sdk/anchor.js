// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import {
  append,
  attributes,
  detail,
  flush,
  listen,
  styled,
  view,
} from './elements.js'
import { motion, spring } from './motion.js'

import { createLayer, createPositioner } from './index.js'

function paintArrow(arrow, side, size, color) {
  const edges = {
    top: 'left:50%;top:100%',
    right: 'top:50%;right:100%',
    bottom: 'left:50%;bottom:100%',
    left: 'top:50%;left:100%',
  }
  const colors = Object.keys(edges).map(edge =>
    edge === side ? color : 'transparent'
  )
  const margin = side === 'top' || side === 'bottom' ? 'left' : 'top'
  styled(
    arrow,
    'position:absolute;width:0;height:0;' + edges[side] + ';margin-' + margin
      + ':-' + size + 'px;border-style:solid;border-width:' + size
      + 'px;border-color:' + colors.join(' '),
  )
}

export function anchor(parent, options) {
  const page = __GetPageElement()
  const root = attributes(view(''), { flatten: false })
  // Take the arrow out of flow before the first content measurement.
  const arrow = styled(view(options.arrowClass), 'position:absolute')
  const bubble = attributes(view('', arrow), { flatten: false })
  styled(bubble, 'width:max-content;overflow:visible')
  const { portal, level } = options
  const layer = createLayer(root, { element: bubble, portal, level })
  append(parent, root)
  let props = { show: false }
  let destroyed = false
  const positioner = createPositioner({
    anchor: root,
    floating: bubble,
    enabled: false,
  })
  const animation = options.motion && motion([0], ([progress]) => {
    const { target = props.content, initialScale = .8 } = options.motion
    if (!target) return
    __AddInlineStyle(
      target,
      'opacity',
      String(Math.max(0, Math.min(1, progress))),
    )
    __AddInlineStyle(
      target,
      'transform',
      'scale(' + (initialScale + (1 - initialScale) * progress) + ')',
    )
  })

  function styleArrow() {
    const { position: side = 'bottom', arrowSize = 0, arrowColor, arrowClass } =
      props
    __SetClasses(arrow, arrowClass ?? '')
    if (props.arrowClass && side === 'bottom') {
      styled(
        arrow,
        'position:absolute;left:50%;bottom:100%;margin-left:-' + arrowSize
          + 'px;transform:rotate(180deg)',
      )
    } else paintArrow(arrow, side, arrowSize, arrowColor ?? 'transparent')
  }
  const stop = listen(page, 'tap', event => {
    if (!positioner.isPositioned()) return
    const uid = event.target?.uid
    if (!Number.isFinite(uid)) {
      const { x, y } = detail(event)
      if (!Number.isFinite(x) || !Number.isFinite(y)) return
      positioner.measureFloating(rect => {
        if (
          x >= rect.left && x <= rect.left + rect.width && y >= rect.top
          && y <= rect.top + rect.height
        ) props.onTooltipClicked?.()
        else props.onOutsideClicked?.()
      })
      return
    }
    let node = __GetElementByUniqueID(uid)
    while (node) {
      const id = __GetElementUniqueID(node)
      if (id === __GetElementUniqueID(bubble)) {
        return props.onTooltipClicked?.()
      }
      if (
        id === __GetElementUniqueID(root)
        || (props.trigger && id === __GetElementUniqueID(props.trigger))
        || (props.fixToId
          && __GetID(node) === props.fixToId.replace(/^#/, ''))
      ) return
      node = __GetParent(node)
    }
    props.onOutsideClicked?.()
  }, { capture: true })
  function update(changes) {
    if (destroyed) return
    const prev = props
    props = { ...prev, ...changes }
    if (portal) props.fixed = true
    if (changes.placement) {
      const [side, alignment] = changes.placement.split('-')
      props.position = side
      props.alignment = alignment
    }
    styleArrow()
    // A distinct anchor participates in layout. Its trigger stays in the
    // caller's tree and only handles the toggle gesture.
    const previous = prev.anchor ?? prev.trigger
    const target = props.anchor ?? props.trigger
    const changed = previous !== target || prev.fixToId !== props.fixToId
    if (changed) {
      if (previous && !prev.fixToId) __RemoveElement(root, previous)
      if (!props.fixToId) append(root, target)
      styled(
        root,
        props.fixToId
          ? 'position:fixed;top:0;left:0;width:100%;height:0;overflow:visible'
          : 'position:relative;width:fit-content;overflow:visible;flex-shrink:0',
      )
    }
    if (prev.content !== props.content) {
      if (prev.content) __RemoveElement(bubble, prev.content)
      append(bubble, props.content)
    }
    const reset = changed || props.content !== prev.content
      || props.fixed !== prev.fixed
    const side = props.position ?? 'bottom'
    positioner.update({
      enabled: props.show,
      fixed: !!props.fixed,
      fixToId: props.fixToId,
      placement: props.alignment ? side + '-' + props.alignment : side,
      gap: (props.gap ?? 5) + (props.arrowSize ?? 0),
      crossAxisOffset: props.crossAxisOffset,
      enableRTL: props.enableRTL,
      autoAdjust: props.autoAdjust,
    }, reset)
    if (props.show === prev.show && !reset) return
    if (props.show) {
      layer.mount()
      if (!prev.show && animation) {
        animation.set(animation.read())
        animation.set([1], 420, t => spring(t * .42, options.motion))
      }
    } else if (prev.show) {
      if (animation) {
        animation.set([0], 200, t => t * t, () => {
          if (destroyed || props.show) return
          layer.unmount()
          flush()
        })
      } else layer.unmount()
    }
    flush()
    if (props.show !== prev.show) {
      if (props.show) props.onOpen?.()
      else props.onClose?.()
    }
  }
  update(options)
  return {
    element: root,
    update,
    show: () => update({ show: true }),
    hide: () => update({ show: false }),
    toggle: () => update({ show: !props.show }),
    isOpen: () => !destroyed && props.show,
    remeasure: positioner.remeasure,
    destroy() {
      if (destroyed) return
      destroyed = true
      animation?.stop()
      stop()
      positioner.destroy()
      const target = props.anchor ?? props.trigger
      if (target && !props.fixToId) __RemoveElement(root, target)
      if (props.content) __RemoveElement(bubble, props.content)
      layer.destroy()
      __RemoveElement(parent, root)
      flush()
    },
  }
}
