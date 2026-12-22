// Copyright 2026 The Lynx Authors. All rights reserved.
// Licensed under the Apache License Version 2.0 that can be found in the
// LICENSE file in the root directory of this source tree.

import '../../../../apps/examples/Draggable/WithBounds/index.css'
import { append, view } from '../../ui-sdk/elements.js'
import { example } from '../../ui-sdk/example.js'
import { createDraggable } from '../index.js'

example(root => {
  __SetClasses(root, 'container lunaris-dark')
  const drag = createDraggable({
    className: 'draggable',
    resetOnEnd: true,
    bounds: { left: -100, top: -100, right: 100, bottom: 100 },
  })
  append(root, view('draggable-area', drag.element))
  return drag
})
