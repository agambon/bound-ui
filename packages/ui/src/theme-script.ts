// Zero-dependency pre-paint theme initialization exports safe for server components, Astro
// frontmatter, Remix loaders, and HTML transforms. Keep pure constants only with zero imports.

export const THEME_STORAGE_KEY = 'bound-theme' as const;
export const CONTRAST_STORAGE_KEY = 'bound-contrast' as const;
export const DENSITY_STORAGE_KEY = 'bound-density' as const;
export const MOTION_STORAGE_KEY = 'bound-motion' as const;

/**
 * Synchronous inline head script that marks JS active and applies stored color scheme, contrast,
 * density, motion, color-scheme, and theme-color meta values before first paint. Kept constant
 * with no runtime interpolation so strict static CSP SHA-256 script hashes stay stable across
 * builds.
 */
export const THEME_INIT_SCRIPT: string = `{const d=document.documentElement;d.dataset.js='1';try{const t=localStorage.getItem('bound-theme'),k=localStorage.getItem('bound-contrast'),n=localStorage.getItem('bound-density'),o=localStorage.getItem('bound-motion');if(t==='light'||t==='dark')d.dataset.theme=t;if(k==='standard'||k==='high')d.dataset.contrast=k;if(n==='comfortable'||n==='compact')d.dataset.density=n;if(o==='full'||o==='reduced')d.dataset.motion=o}catch{/* storage blocked: defaults apply */}const m=q=>matchMedia(q).matches,s=d.dataset.theme||(m('(prefers-color-scheme: dark)')?'dark':'light'),k=d.dataset.contrast||(m('(prefers-contrast: more)')?'high':'standard'),r=k==='high'?s+'-contrast':s;d.style.colorScheme=s;for(const c of document.querySelectorAll('meta[name="theme-color"]:not([media])')){const h=c.getAttribute('data-'+r);if(h)c.content=h}}`;
