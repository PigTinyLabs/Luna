export const SLIDE_VARIANTS = {
  enter: (direction: number) => ({
    x: direction > 0 ? '-100%' : '100%',
    opacity: 0.5,
    scale: 0.9,
  }),
  center: {
    zIndex: 1,
    x: '0%',
    opacity: 1,
    scale: 1,
  },
  exit: (direction: number) => ({
    zIndex: 0,
    x: direction > 0 ? '100%' : '-100%',
    opacity: 0.5,
    scale: 0.9,
  }),
};
