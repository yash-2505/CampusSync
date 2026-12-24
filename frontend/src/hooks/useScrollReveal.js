import { useEffect } from 'react';

/**
 * useScrollReveal: Lightweight IntersectionObserver hook for findrealestate.com-style
 * entrance animations. Observes all elements with the '.reveal' class and activates
 * them with the '.revealed' class once they enter the viewport.
 */
export const useScrollReveal = (dependency = null) => {
  useEffect(() => {
    // Check for prefers-reduced-motion
    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const elements = document.querySelectorAll('.reveal:not(.revealed)');

    if (prefersReducedMotion) {
      elements.forEach((el) => el.classList.add('revealed'));
      return;
    }

    if (!('IntersectionObserver' in window)) {
      elements.forEach((el) => el.classList.add('revealed'));
      return;
    }

    const observer = new IntersectionObserver(
      (entries, obs) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('revealed');
            obs.unobserve(entry.target);
          }
        });
      },
      {
        root: null,
        rootMargin: '0px 0px -60px 0px',
        threshold: 0.1,
      }
    );

    elements.forEach((el) => observer.observe(el));

    return () => {
      observer.disconnect();
    };
  }, [dependency]);
};

export default useScrollReveal;
