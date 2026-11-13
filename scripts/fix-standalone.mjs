import fs from 'node:fs';

let content = fs.readFileSync('frontend/src/App.jsx', 'utf8');

content = content.replace(
  'const isStandalonePage = activeSection === "clientes"\n    || activeSection === "equipamentos"\n    || activeSection === "produtos"\n    || activeSection === "caixa"\n    || activeSection === "relatorios";',
  'const isStandalonePage = activeSection === "clientes"\n    || activeSection === "equipamentos"\n    || activeSection === "produtos"\n    || activeSection === "encomendas"\n    || activeSection === "caixa"\n    || activeSection === "relatorios";'
);

fs.writeFileSync('frontend/src/App.jsx', content, 'utf8');
console.log('isStandalonePage atualizado com sucesso!');
