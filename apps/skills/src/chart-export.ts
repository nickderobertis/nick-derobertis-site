/** The file the toolbar's download saves the chart as. */
export const PNG_NAME = "skills-chart.png";
/** The PNG's width and height in pixels: twice the chart's own units, for a crisp image. */
const PNG_SIZE = 1000;

/**
 * The chart as a standalone SVG document: everything it draws, with the parts
 * only a visitor's browser needs (the keyboard focus ring) left out, and the
 * font its labels are written in carried over from the page.
 */
export function standaloneSvg(svg: SVGSVGElement) {
  // cloneNode is typed as returning a plain Node; a deep clone of an <svg> is one.
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelectorAll("[data-export='skip']").forEach((element) => {
    element.remove();
  });
  copy.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  copy.setAttribute("width", String(PNG_SIZE));
  copy.setAttribute("height", String(PNG_SIZE));
  copy.setAttribute("font-family", getComputedStyle(svg).fontFamily);
  return new XMLSerializer().serializeToString(copy);
}

/**
 * Draws the chart onto an off-page canvas on a white ground, as the live
 * chart's own "Download plot as a png" does, and resolves with the PNG. The
 * canvas is never attached to the page.
 */
export function chartPng(svg: SVGSVGElement): Promise<Blob> {
  const source = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(standaloneSvg(svg))}`;
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onerror = () => reject(new Error("The chart could not be drawn"));
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = PNG_SIZE;
      canvas.height = PNG_SIZE;
      const context = canvas.getContext("2d");
      if (!context) {
        reject(new Error("The chart could not be drawn"));
        return;
      }
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, PNG_SIZE, PNG_SIZE);
      context.drawImage(image, 0, 0, PNG_SIZE, PNG_SIZE);
      canvas.toBlob(
        (blob) =>
          blob
            ? resolve(blob)
            : reject(new Error("The chart could not be drawn")),
        "image/png",
      );
    };
    image.src = source;
  });
}

/** Saves the chart as a PNG through the browser's own download. */
export function downloadPng(svg: SVGSVGElement) {
  return chartPng(svg).then((blob) => {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = PNG_NAME;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}
