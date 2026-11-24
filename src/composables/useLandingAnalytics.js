import { onMounted, onUnmounted } from 'vue';
import { trackEvent } from '../services/analytics.js';
import { ctas, sections } from '../services/analytics-contract.js';
import { observeExposure } from '../services/analytics-exposure.js';
let modalPlacement = 'unspecified';
let modalClickTime = 0;
export function consumeModalPlacement() {
  const value = Date.now() - modalClickTime < 1000 ? modalPlacement : 'unspecified';
  modalPlacement = 'unspecified'; return value;
}
export function useLandingAnalytics() {
  const cleanup = [];
  onMounted(() => {
    function click(event) {
      if (!event.isTrusted) return;
      modalPlacement = 'unspecified';
      const element = event.target.closest?.('[data-analytics-cta], [data-analytics-contact]');
      if (!element) return;
      const placement = element.dataset.analyticsPlacement;
      const id = element.dataset.analyticsCta;
      if (id) {
        void trackEvent('cta_click', {cta_id: id, placement});
        if (Object.hasOwn(ctas, id) && ctas[id].target === 'modal' && ctas[id].placements.includes(placement)) {
          modalPlacement = placement;
          modalClickTime = Date.now();
        }
      } else void trackEvent('contact_click', {contact_type: element.dataset.analyticsContact, placement});
    }
    document.addEventListener('click', click, true);
    cleanup.push(() => document.removeEventListener('click', click, true));
    const observed = new WeakSet();
    const viewed = new Set();
    function discover() {
      document.querySelectorAll('[data-analytics-section]').forEach(element => {
        const section_id = element.dataset.analyticsSection;
        if (!sections.includes(section_id) || observed.has(element) || viewed.has(section_id)) return;
        observed.add(element);
        cleanup.push(observeExposure(element, () => {
          if (viewed.has(section_id)) return;
          viewed.add(section_id);
          void trackEvent('section_view', {section_id});
        }, {allowed: () => !document.querySelector('[data-analytics-modal]')}));
      });
    }
    const discovery = new MutationObserver(discover);
    discovery.observe(document.body, {childList: true, subtree: true});
    cleanup.push(() => discovery.disconnect());
    discover();
  });
  onUnmounted(() => cleanup.forEach(stop => stop()));
}
