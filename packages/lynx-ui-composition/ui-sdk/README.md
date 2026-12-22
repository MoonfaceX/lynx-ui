# ui-sdk

The [ui-sdk entry](index.js) exports small, composable controllers for the LynXML main thread. Each factory takes native nodes and options, keeps state per instance, and releases its own resources on `destroy()`. The caller owns the nodes and decides when to open or close the component.

## Position a menu outside a scroller

Use a detached wrapper for `panel` and put the menu content inside it. The wrapper receives positioning styles, leaving the content free to animate independently.

```js
import { createLayer, createPositioner } from './index.js'

function mountMenu(parent, trigger, panel) {
  const layer = createLayer(parent, { element: panel, portal: true, level: 4 })
  const positioner = createPositioner({
    anchor: trigger,
    floating: panel,
    placement: 'bottom-start',
    gap: 12,
  })

  layer.mount()
  LynxRuntime.flushElementTree()

  return {
    onScroll: positioner.remeasure,
    destroy() {
      positioner.destroy()
      layer.destroy()
      LynxRuntime.flushElementTree()
    },
  }
}
```

Connect `onScroll` to the scroller that moves the trigger. Set the positioning mode before mounting so the first layout uses the intended render parent. The [Popover and Tooltip composition](anchor.js) also handles arrows, motion, taps and open/close callbacks.

## Ownership and lifecycle

- [createLayer](layer.js) owns attachment and sibling order. It mounts under the parent, the page (`portal: true`), or a specific host (`portal: host`). The caller flushes tree changes after batching styles and attachment.
- [createPositioner](positioner.js) measures the anchor and floating wrapper, resolves alignment and offsets, and commits measured positions. It uses viewport coordinates by default. For a wrapper nested under its anchor, use `fixed: false` for local coordinates. Use `fixToId` to position against an external node while keeping the local anchor as the coordinate origin.
- Call `update({ placement, gap, crossAxisOffset, enableRTL, autoAdjust })` with only the values that changed. The default placement is `bottom` with a 5 px gap. Use `autoAdjust: 'size'` to constrain the wrapper to available space. Fixed panels stay within the viewport.
- `remeasure()` refreshes geometry. A missing external ID or exhausted retries hide the panel while preserving the open request. A later successful measurement restores it. Check `isPositioned()` before handling taps. `measureFloating(callback)` drops replies that belong to an old placement.
- To play an exit animation, pause positioning with `update({ enabled: false })`. The last frame stays intact until the caller unmounts the layer. Resume with `update({ enabled: true })`. On teardown, destroy the positioner before the layer.

## Adding a controller

Keep each controller independently usable. Export it from [index.js](index.js), register its standalone entry in [build.mjs](../build.mjs), and test its built script in the [main-thread test runtime](../__tests__/runtime.mjs). The scripts `dist/layer.js` and `dist/positioner.js` expose the same factories as the source entry.
