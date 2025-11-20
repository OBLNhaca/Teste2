import puppeteer from 'puppeteer';

const USER = '01.2041.2022';
const PASS = '825244151nhacaA';
const ANO_LECTIVO = '2025'; // altere conforme deseja

async function main() {
  const browser = await puppeteer.launch({ headless: false });
  const page = await browser.newPage();
  page.setDefaultTimeout(60000);

  // Vai para a página de login
  await page.goto('https://sigeup.up.ac.mz/sigeup/index.php', { waitUntil: 'networkidle2' });

  // Preenche usuário e senha
  await page.type('#usuario', USER);
  await page.type('#senha', PASS);

  // Clica em autenticar
  await page.click('button.btn-primary');

  // Espera a navegação após login
  await page.waitForNavigation({ waitUntil: 'networkidle2' });

  // Vai para a página de notas de frequência
  await page.goto('https://sigeup.up.ac.mz/sigeup/portal.php#!/eu/notas/frequencia', { waitUntil: 'networkidle2' });

  // Espera o select do ano letivo carregar
  await page.waitForSelector('select[name="ano_lectivo"]');

  // Seleciona o ano letivo
  await page.select('select[name="ano_lectivo"]', ANO_LECTIVO);

  // Espera até que notificações desapareçam (10s fixo)
await new Promise(resolve => setTimeout(resolve, 10000));

// Clica no botão Buscar
await page.click('button.btn-success');

  // Espera a tabela de notas aparecer
  await page.waitForSelector('#notas table#tabela', { timeout: 30000 });

  // Extrai os dados da tabela
  const notas = await page.$$eval('#notas table#tabela tbody tr', rows => 
    rows.map(r => {
      const cells = Array.from(r.querySelectorAll('td'));
      return {
        disciplina: cells[0]?.innerText.trim(),
        nivel: cells[1]?.innerText.trim(),
        teste1: cells[2]?.innerText.trim(),
        teste2: cells[3]?.innerText.trim(),
        teste3: cells[4]?.innerText.trim(),
        trab1: cells[5]?.innerText.trim(),
        trab2: cells[6]?.innerText.trim(),
        trab3: cells[7]?.innerText.trim(),
        media: cells[8]?.innerText.trim(),
        classificacao: cells[9]?.innerText.trim(),
      };
    })
  );

  console.log('Notas:');
  console.table(notas);

  await browser.close();
}

main().catch(err => console.error(err));
