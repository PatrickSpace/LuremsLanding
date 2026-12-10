import assert from "node:assert/strict";
import test from "node:test";
import { whatsappContactUrl, whatsappNumberLabel } from "../src/services/whatsapp-contact.js";

test("WhatsApp contact uses the approved public number and exact prefilled message", () => {
  const url = new URL(whatsappContactUrl);
  assert.equal(whatsappNumberLabel, "+51 941 660 222");
  assert.equal(url.origin + url.pathname, "https://wa.me/51941660222");
  assert.deepEqual([...url.searchParams], [["text", "Hola, vengo de Lurems.lat y tengo una duda"]]);
});
