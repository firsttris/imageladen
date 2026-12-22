import type { ShowcaseId } from "./catalog.ts";
import { at, circle, drawing, gradient, line, path, rect, times } from "./svg.ts";

/** An icon's tile, 512 × 512: a rounded square with a gradient, and the motif cut to its shape */
const tile = (from: string, to: string, motif: string) =>
  drawing(
    512,
    512,
    `<defs>${gradient("tile", from, to)}<clipPath id="shape"><rect width="512" height="512" rx="116"/></clipPath></defs>
    <g clip-path="url(#shape)">${rect(0, 0, 512, 512, "url(#tile)")}${motif}</g>`,
  );

const ship = [
  circle(376, 128, 48, "#fde68a"),
  rect(248, 84, 14, 250, "#7c2d12"),
  path("M240 104Q120 190 112 300H240Z", "#fff"),
  path("M272 130Q372 206 384 300H272Z", "#fecaca"),
  path("M262 84L322 102L262 122Z", "#ef4444"),
  path("M84 326H428L382 412H138Z", "#9a3412"),
  path("M84 326H428L418 346H94Z", "#c2410c"),
  path("M0 398Q64 362 128 398T256 398T384 398T512 398V512H0Z", "#0369a1"),
  path("M-64 440Q0 406 64 440T192 440T320 440T448 440T576 440V512H-64Z", "#0c4a6e"),
].join("");

const letter = [
  rect(92, 148, 328, 232, "#fff", 'rx="28"'),
  path("M96 164L256 292L416 164", "none", 'stroke="#c7d2fe" stroke-width="22" stroke-linejoin="round"'),
  line("M206 268Q180 268 180 290T160 318Q180 318 180 342T206 364", "#4f46e5", 18),
  line("M306 268Q332 268 332 290T352 318Q332 318 332 342T306 364", "#4f46e5", 18),
  circle(404, 150, 46, "#f43f5e"),
].join("");

const noteBox = [
  at(150, 84, rect(0, 0, 180, 220, "#fef3c7", 'rx="14"'), "rotate(-9)"),
  at(212, 70, rect(0, 0, 180, 230, "#fff", 'rx="14"'), "rotate(7)"),
  at(
    212,
    70,
    times(4, (i) => rect(28, 34 + i * 34, i === 3 ? 70 : 122, 12, "#d6d3d1", 'rx="6"')),
    "rotate(7)",
  ),
  path("M84 246H428V400Q428 430 398 430H114Q84 430 84 400Z", "#92400e"),
  path("M84 246H428V284H84Z", "#b45309"),
  rect(196, 314, 120, 50, "#fef3c7", 'rx="10"'),
].join("");

const tube = [
  line("M-20 150H206Q286 150 286 230V282Q286 362 366 362H540", "#134e4a", 128),
  line("M-20 150H206Q286 150 286 230V282Q286 362 366 362H540", "#5eead4", 100, 'opacity="0.55"'),
  line("M-20 122H206Q314 122 314 230", "#fff", 10, 'opacity="0.7"'),
  at(150, 150, rect(-78, -38, 156, 76, "#f97316", 'rx="34"') + rect(-28, -38, 56, 76, "#fff7ed"), ""),
  times(3, (i) => line(`M${36 - i * 4} ${128 + i * 22}H${8 - i * 4}`, "#fff", 8)),
].join("");

const brush = [
  line("M78 384Q150 270 226 344T400 300", "#f43f5e", 62),
  line("M78 420Q160 330 236 392T420 356", "#fbbf24", 40),
  line("M84 334Q150 214 232 292T372 236", "#8b5cf6", 40),
  at(
    372,
    236,
    rect(-22, -258, 44, 170, "#f5d0a9", 'rx="20"') +
      rect(-28, -100, 56, 48, "#94a3b8") +
      path("M-28-54H28Q34-14 0 26Q-34-14-28-54Z", "#1e293b"),
    "rotate(32)",
  ),
].join("");

