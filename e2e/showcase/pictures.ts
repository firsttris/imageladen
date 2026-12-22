import { at, circle, drawing, gradient, line, path, rect, scatter, text, times } from "./svg.ts";

const W = 1280;
const H = 800;

/** An app window: a title bar with its name and buttons above the content */
const windowed = (title: string, bar: string, defs: string, content: string) =>
  drawing(
    W,
    H,
    `<defs>${defs}</defs>${content}${rect(0, 0, W, 48, bar)}${text(W / 2, 31, 18, "#e2e8f0", title, 'text-anchor="middle" font-weight="600"')}${times(3, (i) => circle(W - 32 - i * 32, 24, 8, ["#f87171", "#fbbf24", "#4ade80"][i] ?? ""))}`,
  );

/** Constellations as points and the lines between them, on a field of about 300 × 220 */
const CONSTELLATIONS = [
  { name: "Big Dipper", x: 70, y: 150, line: "M0 40L70 20L130 50L190 76L200 140L300 150L310 80L190 76" },
  { name: "Cassiopeia", x: 540, y: 130, line: "M0 0L60 80L130 40L190 110L260 50" },
  { name: "Cygnus", x: 640, y: 390, line: "M0 180L90 110L170 50L240 0M60 10L170 50L230 150" },
  { name: "Lyra", x: 180, y: 420, line: "M40 0L60 50L20 110L70 130L110 70L60 50" },
];
const pointsOf = (d: string) =>
  [...d.matchAll(/(\d+) (\d+)/g)].map(([, x, y]) => ({ x: Number(x), y: Number(y) }));

const OBJECTS = [
  ["Jupiter", "rises 18:42", "#fdba74"],
  ["Saturn", "sets 22:15", "#fde68a"],
  ["Mars", "all night", "#f87171"],
  ["Moon", "waxing, 63 %", "#e2e8f0"],
  ["Andromeda", "high in the west", "#c4b5fd"],
];

/** On the right, as the app of the week shows the picture's left part */
const observatorySidebar = at(
  1000,
  0,
  [
    rect(0, 48, 280, H, "#0b1026", 'opacity="0.92"'),
    text(28, 96, 22, "#fff", "Tonight", 'font-weight="700"'),
    text(28, 124, 15, "#94a3b8", "Clear sky from 19:00"),
    ...OBJECTS.map(([name = "", when = "", color = ""], i) =>
      at(
        16,
        150 + i * 76,
        rect(0, 0, 248, 64, i === 0 ? "#312e81" : "#151b3a", 'rx="12"') +
          circle(34, 32, 14, color) +
          text(62, 28, 17, "#f8fafc", name, 'font-weight="600"') +
          text(62, 49, 14, "#a5b4fc", when),
      ),
    ),
  ].join(""),
);

/** Sternwarte: the night sky with the Milky Way, constellations and what can be seen tonight */
export const sternwarte = windowed(
  "Sternwarte",
  "#0b1026",
  `${gradient("sky", "#0b1033", "#1e1b5e", "#5b2a7a", "#c2557a")}<filter id="blur"><feGaussianBlur stdDeviation="36"/></filter>`,
  [
    rect(0, 0, W, H, "url(#sky)"),
    `<g filter="url(#blur)">${line("M260 760Q640 480 1240 20", "#a78bfa", 130, 'opacity="0.35"')}${line("M330 740Q690 460 1260 60", "#f0abfc", 50, 'opacity="0.45"')}</g>`,
    times(420, (i) =>
      circle(
        Math.round(scatter(i, 1) * W),
        Math.round(scatter(i, 2) * 640),
        0.6 + scatter(i, 3) * 1.8,
        "#fff",
        `opacity="${0.3 + scatter(i, 4) * 0.7}"`,
      ),
    ),
    ...CONSTELLATIONS.map(({ name, x, y, line: d }) =>
      at(
        x,
        y,
        line(d, "#a5b4fc", 2, 'opacity="0.8"') +
          pointsOf(d)
            .map(
              (point) =>
                circle(point.x, point.y, 9, "#c7d2fe", 'opacity="0.25"') +
                circle(point.x, point.y, 4, "#fff"),
            )
            .join("") +
          text(0, -18, 16, "#c7d2fe", name),
      ),
    ),
    circle(440, 350, 30, "#fdba74", 'opacity="0.25"'),
    circle(440, 350, 12, "#fdba74"),
    line("M400 330V310H420M480 370V390H460", "#fff", 3),
    text(492, 356, 17, "#fff", "Jupiter", 'font-weight="600"'),
    path("M0 690Q200 600 420 670T820 650T1280 620V800H0Z", "#1a1038"),
    path("M0 750Q300 680 640 730T1280 700V800H0Z", "#0b0720"),
    at(
      860,
      712,
      rect(-60, -56, 120, 66, "#0b0720") +
        path("M-68-56A68 68 0 0 1 68-56Z", "#0b0720") +
        path("M4-122L34-116L20-56H-6Z", "#fbbf24"),
    ),
    observatorySidebar,
  ].join(""),
);

