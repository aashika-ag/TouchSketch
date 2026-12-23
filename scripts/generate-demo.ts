// Draws simple original SVG diagrams straight from the demo polygons.
import { writeFileSync, mkdirSync } from "node:fs";
import { DEMO_LESSONS, DEMO_COLORS } from "../shared/demo";

mkdirSync("public/demo", { recursive: true });
for (const lesson of Object.values(DEMO_LESSONS)) {
  const s = lesson.width / 100;
  const polys = lesson.parts
    .map((p) => {
      const pts = p.points.map(([x, y]) => `${(x * s).toFixed(1)},${(y * s).toFixed(1)}`).join(" ");
      return `  <polygon points="${pts}" fill="${DEMO_COLORS[p.id] ?? "#cccccc"}" stroke="#1b1b1b" stroke-width="5" stroke-linejoin="round"/>`;
    })
    .join("\n");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${lesson.width}" height="${lesson.height}" viewBox="0 0 ${lesson.width} ${lesson.height}" role="img" aria-label="${lesson.title}">
  <rect width="100%" height="100%" fill="#ffffff"/>
${polys}
</svg>
`;
  const file = lesson.imageUrl.replace("/demo/", "public/demo/");
  writeFileSync(file, svg);
  console.log("wrote", file);
}
