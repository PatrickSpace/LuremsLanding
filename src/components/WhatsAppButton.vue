<script setup>
import { MessageCircle } from "lucide-vue-next";
</script>

<template>
  <a
    class="whatsapp-button"
    href="https://wa.me/51994875357"
    target="_blank"
    rel="noopener noreferrer"
    aria-label="Escríbenos por WhatsApp al +51 994 875 357 (abre en otra pestaña)"
    title="Escríbenos por WhatsApp"
    data-analytics-contact="whatsapp"
    data-analytics-placement="floating"
  >
    <MessageCircle :size="24" :stroke-width="1.5" aria-hidden="true" />
    <span>WhatsApp</span>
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

@media (max-width: 767px) {
  .whatsapp-button {
    right: max(16px, env(safe-area-inset-right));
    bottom: calc(16px + env(safe-area-inset-bottom));
    padding: 16px;
  }
  .whatsapp-button span { display: none; }
}
</style>
