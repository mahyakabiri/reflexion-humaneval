import { useRef } from "react";
import { motion, useScroll, useTransform } from "motion/react";
import { meta } from "../data/report";
import { usePrefersReducedMotion } from "../hooks/usePrefersReducedMotion";

export function Hero() {
	const ref = useRef<HTMLDivElement>(null);
	const reducedMotion = usePrefersReducedMotion();
	const { scrollYProgress } = useScroll({
		target: ref,
		offset: ["start start", "end start"],
	});

	const opacity = useTransform(scrollYProgress, [0, 0.8], [1, 0]);
	const y = useTransform(scrollYProgress, [0, 1], [0, reducedMotion ? 0 : 120]);
	const hintOpacity = useTransform(scrollYProgress, [0, 0.15], [1, 0]);

	return (
		<section
			id="hero"
			ref={ref}
			className="relative flex h-[100svh] min-h-[560px] flex-col items-center justify-center overflow-hidden px-6 text-center"
		>
			<motion.div
				style={reducedMotion ? undefined : { opacity, y }}
				className="flex max-w-3xl flex-col items-center gap-6"
			>
				<p
					className="font-mono text-xs uppercase tracking-[0.25em]"
					style={{ color: "var(--c-accent)" }}
				>
					A reproduction study
				</p>
				<h1
					className="font-display text-[clamp(2.4rem,5vw,4.6rem)] font-medium leading-[1.05]"
					style={{ color: "var(--c-ink)" }}
				>
					{meta.title}
					<br />
					<span style={{ color: "var(--c-ink-dim)" }}>{meta.subtitle}</span>
				</h1>

				<div className="flex flex-col items-center gap-2">
					<p
						className="font-mono text-xs"
						style={{ color: "var(--c-ink-dim)" }}
					>
						{meta.author} · {meta.course}
					</p>
					<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 font-mono text-xs">
						<a
							href={meta.repo}
							target="_blank"
							rel="noreferrer"
							className="focus-ring underline underline-offset-4"
							style={{ color: "var(--c-accent)" }}
						>
							Code &amp; traces on GitHub
						</a>
						<span aria-hidden="true" style={{ color: "var(--c-line)" }}>
							/
						</span>
						<a
							href={meta.reportUrl}
							target="_blank"
							rel="noreferrer"
							className="focus-ring underline underline-offset-4"
							style={{ color: "var(--c-accent)" }}
						>
							Read the original report
						</a>
					</div>
				</div>

				<p
					className="max-w-xl text-balance text-lg leading-relaxed"
					style={{ color: "var(--c-ink-dim)" }}
				>
					{meta.takeaway}
				</p>
			</motion.div>

			<motion.div
				style={reducedMotion ? undefined : { opacity: hintOpacity }}
				className="absolute bottom-10 flex flex-col items-center gap-2"
				aria-hidden="true"
			>
				<span
					className="font-mono text-[11px] uppercase tracking-widest"
					style={{ color: "var(--c-ink-dim)" }}
				>
					Scroll
				</span>
				<motion.svg
					width="16"
					height="24"
					viewBox="0 0 16 24"
					animate={reducedMotion ? undefined : { y: [0, 6, 0] }}
					transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
				>
					<path
						d="M8 2 V20 M2 14 L8 20 L14 14"
						stroke="var(--c-ink-dim)"
						strokeWidth={1.5}
						fill="none"
						strokeLinecap="round"
						strokeLinejoin="round"
					/>
				</motion.svg>
			</motion.div>
		</section>
	);
}
