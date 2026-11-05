import { useState } from "react";
import type { PublicMedia } from "@/features/magazine/model";
import { embedSource } from "@/features/community/media";
export function ConsentVideo({ asset }: { asset: PublicMedia }) {
  const [accepted, setAccepted] = useState(false),
    embed = embedSource(asset.mimeType, asset.url),
    isEmbed = ["video/youtube", "video/vimeo"].includes(asset.mimeType);
  if (isEmbed && !embed) return <p>Video no disponible: revisa el registro editorial.</p>;
  const provider = embed?.provider ?? new URL(asset.url).hostname;
  return (
    <div className="consent-video">
      {accepted ? (
        <>
          {embed ? (
            <iframe
              title={asset.alt}
              src={embed.src}
              loading="lazy"
              referrerPolicy="no-referrer"
              sandbox="allow-scripts allow-same-origin allow-presentation"
              allow="fullscreen; picture-in-picture"
              allowFullScreen
            />
          ) : (
            <video controls preload="none" aria-label={asset.alt} crossOrigin="anonymous">
              <source src={asset.url} type={asset.mimeType} />
              {asset.captionsUrl && (
                <track
                  kind="captions"
                  src={asset.captionsUrl}
                  srcLang="es"
                  label="Español"
                  default
                />
              )}
              Tu navegador no puede reproducir este video.
            </video>
          )}
          <button type="button" onClick={() => setAccepted(false)}>
            Retirar permiso y cerrar video
          </button>
          <p>
            Al cerrar se detienen nuevas solicitudes de este reproductor; no se borran datos que el
            proveedor ya recibió.
          </p>
        </>
      ) : (
        <div className="video-permission">
          <p>
            Video externo: {asset.alt}. Al cargarlo, {provider} recibirá tu dirección IP y datos del
            navegador y puede usar cookies. El permiso se aplica solo a este reproductor y no se
            recuerda al recargar.
          </p>
          {embed && (
            <a href={embed.privacy} rel="noopener noreferrer" target="_blank">
              Privacidad de {embed.provider}
            </a>
          )}
          <button type="button" onClick={() => setAccepted(true)} data-insight="video_consent">
            Permitir y cargar video
          </button>
        </div>
      )}
    </div>
  );
}
