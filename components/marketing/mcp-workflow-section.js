"use client";

import { useEffect, useRef, useState } from "react";

import { shellPaddingX } from "@/config/shell";
import { cn } from "@/lib/utils";

const TOOL_STREAM = [
  { name: "meeting_drafts_create", label: "Mødenote → kladde" },
  { name: "clients_get", label: "Hent kunde" },
  { name: "tov_update", label: "Brand Core" },
  { name: "tasks_create", label: "Opret opgave" },
  { name: "time_entries_create", label: "Log tid" },
  { name: "contracts_send", label: "Send kontrakt" },
];

const OUTCOMES = [
  { title: "Kladder", body: "Claude Meetings lander som redigerbare drafts" },
  { title: "Brand Core", body: "TOV skrives direkte via MCP" },
  { title: "Opgaver & tid", body: "Samme RBAC som i webappen" },
  { title: "Kunder", body: "Læs og opdatér CRM uden at skifte værktøj" },
];

const MCP_CSS = `
  @media (prefers-reduced-motion: no-preference) {
    .mcp-pulse-ring {
      animation: mcp-ring 2.8s ease-out infinite;
    }
    .mcp-pulse-ring-2 {
      animation: mcp-ring 2.8s ease-out infinite 1.4s;
    }
    .mcp-glow {
      animation: mcp-glow 3s ease-in-out infinite alternate;
    }
    .mcp-tool-swap {
      animation: mcp-fade 0.45s ease;
    }
  }
  @keyframes mcp-ring {
    0% { transform: scale(1); opacity: 0.45; }
    75% { opacity: 0; }
    100% { transform: scale(1.55); opacity: 0; }
  }
  @keyframes mcp-glow {
    from { opacity: 0.35; }
    to { opacity: 0.7; }
  }
  @keyframes mcp-fade {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .mcp-rope {
    fill: none;
    stroke-linecap: round;
    stroke-linejoin: round;
  }
  .mcp-rope-glow {
    stroke-width: 5;
    opacity: 0.14;
  }
  .mcp-rope-fwd {
    stroke: var(--agency-brand);
    stroke-width: 2;
    opacity: 0.92;
  }
  .mcp-rope-back {
    stroke: var(--agency-ok);
    stroke-width: 2;
    opacity: 0.88;
  }
`;

/**
 * Deterministic 0..1 hash from a seed (stable “random” per cable).
 * @param {number} n
 */
function hash01(n) {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
}

/**
 * Organic cubic cable. `feel` biases sag / bulge so each rope looks different.
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 * @param {{
 *   seed: number,
 *   t?: number,
 *   lane?: number,
 * }} feel
 */
function ropePath(x1, y1, x2, y2, feel) {
  const seed = feel.seed ?? 1;
  const t = feel.t ?? 0;
  const lane = feel.lane ?? 0;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * lane;
  const ny = (dx / len) * lane;

  const r1 = hash01(seed);
  const r2 = hash01(seed + 1.7);
  const r3 = hash01(seed + 3.1);
  const r4 = hash01(seed + 5.9);

  // Slow living drift so the belly of the rope wanders a little
  const wobble =
    Math.sin(t * (0.35 + r1 * 0.25) + seed) * (6 + r2 * 10) +
    Math.sin(t * (0.55 + r3 * 0.2) + seed * 1.3) * (3 + r4 * 5);

  const sagBase = Math.min(36, Math.abs(dy) * 0.35 + len * (0.045 + r1 * 0.07));
  const sagSign = r2 > 0.42 ? 1 : -1; // some cables belly up, some down
  const sag = sagBase * sagSign + wobble;

  const t1 = 0.22 + r3 * 0.22; // 0.22–0.44
  const t2 = 0.56 + r4 * 0.22; // 0.56–0.78
  const pull1 = 0.15 + r1 * 0.55;
  const pull2 = 0.15 + r2 * 0.55;

  const c1x = x1 + dx * t1 + nx * (0.4 + r3);
  const c1y = y1 + dy * t1 * 0.35 + ny + sag * pull1;
  const c2x = x1 + dx * t2 + nx * (0.4 + r4);
  const c2y = y2 - dy * (1 - t2) * 0.35 + ny + sag * pull2;

  return `M ${x1.toFixed(2)} ${y1.toFixed(2)} C ${c1x.toFixed(2)} ${c1y.toFixed(2)}, ${c2x.toFixed(2)} ${c2y.toFixed(2)}, ${x2.toFixed(2)} ${y2.toFixed(2)}`;
}