const appleClock = [
  path(
    "M256 160Q330 104 398 164Q454 226 412 334Q370 432 304 428Q256 410 208 428Q142 432 100 334Q58 226 114 164Q182 104 256 160Z",
    "#dc2626",
  ),
  path("M262 142Q262 78 336 62Q340 128 262 142Z", "#65a30d"),
  line("M256 164Q250 120 226 96", "#78350f", 16),
  circle(256, 284, 98, "#fff7ed"),
  times(12, (i) => at(256, 284, rect(-4, -88, 8, i % 3 === 0 ? 22 : 12, "#a8a29e"), `rotate(${i * 30})`)),
  line("M256 284V222", "#1c1917", 14),
  line("M256 284L300 308", "#dc2626", 14),
  circle(256, 284, 12, "#1c1917"),
].join("");

const planet = [
  ...[
    [90, 110, 7],
    [420, 92, 10],
    [150, 400, 6],
    [440, 370, 7],
    [250, 70, 5],
    [70, 270, 5],
  ].map(([x = 0, y = 0, r = 0]) => circle(x, y, r, "#fff")),
  at(
    256,
    262,
    line("M-186 0A186 52 0 0 1 186 0", "#fcd34d", 22) +
      circle(0, 0, 112, "#fb923c") +
      path("M-108-30Q0 4 108-30L112 4Q0 38-112 4Z", "#ea580c", 'opacity="0.6"') +
      line("M-186 0A186 52 0 0 0 186 0", "#fde68a", 22),
    "rotate(-20)",
  ),
].join("");

const record = [
  circle(238, 268, 182, "#0a0a0a"),
  times(5, (i) => circle(238, 268, 168 - i * 20, "none", 'stroke="#404040" stroke-width="4"')),
  path("M238 268L118 128A184 184 0 0 1 176 96Z", "#fff", 'opacity="0.14"'),
  path("M238 268L358 408A184 184 0 0 1 300 440Z", "#fff", 'opacity="0.14"'),
  circle(238, 268, 66, "#facc15"),
  circle(238, 268, 14, "#0a0a0a"),
  line("M424 96V262L346 340", "#e5e5e5", 18),
  circle(424, 96, 34, "#d4d4d4"),
  at(344, 342, rect(-18, -26, 36, 56, "#fafafa", 'rx="8"'), "rotate(45)"),
].join("");

const camera = [
  line("M104 178V104H178", "#fff", 26),
  line("M334 104H408V178", "#fff", 26),
  line("M408 334V408H334", "#fff", 26),
  line("M178 408H104V334", "#fff", 26),
  rect(150, 192, 212, 148, "#fff", 'rx="28"'),
  path("M206 194L222 162H290L306 194Z", "#fff"),
  circle(256, 266, 52, "#0e7490"),
  circle(256, 266, 32, "#67e8f9"),
  circle(244, 254, 10, "#fff"),
].join("");

const radioTower = [
  ...[70, 122, 174].map((r) =>
    [-1, 1]
      .map((side) =>
        line(
          `M${256 + side * r * 0.72} ${150 - r * 0.7}A${r} ${r} 0 0 ${side > 0 ? 1 : 0} ${256 + side * r * 0.72} ${150 + r * 0.7}`,
          "#fff",
          18,
          `opacity="${1.15 - r / 200}"`,
        ),
      )
      .join(""),
  ),
  line("M256 160L166 440M256 160L346 440M222 266H290M200 336H312M180 398H332", "#1e1b4b", 18),
  line("M222 266L312 336L180 398M290 266L200 336L332 398", "#1e1b4b", 10),
  circle(256, 150, 30, "#fde047"),
].join("");

const safe = [
  rect(130, 408, 52, 40, "#1e293b"),
  rect(330, 408, 52, 40, "#1e293b"),
  rect(84, 88, 344, 332, "#cbd5e1", 'rx="40"'),
  rect(114, 118, 284, 272, "#64748b", 'rx="24"'),
  circle(256, 254, 92, "#e2e8f0"),
  times(8, (i) => at(256, 254, rect(-5, -84, 10, 20, "#64748b"), `rotate(${i * 45})`)),
  circle(256, 254, 46, "#f59e0b"),
  path("M256 232A15 15 0 0 1 264 259L270 284H242L248 259A15 15 0 0 1 256 232Z", "#451a03"),
].join("");

