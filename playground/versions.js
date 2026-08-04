/* ============================================================================
   Version switcher.

   Three builds of this playground are published side by side, differing only in
   how okhst.css factors the color math:

     /            optimized     hue-only cusp cache hoisted to :root
     /subfunctions/  sub-functions  the cusp math split into @functions
     /naive/         naive          everything as function-locals, cusp inline

   The current version is derived from location.pathname rather than baked in,
   so this file stays byte-identical on all three branches — the only real diff
   between them is okhst.css.
   ============================================================================ */

const VERSIONS = [
  { slug: '', label: 'optimized' },
  { slug: 'subfunctions', label: 'sub-functions' },
  { slug: 'naive', label: 'naive' },
];

const SLUGS = VERSIONS.map((v) => v.slug).filter(Boolean);

/* pathname -> { base, current }. Handles a missing trailing slash and an
   explicit /index.html; base keeps its trailing slash. */
function resolveLocation() {
  let path = location.pathname.replace(/index\.html$/, '');
  if (!path.endsWith('/')) path += '/';
  for (const slug of SLUGS) {
    if (path.endsWith(`/${slug}/`)) {
      return { base: path.slice(0, -(slug.length + 1)), current: slug };
    }
  }
  return { base: path, current: '' };
}

export function mountVersions(root) {
  if (!root) return;
  const { base, current } = resolveLocation();

  const frag = document.createDocumentFragment();
  const caption = document.createElement('span');
  caption.className = 'versions__caption';
  caption.textContent = 'Version:';
  frag.appendChild(caption);

  for (const { slug, label } of VERSIONS) {
    if (slug === current) {
      const here = document.createElement('span');
      here.className = 'versions__current';
      here.setAttribute('aria-current', 'page');
      here.textContent = label;
      frag.appendChild(here);
    } else {
      const link = document.createElement('a');
      link.href = slug ? `${base}${slug}/` : base;
      link.textContent = label;
      frag.appendChild(link);
    }
  }

  root.replaceChildren(frag);
}
