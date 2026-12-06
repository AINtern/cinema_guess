"use client";

import { useState } from "react";

type Props = {
  src: string;
  title: string;
  intensity: "off" | "low" | "standard";
  revealed: boolean;
};

function sampleLight(image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  canvas.width = 24;
  canvas.height = 12;
  const context = canvas.getContext("2d");
  if (!context) return null;

  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
  const gradients = [];
  for (let row = 0; row < 2; row++) {
    for (let column = 0; column < 3; column++) {
      let red = 0, green = 0, blue = 0, weight = 0;
      for (let y = row * 6; y < (row + 1) * 6; y++) {
        for (let x = column * 8; x < (column + 1) * 8; x++) {
          const i = (y * 24 + x) * 4;
          const brightness = Math.max(data[i], data[i + 1], data[i + 2]);
          const saturation = brightness - Math.min(data[i], data[i + 1], data[i + 2]);
          const contribution = (brightness / 255) ** 1.55 * (1 + saturation / 255);
          red += data[i] * contribution;
          green += data[i + 1] * contribution;
          blue += data[i + 2] * contribution;
          weight += contribution;
        }
      }
      // Boost light sources while preserving the darkness of unlit regions.
      const rgb = [red, green, blue].map((value) => {
        const channel = value / Math.max(weight, 1) / 255;
        return Math.round(Math.min(255, channel ** .73 * 285));
      }).join(" ");
      gradients.push(`radial-gradient(ellipse 32% 49% at ${[15, 50, 85][column]}% ${[31, 69][row]}%, rgb(${rgb} / .74), rgb(${rgb} / .32) 48%, transparent 92%)`);
    }
  }
  return gradients.join(", ");
}

export function AmbientFrame({ src, title, intensity, revealed }: Props) {
  const [light, setLight] = useState<{ front: number; layers: (string | null)[] }>({
    front: 0,
    layers: [null, null],
  });
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);

  function showLight(background: string | null) {
    setLight(({ front, layers }) => {
      if (layers[front] === background) return { front, layers };
      return { front: 1 - front, layers: front === 0 ? [layers[0], background] : [background, layers[1]] };
    });
  }

  return (
    <div className="frame-stage" data-revealed={revealed}>
      <div className="ambilight" data-intensity={intensity} aria-hidden="true">
        {light.layers.map((background, index) => (
          <div
            key={index}
            className="ambilight-layer"
            style={{ backgroundImage: background ?? undefined, opacity: index === light.front ? 1 : 0 }}
          />
        ))}
      </div>
      <div className="game-frame" aria-busy={loadedSrc !== src && failedSrc !== src}>
        {failedSrc === src ? (
          <div className="frame-fallback">
            <p role="status">Кадр не загрузился</p>
            <button type="button" className="button secondary" onClick={() => setFailedSrc(null)}>Загрузить снова</button>
          </div>
        ) : (
          // A same-origin source lets Canvas sample the actual image without a second request.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            key={src}
            src={src}
            alt={`Кадр из фильма «${title}»`}
            data-ready={loadedSrc === src}
            onLoad={(event) => {
              setLoadedSrc(src);
              try {
                showLight(sampleLight(event.currentTarget));
              } catch {
                showLight(null);
              }
            }}
            onError={() => {
              setFailedSrc(src);
              setLoadedSrc(null);
              showLight(null);
            }}
          />
        )}
      </div>
    </div>
  );
}
