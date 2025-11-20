// Configurações
const CHECK_INTERVAL = 30; // minutos
const ALARM_NAME = 'checkNotas';

// Instalação inicial
chrome.runtime.onInstalled.addListener(() => {
  console.log('SIGEUP Notificador instalado');
  
  // Criar alarme para verificação periódica
  chrome.alarms.create(ALARM_NAME, {
    periodInMinutes: CHECK_INTERVAL
  });
  
  // Inicializar storage
  chrome.storage.local.get(['config'], (result) => {
    if (!result.config) {
      chrome.storage.local.set({
        config: {
          usuario: '',
          senha: '',
          anoLectivo: '2025',
          autoCheck: true,
          lastCheck: null
        },
        notas: [],
        historico: []
      });
    }
  });
});

// Listener do alarme
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    verificarNotas();
  }
});

// Função principal de verificação
async function verificarNotas() {
  const result = await chrome.storage.local.get(['config', 'notas']);
  const config = result.config;
  const notasAntigas = result.notas;
  
  if (!config || !config.usuario || !config.senha || !config.autoCheck) {
    console.log('Verificação automática desativada ou credenciais não configuradas');
    return;
  }
  
  console.log('Iniciando verificação de notas...');
  
  try {
    // Criar nova aba em segundo plano
    const tab = await chrome.tabs.create({
      url: 'https://sigeup.up.ac.mz/sigeup/index.php',
      active: false
    });
    
    console.log('Aba criada, ID:', tab.id);
    
    // Aguardar o content script carregar e enviar credenciais
    chrome.tabs.onUpdated.addListener(function listener(tabId, info) {
      if (tabId === tab.id && info.status === 'complete') {
        console.log('Página carregada completamente');
        chrome.tabs.onUpdated.removeListener(listener);
        
        // Tentar enviar mensagem múltiplas vezes se necessário
        let tentativas = 0;
        const maxTentativas = 5;
        
        const tentarEnviar = () => {
          tentativas++;
          console.log(`Tentativa ${tentativas} de enviar mensagem...`);
          
          chrome.tabs.sendMessage(tab.id, {
            action: 'login',
            usuario: config.usuario,
            senha: config.senha,
            anoLectivo: config.anoLectivo
          }, (response) => {
            if (chrome.runtime.lastError) {
              console.error(`Tentativa ${tentativas} falhou:`, chrome.runtime.lastError.message);
              
              if (tentativas < maxTentativas) {
                // Tentar novamente após 1 segundo
                setTimeout(tentarEnviar, 1000);
              } else {
                console.error('Todas as tentativas falharam. Fechando aba.');
                chrome.tabs.remove(tab.id);
              }
            } else {
              console.log('✅ Mensagem enviada com sucesso! Response:', response);
            }
          });
        };
        
        // Aguardar 2 segundos antes da primeira tentativa
        setTimeout(tentarEnviar, 2000);
      }
    });
    
  } catch (error) {
    console.error('Erro ao verificar notas:', error);
  }
}

// Receber notas do content script
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('📨 Mensagem recebida no background:', message.action);
  
  if (message.action === 'notasExtraidas') {
    console.log('📊 Notas extraídas recebidas:', message.notas.length, 'disciplinas');
    console.table(message.notas);
    processarNotas(message.notas, sender.tab?.id);
    sendResponse({ success: true });
  } else if (message.action === 'erro') {
    console.error('❌ Erro no content script:', message.erro);
    if (sender.tab?.id) {
      chrome.tabs.remove(sender.tab.id);
    }
    sendResponse({ success: false });
  } else if (message.action === 'verificarAgora') {
    console.log('🔄 Verificação manual solicitada');
    verificarNotas();
    sendResponse({ success: true });
  } else if (message.action === 'contentReady') {
    console.log('✅ Content script pronto na aba:', sender.tab?.id);
    sendResponse({ success: true });
  }
  return true;
});

