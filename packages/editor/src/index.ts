import { createAboutControl } from './about.js';
import { createShareDialog } from './share-dialog.js';
import { createKeyboardHelp } from './keyboard-help.js';
import { runShortcutLabel } from './keyboard.js';
import { createEditorResize } from './editor-resize.js';
import {
  createAutoGrowControl,
  DEFAULT_EDITOR_ROWS,
  validateEditorRows,
} from './editor-height.js';
import { renderRendererInfo } from './renderer-info.js';
import { applyTheme, themeTokens } from './theme.js';
import {
  validateShortUrl,
  createShareLink,
  queryWithRenderer,
  queryWithEndpoint,
} from './share.js';
import {
  createFontSizeControl,
  DEFAULT_FONT_SIZE,
  validateFontSize,
} from './font-size.js';
import { createRendererWizard } from './renderer-wizard.js';
import type { RendererWizardApi } from './renderer-wizard.js';
export type {
  RendererWizardApi,
  RendererHeaderConfig,
} from './renderer-wizard.js';
import {
  prefixFolding,
  prefixFoldRanges,
  prefixesCollapsed,
  setPrefixesCollapsed,
} from './prefix-folding.js';
import { foldEffect, unfoldEffect, foldKeymap } from '@codemirror/language';
import { createToolbar } from './toolbar.js';
import type { ToolbarApi, ToolbarOptions } from './toolbar-types.js';
export { buttonGroupTypes } from './toolbar-types.js';
export type {
  ToolbarApi,
  ToolbarOptions,
  ToolbarButtonHandle,
  ToolbarButtonGroupHandle,
  ButtonGroupOptions,
  ButtonGroupType,
  ToolbarButtonInput,
  ToolbarButtonUpdate,
} from './toolbar-types.js';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  isolateHistory,
  indentWithTab,
} from '@codemirror/commands';
import {
  syntaxHighlighting,
  defaultHighlightStyle,
  HighlightStyle,
} from '@codemirror/language';
import { sparqlSupport, createSparqlCompletion } from './sparql/index.js';
import { closeCompletion } from '@codemirror/autocomplete';
import { namespaceCatalog } from './sparql/vocabulary.js';
import { createPrefixPicker } from './prefix-picker.js';
import { resolveControls } from './controls.js';
import type { EditorControls } from './controls.js';
import { createTabApi } from './tab-api.js';
import type { TabCollection, EditorWarning } from './tab-api.js';
import type { FormatOptions } from './sparql/format.js';
export type { EditorControls } from './controls.js';
export type {
  TabCollection,
  QueryTabHandle,
  AddTabOptions,
  PrefixInput,
  EditorWarning,
} from './tab-api.js';
import type { SparqlOptions, Vocabulary } from './sparql/index.js';
export * from './sparql/index.js';
const queryHighlightStyle = HighlightStyle.define(
  defaultHighlightStyle.specs.map((spec) =>
    typeof spec.color === 'string'
      ? {
          ...spec,
          color:
            'var(--ldforge-syntax-' +
            spec.color.slice(1) +
            ', ' +
            spec.color +
            ')',
        }
      : spec,
  ),
);

import {
  parseQueryViewDirectives,
  createSvgIcon,
  PluginRegistry,
  QueryController,
  localize,
  resolveLocale,
  translate,
} from '@ldforge/core';
import { appendIcon } from './icons.js';
import { createResultExport } from './result-export.js';
import { formatQueryStatus } from './query-status.js';
import { QueryTabs, renderQueryTabs } from './query-tabs.js';
import type { QueryWorkspace } from './query-tabs.js';
export { parseQueryWorkspace } from './query-tabs.js';
export type { QueryWorkspace, QueryTab } from './query-tabs.js';
import type {
  ButtonPlugin,
  EditorContext,
  QueryExecutor,
  ResultRendererPlugin,
  SettingsPlugin,
  Locale,
  LocalePreference,
} from '@ldforge/core';

export type {
  ResultRendererContext,
  RendererWizardSchema,
  RendererWizardOption,
  RendererBindingContract,
  QueryViewDirectives,
  ButtonPlugin,
  PluginIcon,
  EditorContext,
  ResultRendererPlugin,
  SettingsPlugin,
  Locale,
  LocalePreference,
} from '@ldforge/core';

/** Host-owned shortening integration. Return an absolute HTTP(S) URL. */
export type ShareUrlShortener = (
  url: string,
  query: string,
) => string | Promise<string>;

