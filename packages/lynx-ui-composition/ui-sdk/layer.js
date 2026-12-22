// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import { append } from './elements.js'

// Standalone scripts share the native tree, but each bundles its own helpers.
const levelAttribute = 'data-lynx-ui-layer-level'

// Own the attachment of one detached subtree. The caller batches and flushes
// the tree changes together with its positioning or transition styles.
export function createLayer(parent, { element, level, portal }) {
  // Capture the destination once so exit and teardown use the original page.
  const target = portal === true ? __GetPageElement() : portal || parent
  let mounted = false
  let destroyed = false

  function mount() {
    if (destroyed || mounted) return
    let before
    if (level != null) {
      __AddInlineStyle(element, 'z-index', level)
      __SetAttribute(element, levelAttribute, level)
      // Keep tree order consistent on hosts that paint in insertion order.
      before = __GetChildren(target).find(child => {
        const other = __GetAttributeByName(child, levelAttribute)
        return other != null && other > level
      })
    }
    if (before) __InsertElementBefore(target, element, before)
    else append(target, element)
    mounted = true
  }

  function unmount() {
    if (!mounted) return
    __RemoveElement(target, element)
    if (level != null) __SetAttribute(element, levelAttribute, undefined)
    mounted = false
  }

  return {
    element,
    mount,
    unmount,
    isMounted: () => mounted,
    destroy() {
      destroyed = true
      unmount()
    },
  }
}
