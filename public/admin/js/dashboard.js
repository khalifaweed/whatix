// Estado global da aplicação
let currentSection = 'dashboard';
let currentUser = null;

// Inicialização
document.addEventListener('DOMContentLoaded', function() {
  checkAuth();
  setupNavigation();
  loadSection('dashboard');
});

// Verificar autenticação
async function checkAuth() {
  try {
    const response = await fetch('/api/admin/me');
    if (response.ok) {
      const data = await response.json();
      currentUser = data;
      document.getElementById('username-display').textContent = data.username;
    } else {
      window.location.href = '/admin/';
    }
  } catch (error) {
    console.error('Erro na autenticação:', error);
    window.location.href = '/admin/';
  }
}

// Configurar navegação
function setupNavigation() {
  document.querySelectorAll('[data-section]').forEach(link => {
    link.addEventListener('click', (e) => {
      e.preventDefault();
      const section = e.target.closest('[data-section]').dataset.section;
      loadSection(section);
    });
  });
}

// Carregar seção
async function loadSection(section) {
  // Atualizar navegação ativa
  document.querySelectorAll('.nav-link').forEach(link => {
    link.classList.remove('active');
  });
  document.querySelector(`[data-section="${section}"]`).classList.add('active');
  
  // Atualizar título
  const titles = {
    dashboard: 'Dashboard',
    sessions: 'Sessões WhatsApp',
    messages: 'Templates de Mensagens',
    schedules: 'Agendamentos',
    logs: 'Logs e Histórico',
    settings: 'Configurações'
  };
  document.getElementById('page-title').textContent = titles[section];
  
  currentSection = section;
  
  // Carregar conteúdo
  try {
    switch (section) {
      case 'dashboard':
        await loadDashboard();
        break;
      case 'sessions':
        await loadSessions();
        break;
      case 'messages':
        await loadMessages();
        break;
      case 'schedules':
        await loadSchedules();
        break;
      case 'logs':
        await loadLogs();
        break;
      case 'settings':
        await loadSettings();
        break;
    }
  } catch (error) {
    showError(`Erro ao carregar seção: ${error.message}`);
  }
}