const projector = [
  path("M236 214L520 84V424L236 296Z", "#fef9c3", 'opacity="0.85"'),
  path("M382 196L446 256L382 316Z", "#be123c"),
  circle(132, 150, 62, "#fff"),
  circle(228, 132, 46, "#fff"),
  times(5, (i) => at(132, 150, circle(0, -36, 11, "#881337"), `rotate(${i * 72})`)),
  times(5, (i) => at(228, 132, circle(0, -26, 8, "#881337"), `rotate(${i * 72})`)),
  rect(72, 200, 182, 128, "#1c1917", 'rx="22"'),
  line("M130 330L96 430M196 330L230 430", "#1c1917", 18),
].join("");

const chip = [
  times(4, (i) =>
    [
      rect(154 + i * 60, 74, 24, 364, "#a7f3d0", 'rx="8"'),
      rect(74, 154 + i * 60, 364, 24, "#a7f3d0", 'rx="8"'),
    ].join(""),
  ),
  rect(116, 116, 280, 280, "#022c22", 'rx="36"'),
  line("M146 268H200L226 186L270 332L300 238L318 268H366", "#34d399", 20),
].join("");

const parrot = [
  path("M176 512Q132 330 176 206Q220 104 316 122Q404 144 396 250Q388 400 356 512Z", "#dc2626"),
  path("M176 512Q150 380 214 300Q288 350 276 512Z", "#2563eb"),
  path("M172 512Q160 430 196 370Q244 420 236 512Z", "#facc15"),
  path("M286 162Q366 152 382 226Q360 280 304 262Q262 226 286 162Z", "#fff"),
  circle(326, 206, 20, "#0c0a09"),
  circle(333, 199, 6, "#fff"),
  path("M374 186Q456 190 444 296Q424 262 376 266Q356 226 374 186Z", "#1c1917"),
  path("M378 274Q412 272 420 298Q392 316 370 300Z", "#44403c"),
  line("M92 158V218M52 176V200M132 136V240", "#fff", 18),
].join("");

const map = [
  path("M72 142L194 100V392L72 434Z", "#d9f99d"),
  path("M194 100L318 142V434L194 392Z", "#a3e635"),
  path("M318 142L440 100V392L318 434Z", "#d9f99d"),
  path("M72 300Q160 250 230 322T440 280V336Q330 330 250 376T72 356Z", "#38bdf8"),
  line("M110 224L168 200L236 246", "#fff", 14, 'stroke-dasharray="4 26"'),
  path("M316 312Q226 208 226 156A90 90 0 0 1 406 156Q406 208 316 312Z", "#ef4444"),
  circle(316, 156, 36, "#fff"),
].join("");

const crane = [
  path("M256 300L96 92L222 250Z", "#fbcfe8"),
  path("M256 300L96 92L300 222Z", "#fff"),
  path("M300 222L402 86L330 300Z", "#fbcfe8"),
  path("M300 222L330 300L232 356L212 250Z", "#fdf2f8"),
  path("M212 250L232 356L80 306Z", "#f9a8d4"),
  path("M330 300L232 356L300 424Z", "#ec4899"),
  path("M330 300L446 238L380 312L300 424Z", "#fff"),
  path("M446 238L456 290L416 268Z", "#9d174d"),
].join("");

/** One icon per app of the showcase; a missing one fails the type check */
export const icons: Record<ShowcaseId, string> = {
  kapitaen: tile("#7dd3fc", "#e0f2fe", ship),
  postbote: tile("#818cf8", "#4338ca", letter),
  notizkiste: tile("#fcd34d", "#f59e0b", noteBox),
  rohrpost: tile("#0d9488", "#115e59", tube),
  pinselstrich: tile("#ffffff", "#e2e8f0", brush),
  apfelmus: tile("#d9f99d", "#84cc16", appleClock),
  sternwarte: tile("#312e81", "#0f0a2e", planet),
  plattenteller: tile("#f97316", "#c2410c", record),
  schnappschuss: tile("#22d3ee", "#0e7490", camera),
  funkturm: tile("#c084fc", "#7e22ce", radioTower),
  geheimfach: tile("#475569", "#0f172a", safe),
  lichtspiel: tile("#fb7185", "#be123c", projector),
  rechenkern: tile("#10b981", "#065f46", chip),
  papagei: tile("#4ade80", "#15803d", parrot),
  kartentisch: tile("#0ea5e9", "#0369a1", map),
  faltblatt: tile("#f472b6", "#be185d", crane),
};
