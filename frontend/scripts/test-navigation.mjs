import assert from "node:assert/strict";
import { isStandaloneSection, resolveMenuSection } from "../src/utils/navigation.js";

assert.equal(
  resolveMenuSection("encomendas"),
  "encomendas",
  "Pedidos / Mural deve abrir a secao de encomendas"
);

assert.equal(
  isStandaloneSection("encomendas"),
  true,
  "O dashboard deve ser ocultado ao abrir Pedidos / Mural"
);

console.log("Navegacao do menu principal: cenarios aprovados.");
