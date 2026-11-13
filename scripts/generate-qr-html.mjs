import fs from 'node:fs';
import path from 'node:path';
import QRCode from '../whatsapp-service/node_modules/qrcode/lib/index.js';

async function main() {
    const secret = '61e8415a42965f357ca2a71f0fa301f0aacdd993c1383cf462ff761093241cb0';
    const res = await fetch('http://127.0.0.1:3001/status', {
        headers: { 'x-integration-key': secret }
    });
    const status = await res.json();
    if (!status.qrCode) {
        console.log('Nenhum QR Code pendente no momento:', status);
        return;
    }
    const dataUrl = await QRCode.toDataURL(status.qrCode, { margin: 2, scale: 8 });
    const html = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8">
  <title>QR Code WhatsApp - Ação Games</title>
  <style>
    body {
      background: #0d1117;
      color: #c9d1d9;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      min-height: 100vh;
      margin: 0;
    }
    .card {
      background: #161b22;
      border: 1px solid #30363d;
      padding: 32px;
      border-radius: 16px;
      text-align: center;
      box-shadow: 0 16px 36px rgba(0,0,0,0.5);
    }
    h1 { margin-top: 0; color: #58a6ff; font-size: 24px; }
    p { color: #8b949e; margin-bottom: 24px; font-size: 16px; }
    img {
      background: #ffffff;
      padding: 16px;
      border-radius: 12px;
      width: 320px;
      height: 320px;
    }
    .badge {
      display: inline-block;
      margin-top: 20px;
      padding: 8px 16px;
      background: #238636;
      color: #ffffff;
      border-radius: 20px;
      font-size: 14px;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <div class="card">
    <h1>Ação Games - WhatsApp da Loja</h1>
    <p>Abra o WhatsApp no celular: <b>Aparelhos conectados &gt; Conectar um aparelho</b></p>
    <img src="${dataUrl}" alt="QR Code WhatsApp" />
    <div><span class="badge">Aguardando Leitura...</span></div>
  </div>
</body>
</html>`;
    const outPath = path.resolve('scripts/whatsapp-qr.html');
    fs.writeFileSync(outPath, html, 'utf8');
    console.log('Salvo com sucesso em:', outPath);
}

main().catch(console.error);