/** Ships on the 10 × 10 boards: column, row, length and whether they lie across */
type Ship = { x: number; y: number; length: number; across: boolean };
const FLEET: Ship[] = [
  { x: 1, y: 1, length: 5, across: true },
  { x: 8, y: 2, length: 4, across: false },
  { x: 2, y: 4, length: 3, across: false },
  { x: 5, y: 5, length: 2, across: true },
  { x: 4, y: 8, length: 3, across: true },
];
const SUNK: Ship[] = [{ x: 5, y: 2, length: 3, across: true }];
const CELL = 50;

const shipShape = ({ x, y, length, across }: Ship) =>
  at(
    x * CELL,
    y * CELL,
    at(
      across ? 0 : CELL,
      0,
      path(
        `M6 25Q8 8 28 8H${length * CELL - 34}Q${length * CELL - 12} 10 ${length * CELL - 4} 25Q${length * CELL - 12} 40 ${length * CELL - 34} 42H28Q8 42 6 25Z`,
        "#cbd5e1",
        'stroke="#475569" stroke-width="3"',
      ) +
        times(
          length - 1,
          (i) => circle(36 + i * CELL, 25, 9, "#64748b") + rect(36 + i * CELL, 22, 22, 6, "#64748b"),
        ),
      across ? "" : "rotate(90)",
    ),
  );

const hit = (x: number, y: number) =>
  at(
    x * CELL + 25,
    y * CELL + 25,
    path("M0-22L6-8L20-12L10 0L20 12L6 9L0 22L-6 9L-20 12L-10 0L-20-12L-6-8Z", "#f97316") +
      circle(0, 0, 7, "#fef08a"),
  );
const miss = (x: number, y: number) =>
  circle(x * CELL + 25, y * CELL + 25, 9, "none", 'stroke="#e0f2fe" stroke-width="4"');

const board = (x: number, title: string, body: string) =>
  at(
    x,
    190,
    text(0, -46, 26, "#f8fafc", title, 'font-weight="700"') +
      times(10, (i) =>
        text(i * CELL + 25, -14, 15, "#bae6fd", "ABCDEFGHIJ"[i] ?? "", 'text-anchor="middle"'),
      ) +
      rect(0, 0, 500, 500, "url(#sea)", 'rx="12"') +
      times(9, (i) =>
        line(`M${(i + 1) * CELL} 0V500M0 ${(i + 1) * CELL}H500`, "#e0f2fe", 1, 'opacity="0.3"'),
      ) +
      body,
  );

const cells = (list: [number, number][], draw: (x: number, y: number) => string) =>
  list.map(([x, y]) => draw(x, y)).join("");

/** Kapitän in play: the own fleet beside the enemy's waters with one ship found and sunk */
export const kapitaenBattle = windowed(
  "Kapitän",
  "#082f49",
  gradient("sea", "#0284c7", "#075985") + gradient("deck", "#0c4a6e", "#082f49"),
  [
    rect(0, 0, W, H, "url(#deck)"),
    board(
      110,
      "Your fleet",
      FLEET.map(shipShape).join("") +
        cells(
          [
            [3, 1],
            [4, 1],
            [8, 4],
          ],
          hit,
        ) +
        cells(
          [
            [0, 6],
            [6, 3],
            [7, 7],
            [9, 0],
            [1, 9],
          ],
          miss,
        ),
    ),
    board(
      670,
      "Enemy waters",
      SUNK.map(shipShape).join("") +
        cells(
          [
            [5, 2],
            [6, 2],
            [7, 2],
            [2, 6],
            [2, 7],
          ],
          hit,
        ) +
        cells(
          [
            [1, 1],
            [3, 4],
            [8, 5],
            [6, 8],
            [4, 6],
            [9, 9],
            [0, 3],
          ],
          miss,
        ),
    ),
    text(
      W / 2,
      748,
      20,
      "#fde68a",
      "Hit at C8. Your turn, captain!",
      'text-anchor="middle" font-weight="600"',
    ),
  ].join(""),
);

