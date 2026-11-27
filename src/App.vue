<script setup>
import { ref } from "vue";
import Navbar from "./components/Navbar.vue";
import Footer from "./components/Footer.vue";
import WaitlistModal from "./components/WaitlistModal.vue";
import WhatsAppButton from "./components/WhatsAppButton.vue";
import { trackEvent } from "./services/analytics.js";
import { consumeModalPlacement, useLandingAnalytics } from "./composables/useLandingAnalytics.js";

useLandingAnalytics();

const modalOpen = ref(false);
const defaultType = ref("Paciente");

function openWaitlist(type = "Paciente") {
  const wasOpen = modalOpen.value;
  defaultType.value = type;
  modalOpen.value = true;
  if (wasOpen) return;
  trackEvent("open_lead_form", {
    tipo_usuario: type,
    placement: consumeModalPlacement(),
    origen_formulario: "modal",
  });
}
</script>

<template>
  <Navbar @open-waitlist="openWaitlist" />
  <main>
    <RouterView @open-waitlist="openWaitlist" />
  </main>
  <Footer @open-waitlist="openWaitlist" />
  <WhatsAppButton v-if="!modalOpen" />
  <WaitlistModal v-model:open="modalOpen" :default-type="defaultType" />
</template>
