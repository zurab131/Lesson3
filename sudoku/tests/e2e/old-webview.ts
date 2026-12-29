import type { Plugin } from 'vite';

/**
 * В тестовой сборке убираем то, чего нет в Chrome 80 (старый Android WebView).
 * Свежий Chromium сам такую ошибку не покажет: так в 0.2.0 на Android 11 не открывалось поле.
 * getAnimations оставлена: ею тест считает движения, в самой игре её нет.
 */
const OLD = `(() => {
  const drop = (o, ...names) => o && names.forEach((n) => { delete o[n]; });
  for (const C of [Element, Document, DocumentFragment]) drop(C.prototype, 'replaceChildren');
  drop(Element.prototype, 'checkVisibility', 'setHTML', 'setHTMLUnsafe', 'moveBefore', 'ariaNotify');
  drop(Document.prototype, 'startViewTransition');
  drop(HTMLElement.prototype, 'inert', 'showPopover', 'hidePopover', 'togglePopover');
  drop(String.prototype, 'replaceAll', 'at', 'isWellFormed', 'toWellFormed');
  for (const A of [Array, Object.getPrototypeOf(Int8Array)])
    drop(A.prototype, 'at', 'findLast', 'findLastIndex', 'toSorted', 'toReversed', 'toSpliced', 'with');
  drop(Array, 'fromAsync');
  drop(Object, 'hasOwn', 'groupBy');
  drop(Map, 'groupBy');
  drop(Promise, 'any', 'withResolvers', 'try');
  drop(Set.prototype, 'union', 'intersection', 'difference', 'symmetricDifference', 'isSubsetOf', 'isSupersetOf', 'isDisjointFrom');
  drop(CanvasRenderingContext2D.prototype, 'roundRect', 'createConicGradient', 'reset', 'letterSpacing', 'fontKerning');
  drop(Crypto.prototype, 'randomUUID');
  drop(AbortSignal, 'timeout', 'any', 'abort');
  drop(Intl, 'Segmenter', 'DisplayNames', 'DurationFormat');
  drop(window, 'structuredClone', 'reportError', 'scheduler', 'WeakRef', 'FinalizationRegistry', 'AggregateError', 'Iterator');
  document.documentElement.dataset.oldWebview = 'yes';
})();`;

export const oldWebView = (): Plugin => ({
  name: 'old-webview',
  apply: (_, env) => env.mode === 'e2e',
  transformIndexHtml: () => [{ tag: 'script', children: OLD, injectTo: 'head-prepend' }],
});
