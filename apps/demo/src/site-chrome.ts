import { createSvgIcon } from '@ldforge/core';
import logoMark from '../assets/logo-mark.svg';

const themeKey = 'ldforge.site.theme';

const themes = {
  system: {
    label: 'System',
    next: 'dark',
    icon: createSvgIcon(['M3 4h18v13H3zM8 21h8m-4-4v4']),
  },
  dark: {
    label: 'Dark',
    next: 'light',
    icon: createSvgIcon(['M20.9 13.4A9 9 0 0 1 10.6 3.1a9 9 0 1 0 10.3 10.3Z']),
  },
  light: {
    label: 'Light',
    next: 'system',
    icon: createSvgIcon([
      'M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
      'M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4m0-14.2-1.4 1.4M6.3 17.7l-1.4 1.4',
    ]),
  },
} as const;

function mountThemeToggle(navigation: HTMLElement): void {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'site-theme-toggle';
  let theme: keyof typeof themes = 'system';
  function apply(value: string | null): void {
    theme = value === 'light' || value === 'dark' ? value : 'system';
    const current = themes[theme];
    const label = `Color theme: ${current.label}. Switch to ${themes[current.next].label}.`;
    document.documentElement.dataset.siteTheme = theme;
    button.replaceChildren(current.icon(document));
    button.setAttribute('aria-label', label);
    button.title = label;
  }
  try {
    apply(localStorage.getItem(themeKey));
  } catch {
    apply(null);
  }
  button.addEventListener('click', () => {
    apply(themes[theme].next);
    try {
      localStorage.setItem(themeKey, theme);
    } catch {
      // The current page still honors the selected theme when storage is blocked.
    }
  });
  navigation.append(button);
}

/** Shared public-site identity on every demo/documentation entry point. */
export function mountSiteChrome(): void {
  const main = document.querySelector('main');
  const navigation = main?.querySelector<HTMLElement>('header nav');
  if (!main || !navigation) return;
  const wordmark = main.querySelector('.wordmark');
  if (wordmark) {
    const image = document.createElement('img');
    image.src = logoMark;
    image.alt = '';
    image.width = 34;
    image.height = 34;
    image.className = 'wordmark-symbol';
    wordmark.prepend(image);
  }
  const releases = document.createElement('a');
  releases.href = './releases.html';
  releases.textContent = 'Release notes';
  if (location.pathname.endsWith('/releases.html'))
    releases.setAttribute('aria-current', 'page');
  navigation.append(releases);
  const repository = document.createElement('a');
  repository.href = 'https://github.com/mightymax/ldforge';
  repository.className = 'repository-link';
  repository.textContent = 'GitHub ↗';
  repository.setAttribute('aria-label', 'LDForge on GitHub');
  repository.target = '_blank';
  repository.rel = 'noopener noreferrer';
  navigation.append(repository);
  mountThemeToggle(navigation);
  const imprint = document.createElement('footer');
  imprint.className = 'site-imprint';
  imprint.setAttribute('aria-label', 'Imprint and copyright');
  imprint.innerHTML = `<p>IMPRINT</p><div><span>© 2026 | <a href="https://ldmax.nl/" target="_blank" rel="noopener noreferrer">LDMax</a></span><span>LDForge · Open-source SPARQL tooling</span><a href="https://github.com/mightymax/ldforge/blob/main/LICENSE" target="_blank" rel="noopener noreferrer" class="license-link"><svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"><path d="M12 3v17M7 21h10M4 7l8-3 8 3M4 7l-3 7h6L4 7Zm16 0-3 7h6l-3-7Z" /></svg>MIT</a></div>`;
  main.append(imprint);
}
