/* ============================================================================
   Style-recalc benchmark.

   Drives the hue slider the way a real drag does — set value, dispatch input,
   then read back a computed color so the browser must finish the recalc before
   the next tick. Everything the CSS functions do lands inside the measurement;
   nothing here computes color itself.

   The tick count is calibrated to the machine so a naive build (tens of ms per
   recalc) and an optimized one (well under a ms) both finish in about a second.

   Byte-identical on all three published branches — the only real diff between
   them is okhst.css.
   ============================================================================ */

/* One tick on the naive build can cost ~1000× what it costs on the optimized
   one, so the shape of the run is calibrated rather than fixed: aim each sample
   at TARGET_SAMPLE_MS and the whole run at TOTAL_BUDGET_MS. A fast build gets
   many ticks per sample; a slow one drops to a single tick and fewer samples. */
const TARGET_SAMPLE_MS = 150;
const TOTAL_BUDGET_MS = 3000;
const WARMUP_TICKS = 3;
const CALIBRATION_TICKS = 2;
const MIN_TICKS = 1;
const MAX_TICKS = 60;
const MIN_SAMPLES = 3;
const MAX_SAMPLES = 5;

const root = document.documentElement;

/* Sweep the hue circle rather than nudging one value: different hues take
   different branches of the cusp gate, so this averages over all three.
   13 and 361 are coprime, so the sequence visits every whole hue before it
   repeats and no two consecutive ticks are equal. */
const hueAt = (n) => (n * 13) % 361;

/* Counter runs across the whole session, not per call: a tick that re-sets the
   hue it already has invalidates nothing and would time an empty recalc. */
let tickSeq = 0;

function runTicks(hueEl, probe, ticks) {
  const start = performance.now();
  for (let i = 0; i < ticks; i++) {
    hueEl.value = String(hueAt(tickSeq++));
    hueEl.dispatchEvent(new Event('input', { bubbles: true }));
    // Reading a --ghst-produced color forces the pending recalc to complete.
    getComputedStyle(probe).backgroundColor;
  }
  return performance.now() - start;
}

const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));

/* Give the browser a chance to paint the "measuring…" label before we block the
   main thread. rAF does not fire in a background tab, so a timer backstops it —
   otherwise clicking Measure and switching away would hang the button. */
function afterPaint(fn) {
  let ran = false;
  const once = () => {
    if (ran) return;
    ran = true;
    fn();
  };
  requestAnimationFrame(() => requestAnimationFrame(once));
  setTimeout(once, 50);
}

function describeMode() {
  const space =
    getComputedStyle(root).getPropertyValue('--okhst-space').trim() === '1'
      ? 'OKHSL'
      : 'OKHST';
  const steps = document.getElementById('steps')?.value ?? '?';
  const scheme = root.classList.contains('dark') ? 'dark' : 'light';
  const contrast = root.classList.contains('hc') ? ' · high contrast' : '';
  // A background tab gets throttled, which inflates and destabilises timings.
  const throttled = document.hidden ? ' · ⚠ tab not visible' : '';
  return `${space} · steps ${steps} · ${scheme}${contrast}${throttled}`;
}

function measure(hueEl, probe) {
  const restore = hueEl.value;

  // Warm up first and throw the result away — the first recalc after load is
  // an order of magnitude slower than steady state and would wreck the
  // calibration. Only then time a couple of ticks to size the run.
  runTicks(hueEl, probe, WARMUP_TICKS);
  const perTick = runTicks(hueEl, probe, CALIBRATION_TICKS) / CALIBRATION_TICKS;
  const ticks = clamp(Math.round(TARGET_SAMPLE_MS / perTick), MIN_TICKS, MAX_TICKS);
  const sampleCount = clamp(
    Math.floor(TOTAL_BUDGET_MS / (ticks * perTick)),
    MIN_SAMPLES,
    MAX_SAMPLES,
  );

  const samples = [];
  for (let i = 0; i < sampleCount; i++) {
    samples.push(runTicks(hueEl, probe, ticks) / ticks);
  }

  hueEl.value = restore;
  hueEl.dispatchEvent(new Event('input', { bubbles: true }));

  // Report the fastest sample, not the median. Interference only ever adds
  // time, so the minimum is the closest estimate of what the recalc actually
  // costs — and it stays stable when the tab gets throttled mid-run.
  return { ms: Math.min(...samples), samples, ticks };
}

export function mountMeasure(mount) {
  if (!mount) return;

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'measure__btn';
  button.textContent = 'Measure';

  const out = document.createElement('span');
  out.className = 'measure__out';

  button.addEventListener('click', () => {
    const hueEl = document.getElementById('hue');
    const swatches = document.querySelectorAll('.swatch');
    const probe = swatches[swatches.length - 1];
    if (!hueEl || !probe) return;

    button.disabled = true;
    out.textContent = 'measuring…';

    afterPaint(() => {
      const mode = describeMode();
      const { ms, samples, ticks } = measure(hueEl, probe);

      out.textContent = `${ms.toFixed(2)} ms/recalc · ${mode}`;
      out.title =
        `${samples.length} samples × ${ticks} ticks — ` +
        samples.map((s) => s.toFixed(2)).join(', ');
      console.log('[okhst] %s ms/recalc · %s', ms.toFixed(2), mode, samples);

      button.disabled = false;
    });
  });

  mount.replaceChildren(button, out);
}