export interface EditorOptions {
  readonly executor: QueryExecutor;
  /** Optional same-document host for the complete results panel. Host contents are preserved. */
  readonly resultsContainer?: HTMLElement;
  readonly query?: string;
  /** Absolute recipient page URL. Defaults to the current page URL. */
  readonly shareBaseUrl?: string;
  /** Used by copyShareLink and the share button; failures reject without copying. */
  readonly shortenShareUrl?: ShareUrlShortener;
  /** Offer explicit execute=true short links; the host must implement URL execution. */
  readonly shareAutoRun?: boolean;
  /** Applied connection endpoint to include when the query has none. Read at share time. */
  readonly shareEndpoint?: string | (() => string | undefined);
  /** Initially collapse PREFIX declarations on each tab. Defaults to false. */
  readonly prefixesCollapsed?: boolean;
  /** Built-in UI visibility; all flags default to true. False hides all built-in controls. */
  readonly controls?: EditorControls | false;
  /** Unknown shorthand prefix notifications; defaults to console.warn. */
  readonly onWarning?: (warning: EditorWarning) => void;
  readonly sparql?: SparqlOptions;
  readonly workspace?: QueryWorkspace;
  /** Detached workspace after every tab/text mutation. The host owns persistence. */
  readonly onWorkspaceChange?: (workspace: QueryWorkspace) => void;
  /** Project preference. Defaults to browser detection, with English fallback. */
  readonly locale?: LocalePreference;
  /** Restored user choice, which takes precedence over the project preference. */
  readonly userLocale?: LocalePreference;
  readonly onLocaleChange?: (preference: LocalePreference) => void;
  /** CodeMirror query text size only, 10–24px. */
  readonly fontSize?: number;
  /** Query viewport in visual lines; minimum when autoGrow is true. Defaults to 15. */
  readonly editorRows?: number;
  /** Grow with query content instead of scrolling a fixed viewport. Defaults to true. */
  readonly autoGrow?: boolean;
  readonly onAutoGrowChange?: (enabled: boolean) => void;
  readonly onEditorRowsChange?: (rows: number) => void;
  /** Instance accent as an opaque #RGB or #RRGGBB color. Omit for the default theme. */
  readonly themeMainColor?: string;
  readonly onFontSizeChange?: (size: number) => void;
  /** Omit to use the combined Run/Stop button; provide an array to replace the toolbar. */
  readonly buttons?: readonly ButtonPlugin[];
  /** Optional dropdown presentation and additional declarative button groups. */
  readonly toolbar?: ToolbarOptions;
  readonly renderers?: readonly ResultRendererPlugin[];
  /** Show the dropdown of other registered renderers. Defaults to true. */
  readonly availablePlugins?: boolean;
  /** Renderers pinned on the result bar, by registered ID or descriptor. Defaults to Table and JSON. */
  readonly visiblePlugins?: readonly (string | ResultRendererPlugin)[];
  readonly settings?: readonly SettingsPlugin[];
  readonly extensions?: readonly Extension[];
  readonly onQueryChange?: (query: string) => void;
}
export interface ForgeEditor extends EditorContext {
  /** Replace the editor-wide dataset vocabulary; omit it to restore the fallback. */
  setVocabulary(vocabulary?: Vocabulary): void;
  /** Whether every PREFIX group in the active query is folded. False if none. */
  arePrefixesCollapsed(): boolean;
  /** Changes presentation only; never edits the query. */
  setPrefixesCollapsed(collapsed: boolean): void;
  /** Returns the resulting collapsed state. False when no PREFIX exists. */
  togglePrefixes(): boolean;
  /** Move the complete results panel; omit the host to restore the classic layout. */
  setResultsContainer(container?: HTMLElement): void;
  getToolBar(): ToolbarApi;
  /** Registered renderers only; does not load their external visual libraries. */
  getRenderers(): readonly ResultRendererPlugin[];
  showAvailablePlugins(): void;
  hideAvailablePlugins(): void;
  /** Pin a registered renderer without selecting it or changing its support predicate. */
  showPlugin(plugin: string | ResultRendererPlugin): void;
  /** Unpin a renderer; an active renderer remains visible until another is selected. */
  hidePlugin(plugin: string | ResultRendererPlugin): void;
  getRendererWizard(): RendererWizardApi;
  /** Share URL for the active query, including its selected renderer. Does not edit. */
  getShareLink(): string;
  /** Copy the share URL and persist its renderer header as one undoable edit. */
  copyShareLink(): Promise<string>;
  getThemeMainColor(): string | undefined;
  /** Undefined restores the default theme. */
  setThemeMainColor(color?: string): void;
  getEditorRows(): number;
  setEditorRows(rows: number): void;
  isAutoGrowEnabled(): boolean;
  setAutoGrow(enabled: boolean): void;
  getFontSize(): number;
  setFontSize(size: number): void;
  isLoadingIndicatorEnabled(): boolean;
  setLoadingIndicatorEnabled(enabled: boolean): void;
  getWorkspace(): QueryWorkspace;
  /** Live indexable collection; handles remain stable across edits and renaming. */
  getTabs(): TabCollection;
  /** Format the currently active tab; the async result never overwrites a newer edit. */
  formatQuery(options?: FormatOptions): Promise<string>;
  focus(): void;
  destroy(): void;
}

export function createRunButton(): ButtonPlugin {
  const label = { en: 'Run query', nl: 'Query uitvoeren' };
  const stopLabel = { en: 'Stop query', nl: 'Query stoppen' };
  const title = {
    en: `Run query (${runShortcutLabel()})`,
    nl: `Query uitvoeren (${runShortcutLabel()})`,
  };
  const icon = createSvgIcon(['m8 4 12 8-12 8z']);
  const stopIcon = createSvgIcon(['M6 6h12v12H6z']);
  return {
    id: 'run',
    group: 'query',
    label,
    title,
    icon,
    getLabel(context) {
      return context.getState().status === 'running' ? stopLabel : this.label;
    },
    getTitle(context) {
      return context.getState().status === 'running'
        ? stopLabel
        : (this.title ?? this.label);
    },
    getIcon(context) {
      return context.getState().status === 'running' ? stopIcon : this.icon;
    },
    execute(context) {
      if (context.getState().status === 'running') context.cancel();
      else return context.run();
    },
  };
}
export function createCancelButton(): ButtonPlugin {
  return {
    id: 'cancel',
    icon: createSvgIcon(['M6 6h12v12H6z']),
    group: 'query',
    label: { en: 'Cancel', nl: 'Annuleren' },
    isDisabled: (context) => context.getState().status !== 'running',
    execute: (context) => context.cancel(),
  };
}

let settingsPanelNumber = 0;