// Processar e comparar notas
async function processarNotas(notasNovas, tabId) {
  console.log('Processando notas recebidas:', notasNovas);
  
  const { notas: notasAntigas, historico = [] } = await chrome.storage.local.get(['notas', 'historico']);
  
  // Atualizar timestamp
  const { config } = await chrome.storage.local.get('config');
  await chrome.storage.local.set({
    config: {
      ...config,
      lastCheck: new Date().toISOString()
    }
  });
  
  // Comparar notas
  const mudancas = compararNotas(notasAntigas || [], notasNovas);
  
  console.log('Mudanças detectadas:', mudancas);
  
  // Salvar novas notas
  await chrome.storage.local.set({ notas: notasNovas });
  
  console.log('Notas salvas no storage');
  
  // Processar mudanças
  if (mudancas.length > 0) {
    // Adicionar ao histórico
    const novoHistorico = [
      ...mudancas.map(m => ({
        ...m,
        timestamp: new Date().toISOString()
      })),
      ...historico
    ].slice(0, 50); // Manter apenas últimas 50 mudanças
    
    await chrome.storage.local.set({ historico: novoHistorico });
    
    console.log('Histórico atualizado');
    
    // Enviar notificações
    for (const mudanca of mudancas) {
      notificar(mudanca);
    }
  }
  
  // Fechar aba após 3 segundos
  if (tabId) {
    setTimeout(() => {
      chrome.tabs.remove(tabId).catch(err => {
        console.log('Aba já foi fechada ou não existe');
      });
    }, 3000);
  }
}

// Comparar notas antigas com novas
function compararNotas(antigas, novas) {
  const mudancas = [];
  
  novas.forEach(novaNota => {
    const antigaNota = antigas.find(a => a.disciplina === novaNota.disciplina);
    
    if (!antigaNota) {
      // Nova disciplina
      mudancas.push({
        tipo: 'nova',
        disciplina: novaNota.disciplina,
        ...novaNota
      });
    } else {
      // Verificar mudanças em campos
      const campos = ['teste1', 'teste2', 'teste3', 'trab1', 'trab2', 'trab3', 'media', 'classificacao'];
      const camposMudados = {};
      
      campos.forEach(campo => {
        if (antigaNota[campo] !== novaNota[campo] && novaNota[campo] && novaNota[campo] !== '-') {
          camposMudados[campo] = {
            antiga: antigaNota[campo],
            nova: novaNota[campo]
          };
        }
      });
      
      if (Object.keys(camposMudados).length > 0) {
        mudancas.push({
          tipo: 'alteracao',
          disciplina: novaNota.disciplina,
          mudancas: camposMudados,
          ...novaNota
        });
      }
    }
  });
  
  return mudancas;
}

// Criar notificação
function notificar(mudanca) {
  let titulo = '';
  let mensagem = '';
  let icon = 'icon128.png';
  
  if (mudanca.tipo === 'nova') {
    titulo = '📚 Nova Disciplina';
    mensagem = `${mudanca.disciplina} foi adicionada`;
  } else     if (mudanca.tipo === 'alteracao') {
    const primeiroCampo = Object.keys(mudanca.mudancas)[0];
    const valor = mudanca.mudancas[primeiroCampo].nova;
    
    titulo = '🔔 Nota Atualizada!';
    
    if (primeiroCampo === 'classificacao') {
      const classificacao = valor.toLowerCase();
      if (classificacao.includes('dispensado') || classificacao.includes('aprovado')) {
        titulo = '🎉 Parabéns!';
        mensagem = `Você foi DISPENSADO em ${mudanca.disciplina}!`;
      } else if (classificacao.includes('admitido')) {
        titulo = '📝 Admitido ao Exame';
        mensagem = `${mudanca.disciplina} - Média: ${mudanca.media}`;
      } else if (classificacao.includes('excluído') || classificacao.includes('reprovado')) {
        titulo = '⚠️ Atenção';
        mensagem = `${mudanca.disciplina}: ${valor}`;
      }
    } else if (primeiroCampo === 'media') {
      mensagem = `${mudanca.disciplina} - Média: ${valor}`;
      if (parseFloat(valor) >= 14) {
        titulo = '🎉 Excelente!';
      } else if (parseFloat(valor) >= 10) {
        titulo = '✅ Boa Nota!';
      }
    } else {
      mensagem = `${mudanca.disciplina} - ${traduzirCampo(primeiroCampo)}: ${valor}`;
    }
  }
  
  chrome.notifications.create({
    type: 'basic',
    iconUrl: icon,
    title: titulo,
    message: mensagem,
    priority: 2
  });
}

// Traduzir nomes de campos
function traduzirCampo(campo) {
  const traducoes = {
    teste1: 'Teste 1',
    teste2: 'Teste 2',
    teste3: 'Teste 3',
    trab1: 'Trabalho 1',
    trab2: 'Trabalho 2',
    trab3: 'Trabalho 3',
    media: 'Média',
    classificacao: 'Classificação'
  };
  return traducoes[campo] || campo;
}