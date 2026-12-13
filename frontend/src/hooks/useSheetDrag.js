"use client";

import { useDragControls } from "framer-motion";

// Only the handle initiates a drag so lists and text inputs keep native scrolling.
export function useSheetDrag(close) {
  const controls = useDragControls();
  return {
    panel: {
      drag: "y",
      dragControls: controls,
      dragListener: false,
      dragMomentum: false,
      dragConstraints: { top: 0, bottom: 0 },
      dragElastic: { top: 0, bottom: 0.75 },
      onDragEnd: (_, { offset, velocity }) => {
        if (offset.y > 90 || (offset.y > 24 && velocity.y > 550)) close();
      },
    },
    handle: {
      onPointerDown: event => controls.start(event),
      className: "sm:hidden w-full py-3 flex justify-center touch-none cursor-grab shrink-0",
    },
  };
}