/** Mounts an isolated editor; destroy it before unmounting the host. */
export function createEditor(
  container: HTMLElement,
  options: EditorOptions,
): ForgeEditor {
  let themeMainColor = options.themeMainColor;
  let tokens = themeTokens(themeMainColor);
  let fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
  validateFontSize(fontSize);
  let editorRows = options.editorRows ?? DEFAULT_EDITOR_ROWS;
  validateEditorRows(editorRows);
  let autoGrow = options.autoGrow ?? true;
  const controls = resolveControls(options.controls);
  let loadingIndicatorEnabled = controls.loadingIndicator;
  const buttons = new PluginRegistry(
    (options.buttons ?? [createRunButton()]).filter(
      (button) =>
        (button.id !== 'run' || controls.run) &&
        (button.id !== 'cancel' || controls.cancel),
    ),
  );
  const renderers = new PluginRegistry(options.renderers);
  let availablePluginsVisible = options.availablePlugins ?? true;
  function registeredPluginId(plugin: string | ResultRendererPlugin): string {
    const id = typeof plugin === 'string' ? plugin : plugin.id;
    if (!renderers.list().some((renderer) => renderer.id === id))
      throw new TypeError(`Unknown result renderer: ${id}`);
    return id;
  }
  const visiblePlugins = new Set(
    options.visiblePlugins?.map(registeredPluginId) ?? ['table', 'json'],
  );
  const settings = new PluginRegistry(options.settings);
  const catalog = namespaceCatalog(options.sparql ?? {});
  const completion = createSparqlCompletion(options.sparql);
  const settingsCleanups: (() => void)[] = [];
  const settingsViews: {
    plugin: SettingsPlugin;
    heading: HTMLElement;
    content: HTMLElement;
  }[] = [];
  let userLocale = options.userLocale ?? 'auto';
  let locale: Locale = resolveLocale(
    userLocale === 'auto' ? (options.locale ?? 'auto') : userLocale,
  );
  const localeCompartment = new Compartment();
  const controller = new QueryController(options.executor);
  const queryTabs = new QueryTabs(options.query, options.workspace);
  const doc = container.ownerDocument;
  if (
    options.resultsContainer &&
    options.resultsContainer.ownerDocument !== doc
  )
    throw new TypeError('resultsContainer must belong to the editor document.');
  const root = doc.createElement('section');
  root.className = 'ldforge';
  applyTheme(root, {}, tokens);
  root.setAttribute('aria-label', 'SPARQL editor');
  const toolbar = doc.createElement('div');
  toolbar.className = 'ldforge-toolbar';
  toolbar.setAttribute('role', 'group');
  toolbar.setAttribute('aria-label', 'Query actions');
  const coreActions = doc.createElement('div');
  coreActions.className = 'ldforge-core-actions';
  const customActions = doc.createElement('div');
  customActions.className = 'ldforge-custom-actions';
  customActions.setAttribute('role', 'group');
  const tools = doc.createElement('div');
  tools.className = 'ldforge-button-group ldforge-core-tools';
  tools.setAttribute('role', 'group');
  const toolsTrigger = doc.createElement('button');
  toolsTrigger.type = 'button';
  toolsTrigger.className = 'ldforge-tools-trigger';
  appendIcon(toolsTrigger, createSvgIcon(['M4 6h16M4 12h16M4 18h16']));
  toolsTrigger.setAttribute('aria-expanded', 'false');
  tools.id = `ldforge-tools-${settingsPanelNumber + 1}`;
  toolsTrigger.setAttribute('popovertarget', tools.id);
  toolsTrigger.setAttribute('aria-controls', tools.id);
  const compactTools = doc.defaultView?.matchMedia?.('(max-width: 540px)');
  function updateToolsLayout(): void {
    if (tools.matches(':popover-open')) tools.hidePopover();
    tools.toggleAttribute('popover', Boolean(compactTools?.matches));
    if (compactTools?.matches) tools.setAttribute('popover', 'auto');
    if (!tools.childElementCount) toolsTrigger.remove();
    else if (!toolsTrigger.parentElement) tools.before(toolsTrigger);
    toolsTrigger.hidden = !compactTools?.matches;
    toolsTrigger.setAttribute('aria-expanded', 'false');
  }
  tools.addEventListener('toggle', () => {
    toolsTrigger.setAttribute(
      'aria-expanded',
      String(tools.matches(':popover-open')),
    );
  });
  toolsTrigger.addEventListener('click', () => {
    const rect = toolsTrigger.getBoundingClientRect();
    tools.style.setProperty('--ldforge-tools-top', `${rect.bottom + 4}px`);
    tools.style.setProperty(
      '--ldforge-tools-right',
      `${Math.max(8, (doc.defaultView?.innerWidth ?? 0) - rect.right)}px`,
    );
  });
  tools.addEventListener('click', (event) => {
    if (
      (event.target as Element).closest('button') &&
      tools.matches(':popover-open')
    )
      tools.hidePopover();
  });
  root.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !compactTools?.matches) return;
      const panel = (event.target as Element).closest<HTMLElement>(
        '.ldforge-tool-panel',
      );
      if (!panel) return;
      setTimeout(() => {
        if (panel.hidden && toolsTrigger.isConnected) toolsTrigger.focus();
      }, 0);
    },
    true,
  );
  compactTools?.addEventListener('change', updateToolsLayout);
  toolbar.append(coreActions, customActions, toolsTrigger, tools);
  const tabBar = doc.createElement('div');
  tabBar.className = 'ldforge-tabs';
  tabBar.hidden = !controls.tabs;
  const editorHost = doc.createElement('div');
  editorHost.className = 'ldforge-code';
  editorHost.dataset.autoGrow = String(autoGrow);
  editorHost.style.setProperty('--ldforge-query-rows', String(editorRows));
  editorHost.style.setProperty('--ldforge-query-font-size', `${fontSize}px`);
  editorHost.id = `ldforge-query-${settingsPanelNumber + 1}`;
  editorHost.setAttribute('role', 'tabpanel');
  tabBar.dataset.panelId = editorHost.id;
  const status = doc.createElement('p');
  status.className = 'ldforge-status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  const resultToolbar = doc.createElement('div');
  resultToolbar.className = 'ldforge-result-toolbar';
  const rendererWarning = doc.createElement('div');
  rendererWarning.className = 'ldforge-renderer-warning';
  rendererWarning.setAttribute('role', 'status');
  rendererWarning.hidden = true;
  appendIcon(
    rendererWarning,
    createSvgIcon(['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18', 'M12 7v6m0 3v.01']),
  );
  const rendererWarningText = doc.createElement('span');
  rendererWarning.append(rendererWarningText);
  const rendererInfo = doc.createElement('section');
  rendererInfo.className = 'ldforge-renderer-info';
  rendererInfo.id = `${editorHost.id}-renderer-info`;
  rendererInfo.hidden = true;
  const resultTabs = doc.createElement('div');
  resultTabs.className = 'ldforge-result-tabs';
  resultTabs.setAttribute('role', 'tablist');
  resultTabs.hidden = true;
  const exportHost = doc.createElement('div');
  exportHost.className = 'ldforge-result-export';
  exportHost.hidden = true;
  const loadingIndicator = doc.createElement('div');
  loadingIndicator.className = 'ldforge-loading-indicator';
  loadingIndicator.setAttribute('role', 'status');
  const spinner = doc.createElement('span');
  spinner.className = 'ldforge-spinner';
  spinner.setAttribute('aria-hidden', 'true');
  const loadingLabel = doc.createElement('span');
  loadingIndicator.append(spinner, loadingLabel);
  const rendererDocs = doc.createElement('a');
  rendererDocs.className = 'ldforge-renderer-docs';
  rendererDocs.target = '_blank';
  rendererDocs.rel = 'noopener noreferrer';
  rendererDocs.hidden = true;
  appendIcon(
    rendererDocs,
    createSvgIcon(['M4 3h7l1 2 1-2h7v16h-7l-1 2-1-2H4zM12 5v16']),
  );
  resultToolbar.append(resultTabs, status, rendererDocs, exportHost);
  const output = doc.createElement('div');
  output.className = 'ldforge-results';
  output.id = `${editorHost.id}-results`;
  output.setAttribute('role', 'tabpanel');
  output.tabIndex = 0;
  output.setAttribute('aria-label', 'Query results');
  const settingsPanel = doc.createElement('div');
  settingsPanel.className = 'ldforge-settings ldforge-tool-panel';
  settingsPanel.id = `ldforge-settings-${++settingsPanelNumber}`;
  settingsPanel.hidden = true;
  settingsPanel.setAttribute('role', 'region');
  settingsPanel.setAttribute('aria-label', translate(locale, 'settings'));
  const languageLabel = doc.createElement('label');
  languageLabel.className = 'ldforge-language';
  const languageText = doc.createElement('span');
  const languageSelect = doc.createElement('select');
  const defaultLanguage = doc.createElement('option');
  defaultLanguage.value = 'auto';
  languageSelect.append(defaultLanguage);
  for (const [value, label] of [
    ['en', 'English'],
    ['nl', 'Nederlands'],
  ]) {
    const option = doc.createElement('option');
    option.value = value ?? '';
    option.textContent = label ?? '';
    languageSelect.append(option);
  }
  const languageHelp = doc.createElement('p');
  languageHelp.className = 'ldforge-language-help';
  languageLabel.append(languageText, languageSelect);
  languageLabel.hidden = !controls.language;
  languageHelp.hidden = !controls.language;
  settingsPanel.append(languageLabel, languageHelp);
  const fontSizeControl = createFontSizeControl(
    doc,
    () => fontSize,
    () => locale,
    (size) => context.setFontSize(size),
  );
  fontSizeControl.element.hidden = !controls.fontSize;
  settingsPanel.append(fontSizeControl.element);
  const autoGrowControl = createAutoGrowControl(
    doc,
    () => autoGrow,
    () => locale,
    (enabled) => context.setAutoGrow(enabled),
  );
  autoGrowControl.element.hidden = !controls.autoGrow;
  settingsPanel.append(autoGrowControl.element);
  const editorResize = createEditorResize({
    editor: editorHost,
    getRows: () => editorRows,
    getLocale: () => locale,
    resize(rows) {
      context.setAutoGrow(false);
      context.setEditorRows(rows);
    },
  });
  editorResize.element.hidden = !controls.resizeEditor;
  const footer = doc.createElement('footer');
  footer.className = 'ldforge-footer';
  footer.hidden = !controls.about;
  if (controls.about) footer.append(createAboutControl(doc, locale));
  const toggle = doc.createElement('button');
  const resultsPanel = doc.createElement('section');
  resultsPanel.className = 'ldforge-results-panel';
  applyTheme(resultsPanel, {}, tokens);
  resultsPanel.append(resultToolbar, rendererWarning, rendererInfo, output);
  root.append(
    toolbar,
    settingsPanel,
    tabBar,
    editorHost,
    editorResize.element,
    resultsPanel,
    footer,
  );
  container.append(root);
  function placeResults(target?: HTMLElement): void {
    if (
      target &&
      (target.ownerDocument !== doc ||
        root.contains(target) ||
        resultsPanel.contains(target))
    )
      throw new TypeError(
        'resultsContainer must be a same-document host outside the editor and results panel.',
      );
    resultsPanel.classList.toggle('ldforge', target !== undefined);
    resultsPanel.setAttribute('aria-label', translate(locale, 'results'));
    if (target) target.append(resultsPanel);
    else root.insertBefore(resultsPanel, footer);
  }
  placeResults(options.resultsContainer);
  let disposed = false;
  let cleanup: (() => void) | undefined;
  let selectedRenderer: string | undefined;
  let shareRequest = 0;
  let formatting = false;
  let executedQuery = '';
  let executedDirectives = parseQueryViewDirectives('');
  let applyPreferredView = false;

  function sharingQuery(): string {
    const query = context.getQuery();
    const declared = parseQueryViewDirectives(query).view;
    const rendererId =
      controller.state.status === 'success'
        ? selectedRenderer
        : (declared ?? renderers.list()[0]?.id);
    const endpoint =
      typeof options.shareEndpoint === 'function'
        ? options.shareEndpoint()
        : options.shareEndpoint;
    return queryWithEndpoint(queryWithRenderer(query, rendererId), endpoint);
  }

  function assertAlive(): void {
    if (disposed) throw new Error('Editor has been destroyed.');
  }
  const prefixCollapseByTab = new Map<string, boolean>();
  let refreshVocabularyPrefixes = () => {};
  const context: ForgeEditor = {
    setVocabulary(vocabulary) {
      assertAlive();
      completion.setVocabulary(vocabulary);
      closeCompletion(view);
      refreshVocabularyPrefixes();
    },
    setResultsContainer(target) {
      assertAlive();
      placeResults(target);
    },
    arePrefixesCollapsed() {
      assertAlive();
      return prefixesCollapsed(view.state);
    },
    setPrefixesCollapsed(collapsed) {
      assertAlive();
      prefixCollapseByTab.set(queryTabs.snapshot().activeId, collapsed);
      setPrefixesCollapsed(view, collapsed);
    },
    togglePrefixes() {
      context.setPrefixesCollapsed(!context.arePrefixesCollapsed());
      return context.arePrefixesCollapsed();
    },
    getThemeMainColor() {
      assertAlive();
      return themeMainColor;
    },
    setThemeMainColor(color) {
      assertAlive();
      const next = themeTokens(color);
      applyTheme(root, tokens, next);
      applyTheme(resultsPanel, tokens, next);
      tokens = next;
      themeMainColor = color;
    },
    getEditorRows() {
      assertAlive();
      return editorRows;
    },
    setEditorRows(rows) {
      assertAlive();
      validateEditorRows(rows);
      if (rows === editorRows) return;
      editorRows = rows;
      editorHost.style.setProperty('--ldforge-query-rows', String(rows));
      editorResize.refresh();
      view.requestMeasure();
      options.onEditorRowsChange?.(rows);
    },
    isAutoGrowEnabled() {
      assertAlive();
      return autoGrow;
    },
    setAutoGrow(enabled) {
      assertAlive();
      if (enabled === autoGrow) return;
      autoGrow = enabled;
      editorHost.dataset.autoGrow = String(enabled);
      autoGrowControl.refresh();
      editorResize.refresh();
      view.requestMeasure();
      options.onAutoGrowChange?.(enabled);
    },
    getFontSize() {
      assertAlive();
      return fontSize;
    },
    setFontSize(size) {
      assertAlive();
      validateFontSize(size);
      if (size === fontSize) return;
      fontSize = size;
      editorHost.style.setProperty('--ldforge-query-font-size', `${size}px`);
      fontSizeControl.refresh();
      editorResize.refresh();
      view.requestMeasure();
      options.onFontSizeChange?.(size);
    },
    isLoadingIndicatorEnabled() {
      assertAlive();
      return loadingIndicatorEnabled;
    },
    setLoadingIndicatorEnabled(enabled) {
      assertAlive();
      loadingIndicatorEnabled = enabled;
      refreshLoadingIndicator();
    },
    getRenderers() {
      assertAlive();
      return renderers.list();
    },
    showAvailablePlugins() {
      assertAlive();
      availablePluginsVisible = true;
      refreshPluginPicker();
    },
    hideAvailablePlugins() {
      assertAlive();
      availablePluginsVisible = false;
      refreshPluginPicker();
    },
    showPlugin(plugin) {
      assertAlive();
      visiblePlugins.add(registeredPluginId(plugin));
      refreshPluginPicker();
    },
    hidePlugin(plugin) {
      assertAlive();
      visiblePlugins.delete(registeredPluginId(plugin));
      refreshPluginPicker();
    },
    getRendererWizard() {
      assertAlive();
      return rendererWizard.api;
    },
    getShareLink() {
      assertAlive();
      return createShareLink(
        options.shareBaseUrl ?? doc.location.href,
        sharingQuery(),
      );
    },
    async copyShareLink() {
      assertAlive();
      const request = ++shareRequest;
      const original = context.getQuery();
      const document = view.state.doc;
      const tabId = queryTabs.snapshot().activeId;
      const query = sharingQuery();
      const fullLink = createShareLink(
        options.shareBaseUrl ?? doc.location.href,
        query,
      );
      let link = fullLink;
      if (options.shortenShareUrl) {
        link = await options.shortenShareUrl(fullLink, query);
        validateShortUrl(link, locale);
        if (
          disposed ||
          request !== shareRequest ||
          document !== view.state.doc ||
          tabId !== queryTabs.snapshot().activeId ||
          fullLink !== context.getShareLink()
        )
          throw new Error(
            locale === 'nl'
              ? 'De deelcontext is gewijzigd. Probeer opnieuw.'
              : 'The share context changed. Please try again.',
          );
      }
      const clipboard = doc.defaultView?.navigator.clipboard;
      if (!clipboard)
        throw new Error(
          locale === 'nl'
            ? 'Klembord is niet beschikbaar.'
            : 'Clipboard is not available.',
        );
      await clipboard.writeText(link);
      if (
        !disposed &&
        tabId === queryTabs.snapshot().activeId &&
        context.getQuery() === original &&
        query !== original
      )
        context.setQuery(query);
      return link;
    },
    getToolBar() {
      assertAlive();
      return toolbarView.api;
    },
    getTabs: () => {
      assertAlive();
      return tabApi.collection;
    },
    formatQuery: (formatOptions) =>
      tabApi.collection.getActive().formatQuery(formatOptions),
    getPrefixes: () => tabApi.collection.getActive().getPrefixes(),
    removePrefix: (prefix) =>
      tabApi.collection.getActive().removePrefix(prefix),
    addPrefix: (prefix, namespace) =>
      tabApi.collection.getActive().addPrefix(prefix, namespace),
    getWorkspace: () => queryTabs.snapshot(),
    getLocale: () => locale,
    setLocale(preference) {
      if (disposed) return;
      userLocale = preference;
      locale = resolveLocale(
        userLocale === 'auto' ? (options.locale ?? 'auto') : userLocale,
      );
      refreshLocale();
      options.onLocaleChange?.(preference);
    },
    getQuery: () => view.state.doc.toString(),
    setQuery(query) {
      if (disposed) return;
      view.dispatch({
        changes: { from: 0, to: view.state.doc.length, insert: query },
        annotations: isolateHistory.of('full'),
      });
    },
    getState: () => controller.state,
    run: () => {
      executedQuery = context.getQuery();
      executedDirectives = parseQueryViewDirectives(executedQuery);
      applyPreferredView = true;
      return controller.run(executedQuery);
    },
    cancel: () => controller.cancel(),
    focus: () => view.focus(),
    destroy() {
      doc.removeEventListener('pointerdown', dismissRendererPicker);
      if (disposed) return;
      compactTools?.removeEventListener('change', updateToolsLayout);
      editorResize.destroy();
      shareControl.destroy();
      keyboardHelp.destroy();
      rendererWizard.destroy();
      toolbarView.destroy();
      resultExport.destroy();
      disposed = true;
      unsubscribe();
      controller.destroy();
      try {
        cleanup?.();
      } finally {
        try {
          for (const dispose of settingsCleanups) dispose();
        } finally {
          view.destroy();
          resultsPanel.remove();
          root.remove();
        }
      }
    },
  };

  function editorLocale(): Extension {
    return [
      EditorView.contentAttributes.of({
        'aria-label': translate(locale, 'query'),
      }),
      EditorState.phrases.of({
        'Fold line': translate(locale, 'foldLine'),
        'Unfold line': translate(locale, 'unfoldLine'),
        'folded code': translate(locale, 'foldedCode'),
        unfold: translate(locale, 'unfold'),
        'Folded lines': translate(locale, 'foldedLines'),
        'Unfolded lines': translate(locale, 'unfoldedLines'),
        to: translate(locale, 'toLine'),
      }),
    ];
  }

  function createState(query: string): EditorState {
    let state = EditorState.create({
      doc: query,
      extensions: [
        lineNumbers(),
        prefixFolding(controls.prefixFolding),
        history(),
        sparqlSupport(options.sparql, () => locale, completion),
        syntaxHighlighting(queryHighlightStyle),
        EditorView.lineWrapping,
        localeCompartment.of(editorLocale()),
        keymap.of([
          {
            key: 'Mod-Enter',
            run: () => {
              void context.run();
              return true;
            },
          },
          indentWithTab,
          ...foldKeymap,
          ...defaultKeymap,
          ...historyKeymap,
        ]),
        EditorView.updateListener.of((update) => {
          if (
            update.transactions.some((transaction) =>
              transaction.effects.some(
                (effect) => effect.is(foldEffect) || effect.is(unfoldEffect),
              ),
            )
          )
            prefixCollapseByTab.set(
              queryTabs.snapshot().activeId,
              prefixesCollapsed(update.state),
            );
          if (update.docChanged) {
            queryTabs.update(update.state.doc.toString());
            options.onQueryChange?.(update.state.doc.toString());
            notifyWorkspace();
            refreshButtons();
          }
        }),
        ...(options.extensions ?? []),
      ],
    });
    if (
      prefixCollapseByTab.get(queryTabs.snapshot().activeId) ??
      options.prefixesCollapsed ??
      false
    )
      state = state.update({
        effects: prefixFoldRanges(state).map((range) => foldEffect.of(range)),
      }).state;
    return state;
  }
  const view = new EditorView({
    parent: editorHost,
    state: createState(queryTabs.query),
  });

  const tabApi = createTabApi({
    snapshot: () => queryTabs.snapshot(),
    locale: () => locale,
    assertAlive,
    catalog,
    warn:
      options.onWarning ??
      ((warning) => console.warn(`[LDForge] ${warning.message}`)),
    setQuery(id, query, changes) {
      if (queryTabs.snapshot().activeId === id) {
        if (changes) {
          // Map cursor/selection through the prefix edits instead of replacing
          // the entire document and mapping every position to its end.
          view.dispatch({ changes, annotations: isolateHistory.of('full') });
        } else context.setQuery(query);
      } else {
        queryTabs.update(query, id);
        notifyWorkspace();
      }
    },
    rename(id, name) {
      queryTabs.rename(id, name);
      refreshTabs();
      notifyWorkspace();
    },
    activate(id) {
      if (queryTabs.select(id)) activateTab();
    },
    delete(id) {
      const before = queryTabs.snapshot().tabs.length;
      const changedActive = queryTabs.close(id);
      if (before === queryTabs.snapshot().tabs.length) return false;
      if (changedActive) activateTab();
      else {
        refreshTabs();
        notifyWorkspace();
      }
      return true;
    },
    add(tabOptions) {
      const id = queryTabs.add(tabOptions);
      if (tabOptions.activate) activateTab();
      else {
        refreshTabs();
        notifyWorkspace();
      }
      return id;
    },
  });
  tabApi.sync();
  function notifyWorkspace(): void {
    tabApi.sync();
    options.onWorkspaceChange?.(queryTabs.snapshot());
  }
  const formatButton = doc.createElement('button');
  formatButton.type = 'button';
  formatButton.className = 'ldforge-icon-button';
  formatButton.innerHTML =
    '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M9 5h11M9 10h8M9 15h11M9 20h8M3 9l3 3-3 3"/></svg>';
  formatButton.addEventListener('click', () => {
    formatting = true;
    refreshButtons();
    status.textContent = translate(locale, 'formatting');
    void context
      .formatQuery()
      .then(() => {
        if (!disposed)
          status.textContent = formatQueryStatus(controller.state, locale);
      })
      .catch((error: unknown) => {
        if (!disposed)
          status.textContent = translate(locale, 'formatFailed', {
            message: error instanceof Error ? error.message : String(error),
          });
      })
      .finally(() => {
        if (!disposed) {
          formatting = false;
          refreshButtons();
        }
      });
  });
  let toolbarView: ReturnType<typeof createToolbar>;
  try {
    toolbarView = createToolbar(
      {
        core: coreActions,
        custom: customActions,
        context,
        getLocale: () => locale,
        isVisible: (plugin) =>
          (plugin.id !== 'run' || controls.run) &&
          (plugin.id !== 'cancel' || controls.cancel),
        assertAlive,
        onError(error) {
          if (!disposed)
            status.textContent = translate(locale, 'actionFailed', {
              message: error instanceof Error ? error.message : String(error),
            });
        },
      },
      buttons.list(),
      options.toolbar,
    );
  } catch (error) {
    controller.destroy();
    view.destroy();
    resultsPanel.remove();
    root.remove();
    throw error;
  }

  const resultExport = createResultExport(
    exportHost,
    status,
    context,
    controls.download,
    () => locale,
  );

  function closeToolPanels(
    except?: 'prefixes' | 'share' | 'keyboard' | 'settings' | 'wizard',
  ) {
    if (except !== 'wizard') rendererWizard.close();
    if (except !== 'prefixes') prefixPicker.close();
    if (except !== 'share') shareControl.close();
    if (except !== 'keyboard') keyboardHelp.close();
    if (except !== 'settings') {
      settingsPanel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
    }
  }

  const prefixPicker = createPrefixPicker(
    view,
    catalog,
    () => locale,
    () => {
      closeToolPanels('prefixes');
    },
    completion.getNamespaces,
  );
  refreshVocabularyPrefixes = prefixPicker.refresh;
  prefixPicker.panel.id = `${editorHost.id}-prefixes`;
  prefixPicker.toggle.setAttribute('aria-controls', prefixPicker.panel.id);
  if (controls.format) tools.append(formatButton);
  if (controls.prefixes) tools.append(prefixPicker.toggle);
  const rendererWizard = createRendererWizard({
    root,
    tools,
    visible: controls.rendererWizard,
    getLocale: () => locale,
    getRenderers: () => renderers.list(),
    getQuery: () => context.getQuery(),
    setQuery: (query) => context.setQuery(query),
    getTabId: () => queryTabs.snapshot().activeId,
    assertAlive,
    onOpen() {
      closeToolPanels('wizard');
    },
  });
  const shareControl = createShareDialog({
    panelId: `${editorHost.id}-share`,
    root,
    tools,
    visible: controls.share,
    getLocale: () => locale,
    shorten: options.shortenShareUrl,
    autoRun: options.shareAutoRun ?? false,
    onOpen() {
      closeToolPanels('share');
    },
    snapshot() {
      const document = view.state.doc;
      const tabId = queryTabs.snapshot().activeId;
      const fullUrl = context.getShareLink();
      const sharedQuery = sharingQuery();
      return {
        query: context.getQuery(),
        sharedQuery,
        fullUrl,
        endpoint: parseQueryViewDirectives(sharedQuery)['sparql-endpoint'],
        isCurrent: () =>
          !disposed &&
          document === view.state.doc &&
          tabId === queryTabs.snapshot().activeId &&
          fullUrl === context.getShareLink(),
      };
    },
  });
  const keyboardHelp = createKeyboardHelp({
    panelId: `${editorHost.id}-keyboard`,
    onOpen: () => closeToolPanels('keyboard'),
    root,
    tools,
    visible: controls.keyboardHelp,
    getLocale: () => locale,
  });
  root.insertBefore(rendererWizard.panel, tabBar);
  root.insertBefore(prefixPicker.panel, tabBar);
  root.insertBefore(shareControl.panel, tabBar);
  root.insertBefore(keyboardHelp.panel, tabBar);

  function refreshButtons(): void {
    formatButton.disabled =
      formatting ||
      controller.state.status === 'running' ||
      !context.getQuery().trim();
    toolbarView.refresh();
  }

  function refreshLoadingIndicator(): void {
    loadingLabel.textContent = translate(locale, 'running');
    if (loadingIndicatorEnabled && controller.state.status === 'running')
      output.append(loadingIndicator);
    else loadingIndicator.remove();
  }

  function refreshPluginPicker(): void {
    const state = controller.state;
    if (state.status !== 'success') return;
    const available = renderers
      .list()
      .filter((plugin) => plugin.supports(state.result));
    renderPluginPicker(
      available,
      available.find((plugin) => plugin.id === selectedRenderer) ??
        available[0],
    );
  }

  function renderPluginPicker(
    available: readonly ResultRendererPlugin[],
    renderer: ResultRendererPlugin | undefined,
  ): void {
    resultTabs.replaceChildren();
    rendererInfo.hidden = true;
    rendererInfo.replaceChildren();
    resultTabs.hidden = renderers.list().length === 0;
    const picker = doc.createElement('details');
    picker.className = 'ldforge-renderer-picker';
    const pickerToggle = doc.createElement('summary');
    pickerToggle.textContent = translate(locale, 'rendererChoose');
    appendIcon(
      pickerToggle,
      createSvgIcon(['M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z']),
    );
    pickerToggle.setAttribute(
      'aria-label',
      translate(locale, 'rendererChoose'),
    );
    const chevron = createSvgIcon(['m6 9 6 6 6-6'])(doc);
    chevron.setAttribute('aria-hidden', 'true');
    pickerToggle.append(chevron);
    const pickerOptions = doc.createElement('div');
    pickerOptions.className = 'ldforge-renderer-picker-options';
    picker.append(pickerToggle, pickerOptions);
    pickerToggle.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      picker.open = true;
      const choices = pickerOptions.querySelectorAll<HTMLButtonElement>(
        'button:not(:disabled)',
      );
      (event.key === 'ArrowDown'
        ? choices[0]
        : choices[choices.length - 1]
      )?.focus();
    });
    pickerOptions.addEventListener('keydown', (event) => {
      if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      event.stopPropagation();
      const choices = [
        ...pickerOptions.querySelectorAll<HTMLButtonElement>(
          'button:not(:disabled)',
        ),
      ];
      const current = choices.indexOf(doc.activeElement as HTMLButtonElement);
      const next =
        event.key === 'Home'
          ? 0
          : event.key === 'End'
            ? choices.length - 1
            : (current +
                (event.key === 'ArrowDown' ? 1 : -1) +
                choices.length) %
              choices.length;
      choices[next]?.focus();
    });

    picker.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        picker.open = false;
        pickerToggle.focus();
      }
    });
    picker.addEventListener('focusout', (event) => {
      if (event.relatedTarget && !picker.contains(event.relatedTarget as Node))
        picker.open = false;
    });
    resultTabs.append(picker);
    for (const [index, plugin] of renderers.list().entries()) {
      const tab = doc.createElement('button');
      tab.type = 'button';
      tab.disabled = !available.includes(plugin);
      tab.setAttribute('aria-disabled', String(tab.disabled));
      tab.id = `${output.id}-tab-${index}`;
      tab.dataset.rendererId = plugin.id;
      tab.setAttribute('role', 'tab');
      tab.setAttribute('aria-controls', output.id);
      const selected = plugin === renderer;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = 0;
      tab.textContent = localize(plugin.label, locale);
      appendIcon(tab, plugin.icon);
      if (selected) output.setAttribute('aria-labelledby', tab.id);
      tab.addEventListener('click', () => {
        if (selectedRenderer === plugin.id) return;
        selectedRenderer = plugin.id;
        renderResult();
        resultTabs
          .querySelector<HTMLButtonElement>('[aria-selected="true"]')
          ?.focus();
      });
      const info = doc.createElement('button');
      info.type = 'button';
      info.className = 'ldforge-renderer-info-toggle';
      info.dataset.rendererInfo = plugin.id;
      info.setAttribute('aria-controls', rendererInfo.id);
      info.setAttribute('aria-expanded', 'false');
      const infoLabel = translate(locale, 'rendererBindingContract', {
        renderer: localize(plugin.label, locale),
      });
      info.setAttribute('aria-label', infoLabel);
      info.title = infoLabel;
      appendIcon(
        info,
        createSvgIcon([
          'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
          'M12 11v6m0-10v.01',
        ]),
      );
      const closeInfo = () => {
        rendererInfo.hidden = true;
        info.setAttribute('aria-expanded', 'false');
        pickerToggle.focus();
      };
      info.addEventListener('click', () => {
        const opening = info.getAttribute('aria-expanded') !== 'true';
        picker.open = false;
        resultTabs
          .querySelectorAll('[data-renderer-info]')
          .forEach((button) => button.setAttribute('aria-expanded', 'false'));
        rendererInfo.hidden = !opening;
        if (opening) {
          info.setAttribute('aria-expanded', 'true');
          rendererInfo.setAttribute('aria-label', infoLabel);
          renderRendererInfo(rendererInfo, plugin, locale, closeInfo);
          rendererInfo.querySelector<HTMLButtonElement>('button')?.focus();
          rendererInfo.onkeydown = (event) => {
            if (event.key === 'Escape') {
              event.preventDefault();
              closeInfo();
            }
          };
        }
      });
      const item = doc.createElement('div');
      item.className = 'ldforge-result-tab-item';
      item.setAttribute('role', 'presentation');
      if (selected || visiblePlugins.has(plugin.id)) {
        if (selected) item.classList.add('ldforge-result-tab-active');
        item.append(tab);
        resultTabs.insertBefore(item, picker);
      } else {
        item.append(tab, info);
        pickerOptions.append(item);
      }
    }
    picker.hidden =
      !availablePluginsVisible || pickerOptions.childElementCount === 0;
  }

  function renderResult(): void {
    const previousCleanup = cleanup;
    cleanup = undefined;
    try {
      previousCleanup?.();
      output.replaceChildren();
      rendererWarning.hidden = true;
      rendererWarningText.textContent = '';
      rendererInfo.hidden = true;
      rendererInfo.replaceChildren();
      resultTabs.replaceChildren();
      resultTabs.hidden = true;
      rendererDocs.hidden = true;
      rendererDocs.removeAttribute('href');
      output.removeAttribute('aria-labelledby');
      resultExport.refresh();
      const state = controller.state;
      if (state.status !== 'success') {
        refreshLoadingIndicator();
        return;
      }
      const available = renderers
        .list()
        .filter((renderer) => renderer.supports(state.result));
      const requestedView = executedDirectives.view;
      if (
        requestedView &&
        !available.some((plugin) => plugin.id === requestedView)
      ) {
        const requested = renderers
          .list()
          .find((plugin) => plugin.id === requestedView);
        const missing =
          requested?.wizard?.bindings.filter(
            (binding) =>
              binding.required &&
              (state.result.kind !== 'bindings' ||
                !state.result.variables.includes(binding.variable)),
          ) ?? [];
        rendererWarningText.textContent = translate(
          locale,
          requested ? 'rendererUnsupported' : 'rendererUnavailable',
          {
            renderer: requested
              ? localize(requested.label, locale)
              : requestedView,
          },
        );
        if (missing.length) {
          rendererWarningText.textContent +=
            ' ' +
            translate(locale, 'rendererMissingBindings', {
              bindings: missing
                .map((binding) => `?${binding.variable}`)
                .join(', '),
            });
        }
        rendererWarning.hidden = false;
      }
      if (applyPreferredView) {
        if (available.some((plugin) => plugin.id === executedDirectives.view))
          selectedRenderer = executedDirectives.view;
        applyPreferredView = false;
      }
      const renderer =
        available.find((plugin) => plugin.id === selectedRenderer) ??
        available[0];
      renderPluginPicker(available, renderer);
      if (!renderer) {
        output.textContent = translate(locale, 'noRenderer');
        return;
      }
      selectedRenderer = renderer.id;
      if (controls.rendererDocumentation && renderer.documentationUrl) {
        try {
          const url = new URL(renderer.documentationUrl, doc.baseURI);
          if (url.protocol === 'https:' || url.protocol === 'http:') {
            rendererDocs.href = url.href;
            const label = translate(locale, 'rendererDocumentation', {
              renderer: localize(renderer.label, locale),
            });
            rendererDocs.setAttribute('aria-label', label);
            rendererDocs.title = label;
            rendererDocs.hidden = false;
          }
        } catch {
          /* Invalid documentation URLs are not exposed as links. */
        }
      }
      cleanup =
        renderer.render(output, state.result, {
          locale,
          query: executedQuery,
          directives: executedDirectives,
        }) ?? undefined;
    } catch (error) {
      output.textContent = translate(locale, 'rendererFailed', {
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  doc.addEventListener('pointerdown', dismissRendererPicker);
  function dismissRendererPicker(event: Event): void {
    const picker =
      resultTabs.querySelector<HTMLDetailsElement>('details[open]');
    if (picker && !picker.contains(event.target as Node)) picker.open = false;
  }

  resultTabs.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    const tabs = [
      ...resultTabs.querySelectorAll<HTMLButtonElement>(
        '[role="tab"]:not(:disabled)',
      ),
    ].filter((tab) => {
      const picker = tab.closest('details');
      return !picker || picker.open;
    });
    const current = tabs.indexOf(doc.activeElement as HTMLButtonElement);
    if (current < 0) return;
    event.preventDefault();
    const next =
      event.key === 'Home'
        ? 0
        : event.key === 'End'
          ? tabs.length - 1
          : (current + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) %
            tabs.length;
    tabs[next]?.click();
    resultTabs
      .querySelector<HTMLButtonElement>('[aria-selected="true"]')
      ?.focus();
  });
  const unsubscribe = controller.subscribe((state) => {
    refreshButtons();
    output.setAttribute('aria-busy', String(state.status === 'running'));
    status.textContent = formatQueryStatus(state, locale);
    renderResult();
  });
  status.textContent = 'Ready.';
  refreshButtons();
  {
    toggle.type = 'button';
    toggle.className = 'ldforge-settings-toggle';
    toggle.title = 'IDE settings';
    toggle.setAttribute('aria-label', 'IDE settings');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-controls', settingsPanel.id);
    toggle.innerHTML =
      '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="m9 3-.5 2-2 1-2-.5-2 3 1.5 1.5v3L2.5 15l2 3 2-.5 2 1 .5 2h4l.5-2 2-1 2 .5 2-3-1.5-2v-3L20 8.5l-2-3-2 .5-2-1-.5-2z"/><circle cx="11.5" cy="12" r="3"/></svg>';
    function closeSettings(): void {
      settingsPanel.hidden = true;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.focus();
    }
    toggle.addEventListener('click', () => {
      if (!settingsPanel.hidden) {
        closeSettings();
        return;
      }
      closeToolPanels('settings');
      settingsPanel.hidden = false;
      toggle.setAttribute('aria-expanded', 'true');
      settingsPanel
        .querySelector<HTMLElement>('input, select, button, textarea')
        ?.focus();
    });
    settingsPanel.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        closeSettings();
      }
    });
    if (controls.settings) tools.append(toggle);
    for (const plugin of controls.settings ? settings.list() : []) {
      const section = doc.createElement('section');
      const heading = doc.createElement('h2');
      heading.textContent = localize(plugin.label, locale);
      const content = doc.createElement('div');
      section.append(heading, content);
      settingsPanel.append(section);
      try {
        const dispose = plugin.render(content, context);
        if (dispose) settingsCleanups.push(dispose);
        settingsViews.push({ plugin, heading, content });
      } catch (error) {
        content.textContent = translate(locale, 'settingsFailed', {
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }

  function refreshTabs(): void {
    renderQueryTabs(
      tabBar,
      queryTabs.snapshot(),
      locale,
      {
        select(id) {
          if (queryTabs.select(id)) activateTab(false);
        },
        add() {
          tabApi.collection.addTab();
          view.focus();
        },
        rename(id, title) {
          tabApi.collection.getById(id)?.rename(title);
          Array.from(tabBar.querySelectorAll<HTMLElement>('[role="tab"]'))
            .find((tab) => tab.dataset.tabId === id)
            ?.focus();
        },
        close(id) {
          tabApi.collection.getById(id)?.delete();
          tabBar
            .querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')
            ?.focus();
        },
      },
      controls,
    );
    const active = tabBar.querySelector('[role="tab"][aria-selected="true"]');
    if (active?.id) editorHost.setAttribute('aria-labelledby', active.id);
  }
  function activateTab(redraw = true): void {
    // One view and one active state: inactive tabs contain only query text.
    controller.cancel();
    view.setState(createState(queryTabs.query));
    if (redraw) refreshTabs();
    else {
      const activeId = queryTabs.snapshot().activeId;
      for (const tab of tabBar.querySelectorAll<HTMLElement>('[role="tab"]')) {
        const selected = tab.dataset.tabId === activeId;
        tab.setAttribute('aria-selected', String(selected));
        if (tab.parentElement)
          tab.parentElement.dataset.active = String(selected);
        tab.tabIndex = 0;
        if (selected) editorHost.setAttribute('aria-labelledby', tab.id);
      }
    }
    options.onQueryChange?.(queryTabs.query);
    notifyWorkspace();
  }

  function refreshLocale(): void {
    if (controls.about) footer.replaceChildren(createAboutControl(doc, locale));
    editorResize.refresh();
    autoGrowControl.refresh();
    fontSizeControl.refresh();
    rendererWizard.refreshLocale();
    shareControl.refreshLocale();
    keyboardHelp.refreshLocale();
    prefixPicker.refreshLocale();
    tools.setAttribute('aria-label', translate(locale, 'coreTools'));
    toolsTrigger.setAttribute('aria-label', translate(locale, 'coreTools'));
    toolsTrigger.title = translate(locale, 'coreTools');
    updateToolsLayout();
    customActions.setAttribute('aria-label', translate(locale, 'extraActions'));
    formatButton.title = translate(locale, 'formatQuery');
    formatButton.setAttribute('aria-label', translate(locale, 'formatQuery'));
    refreshTabs();
    root.lang = locale;
    resultsPanel.lang = locale;
    resultsPanel.setAttribute('aria-label', translate(locale, 'results'));
    root.setAttribute('aria-label', translate(locale, 'editor'));
    toolbar.setAttribute('aria-label', translate(locale, 'actions'));
    output.setAttribute('aria-label', translate(locale, 'results'));
    resultTabs.setAttribute('aria-label', translate(locale, 'resultView'));
    settingsPanel.setAttribute('aria-label', translate(locale, 'settings'));
    toggle.title = translate(locale, 'settings');
    toggle.setAttribute('aria-label', translate(locale, 'settings'));
    languageText.textContent = translate(locale, 'language');
    defaultLanguage.textContent = translate(locale, 'automatic');
    languageHelp.textContent = translate(locale, 'languageHelp');
    languageSelect.value = userLocale;
    status.textContent = formatQueryStatus(controller.state, locale);
    view.dispatch({
      effects: localeCompartment.reconfigure(editorLocale()),
    });
    refreshButtons();
    renderResult();
    for (const { plugin, heading, content } of settingsViews) {
      heading.textContent = localize(plugin.label, locale);
      try {
        plugin.updateLocale?.(content, context);
      } catch (error) {
        content.textContent = translate(locale, 'settingsFailed', {
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
  }
  languageSelect.addEventListener('change', () => {
    const preference = languageSelect.value;
    if (preference === 'auto' || preference === 'en' || preference === 'nl')
      context.setLocale(preference);
  });
  refreshLocale();
  return context;
}