/** Per-cable attach personality: base fraction + drift amplitude/phase */
const CABLE_FEELS = [
  // Claude → MCP (request / response)
  { seed: 11, from: 0.28, to: 0.22, drift: 0.14, phase: 0.4 },
  { seed: 17, from: 0.62, to: 0.48, drift: 0.16, phase: 1.7 },
  // MCP → OS
  { seed: 23, from: 0.34, to: 0.4, drift: 0.15, phase: 2.5 },
  { seed: 29, from: 0.58, to: 0.68, drift: 0.13, phase: 0.9 },
];

/**
 * Marketing showcase: Claude → MCP → 1337 OS with scroll parallax + live rope links.
 */
export function McpWorkflowSection() {
  const sectionRef = useRef(/** @type {HTMLElement | null} */ (null));
  const layerSlowRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const layerMidRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const stageRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const flowRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const svgRef = useRef(/** @type {SVGSVGElement | null} */ (null));
  const claudeRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const mcpRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const osRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const claudeNodeRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const mcpNodeRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const osNodeRef = useRef(/** @type {HTMLDivElement | null} */ (null));
  const pathFwdA = useRef(/** @type {SVGPathElement | null} */ (null));
  const pathBackA = useRef(/** @type {SVGPathElement | null} */ (null));
  const pathFwdB = useRef(/** @type {SVGPathElement | null} */ (null));
  const pathBackB = useRef(/** @type {SVGPathElement | null} */ (null));
  const glowFwdA = useRef(/** @type {SVGPathElement | null} */ (null));
  const glowBackA = useRef(/** @type {SVGPathElement | null} */ (null));
  const glowFwdB = useRef(/** @type {SVGPathElement | null} */ (null));
  const glowBackB = useRef(/** @type {SVGPathElement | null} */ (null));
  const dotsRef = useRef(/** @type {(SVGCircleElement | null)[]} */ ([]));

  const [toolIndex, setToolIndex] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => setReduceMotion(mq.matches);
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const id = window.setInterval(() => {
      setToolIndex((i) => (i + 1) % TOOL_STREAM.length);
    }, 2200);
    return () => window.clearInterval(id);
  }, [reduceMotion]);

  // Scroll parallax for atmosphere + stage
  useEffect(() => {
    const section = sectionRef.current;
    const slow = layerSlowRef.current;
    const mid = layerMidRef.current;
    const stage = stageRef.current;
    if (!section || !slow || !mid || !stage) return;

    let raf = 0;
    const apply = () => {
      raf = 0;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        slow.style.transform = "";
        mid.style.transform = "";
        stage.style.transform = "";
        return;
      }
      const rect = section.getBoundingClientRect();
      const viewH = window.innerHeight || 1;
      const progress = (rect.top + rect.height / 2 - viewH / 2) / viewH;
      slow.style.transform = `translate3d(0, ${(progress * -28).toFixed(2)}px, 0)`;
      mid.style.transform = `translate3d(0, ${(progress * -52).toFixed(2)}px, 0)`;
      stage.style.transform = `translate3d(0, ${(progress * 18).toFixed(2)}px, 0)`;
    };

    const onScroll = () => {
      if (raf) return;
      raf = window.requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (raf) window.cancelAnimationFrame(raf);
    };
  }, []);

  // Float cards in JS + redraw SVG ropes each frame (tethered cable look)
  useEffect(() => {
    const flow = flowRef.current;
    const svg = svgRef.current;
    const cards = [claudeRef.current, mcpRef.current, osRef.current];
    const nodes = [claudeNodeRef.current, mcpNodeRef.current, osNodeRef.current];
    const paths = [pathFwdA.current, pathBackA.current, pathFwdB.current, pathBackB.current];
    if (!flow || !svg || cards.some((c) => !c) || nodes.some((n) => !n) || paths.some((p) => !p)) {
      return;
    }

    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    let raf = 0;
    let running = true;
    const start = performance.now();

    const floatAmps = [7, 5, 7];
    const floatPeriods = [4.2, 4.9, 4.5];
    const floatPhases = [0, 1.1, 2.2];

    /**
     * Attach Y as a fraction of card height, with slow organic drift.
     * @param {DOMRect} rect
     * @param {number} baseFrac
     * @param {number} drift
     * @param {number} phase
     * @param {number} t
     * @param {boolean} reduce
     */
    const attachY = (rect, baseFrac, drift, phase, t, reduce) => {
      const pad = Math.min(16, rect.height * 0.18);
      const frac = reduce
        ? baseFrac
        : baseFrac + Math.sin(t * 0.4 + phase) * drift * 0.55 + Math.sin(t * 0.17 + phase * 1.7) * drift * 0.35;
      const clamped = Math.min(0.82, Math.max(0.18, frac));
      return rect.top + pad + (rect.height - pad * 2) * clamped;
    };

    /**
     * @param {DOMRect} from
     * @param {DOMRect} to
     * @param {DOMRect} flowBox
     * @param {(typeof CABLE_FEELS)[number]} feel
     * @param {number} t
     * @param {boolean} reduce
     */
    const cableEnds = (from, to, flowBox, feel, t, reduce) => {
      const vertical = window.matchMedia("(max-width: 767px)").matches;
      const inset = 2;
      if (vertical) {
        // Vary horizontal attach on top/bottom edges
        const fx = 0.28 + hash01(feel.seed) * 0.44;
        const tx = 0.28 + hash01(feel.seed + 9) * 0.44;
        const driftX = reduce ? 0 : Math.sin(t * 0.3 + feel.phase) * 0.06;
        return {
          x1: from.left + from.width * Math.min(0.78, Math.max(0.22, fx + driftX)) - flowBox.left,
          y1: from.bottom - flowBox.top - inset,
          x2: to.left + to.width * Math.min(0.78, Math.max(0.22, tx - driftX)) - flowBox.left,
          y2: to.top - flowBox.top + inset,
        };
      }
      return {
        x1: from.right - flowBox.left - inset,
        y1: attachY(from, feel.from, feel.drift, feel.phase, t, reduce) - flowBox.top,
        x2: to.left - flowBox.left + inset,
        y2: attachY(to, feel.to, feel.drift, feel.phase + 1.1, t, reduce) - flowBox.top,
      };
    };

    const setPair = (fwd, back, glowF, glowB, dF, dB) => {
      fwd?.setAttribute("d", dF);
      back?.setAttribute("d", dB);
      glowF?.setAttribute("d", dF);
      glowB?.setAttribute("d", dB);
    };

    const tick = (now) => {
      if (!running) return;
      const t = (now - start) / 1000;
      const reduce = mq.matches;

      nodes.forEach((node, i) => {
        if (!node) return;
        if (reduce) {
          node.style.transform = "";
          return;
        }
        const y =
          Math.sin((t * Math.PI * 2) / floatPeriods[i] + floatPhases[i]) * floatAmps[i];
        node.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      });

      const flowBox = flow.getBoundingClientRect();
      svg.setAttribute("viewBox", `0 0 ${flowBox.width} ${flowBox.height}`);
      svg.setAttribute("width", String(flowBox.width));
      svg.setAttribute("height", String(flowBox.height));

      const a = /** @type {HTMLElement} */ (cards[0]).getBoundingClientRect();
      const b = /** @type {HTMLElement} */ (cards[1]).getBoundingClientRect();
      const c = /** @type {HTMLElement} */ (cards[2]).getBoundingClientRect();

      const ends = CABLE_FEELS.map((feel, i) => {
        const from = i < 2 ? a : b;
        const to = i < 2 ? b : c;
        return cableEnds(from, to, flowBox, feel, t, reduce);
      });

      const pathsD = ends.map((e, i) =>
        ropePath(e.x1, e.y1, e.x2, e.y2, {
          seed: CABLE_FEELS[i].seed,
          t: reduce ? 0 : t,
          lane: (i % 2 === 0 ? 1 : -1) * (3 + hash01(CABLE_FEELS[i].seed) * 5),
        }),
      );

      setPair(
        pathFwdA.current,
        pathBackA.current,
        glowFwdA.current,
        glowBackA.current,
        pathsD[0],
        pathsD[1],
      );
      setPair(
        pathFwdB.current,
        pathBackB.current,
        glowFwdB.current,
        glowBackB.current,
        pathsD[2],
        pathsD[3],
      );

      if (!reduce) {
        const pathEls = [
          pathFwdA.current,
          pathBackA.current,
          pathFwdB.current,
          pathBackB.current,
        ];
        const speeds = [0.18, -0.15, 0.17, -0.14];
        pathEls.forEach((pathEl, i) => {
          const dot = dotsRef.current[i];
          if (!pathEl || !dot) return;
          const len = pathEl.getTotalLength();
          if (!len) return;
          const phase = ((t * speeds[i]) % 1 + 1) % 1;
          // Keep packets away from the plugs
          const p = pathEl.getPointAtLength((0.12 + phase * 0.76) * len);
          dot.setAttribute("cx", String(p.x));
          dot.setAttribute("cy", String(p.y));
        });
      }

      raf = window.requestAnimationFrame(tick);
    };

    raf = window.requestAnimationFrame(tick);
    return () => {
      running = false;
      window.cancelAnimationFrame(raf);
    };
  }, []);

  const activeTool = TOOL_STREAM[toolIndex] ?? TOOL_STREAM[0];

  return (
    <section
      ref={sectionRef}
      aria-labelledby="mcp-heading"
      className={cn(
        "relative overflow-clip border-y border-border-muted py-20 sm:py-24 md:py-28",
        shellPaddingX,
      )}
    >
      <style dangerouslySetInnerHTML={{ __html: MCP_CSS }} />

      <div
        ref={layerSlowRef}
        className="pointer-events-none absolute inset-0 will-change-transform"
        aria-hidden
        style={{
          backgroundImage: [
            "radial-gradient(ellipse 55% 40% at 20% 30%, color-mix(in oklch, var(--agency-brand) 22%, transparent), transparent 70%)",
            "radial-gradient(ellipse 45% 35% at 85% 70%, color-mix(in oklch, var(--agency-ok) 14%, transparent), transparent 65%)",
          ].join(", "),
        }}
      />
      <div
        ref={layerMidRef}
        className="pointer-events-none absolute inset-0 will-change-transform mcp-glow"
        aria-hidden
        style={{
          backgroundImage: [
            "linear-gradient(to right, color-mix(in oklch, var(--tally-ink-0) 6%, transparent) 1px, transparent 1px)",
            "linear-gradient(to bottom, color-mix(in oklch, var(--tally-ink-0) 6%, transparent) 1px, transparent 1px)",
          ].join(", "),
          backgroundSize: "48px 48px",
          maskImage:
            "radial-gradient(ellipse 80% 65% at 50% 45%, black 20%, transparent 75%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 80% 65% at 50% 45%, black 20%, transparent 75%)",
        }}
      />

      <div className="relative mx-auto flex max-w-6xl flex-col gap-12 md:gap-14">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-xs uppercase tracking-[0.1em] text-fg-soft">◇ MCP-workflow</p>
          <h2
            id="mcp-heading"
            className="mt-3 text-[clamp(1.75rem,3.5vw,2.75rem)] leading-[1.08] tracking-[-0.03em] text-fg"
          >
            Claude snakker direkte med CRM&apos;et.
          </h2>
          <p className="mx-auto mt-4 max-w-[48ch] leading-relaxed text-fg-muted">
            Hele Agency OS er eksponeret som MCP-tools — samme validering og rettigheder
            som webappen. Mødenoter, Brand Core, kunder, opgaver og tid flyder fra chat
            til systemet uden copy-paste.
          </p>
        </div>

        <div ref={stageRef} className="relative mx-auto w-full max-w-5xl will-change-transform">
          <div className="relative overflow-visible rounded-[28px] border border-border bg-surface-card/85 p-5 shadow-[0_28px_80px_color-mix(in_oklch,var(--tally-ink-0)_10%,transparent)] backdrop-blur-md sm:p-8 md:p-10">
            <div
              className="pointer-events-none absolute left-1/2 top-[38%] size-44 -translate-x-1/2 -translate-y-1/2 rounded-full bg-agency-brand-soft/50 blur-3xl md:size-60"
              aria-hidden
            />

            <div ref={flowRef} className="relative min-h-[14rem] md:min-h-[12.5rem]">
              <svg
                ref={svgRef}
                className="pointer-events-none absolute inset-0 z-0 overflow-visible"
                aria-hidden
              >
                <path ref={glowFwdA} className="mcp-rope mcp-rope-fwd mcp-rope-glow" />
                <path ref={glowBackA} className="mcp-rope mcp-rope-back mcp-rope-glow" />
                <path ref={glowFwdB} className="mcp-rope mcp-rope-fwd mcp-rope-glow" />
                <path ref={glowBackB} className="mcp-rope mcp-rope-back mcp-rope-glow" />
                <path ref={pathFwdA} className="mcp-rope mcp-rope-fwd" />
                <path ref={pathBackA} className="mcp-rope mcp-rope-back" />
                <path ref={pathFwdB} className="mcp-rope mcp-rope-fwd" />
                <path ref={pathBackB} className="mcp-rope mcp-rope-back" />
                {[0, 1, 2, 3].map((i) => (
                  <circle
                    key={`dot-${i}`}
                    ref={(el) => {
                      dotsRef.current[i] = el;
                    }}
                    r={2.4}
                    fill={i % 2 === 0 ? "var(--agency-brand)" : "var(--agency-ok)"}
                    opacity={0.8}
                  />
                ))}
              </svg>

              <div className="relative z-[1] flex flex-col items-center justify-between gap-10 md:flex-row md:items-center md:gap-8 lg:gap-12">
                {/* Claude */}
                <div
                  ref={claudeNodeRef}
                  className="relative flex w-full max-w-[11rem] shrink-0 flex-col items-center gap-3 text-center will-change-transform md:w-auto"
                >
                  <div className="relative">
                    <span
                      className="mcp-pulse-ring absolute inset-0 rounded-2xl border border-agency-brand/40"
                      aria-hidden
                    />
                    <span
                      className="mcp-pulse-ring-2 absolute inset-0 rounded-2xl border border-agency-brand/25"
                      aria-hidden
                    />
                    <div
                      ref={claudeRef}
                      className="relative flex size-[4.5rem] flex-col items-center justify-center rounded-2xl border border-border bg-canvas sm:size-20"
                    >
                      <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-fg-soft">
                        AI
                      </span>
                      <span className="mt-0.5 font-sans text-sm font-semibold text-fg">
                        Claude
                      </span>
                    </div>
                  </div>
                  <p className="max-w-[14ch] font-sans text-[12px] leading-snug text-fg-muted">
                    Møder, briefings og prompts
                  </p>
                </div>

                {/* MCP hub */}
                <div
                  ref={mcpNodeRef}
                  className="relative z-[2] flex w-full max-w-[17rem] shrink-0 flex-col items-center gap-3 text-center will-change-transform"
                >
                  <div
                    ref={mcpRef}
                    className="relative flex w-full flex-col items-center rounded-2xl border border-agency-brand/35 bg-agency-brand-soft/30 px-4 py-4 sm:px-5"
                  >
                    <div className="flex items-center gap-2">
                      <span className="size-2 rounded-full bg-agency-ok shadow-[0_0_12px_color-mix(in_oklch,var(--agency-ok)_60%,transparent)]" />
                      <span className="font-mono text-[11px] font-semibold tracking-tight text-agency-brand">
                        /api/mcp
                      </span>
                    </div>
                    <p className="mt-2 font-sans text-sm font-semibold text-fg">
                      Searchmind MCP
                    </p>
                    <p className="mt-1 font-sans text-[11px] text-fg-muted">
                      2-vejs · Tools · OAuth
                    </p>
                    <div
                      key={activeTool.name}
                      className="mcp-tool-swap mt-3 w-full rounded-xl border border-border bg-canvas/80 px-3 py-2 text-left"
                    >
                      <p className="font-mono text-[10px] text-fg-quiet">tool.call</p>
                      <p className="mt-0.5 truncate font-mono text-[12px] font-medium text-fg">
                        {activeTool.name}
                      </p>
                      <p className="mt-0.5 font-sans text-[11px] text-fg-muted">
                        {activeTool.label}
                      </p>
                    </div>
                  </div>
                </div>

                {/* 1337 OS */}
                <div
                  ref={osNodeRef}
                  className="relative flex w-full max-w-[11rem] shrink-0 flex-col items-center gap-3 text-center will-change-transform md:w-auto"
                >
                  <div
                    ref={osRef}
                    className="relative flex size-[4.5rem] flex-col items-center justify-center rounded-2xl border border-border bg-canvas sm:size-20"
                  >
                    <span className="font-sans text-[10px] font-semibold uppercase tracking-[0.12em] text-fg-soft">
                      OS
                    </span>
                    <span className="mt-0.5 font-sans text-sm font-semibold text-fg">1337</span>
                  </div>
                  <p className="max-w-[14ch] font-sans text-[12px] leading-snug text-fg-muted">
                    Kunder · Pulse · kontrakter
                  </p>
                </div>
              </div>
            </div>

            <div className="relative mt-8 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 border-t border-border-soft pt-5 font-sans text-[11px] text-fg-soft">
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-agency-brand" aria-hidden />
                Request →
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="size-1.5 rounded-full bg-agency-ok" aria-hidden />
                ← Response
              </span>
              <span className="text-fg-quiet">Begge veje · samme session</span>
            </div>

            <ul className="relative mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              {OUTCOMES.map((item) => (
                <li
                  key={item.title}
                  className="rounded-xl border border-border-soft bg-surface-muted/40 px-3.5 py-3 text-left"
                >
                  <p className="font-sans text-[12px] font-semibold text-fg">{item.title}</p>
                  <p className="mt-1 font-sans text-[11px] leading-snug text-fg-muted">
                    {item.body}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="mx-auto max-w-[52ch] text-center font-sans text-[13px] leading-relaxed text-fg-soft">
          2-vejs: Claude kan læse CRM og skrive tilbage (whitelist + RBAC). Samme
          session / service token som webappen — ingen parallel sandhed.
        </p>
      </div>
    </section>
  );
}
