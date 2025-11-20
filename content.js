// Content Script - Executa na página do SIGEUP
console.log('🚀 SIGEUP Content Script carregado');

let scriptPronto = false;

// Garantir que o script está pronto
function inicializar() {
  if (scriptPronto) return;
  
  scriptPronto = true;
  console.log('✅ Content script inicializado e pronto');
  
  // Avisar que está pronto
  chrome.runtime.sendMessage({ action: 'contentReady' }).catch((err) => {
    console.log('Background não está esperando (normal):', err.message);
  });
}

// Inicializar quando DOM estiver pronto
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', inicializar);
} else {
  inicializar();
}

// Também inicializar quando página carregar completamente
window.addEventListener('load', () => {
  console.log('📄 Página carregada completamente');
  inicializar();
});

// Listener de mensagens
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('📨 Mensagem recebida no content script:', message);
  
  if (message.action === 'login') {
    console.log('🔐 Iniciando processo de login...');
    
    fazerLogin(message.usuario, message.senha, message.anoLectivo)
      .then(() => {
        console.log('✅ Login e extração concluídos');
        sendResponse({ success: true });
      })
      .catch(err => {
        console.error('❌ Erro no processo:', err);
        sendResponse({ success: false, error: err.message });
      });
    
    return true; // Manter canal aberto para async
  }
  
  sendResponse({ received: true });
  return true;
});

// Função principal de login e extração
async function fazerLogin(usuario, senha, anoLectivo) {
  try {
    console.log('Iniciando login...');
    
    // Se já estiver na página de portal, ir direto para notas
    if (window.location.href.includes('portal.php')) {
      console.log('Já está logado, indo para notas...');
      await irParaNotas(anoLectivo);
      return;
    }
    
    // Aguardar página carregar completamente
    if (document.readyState !== 'complete') {
      await new Promise(resolve => {
        window.addEventListener('load', resolve);
      });
    }
    
    // Aguardar campos de login aparecerem
    await aguardarElemento('#usuario', 10000);
    await aguardarElemento('#senha', 10000);
    await aguardarElemento('button.btn-primary', 10000);
    
    console.log('Preenchendo credenciais...');
    
    // Preencher usuário
    const campoUsuario = document.querySelector('#usuario');
    campoUsuario.value = usuario;
    campoUsuario.dispatchEvent(new Event('input', { bubbles: true }));
    campoUsuario.dispatchEvent(new Event('change', { bubbles: true }));
    
    // Preencher senha
    const campoSenha = document.querySelector('#senha');
    campoSenha.value = senha;
    campoSenha.dispatchEvent(new Event('input', { bubbles: true }));
    campoSenha.dispatchEvent(new Event('change', { bubbles: true }));
    
    await aguardar(500);
    
    console.log('Clicando em autenticar...');
    
    // Clicar no botão de login
    const botaoLogin = document.querySelector('button.btn-primary');
    botaoLogin.click();
    
    // Aguardar navegação (detectar mudança de URL)
    await aguardarNavegacao();
    
    console.log('Login realizado, indo para notas...');
    
    // Ir para página de notas
    await irParaNotas(anoLectivo);
    
  } catch (error) {
    console.error('Erro no login:', error);
    chrome.runtime.sendMessage({
      action: 'erro',
      erro: error.message
    }).catch(() => {});
  }
}

