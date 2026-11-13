import fs from 'node:fs';

let content = fs.readFileSync('frontend/src/App.jsx', 'utf8');

const targetOpen = `  function openRelatoriosPage() {
    startTransition(() => {
      setActiveSection("relatorios");
    });
    setFeedback(null);
  }`;

const replacementOpen = `  function openRelatoriosPage() {
    startTransition(() => {
      setActiveSection("relatorios");
    });
    setFeedback(null);
  }

  function openEncomendasPage() {
    startTransition(() => {
      setActiveSection("encomendas");
    });
    setFeedback(null);
  }`;

content = content.replace(targetOpen, replacementOpen);

const targetHandle = `    if (item.id === "produtos") {
      openEstoquePage();
      return;
    }`;

const replacementHandle = `    if (item.id === "produtos") {
      openEstoquePage();
      return;
    }

    if (item.id === "encomendas") {
      openEncomendasPage();
      return;
    }`;

content = content.replace(targetHandle, replacementHandle);

fs.writeFileSync('frontend/src/App.jsx', content, 'utf8');
console.log('handleMenuItem e openEncomendasPage adicionados com sucesso!');