// Dashboard
async function loadDashboard() {
    try {
        showLoading(true);
        
        const response = await fetch('/api/admin/dashboard');
        
        if (!response.ok) {
            if (response.status === 403) {
                const data = await response.json();
                if (data.setupRequired) {
                    window.location.href = '/admin/';
                    return;
                }
            }
            throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const data = await response.json();
        
        // Atualizar estatísticas
        document.getElementById('total-schedules').textContent = data.totalSchedules || 0;
        document.getElementById('pending-schedules').textContent = data.pendingSchedules || 0;
        document.getElementById('sent-schedules').textContent = data.sentSchedules || 0;
        document.getElementById('failed-schedules').textContent = data.failedSchedules || 0;
        document.getElementById('total-logs').textContent = data.totalLogs || 0;

        // Calcular taxa de sucesso
        const total = (data.sentSchedules || 0) + (data.failedSchedules || 0);
        const successRate = total > 0 ? Math.round((data.sentSchedules / total) * 100) : 0;
        document.getElementById('success-rate').textContent = successRate + '%';

        // Carregar logs recentes
        loadRecentLogs(data.recentLogs || []);
        
        // Atualizar timestamp
        document.getElementById('last-update').textContent = new Date().toLocaleTimeString('pt-BR');
        
    } catch (error) {
        console.error('Erro ao carregar dashboard:', error);
        showError('Erro ao carregar dados do dashboard: ' + error.message);
    } finally {
        showLoading(false);
    }
}

function loadRecentLogs(logs) {
    const tbody = document.getElementById('recent-logs');
    if (!tbody) return;

    tbody.innerHTML = '';

    if (logs.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" class="text-center py-4 text-muted">Nenhum log encontrado</td></tr>';
        return;
    }

    logs.forEach(log => {
        const row = document.createElement('tr');
        const statusClass = log.status === 'sent' ? 'success' : 
                           log.status === 'failed' ? 'danger' : 'warning';
        
        row.innerHTML = `
            <td>${new Date(log.created_at).toLocaleString('pt-BR')}</td>
            <td>${log.session_name || '-'}</td>
            <td>${log.destination || '-'}</td>
            <td><span class="badge bg-${statusClass}">${log.status}</span></td>
            <td>${log.attempts || 0}</td>
        `;
        tbody.appendChild(row);
    });
}

// Sessões
async function loadSessions() {
  const container = document.getElementById('content-container');
  
  container.innerHTML = `
    <div class="card shadow">
      <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
        <h5 class="mb-0 d-flex align-items-center">
          <i class="bi bi-phone me-2 text-primary"></i>
          Sessões WhatsApp
        </h5>
        <button class="btn btn-primary btn-sm" onclick="showNewSessionModal()">
          <i class="bi bi-plus"></i> Nova Sessão
        </button>
      </div>
      <div class="card-body">
        <div class="row">
          <div class="col-md-6">
            <div class="card border-left-primary">
              <div class="card-body">
                <div class="d-flex align-items-center">
                  <div class="me-3">
                    <i class="bi bi-whatsapp text-success" style="font-size: 2rem;"></i>
                  </div>
                  <div>
                    <h6 class="mb-1">Sessão Principal</h6>
                    <p class="mb-1"><span class="badge bg-danger">Desconectado</span></p>
                    <small class="text-muted">Última conexão: Nunca</small>
                  </div>
                  <div class="ms-auto">
                    <button class="btn btn-outline-primary btn-sm" onclick="connectSession('main')">
                      <i class="bi bi-link"></i> Conectar
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
        
        <div class="alert alert-info mt-4">
          <i class="bi bi-info-circle me-2"></i>
          <strong>Como conectar:</strong> Clique em "Conectar" para gerar um QR Code e escaneie com seu WhatsApp.
        </div>
      </div>
    </div>
  `;
}

// Mensagens
async function loadMessages() {
  const container = document.getElementById('content-container');
  
  container.innerHTML = `
    <div class="card shadow">
      <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
        <h5 class="mb-0 d-flex align-items-center">
          <i class="bi bi-chat-text me-2 text-primary"></i>
          Templates de Mensagens
        </h5>
        <button class="btn btn-primary btn-sm" onclick="showMessageModal()">
          <i class="bi bi-plus"></i> Novo Template
        </button>
      </div>
      <div class="card-body">
        <div class="alert alert-warning">
          <i class="bi bi-exclamation-triangle me-2"></i>
          Esta funcionalidade está em desenvolvimento. Em breve você poderá criar e gerenciar templates de mensagens.
        </div>
        
        <div class="row">
          <div class="col-md-4">
            <div class="card border-left-info">
              <div class="card-body">
                <h6>Template de Boas-vindas</h6>
                <p class="text-muted small">Olá {nome}, bem-vindo ao nosso serviço!</p>
                <div class="d-flex gap-2">
                  <button class="btn btn-sm btn-outline-primary">
                    <i class="bi bi-pencil"></i> Editar
                  </button>
                  <button class="btn btn-sm btn-outline-danger">
                    <i class="bi bi-trash"></i> Excluir
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

// Agendamentos
async function loadSchedules() {
  const container = document.getElementById('content-container');
  
  try {
    const response = await fetch('/api/admin/schedules');
    const data = await response.json();
    
    container.innerHTML = `
      <div class="card shadow">
        <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
          <h5 class="mb-0 d-flex align-items-center">
            <i class="bi bi-calendar-event me-2 text-primary"></i>
            Agendamentos
          </h5>
          <div>
            <button class="btn btn-success btn-sm me-2" onclick="window.location.href='/'">
              <i class="bi bi-plus"></i> Novo Agendamento
            </button>
            <button class="btn btn-outline-secondary btn-sm" onclick="refreshData()">
              <i class="bi bi-arrow-clockwise"></i> Atualizar
            </button>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-hover">
              <thead class="table-light">
                <tr>
                  <th>ID</th>
                  <th>Sessão</th>
                  <th>Destino</th>
                  <th>Tipo</th>
                  <th>Enviar em</th>
                  <th>Status</th>
                  <th>Tentativas</th>
                  <th>Ações</th>
                </tr>
              </thead>
              <tbody>
                ${data.schedules && data.schedules.length > 0 ? 
                  data.schedules.map(schedule => `
                    <tr>
                      <td>${schedule.id}</td>
                      <td>${schedule.session_name}</td>
                      <td>${schedule.destination}</td>
                      <td>
                        <span class="badge ${schedule.schedule_type === 'recurring' ? 'bg-info' : 'bg-secondary'}">
                          ${schedule.schedule_type === 'recurring' ? 'Recorrente' : 'Único'}
                        </span>
                      </td>
                      <td>${new Date(schedule.send_at).toLocaleString('pt-BR')}</td>
                      <td>
                        <span class="badge ${getScheduleStatusBadgeClass(schedule.status)}">
                          ${schedule.status}
                        </span>
                      </td>
                      <td>${schedule.attempts}</td>
                      <td>
                        <div class="btn-group btn-group-sm">
                          <button class="btn btn-outline-success" onclick="executeSchedule(${schedule.id})" 
                                  ${schedule.status !== 'pending' ? 'disabled' : ''}>
                            <i class="bi bi-play"></i>
                          </button>
                          <button class="btn btn-outline-danger" onclick="deleteSchedule(${schedule.id})">
                            <i class="bi bi-trash"></i>
                          </button>
                        </div>
                      </td>
                    </tr>
                  `).join('') :
                  '<tr><td colspan="8" class="text-center py-4 text-muted">Nenhum agendamento encontrado</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  } catch (error) {
    container.innerHTML = `<div class="alert alert-danger">Erro ao carregar agendamentos: ${error.message}</div>`;
  }
}

// Logs
async function loadLogs() {
  const container = document.getElementById('content-container');
  
  try {
    const response = await fetch('/api/admin/logs?limit=100');
    const data = await response.json();
    
    container.innerHTML = `
      <div class="card shadow">
        <div class="card-header bg-white py-3 d-flex justify-content-between align-items-center">
          <h5 class="mb-0 d-flex align-items-center">
            <i class="bi bi-list-ul me-2 text-primary"></i>
            Logs de Envio
          </h5>
          <div>
            <button class="btn btn-outline-secondary btn-sm" onclick="exportLogs()">
              <i class="bi bi-download"></i> Exportar CSV
            </button>
          </div>
        </div>
        <div class="card-body">
          <div class="table-responsive">
            <table class="table table-sm table-hover">
              <thead class="table-light">
                <tr>
                  <th>Data</th>
                  <th>Sessão</th>
                  <th>Destino</th>
                  <th>Status</th>
                  <th>Tentativas</th>
                  <th>Erro</th>
                </tr>
              </thead>
              <tbody>
                ${data.logs && data.logs.length > 0 ?
                  data.logs.map(log => `
                    <tr>
                      <td>${new Date(log.created_at).toLocaleString('pt-BR')}</td>
                      <td>${log.session_name}</td>
                      <td>${log.destination}</td>
                      <td>
                        <span class="badge ${log.status === 'sent' ? 'bg-success' : 'bg-danger'}">
                          ${log.status}
                        </span>
                      </td>
                      <td>${log.attempts}</td>
                      <td>
                        ${log.error_message ? 
                          `<span class="text-danger" title="${log.error_message}">${log.error_message.substring(0, 30)}...</span>` : 
                          '-'
                        }
                      </td>
                    </tr>
                  `).join('') :
                  '<tr><td colspan="6" class="text-center py-4 text-muted">Nenhum log encontrado</td></tr>'
                }
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;
  } catch (error) {
    container.innerHTML = `<div class="alert alert-danger">Erro ao carregar logs: ${error.message}</div>`;
  }
}

// Configurações
async function loadSettings() {
  const container = document.getElementById('content-container');
  
  container.innerHTML = `
    <div class="row">
      <div class="col-lg-8">
        <div class="card shadow">
          <div class="card-header bg-white py-3">
            <h5 class="mb-0 d-flex align-items-center">
              <i class="bi bi-gear me-2 text-primary"></i>
              Configurações do Sistema
            </h5>
          </div>
          <div class="card-body">
            <form id="settingsForm">
              <div class="mb-3">
                <label for="webhook_url" class="form-label">URL do Webhook</label>
                <input type="url" class="form-control" id="webhook_url" value="" 
                       placeholder="https://seu-webhook.com/endpoint">
                <div class="form-text">URL para receber notificações de envio</div>
              </div>
              
              <div class="mb-3">
                <label for="max_attempts" class="form-label">Máximo de Tentativas</label>
                <input type="number" class="form-control" id="max_attempts" value="3" 
                       min="1" max="10">
                <div class="form-text">Número máximo de tentativas para envio</div>
              </div>
              
              <div class="mb-3">
                <label for="retry_intervals" class="form-label">Intervalos de Retry (segundos)</label>
                <input type="text" class="form-control" id="retry_intervals" 
                       value="30, 120, 300"
                       placeholder="30, 120, 300">
                <div class="form-text">Intervalos entre tentativas, separados por vírgula</div>
              </div>
              
              <div class="d-flex gap-2">
                <button type="submit" class="btn btn-primary">
                  <i class="bi bi-check"></i> Salvar Configurações
                </button>
                <button type="button" class="btn btn-outline-secondary" onclick="testWebhook()">
                  <i class="bi bi-lightning"></i> Testar Webhook
                </button>
              </div>
            </form>
          </div>
        </div>
      </div>
      <div class="col-lg-4">
        <div class="card shadow">
          <div class="card-header bg-white">
            <h6 class="mb-0">Informações do Sistema</h6>
          </div>
          <div class="card-body">
            <p class="mb-2"><strong>Versão:</strong> 1.0.0</p>
            <p class="mb-2"><strong>Node.js:</strong> ${process.version || 'N/A'}</p>
            <p class="mb-0"><strong>Status:</strong> <span class="badge bg-success">Online</span></p>
          </div>
        </div>
      </div>
    </div>
  `;
  
  // Setup form handler
  document.getElementById('settingsForm').addEventListener('submit', saveSettings);
}

// Funções auxiliares
function getScheduleStatusBadgeClass(status) {
  switch (status) {
    case 'sent': return 'bg-success';
    case 'failed': return 'bg-danger';
    case 'pending': return 'bg-warning';
    default: return 'bg-secondary';
  }
}

function showError(message) {
    const alertDiv = document.createElement('div');
    alertDiv.className = 'alert alert-danger alert-dismissible fade show';
    alertDiv.innerHTML = `
        ${message}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    `;
    
    const container = document.querySelector('.content-area');
    if (container) {
        container.insertBefore(alertDiv, container.firstChild);
    }
}

function showLoading(show) {
    const loadingEl = document.getElementById('loading');
    if (loadingEl) {
        loadingEl.style.display = show ? 'block' : 'none';
    }
}

// Funções de ação
async function refreshData() {
  await loadSection(currentSection);
}

async function logout() {
  try {
    await fetch('/api/admin/logout', { method: 'POST' });
    window.location.href = '/admin/';
  } catch (error) {
    console.error('Erro no logout:', error);
    window.location.href = '/admin/';
  }
}

// Placeholder functions
function showNewSessionModal() {
  alert('Funcionalidade em desenvolvimento. Use a página principal para conectar sessões.');
}

function connectSession(sessionName) {
  alert(`Conectar sessão: ${sessionName}. Redirecionando para a página principal...`);
  window.location.href = '/';
}

function showMessageModal() {
  alert('Funcionalidade em desenvolvimento');
}

async function deleteSchedule(id) {
  if (confirm('Tem certeza que deseja deletar este agendamento?')) {
    try {
      const response = await fetch(`/api/admin/schedules/${id}`, { method: 'DELETE' });
      if (response.ok) {
        alert('Agendamento deletado com sucesso!');
        refreshData();
      } else {
        alert('Erro ao deletar agendamento');
      }
    } catch (error) {
      alert('Erro de conexão');
    }
  }
}

async function executeSchedule(id) {
  try {
    const response = await fetch(`/api/admin/schedules/${id}/execute`, { method: 'POST' });
    if (response.ok) {
      alert('Agendamento marcado para execução imediata');
      refreshData();
    } else {
      alert('Erro ao executar agendamento');
    }
  } catch (error) {
    alert('Erro de conexão');
  }
}

function exportLogs() {
  window.open('/api/admin/logs/export', '_blank');
}

async function saveSettings(e) {
  e.preventDefault();
  
  const webhookUrl = document.getElementById('webhook_url').value;
  const maxAttempts = parseInt(document.getElementById('max_attempts').value);
  const retryIntervalsStr = document.getElementById('retry_intervals').value;
  
  try {
    const retryIntervals = retryIntervalsStr.split(',').map(s => parseInt(s.trim()));
    
    const response = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        webhook_url: webhookUrl,
        max_attempts: maxAttempts,
        retry_intervals: retryIntervals
      })
    });
    
    if (response.ok) {
      alert('Configurações salvas com sucesso!');
    } else {
      const error = await response.json();
      alert(`Erro: ${error.error}`);
    }
  } catch (error) {
    alert('Erro ao salvar configurações');
  }
}

async function testWebhook() {
  try {
    const response = await fetch('/api/admin/test-webhook', { method: 'POST' });
    const data = await response.json();
    
    if (response.ok) {
      alert('Webhook testado com sucesso!');
    } else {
      alert(`Erro no teste: ${data.error}`);
    }
  } catch (error) {
    alert('Erro ao testar webhook');
  }
}