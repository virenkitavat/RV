import { useMemo } from 'react';

/** animated film grain + gate weave; intensity via the --grain CSS variable */
export default function FilmGrain() {
  const url = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 220;
    const g = c.getContext('2d');
    const img = g.createImageData(220, 220);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = Math.random() * 255;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v;
      img.data[i + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    return c.toDataURL('image/png');
  }, []);
  return (
    <div className="fx-layer" aria-hidden="true">
      <div className="fx-grain" style={{ backgroundImage: `url(${url})` }} />
      <div className="fx-vignette" />
    </div>
  );
}
