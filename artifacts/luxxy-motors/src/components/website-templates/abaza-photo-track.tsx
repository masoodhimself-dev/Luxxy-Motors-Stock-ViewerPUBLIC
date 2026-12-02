import { useEffect, useLayoutEffect, useRef, type ReactNode } from "react";
import useEmblaCarousel from "embla-carousel-react";
import { AbazaSymbol } from "./abaza-assets";
import "./abaza-photo-track.css";

interface PhotoTrackProps {
  urls: string[];
  index: number;
  reducedMotion: boolean;
  onSelect: (index: number) => void;
  renderPhoto: (index: number) => ReactNode;
  onOpen?: (button: HTMLButtonElement) => void;
}

export function AbazaPhotoTrack({
  urls,
  index,
  reducedMotion,
  onSelect,
  renderPhoto,
  onOpen,
}: PhotoTrackProps) {
  const inline = Boolean(onOpen);
  const start = useRef(index);
  const [viewport, api] = useEmblaCarousel({
    align: "center",
    loop: true,
    duration: reducedMotion ? 0 : 15,
    startIndex: start.current,
    watchDrag: inline,
    watchFocus: false,
  });
  const current = useRef({ index, onSelect });
  useLayoutEffect(() => {
    current.current = { index, onSelect };
  }, [index, onSelect]);
  useLayoutEffect(() => {
    if (api && api.selectedScrollSnap() !== index)
      api.scrollTo(index, reducedMotion);
  }, [api, index, reducedMotion]);

  useEffect(() => {
    if (!api) return;
    const selected = () => {
      const target = api.selectedScrollSnap();
      if (current.current.index !== target) current.current.onSelect(target);
    };
    const restore = () => api.scrollTo(current.current.index, true);
    api.on("select", selected).on("reInit", restore);
    return () => {
      api.off("select", selected).off("reInit", restore);
    };
  }, [api]);

  return (
    <div
      className="az-carousel"
      data-peek={inline && urls.length > 2}
      data-fullscreen={!inline}
      role={inline ? "region" : undefined}
      aria-label={inline ? "Vehicle photographs" : undefined}
      onKeyDown={(event) => {
        if (!inline || !api || !["ArrowLeft", "ArrowRight"].includes(event.key))
          return;
        event.preventDefault();
        if (event.key === "ArrowLeft") api.scrollPrev(reducedMotion);
        else api.scrollNext(reducedMotion);
        if (
          event.target instanceof HTMLElement &&
          event.target.matches(".az-carousel-target")
        ) {
          api
            .slideNodes()
            [api.selectedScrollSnap()]?.querySelector("button")
            ?.focus({ preventScroll: true });
        }
      }}
    >
      <div className="az-carousel-window" ref={viewport}>
        <div className="az-carousel-track">
          {urls.map((url, position) => (
            <div
              className="az-carousel-slide"
              key={url}
              data-active={position === index}
            >
              {renderPhoto(position)}
              {onOpen && (
                <button
                  type="button"
                  className="az-carousel-target"
                  tabIndex={position === index ? 0 : -1}
                  aria-label={
                    position === index
                      ? "View gallery fullscreen"
                      : `Show photograph ${position + 1} of ${urls.length}`
                  }
                  onClick={(event) => {
                    if (position === index) onOpen(event.currentTarget);
                    else api?.scrollTo(position, reducedMotion);
                  }}
                />
              )}
            </div>
          ))}
        </div>
      </div>
      {inline && urls.length > 1 && (
        <div className="az-carousel-nav">
          <button
            type="button"
            aria-label="Previous photograph"
            onClick={() => api?.scrollPrev(reducedMotion)}
          >
            <AbazaSymbol name="previous" />
          </button>
          <button
            type="button"
            aria-label="Next photograph"
            onClick={() => api?.scrollNext(reducedMotion)}
          >
            <AbazaSymbol name="next" />
          </button>
        </div>
      )}
    </div>
  );
}