// Ir para página de notas e extrair
async function irParaNotas(anoLectivo) {
  try {
    console.log('Navegando para página de notas...');
    
    // Navegar para página de notas
    window.location.href = 'https://sigeup.up.ac.mz/sigeup/portal.php#!/eu/notas/frequencia';
    
    // Aguardar página carregar
    await aguardar(3000);
    
    // Aguardar select do ano letivo
    console.log('Aguardando select do ano letivo...');
    await aguardarElemento('select[name="ano_lectivo"]', 15000);
    
    await aguardar(1000);
    
    // Selecionar ano letivo
    console.log('Selecionando ano letivo:', anoLectivo);
    const selectAno = document.querySelector('select[name="ano_lectivo"]');
    if (selectAno) {
      selectAno.value = anoLectivo;
      selectAno.dispatchEvent(new Event('change', { bubbles: true }));
    }
    
    // Aguardar notificações desaparecerem (10 segundos como no Puppeteer)
    console.log('Aguardando notificações...');
    await aguardar(10000);
    
    // Clicar no botão Buscar
    console.log('Clicando em Buscar...');
    const botaoBuscar = document.querySelector('button.btn-success');
    if (botaoBuscar) {
      botaoBuscar.click();
    }
    
    // Aguardar tabela de notas aparecer
    console.log('Aguardando tabela de notas...');
    await aguardarElemento('#notas table#tabela', 30000);
    
    await aguardar(2000);
    
    // Extrair notas (exatamente como no Puppeteer)
    console.log('Extraindo notas da tabela...');
    const linhas = document.querySelectorAll('#notas table#tabela tbody tr');
    
    console.log(`📊 Encontradas ${linhas.length} linhas na tabela`);
    
    if (linhas.length === 0) {
      throw new Error('Nenhuma linha encontrada na tabela de notas');
    }
    
    const notas = Array.from(linhas).map((r, index) => {
      const cells = Array.from(r.querySelectorAll('td'));
      console.log(`Linha ${index + 1}: ${cells.length} células`);
      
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
    });
    
    console.log('✅ Notas extraídas com sucesso:');
    console.table(notas);
    
    // Enviar notas para background
    console.log('📤 Enviando notas para background...');
    chrome.runtime.sendMessage({
      action: 'notasExtraidas',
      notas: notas
    }).then(() => {
      console.log('✅ Notas enviadas com sucesso!');
    }).catch(err => {
      console.error('❌ Erro ao enviar notas:', err);
    });
    
  } catch (error) {
    console.error('Erro ao extrair notas:', error);
    chrome.runtime.sendMessage({
      action: 'erro',
      erro: error.message
    }).catch(() => {});
  }
}

// Aguardar elemento aparecer no DOM
function aguardarElemento(seletor, timeout = 30000) {
  return new Promise((resolve, reject) => {
    // Verificar se já existe
    const elemento = document.querySelector(seletor);
    if (elemento) {
      console.log(`Elemento encontrado imediatamente: ${seletor}`);
      resolve(elemento);
      return;
    }
    
    console.log(`Aguardando elemento: ${seletor}`);
    
    // Observer para detectar quando aparecer
    const observer = new MutationObserver(() => {
      const el = document.querySelector(seletor);
      if (el) {
        console.log(`Elemento encontrado: ${seletor}`);
        observer.disconnect();
        resolve(el);
      }
    });
    
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true
    });
    
    // Timeout
    setTimeout(() => {
      observer.disconnect();
      reject(new Error(`Timeout aguardando elemento: ${seletor}`));
    }, timeout);
  });
}

// Aguardar navegação (mudança de URL)
function aguardarNavegacao(timeout = 10000) {
  return new Promise((resolve, reject) => {
    const urlInicial = window.location.href;
    console.log('URL inicial:', urlInicial);
    
    const checkInterval = setInterval(() => {
      if (window.location.href !== urlInicial) {
        console.log('URL mudou para:', window.location.href);
        clearInterval(checkInterval);
        clearTimeout(timeoutId);
        // Aguardar página carregar
        setTimeout(resolve, 2000);
      }
    }, 100);
    
    const timeoutId = setTimeout(() => {
      clearInterval(checkInterval);
      reject(new Error('Timeout aguardando navegação'));
    }, timeout);
  });
}

// Aguardar tempo fixo
function aguardar(ms) {
  console.log(`Aguardando ${ms}ms...`);
  return new Promise(resolve => setTimeout(resolve, ms));
}