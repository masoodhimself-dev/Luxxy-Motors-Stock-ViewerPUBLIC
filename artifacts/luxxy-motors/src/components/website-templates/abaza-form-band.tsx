import type { ReactNode } from "react";
import { AbazaSymbol } from "./abaza-assets";

export function AbazaFormBand({
  title,
  children,
  id,
}: {
  title: string;
  children: ReactNode;
  id?: string;
}) {
  return (
    <section className="l-form__outer az-form-band" id={id}>
      <div className="l-form">
        <div className="l-node-page--full__form">
          <h2 className="az-heading">
            <AbazaSymbol name="mail" /> {title}
          </h2>
          {children}
        </div>
      </div>
    </section>
  );
}
