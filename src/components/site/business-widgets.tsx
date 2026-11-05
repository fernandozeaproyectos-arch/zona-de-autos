import { useEffect, useRef, useState } from "react";
import { events, pageGroup, type InsightEvent } from "@/features/business/model";
import {
  sendInsight,
  preference,
  privacySignal,
  preferenceEvent,
  choosePrivacy,
} from "@/features/business/client";
import type { publicSlots } from "@/features/business/service.server";
import "./business.css";
export function AnalyticsTracker() {
  const viewId = useRef<string | undefined>(undefined);
  useEffect(() => {
    const page = pageGroup(window.location.pathname);
    if (!page) return;
    const view = () => {
      if (privacySignal()) {
        if (preference() === "granted") void choosePrivacy(false).catch(() => {});
        return;
      }
      if (preference() !== "granted") return;
      viewId.current ??= crypto.randomUUID();
      void sendInsight("page_view", page, viewId.current);
    };
    const action = (event: Event) => {
      if (!(event.target instanceof Element)) return;
      const target = event.target.closest("[data-insight]");
      if (!target) return;
      if (event.type === "click" && target.tagName === "FORM") return;
      const type = target.getAttribute("data-insight");
      if (type && events.includes(type as InsightEvent))
        void sendInsight(type as InsightEvent, page);
    };
    view();
    window.addEventListener(preferenceEvent, view);
    window.addEventListener("storage", view);
    document.addEventListener("click", action);
    document.addEventListener("submit", action);
    return () => {
      window.removeEventListener(preferenceEvent, view);
      window.removeEventListener("storage", view);
      document.removeEventListener("click", action);
      document.removeEventListener("submit", action);
    };
  }, []);
  return null;
}
export function AdSlot({ slot }: { slot: "home-banner" | "article-footer" }) {
  const [placement, setPlacement] = useState<
    Awaited<ReturnType<typeof publicSlots>>[number] | null
  >(null);
  useEffect(() => {
    let current = true;
    const abort = new AbortController();
    void fetch("/api/business/slots", { signal: abort.signal })
      .then(async (r) => {
        if (!r.ok) return;
        const data = await r.json();
        if (current)
          setPlacement(data.placements.find((p: { slot: string }) => p.slot === slot) ?? null);
      })
      .catch(() => {});
    return () => {
      current = false;
      abort.abort();
    };
  }, [slot]);
  return (
    <aside className="site-container reserved-ad" aria-label="Publicidad" data-ad-slot={slot}>
      <span className="ad-label">Publicidad</span>
      {placement ? (
        <div className="reserved-ad-copy" key={placement.id}>
          <p>Patrocinador: {placement.sponsor}</p>
          <strong>{placement.title}</strong>
          <p>{placement.body}</p>
          <a
            href={placement.url}
            target="_blank"
            rel="sponsored nofollow noopener noreferrer"
            referrerPolicy="no-referrer"
            data-insight="ad_click"
          >
            Visitar al anunciante <span className="visually-hidden">(sitio externo)</span>
          </a>
        </div>
      ) : (
        <div className="reserved-ad-copy" key="reserved">
          <p>Espacio publicitario reservado</p>
          <a href="/comercial">Información comercial</a>
        </div>
      )}
    </aside>
  );
}
