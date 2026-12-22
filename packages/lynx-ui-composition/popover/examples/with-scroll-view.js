// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import '../../../../apps/examples/Popover/shared/OptionsMenu/index.css'
import '../../../../apps/examples/Popover/shared/EllipsisIcon/index.css'
import '../../../../apps/examples/Popover/shared/base.css'
import '../../../../apps/examples/Popover/WithScrollView/index.css'
import { anchorSlot, menuContent, openMenu } from './shared/demo.js'
import { disposeTogether } from '../../examples/shared/demo.js'
import { createScrollView } from '../../scroll-view/index.js'
import { append, view } from '../../ui-sdk/elements.js'
import { example } from '../../ui-sdk/example.js'

example(root => {
  const slot = anchorSlot()
  const scroll = createScrollView({
    className: 'scroll-view',
    content: view('scroll-view-content', slot),
    onScroll: () => {
      if (menu.isOpen()) menu.remeasure()
    },
  })
  append(root, scroll.element)
  // Keep the theme on the menu without inheriting the scroller's clipping.
  const menu = openMenu(slot, menuContent(), { portal: root, level: 1000 })
  return disposeTogether(scroll, menu)
})
