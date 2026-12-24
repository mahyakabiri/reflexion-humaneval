import { useEffect, useRef, type CSSProperties } from "react";
import { useInView, useMotionValue, animate } from "motion/react";
import { usePrefersReducedMotion } from "../../hooks/usePrefersReducedMotion";

interface CountUpProps {
  value: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  duration?: number;
  delay?: number;
  className?: string;
  style?: CSSProperties;
}

/**
 * Counts up to `value` once it scrolls into view. Writes the formatted
 * number straight into the DOM on every animation frame via a motion
 * value instead of calling setState, so the count-up never triggers a
 * React re-render while it runs.
 */
export function CountUp({
  value,
  decimals = 1,
  prefix = "",
  suffix = "",
  duration = 1.4,
  delay = 0,
  className,
  style,
}: CountUpProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const reducedMotion = usePrefersReducedMotion();
  const motionValue = useMotionValue(0);

  const format = (n: number) => `${prefix}${n.toFixed(decimals)}${suffix}`;

  useEffect(() => {
    const node = ref.current;
    if (!node) return;

    if (reducedMotion) {
      node.textContent = format(value);
      return;
    }

    if (!inView) {
      node.textContent = format(0);
      return;
    }

    const controls = animate(motionValue, value, {
      duration,
      delay,
      ease: "easeOut",
      onUpdate: (latest) => {
        node.textContent = format(latest);
      },
    });

    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, reducedMotion, value]);

  return (
    <span ref={ref} className={className} style={style}>
      {format(0)}
    </span>
  );
}
