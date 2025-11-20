// Elementos
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');
const configForm = document.getElementById('configForm');
const btnVerificar = document.getElementById('btnVerificar');
const notasList = document.getElementById('notasList');
const historicoList = document.getElementById('historicoList');
const statusBar = document.getElementById('statusBar');

// Carregar dados ao abrir
document.addEventListener('DOMContentLoaded', () => {
  carregarConfiguracao();
  carregarNotas();
  carregarHistorico();
  atualizarStatus();
});

// Navegação entre tabs
tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    const targetTab = tab.dataset.tab;
    
    tabs.forEach(t => t.classList.remove('active'));
    tabContents.forEach(tc => tc.classList.remove('active'));
    
    tab.classList.add('active');
    document.getElementById(targetTab).classList.add('active');
  });
});

// Salvar configuração
configForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const config = {
    usuario: document.getElementById('usuario').value,
    senha: document.getElementById('senha').value,
    anoLectivo: document.getElementById('anoLectivo').value,
    autoCheck: document.getElementById('autoCheck').checked,
    lastCheck: null
  };
  
  await chrome.storage.local.set({ config });
  
  mostrarMensagem('✅ Configurações salvas com sucesso!');
  atualizarStatus();
});

// Verificar notas manualmente
btnVerificar.addEventListener('click', async () => {
  const { config } = await chrome.storage.local.get('config');
  
  if (!config?.usuario || !config?.senha) {
    mostrarMensagem('⚠️ Configure suas credenciais primeiro!');
    // Mudar para tab de configurações
    document.querySelector('[data-tab="config"]').click();
    return;
  }
  
  btnVerificar.disabled = true;
  btnVerificar.innerHTML = '<div class="spinner"></div> Verificando...';
  
  try {
    await chrome.runtime.sendMessage({ action: 'verificarAgora' });
    
    // Aguardar e recarregar (30 segundos para dar tempo de completar)
    setTimeout(async () => {
      await carregarNotas();
      await carregarHistorico();
      atualizarStatus();
      btnVerificar.disabled = false;
      btnVerificar.innerHTML = '🔄 Verificar Agora';
      mostrarMensagem('✅ Verificação concluída!');
    }, 30000); // 30 segundos
  } catch (error) {
    console.error('Erro ao verificar:', error);
    btnVerificar.disabled = false;
    btnVerificar.innerHTML = '🔄 Verificar Agora';
    mostrarMensagem('❌ Erro ao verificar. Tente novamente.');
  }
});

// Carregar configuração
async function carregarConfiguracao() {
  const { config } = await chrome.storage.local.get('config');
  
  if (config) {
    document.getElementById('usuario').value = config.usuario || '';
    document.getElementById('senha').value = config.senha || '';
    document.getElementById('anoLectivo').value = config.anoLectivo || '2025';
    document.getElementById('autoCheck').checked = config.autoCheck !== false;
  }
}

