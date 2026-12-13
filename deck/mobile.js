// touch phones can be wider than 800 css pixels in landscape. keep the same
// asset set through rotations, including on ipads with a mouse attached.
export const mobile = typeof matchMedia === "function" &&
  (matchMedia("(pointer: coarse)").matches ||
    (navigator.maxTouchPoints > 1 && Math.min(screen.width, screen.height) <= 1024));
