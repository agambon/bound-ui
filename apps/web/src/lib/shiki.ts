import { createCssVariablesTheme, createHighlighter, type Highlighter } from 'shiki';

// Server only. Shiki emits `var(--bound-shiki-*)` colors, which app.css maps onto --bound-syntax-* tokens,
// so highlighted code follows the active theme with zero hex values in the markup.
const THEME_NAME = 'bound-css-vars';
const LANGS = ['tsx', 'ts', 'css', 'json', 'bash', 'markdown'] as const;
export type CodeLang = (typeof LANGS)[number];

const theme = createCssVariablesTheme({
  name: THEME_NAME,
  variablePrefix: '--bound-shiki-',
  variableDefaults: {},
  fontStyle: true,
});

let highlighter: Promise<Highlighter> | undefined;

export async function highlight(code: string, lang: CodeLang): Promise<string> {
  highlighter ??= createHighlighter({ themes: [theme], langs: [...LANGS] });
  return (await highlighter).codeToHtml(code.trimEnd(), { lang, theme: THEME_NAME });
}