// Carregar notas
async function carregarNotas() {
  const { notas } = await chrome.storage.local.get('notas');
  
  if (!notas || notas.length === 0) {
    notasList.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📋</div>
        <p>Nenhuma nota disponível.<br>Configure suas credenciais e clique em verificar.</p>
      </div>
    `;
    return;
  }
  
  notasList.innerHTML = notas.map(nota => {
    const classificacaoClass = getClassificacaoClass(nota.classificacao);
    
    return `
      <div class="nota-card">
        <h3>${nota.disciplina}</h3>
        <div class="nota-details">
          ${nota.teste1 && nota.teste1 !== '-' ? `
            <div class="nota-detail">
              <span>Teste 1</span>
              <span>${nota.teste1}</span>
            </div>
          ` : ''}
          ${nota.teste2 && nota.teste2 !== '-' ? `
            <div class="nota-detail">
              <span>Teste 2</span>
              <span>${nota.teste2}</span>
            </div>
          ` : ''}
          ${nota.teste3 && nota.teste3 !== '-' ? `
            <div class="nota-detail">
              <span>Teste 3</span>
              <span>${nota.teste3}</span>
            </div>
          ` : ''}
          ${nota.trab1 && nota.trab1 !== '-' ? `
            <div class="nota-detail">
              <span>Trab 1</span>
              <span>${nota.trab1}</span>
            </div>
          ` : ''}
          ${nota.trab2 && nota.trab2 !== '-' ? `
            <div class="nota-detail">
              <span>Trab 2</span>
              <span>${nota.trab2}</span>
            </div>
          ` : ''}
          ${nota.trab3 && nota.trab3 !== '-' ? `
            <div class="nota-detail">
              <span>Trab 3</span>
              <span>${nota.trab3}</span>
            </div>
          ` : ''}
          ${nota.media && nota.media !== '-' ? `
            <div class="nota-detail">
              <span>Média</span>
              <span>${nota.media}</span>
            </div>
          ` : ''}
        </div>
        ${nota.classificacao && nota.classificacao !== '-' ? `
          <div class="classificacao ${classificacaoClass}">
            ${nota.classificacao}
          </div>
        ` : ''}
      </div>
    `;
  }).join('');
}

// Carregar histórico
async function carregarHistorico() {
  const { historico } = await chrome.storage.local.get('historico');
  
  if (!historico || historico.length === 0) {
    historicoList.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">📜</div>
        <p>Nenhuma alteração registrada ainda.</p>
      </div>
    `;
    return;
  }
  
  historicoList.innerHTML = historico.map(item => {
    const data = new Date(item.timestamp);
    const dataFormatada = data.toLocaleString('pt-PT', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
    
    let mensagem = '';
    if (item.tipo === 'nova') {
      mensagem = `📚 Nova disciplina: ${item.disciplina}`;
    } else if (item.tipo === 'alteracao') {
      const mudancas = Object.keys(item.mudancas);
      if (mudancas.includes('classificacao')) {
        mensagem = `🔔 ${item.disciplina}: ${item.mudancas.classificacao.nova}`;
      } else if (mudancas.includes('media')) {
        mensagem = `📊 ${item.disciplina}: Média ${item.mudancas.media.nova}`;
      } else {
        mensagem = `✏️ ${item.disciplina}: Nota atualizada`;
      }
    }
    
    return `
      <div class="historico-item">
        <div class="time">${dataFormatada}</div>
        <div class="message">${mensagem}</div>
      </div>
    `;
  }).join('');
}

// Atualizar barra de status
async function atualizarStatus() {
  const { config } = await chrome.storage.local.get('config');
  
  if (!config?.usuario || !config?.senha) {
    statusBar.innerHTML = `
      <div class="status-icon">⏸️</div>
      <div class="status-text">
        <strong>Aguardando configuração</strong>
        <small>Configure suas credenciais</small>
      </div>
    `;
    return;
  }
  
  if (!config.autoCheck) {
    statusBar.innerHTML = `
      <div class="status-icon">⏸️</div>
      <div class="status-text">
        <strong>Verificação automática desativada</strong>
        <small>Use o botão para verificar manualmente</small>
      </div>
    `;
    return;
  }
  
  const lastCheck = config.lastCheck 
    ? new Date(config.lastCheck).toLocaleString('pt-PT', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit'
      })
    : 'Nunca';
  
  statusBar.innerHTML = `
    <div class="status-icon">✅</div>
    <div class="status-text">
      <strong>Monitoramento ativo</strong>
      <small>Última verificação: ${lastCheck}</small>
    </div>
  `;
}

// Classificação CSS class
function getClassificacaoClass(classificacao) {
  if (!classificacao) return '';
  
  const texto = classificacao.toLowerCase();
  if (texto.includes('dispensado') || texto.includes('aprovado')) {
    return 'dispensado';
  }
  if (texto.includes('admitido')) {
    return 'admitido';
  }
  if (texto.includes('excluído') || texto.includes('reprovado')) {
    return 'excluido';
  }
  return '';
}

// Mostrar mensagem temporária
function mostrarMensagem(texto) {
  const mensagem = document.createElement('div');
  mensagem.style.cssText = `
    position: fixed;
    top: 20px;
    left: 50%;
    transform: translateX(-50%);
    background: rgba(255,255,255,0.95);
    color: #667eea;
    padding: 12px 24px;
    border-radius: 8px;
    font-weight: 600;
    box-shadow: 0 5px 15px rgba(0,0,0,0.2);
    z-index: 1000;
    animation: slideDown 0.3s ease;
  `;
  mensagem.textContent = texto;
  document.body.appendChild(mensagem);
  
  setTimeout(() => {
    mensagem.style.animation = 'slideUp 0.3s ease';
    setTimeout(() => mensagem.remove(), 300);
  }, 3000);
}

// Adicionar estilos de animação
const style = document.createElement('style');
style.textContent = `
  @keyframes slideDown {
    from { transform: translate(-50%, -100%); opacity: 0; }
    to { transform: translate(-50%, 0); opacity: 1; }
  }
  @keyframes slideUp {
    from { transform: translate(-50%, 0); opacity: 1; }
    to { transform: translate(-50%, -100%); opacity: 0; }
  }
`;
document.head.appendChild(style);