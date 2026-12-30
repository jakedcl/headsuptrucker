"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { HeightForm } from "./height-form";
import { FOOTER_DISCLAIMER } from "@/lib/disclaimer";
import metadata from "../../public/data/metadata.json";
import { formatStateRefreshLine } from "@/lib/source-freshness";

export function StartScreen() {
  const router = useRouter();
  const [commercial, setCommercial] = useState(false);
  const stateRefreshLine = formatStateRefreshLine(metadata.sourceLastUpdated);
  return <main className="start-screen">
    <section className="start-main">
      <h1>Low bridge<br /><span>clearances</span></h1>
      <p className="start-description">Posted heights on a map — not a GPS.</p>
      <HeightForm
        showCommercial
        commercial={commercial}
        onCommercialChange={setCommercial}
        onSubmit={height => {
          const params = new URLSearchParams({ height: String(height) });
          if (commercial) params.set("commercial", "1");
          router.push(`/map?${params}`);
        }}
      />
      <p className="height-tip">Measure to the highest point. Up to 13′6″.</p>
    </section>
    <section className="start-guide" aria-label="How clearance warnings work">
      <div className="example-posting"><span>Low clearance</span><strong>8′ 11″</strong><span className="posting-arrow" aria-hidden="true">↕</span></div>
      <div className="guide-caption">
        <h2>One inch<br />makes a difference</h2>
      </div>
    </section>
    <footer className="start-footer">
      <span>NYSDOT · CTDOT · NJDOT · OpenStreetMap</span>
      <a className="footer-mark" href="https://dcldev.com" target="_blank" rel="noopener noreferrer" aria-label="Site by DCL Dev">
        <Image src="/by-dcldev.png" alt="" width={70} height={50} />
      </a>
      <span className="start-footer-disclaimer">
        Agency layers refresh weekly
        {stateRefreshLine ? ` (${stateRefreshLine}).` : ` (latest snapshot ${metadata.retrievedAt.slice(0, 10)}).`}{" "}
        {FOOTER_DISCLAIMER}
      </span>
    </footer>
  </main>;
}
