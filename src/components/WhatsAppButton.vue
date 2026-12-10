<script setup>
import { ref } from "vue";
import { whatsappContactUrl, whatsappNumberLabel } from "../services/whatsapp-contact.js";
import { MessageCircle } from "lucide-vue-next";

const tooltipDismissed = ref(false);
</script>

<template>
  <a
    class="whatsapp-button"
    :href="whatsappContactUrl"
    :class="{ 'tooltip-dismissed': tooltipDismissed }"
    target="_blank"
    rel="noopener noreferrer"
    :aria-label="`Escríbenos por WhatsApp al ${whatsappNumberLabel} (abre en otra pestaña)`"
    aria-describedby="whatsapp-tooltip"
    @keydown.esc="tooltipDismissed = true"
    @mouseenter="tooltipDismissed = false"
    @focus="tooltipDismissed = false"
    data-analytics-contact="whatsapp"
    data-analytics-placement="floating"
  >
    <MessageCircle :size="24" :stroke-width="1.5" aria-hidden="true" />
    <span class="whatsapp-label">WhatsApp</span>
    <span id="whatsapp-tooltip" class="whatsapp-tooltip" role="tooltip">Tienes alguna pregunta?</span>
  </a>
</template>

<style scoped>
.whatsapp-button {
  position: fixed;
  right: max(24px, env(safe-area-inset-right));
  bottom: calc(24px + env(safe-area-inset-bottom));
  z-index: 40;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-width: 56px;
  min-height: 56px;
  padding: 16px 24px;
  border-radius: var(--radius-action);
  background: var(--brand-action);
  color: var(--primary-foreground);
  box-shadow: var(--shadow-brand-s);
  font-family: inherit;
  font-size: 14px;
  font-weight: 600;
  line-height: 1;
  text-decoration: none;
}

.whatsapp-button:hover { background: var(--brand-action-hover); }
.whatsapp-button:active { background: var(--foreground); }
.whatsapp-button:focus-visible {
  outline: 2px solid var(--foreground);
  outline-offset: 4px;
  box-shadow: 0 0 0 4px var(--card), var(--shadow-brand-s);
}
.whatsapp-button svg { flex-shrink: 0; }

.whatsapp-tooltip {
  position: absolute;
  right: 0;
  bottom: 100%;
  width: max-content;
  max-width: calc(100vw - 32px);
  padding: 10px 14px;
  border-radius: var(--radius-action);
  background: var(--card);
  color: var(--foreground);
  box-shadow: var(--shadow-brand-s);
  line-height: 1.3;
  visibility: hidden;
}
.whatsapp-button:not(.tooltip-dismissed):focus-visible .whatsapp-tooltip {
  visibility: visible;
}
@media (hover: hover) {
  .whatsapp-button:not(.tooltip-dismissed):hover .whatsapp-tooltip {
    visibility: visible;
  }
}

@media (max-width: 767px) {
  .whatsapp-button {
    right: max(16px, env(safe-area-inset-right));
    bottom: calc(16px + env(safe-area-inset-bottom));
    padding: 16px;
  }
  .whatsapp-label { display: none; }
}
</style>
