import assert from "node:assert/strict";
import {
  canRetryWhatsAppMessage,
  formatWhatsAppTimestamp,
  whatsappEventLabel,
  whatsappStatusInfo
} from "../src/utils/whatsapp.js";

assert.deepEqual(whatsappStatusInfo("ENVIADO"), { label: "Enviado", badgeClass: "status-badge--green" });
assert.deepEqual(whatsappStatusInfo("FALHA"), { label: "Falhou", badgeClass: "status-badge--red" });
assert.deepEqual(whatsappStatusInfo("PENDENTE"), { label: "Pendente", badgeClass: "status-badge--amber" });
assert.deepEqual(whatsappStatusInfo("INCERTO"), { label: "Incerto", badgeClass: "status-badge--amber" });
assert.deepEqual(whatsappStatusInfo("SIMULADO"), { label: "Simulado", badgeClass: "status-badge--blue" });

assert.equal(whatsappEventLabel("ORCAMENTO"), "Orçamento");
assert.equal(whatsappEventLabel("PRONTO"), "Aparelho pronto");

assert.equal(canRetryWhatsAppMessage("FALHA"), true);
assert.equal(canRetryWhatsAppMessage("INCERTO"), true);
assert.equal(canRetryWhatsAppMessage("SIMULADO"), true);
assert.equal(canRetryWhatsAppMessage("ENVIADO"), false);
assert.equal(canRetryWhatsAppMessage("PROCESSANDO"), false);
assert.equal(canRetryWhatsAppMessage("PENDENTE"), false);

assert.equal(formatWhatsAppTimestamp(null), "—");
assert.notEqual(formatWhatsAppTimestamp(1730000000000), "—");

console.log("test-whatsapp ok");
