import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export function AbazaVehicleSections({
  sections,
}: {
  sections: { label: string; body: ReactNode }[];
}) {
  const [active, setActive] = useState(0),
    [mobile, setMobile] = useState(
      () => window.matchMedia("(max-width: 700px)").matches,
    );
  const buttons = useRef<(HTMLButtonElement | null)[]>([]),
    id = useId();
  useEffect(() => {
    const media = window.matchMedia("(max-width: 700px)");
    const resize = () => {
      setMobile(media.matches);
      setActive((previous) => Math.max(0, previous));
    };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  return (
    <section className="az-record" aria-label="Vehicle information">
      {!mobile && (
        <div role="tablist" aria-label="About this car">
          {sections.map(({ label }, i) => (
            <button
              type="button"
              id={id + "-label-" + i}
              key={label}
              role="tab"
              ref={(el) => {
                buttons.current[i] = el;
              }}
              aria-controls={id + "-panel-" + i}
              aria-selected={active === i}
              tabIndex={active === i ? 0 : -1}
              onClick={() => setActive(i)}
              onKeyDown={(e) => {
                const next =
                  e.key === "ArrowRight"
                    ? (i + 1) % sections.length
                    : e.key === "ArrowLeft"
                      ? (i + sections.length - 1) % sections.length
                      : e.key === "Home"
                        ? 0
                        : e.key === "End"
                          ? sections.length - 1
                          : null;
                if (next !== null) {
                  e.preventDefault();
                  setActive(next);
                  buttons.current[next]?.focus();
                }
              }}
            >
              {label}
            </button>
          ))}
        </div>
      )}
      {sections.map(({ label, body }, i) => (
        <div key={label}>
          {mobile && (
            <h2>
              <button
                type="button"
                id={id + "-label-" + i}
                aria-expanded={active === i}
                aria-controls={id + "-panel-" + i}
                onClick={() => setActive(active === i ? -1 : i)}
              >
                {label}
                <span aria-hidden="true">{active === i ? "−" : "+"}</span>
              </button>
            </h2>
          )}
          <div
            className="az-record-panel"
            id={id + "-panel-" + i}
            role={mobile ? "region" : "tabpanel"}
            aria-labelledby={id + "-label-" + i}
            hidden={active !== i}
            tabIndex={mobile ? undefined : 0}
          >
            {body}
          </div>
        </div>
      ))}
    </section>
  );
}