const sailingShip = [
  rect(-8, -300, 16, 320, "#451a03"),
  rect(-168, -210, 12, 230, "#451a03"),
  rect(146, -200, 12, 220, "#451a03"),
  path("M-100-270Q0-240 100-270Q124-190 100-120Q0-90-100-120Q-76-190-100-270Z", "#fffbeb"),
  path("M-110-104Q0-74 110-104Q130-60 112-14Q0 12-112-14Q-94-60-110-104Z", "#fef3c7"),
  path("M-226-184Q-162-164-104-184Q-92-110-108-44Q-162-24-226-44Q-208-110-226-184Z", "#fef3c7"),
  path("M96-176Q152-156 212-176Q226-104 210-40Q152-20 94-40Q110-104 96-176Z", "#fde68a"),
  path("M0-300L70-282L0-262Z", "#dc2626"),
  path("M-270 0H250L330-40L280 60Q250 110 180 110H-190Q-250 100-270 0Z", "#7c2d12"),
  path("M-270 0H250L330-40L316-10L252 24H-264Z", "#b45309"),
  times(7, (i) => rect(-200 + i * 62, 42, 24, 22, "#1c1917")),
].join("");

/** Kapitän's title screen: a ship in front of the evening sun */
export const kapitaenTitle = windowed(
  "Kapitän",
  "#431407",
  gradient("evening", "#4c1d95", "#be185d", "#fb923c", "#fde68a") + gradient("water", "#c2410c", "#431407"),
  [
    rect(0, 0, W, H, "url(#evening)"),
    circle(820, 500, 150, "#fef9c3"),
    at(790, 500, sailingShip),
    rect(0, 590, W, 210, "url(#water)"),
    times(26, (i) =>
      line(
        `M${Math.round(660 + scatter(i, 5) * 260)} ${606 + i * 7}h${Math.round(30 + scatter(i, 6) * 70)}`,
        "#fde68a",
        4,
        'opacity="0.55"',
      ),
    ),
    text(90, 220, 84, "#fff", "KAPITÄN", 'font-weight="800" letter-spacing="6"'),
    text(94, 268, 26, "#fde68a", "Sea battle for two"),
    ...["New game", "Play over the network", "Settings"].map((label, i) =>
      at(
        94,
        330 + i * 70,
        rect(0, 0, 300, 54, i === 0 ? "#fde68a" : "#431407", `rx="12" opacity="${i === 0 ? 1 : 0.6}"`) +
          text(24, 35, 20, i === 0 ? "#431407" : "#fff", label, 'font-weight="600"'),
      ),
    ),
  ].join(""),
);

const DOCK: { name: string; ship: Ship }[] = [
  { name: "Frigate", ship: { x: 0, y: 0, length: 4, across: true } },
  { name: "Cutter", ship: { x: 0, y: 0, length: 3, across: true } },
  { name: "Tender", ship: { x: 0, y: 0, length: 2, across: true } },
];

/** Kapitän before the battle: ships wait at the dock to be placed */
export const kapitaenHarbour = windowed(
  "Kapitän",
  "#082f49",
  gradient("sea", "#0d9488", "#115e59") + gradient("deck", "#134e4a", "#042f2e"),
  [
    rect(0, 0, W, H, "url(#deck)"),
    board(110, "Place your ships", FLEET.slice(0, 2).map(shipShape).join("")),
    text(700, 144, 26, "#f8fafc", "At the dock", 'font-weight="700"'),
    ...DOCK.map(({ name, ship }, i) =>
      at(
        700,
        190 + i * 130,
        rect(0, 0, 470, 108, "#0f766e", 'rx="14" opacity="0.6"') +
          at(20, 29, shipShape(ship)) +
          text(300, 62, 20, "#ccfbf1", name, 'font-weight="600"'),
      ),
    ),
    rect(700, 600, 470, 64, "#fbbf24", 'rx="14"'),
    text(935, 640, 22, "#451a03", "Set sail", 'text-anchor="middle" font-weight="700"'),
  ].join(""),
);
