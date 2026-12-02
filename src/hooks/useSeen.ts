import { useEffect, useState } from "react";

/**
 * Whether an element has been on screen: false until it first is, then true
 * for good, so what it loaded stays. The first value is the element's ref.
 */
export function useSeen<T extends Element>(): [
  (element: T | null) => void,
  boolean,
] {
  const [element, setElement] = useState<T | null>(null);
  const [seen, setSeen] = useState(false);

  useEffect(() => {
    if (seen || !element) return;

    const observer = new IntersectionObserver((entries) => {
      if (entries.some((entry) => entry.isIntersecting)) setSeen(true);
    });
    observer.observe(element);

    return () => observer.disconnect();
  }, [element, seen]);

  return [setElement, seen];
}
