import { Reveal, RevealItem } from "../components/motion/Reveal";
import { conclusion, limitations, meta } from "../data/report";

export function Conclusion() {
  return (
    <section id="conclusion" className="mx-auto max-w-4xl px-6 py-24 md:py-32">
      <Reveal>
        <p className="mb-3 font-mono text-xs uppercase tracking-widest" style={{ color: "var(--c-accent)" }}>
          Conclusion
        </p>
        <h2 className="font-display text-3xl font-medium leading-tight md:text-4xl">
          What this reproduction found
        </h2>
        <p className="mt-5 text-lg leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
          {conclusion.body}
        </p>
      </Reveal>

      <Reveal stagger className="mt-14">
        <RevealItem>
          <h3 className="font-display text-xl font-medium">If you take one thing from this</h3>
        </RevealItem>
        <ol className="mt-5 flex flex-col gap-5">
          {conclusion.recommendations.map((rec, i) => (
            <RevealItem key={i}>
              <li className="flex gap-4 border-t pt-5" style={{ borderColor: "var(--c-line)" }}>
                <span className="font-display text-2xl" style={{ color: "var(--c-accent)" }}>
                  {String(i + 1).padStart(2, "0")}
                </span>
                <p className="text-base leading-relaxed" style={{ color: "var(--c-ink)" }}>
                  {rec}
                </p>
              </li>
            </RevealItem>
          ))}
        </ol>
      </Reveal>

      <Reveal className="mt-14 rounded-2xl border p-6" style={{ borderColor: "var(--c-line)" }}>
        <h3 className="font-mono text-xs uppercase tracking-widest" style={{ color: "var(--c-ink-dim)" }}>
          Limitations
        </h3>
        <dl className="mt-4 flex flex-col gap-4">
          {limitations.map((item) => (
            <div key={item.title}>
              <dt className="text-sm font-semibold" style={{ color: "var(--c-ink)" }}>
                {item.title}
              </dt>
              <dd className="mt-1 text-sm leading-relaxed" style={{ color: "var(--c-ink-dim)" }}>
                {item.body}
              </dd>
            </div>
          ))}
        </dl>
      </Reveal>

      <Reveal className="mt-16 flex flex-col items-center gap-2 text-center">
        <p className="font-mono text-xs" style={{ color: "var(--c-ink-dim)" }}>
          {meta.author} · {meta.course}
        </p>
        <a href={meta.repo} className="focus-ring font-mono text-xs underline" style={{ color: "var(--c-accent)" }}>
          {meta.repo.replace("https://", "")}
        </a>
      </Reveal>
    </section>
  );
}
