import { useEffect, useState } from 'react';

/**
 * Measures the height of an element and follows its changes (e.g. a headline that wraps onto a
 * second line in a narrow panel). Returns a ref callback for the element and its current height;
 * `fallback` is used until the first measurement, and in environments without ResizeObserver.
 */
export function useElementHeight(fallback: number) {
  const [element, setElement] = useState<HTMLElement | null>(null);
  const [height, setHeight] = useState(fallback);

  useEffect(() => {
    if (!element || typeof ResizeObserver === 'undefined') {
      return;
    }
    const observer = new ResizeObserver(() => setHeight(Math.ceil(element.getBoundingClientRect().height)));
    observer.observe(element);
    return () => observer.disconnect();
  }, [element]);

  return [setElement, height] as const;
}
