import React from "react";
import { useTheme } from "@material-ui/core";

// The Camelot wheel for a moment of a set: its key lit, compatible keys half
// lit, and an arrow to the next moment's key (along the ring for a step,
// across it for the relative key).
const CODE = /^(\d{1,2})([AB])$/;
const f = (v) => v.toFixed(2);
const at = (r, deg) => {
  const a = (deg * Math.PI) / 180;
  return [75 + r * Math.cos(a), 75 + r * Math.sin(a)];
};
const pt = (r, deg) => at(r, deg).map(f).join(",");

// `ink` and `panel` default to the theme's text and paper colors.
export default function KeyWheel({ code, next, size = 76, ink: inkColor, panel: panelColor }) {
  const theme = useTheme();
  const ink = inkColor || theme.palette.text.primary;
  const panel = panelColor || theme.palette.background.paper;
  const m = CODE.exec(code || "");
  const cur = m ? { n: +m[1], l: m[2] } : null;
  const nx = CODE.exec(next || "");
  const moving = !!(cur && nx && next !== code);
  const k = moving ? 0.84 : 1;
  const ring = { A: [28 * k, 50 * k], B: [50 * k, 72 * k] };
  const wedge = (n, l) => {
    const [r0, r1] = ring[l];
    const a0 = (n - 1) * 30 - 105;
    const a1 = n * 30 - 105;
    return `M${pt(r0, a0)} L${pt(r1, a0)} A${f(r1)},${f(r1)} 0 0 1 ${pt(r1, a1)} L${pt(r0, a1)} A${f(r0)},${f(r0)} 0 0 0 ${pt(r0, a0)} Z`;
  };

  const wedges = [];
  for (let i = 1; i <= 12; i++) {
    ["B", "A"].forEach((l) => {
      const c = `${i}${l}`;
      const near = cur && (cur.n === i || (l === cur.l && (i === (cur.n % 12) + 1 || i === ((cur.n + 10) % 12) + 1)));
      wedges.push(
        <path
          key={c}
          d={wedge(i, l)}
          fill={`hsl(${((i - 1) * 30) % 360},68%,${l === "B" ? 64 : 48}%)`}
          opacity={c === code ? 1 : near ? 0.78 : 0.16}
          stroke={panel}
          strokeWidth={c === code ? 3 : 1}
        />
      );
    });
  }

  let target = null;
  let arrow = null;
  if (moving) {
    const n2 = +nx[1];
    const l2 = nx[2];
    target = <path d={wedge(n2, l2)} fill="none" stroke={ink} strokeWidth={2} strokeDasharray="4 3" />;
    const a0 = (cur.n - 1) * 30 - 90;
    const a1 = (n2 - 1) * 30 - 90;
    const turn = ((a1 - a0 + 540) % 360) - 180;
    const head = (tip, base) => {
      const dx = tip[0] - base[0];
      const dy = tip[1] - base[1];
      const len = Math.sqrt(dx * dx + dy * dy) || 1;
      const px = (-dy / len) * 5.5;
      const py = (dx / len) * 5.5;
      return (
        <path
          d={`M${f(tip[0])},${f(tip[1])} L${f(base[0] + px)},${f(base[1] + py)} L${f(base[0] - px)},${f(base[1] - py)} Z`}
          fill={ink}
          stroke={panel}
          strokeWidth={1.5}
          strokeLinejoin="round"
          style={{ paintOrder: "stroke" }}
        />
      );
    };
    if (Math.abs(turn) < 1) {
      // Same number, other letter: the relative key, straight across the rings.
      const mid = (l) => (ring[l][0] + ring[l][1]) / 2;
      const r0 = mid(cur.l);
      const r1 = mid(l2);
      const dir = r1 > r0 ? 1 : -1;
      const a = at(r0, a0);
      const b = at(r1 - dir * 8, a0);
      arrow = (
        <g data-arrow="across">
          <line x1={f(a[0])} y1={f(a[1])} x2={f(b[0])} y2={f(b[1])} strokeWidth={7} strokeLinecap="round" stroke={panel} />
          <line x1={f(a[0])} y1={f(a[1])} x2={f(b[0])} y2={f(b[1])} strokeWidth={3} strokeLinecap="round" stroke={ink} />
          {head(at(r1 + dir, a0), b)}
        </g>
      );
    } else {
      const r = 68.5;
      const dir = turn > 0 ? 1 : -1;
      const p0 = at(r, a0);
      const pe = at(r, a1 - dir * 9);
      arrow = (
        <g data-arrow="around">
          <path
            d={`M${f(p0[0])},${f(p0[1])} A${r},${r} 0 0,${dir > 0 ? 1 : 0} ${f(pe[0])},${f(pe[1])}`}
            fill="none"
            strokeWidth={3}
            strokeLinecap="round"
            stroke={ink}
          />
          <circle cx={f(p0[0])} cy={f(p0[1])} r={3.4} fill={ink} />
          {head(at(r, a1 - dir * 1.5), pe)}
        </g>
      );
    }
  }

  // The label: at least ~9px on screen, however small the wheel.
  const labelSize = Math.max(moving ? 15 : 17, (9 * 150) / size);
  return (
    <svg viewBox="0 0 150 150" width={size} height={size} aria-hidden="true" style={{ display: "block", flex: "none" }}>
      {wedges}
      {target}
      <circle cx={75} cy={75} r={f(23 * k)} fill={panel} />
      {arrow}
      <text
        x={75}
        y={f(75 + labelSize * 0.35)}
        textAnchor="middle"
        fontSize={f(labelSize)}
        fontWeight={800}
        fill={ink}
        stroke={panel}
        strokeWidth={4}
        style={{ paintOrder: "stroke" }}
      >
        {cur ? code : "\u2014"}
      </text>
    </svg>
  );
}
