const { Client, LocalAuth, MessageMedia } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const fs = require('fs');
const path = require('path');
const { database } = require('../database/database');

class WhatsAppService {
  constructor() {
    this.clients = new Map();
    this.qrCodes = new Map();
    this.sessionStatuses = new Map();
  }

  async initializeSession(sessionName = 'main') {
    try {
      console.log(`🔄 Inicializando sessão: ${sessionName}`);
      
      // Verificar se a sessão já existe
      if (this.clients.has(sessionName)) {
        console.log(`⚠️  Sessão ${sessionName} já existe`);
        return this.clients.get(sessionName);
      }

      // Criar cliente WhatsApp
      const client = new Client({
        authStrategy: new LocalAuth({
          clientId: sessionName,
          dataPath: path.join(__dirname, '../.wwebjs_auth')
        }),
        puppeteer: {
          headless: true,
          args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-accelerated-2d-canvas',
            '--no-first-run',
            '--no-zygote',
            '--single-process',
            '--disable-gpu'
          ]
        }
      });

      // Event listeners
      client.on('qr', (qr) => {
        console.log(`📱 QR Code gerado para sessão: ${sessionName}`);
        this.qrCodes.set(sessionName, qr);
        this.sessionStatuses.set(sessionName, 'qr_ready');
        
        // Salvar QR no banco
        this.saveSessionStatus(sessionName, 'qr_ready', qr);
        
        // Mostrar QR no terminal (opcional)
        qrcode.generate(qr, { small: true });
      });

      client.on('ready', () => {
        console.log(`✅ Sessão ${sessionName} conectada e pronta!`);
        this.sessionStatuses.set(sessionName, 'connected');
        this.qrCodes.delete(sessionName);
        
        // Salvar status no banco
        this.saveSessionStatus(sessionName, 'connected');
      });

      client.on('authenticated', () => {
        console.log(`🔐 Sessão ${sessionName} autenticada`);
        this.sessionStatuses.set(sessionName, 'authenticated');
      });

      client.on('auth_failure', (msg) => {
        console.error(`❌ Falha na autenticação da sessão ${sessionName}:`, msg);
        this.sessionStatuses.set(sessionName, 'auth_failed');
        this.saveSessionStatus(sessionName, 'auth_failed');
      });

      client.on('disconnected', (reason) => {
        console.log(`🔌 Sessão ${sessionName} desconectada:`, reason);
        this.sessionStatuses.set(sessionName, 'disconnected');
        this.clients.delete(sessionName);
        this.saveSessionStatus(sessionName, 'disconnected');
      });

      client.on('message', async (message) => {
        // Log de mensagens recebidas (opcional)
        console.log(`📨 Mensagem recebida na sessão ${sessionName}:`, message.from, message.body);
      });

      // Inicializar cliente
      await client.initialize();
      this.clients.set(sessionName, client);
      
      return client;
    } catch (error) {
      console.error(`❌ Erro ao inicializar sessão ${sessionName}:`, error);
      this.sessionStatuses.set(sessionName, 'error');
      throw error;
    }
  }

  async saveSessionStatus(sessionName, status, qrCode = null) {
    try {
      await database.run(`
        INSERT OR REPLACE INTO sessions (name, status, qr_code, updated_at) 
        VALUES (?, ?, ?, ?)
      `, [sessionName, status, qrCode, new Date().toISOString()]);
    } catch (error) {
      console.error('Erro ao salvar status da sessão:', error);
    }
  }

  async sendMessage(sessionName, destination, message, mediaPath = null) {
    try {
      const client = this.clients.get(sessionName);
      
      if (!client) {
        throw new Error(`Sessão ${sessionName} não encontrada`);
      }

      if (this.sessionStatuses.get(sessionName) !== 'connected') {
        throw new Error(`Sessão ${sessionName} não está conectada`);
      }

      // Formatar número
      const chatId = this.formatPhoneNumber(destination);
      
      let sentMessage;
      
      if (mediaPath && fs.existsSync(mediaPath)) {
        // Enviar com mídia
        const media = MessageMedia.fromFilePath(mediaPath);
        sentMessage = await client.sendMessage(chatId, media, { caption: message });
      } else {
        // Enviar apenas texto
        sentMessage = await client.sendMessage(chatId, message);
      }

      console.log(`✅ Mensagem enviada para ${destination} via ${sessionName}`);
      
      return {
        success: true,
        messageId: sentMessage.id._serialized,
        timestamp: sentMessage.timestamp
      };
      
    } catch (error) {
      console.error(`❌ Erro ao enviar mensagem:`, error);
      throw error;
    }
  }

  formatPhoneNumber(phone) {
    // Remove caracteres não numéricos
    let cleanPhone = phone.replace(/\D/g, '');
    
    // Adiciona código do país se não tiver
    if (!cleanPhone.startsWith('55')) {
      cleanPhone = '55' + cleanPhone;
    }
    
    return cleanPhone + '@c.us';
  }

  getSessionStatus(sessionName) {
    return this.sessionStatuses.get(sessionName) || 'disconnected';
  }

  getQRCode(sessionName) {
    return this.qrCodes.get(sessionName) || null;
  }

  getAllSessions() {
    const sessions = [];
    for (const [name, client] of this.clients) {
      sessions.push({
        name,
        status: this.sessionStatuses.get(name) || 'unknown',
        qrCode: this.qrCodes.get(name) || null,
        isReady: client && client.info
      });
    }
    return sessions;
  }

  async disconnectSession(sessionName) {
    try {
      const client = this.clients.get(sessionName);
      if (client) {
        await client.destroy();
        this.clients.delete(sessionName);
        this.sessionStatuses.delete(sessionName);
        this.qrCodes.delete(sessionName);
        
        await this.saveSessionStatus(sessionName, 'disconnected');
        console.log(`🔌 Sessão ${sessionName} desconectada`);
      }
    } catch (error) {
      console.error(`Erro ao desconectar sessão ${sessionName}:`, error);
    }
  }

  async restartSession(sessionName) {
    await this.disconnectSession(sessionName);
    return await this.initializeSession(sessionName);
  }

  // Verificar se um número existe no WhatsApp
  async checkNumber(sessionName, phoneNumber) {
    try {
      const client = this.clients.get(sessionName);
      if (!client) {
        throw new Error(`Sessão ${sessionName} não encontrada`);
      }

      const chatId = this.formatPhoneNumber(phoneNumber);
      const isRegistered = await client.isRegisteredUser(chatId);
      
      return {
        exists: isRegistered,
        number: phoneNumber,
        chatId: chatId
      };
    } catch (error) {
      console.error('Erro ao verificar número:', error);
      return { exists: false, error: error.message };
    }
  }

  // Obter informações do contato
  async getContactInfo(sessionName, phoneNumber) {
    try {
      const client = this.clients.get(sessionName);
      if (!client) {
        throw new Error(`Sessão ${sessionName} não encontrada`);
      }

      const chatId = this.formatPhoneNumber(phoneNumber);
      const contact = await client.getContactById(chatId);
      
      return {
        id: contact.id._serialized,
        name: contact.name || contact.pushname || phoneNumber,
        number: contact.number,
        isMyContact: contact.isMyContact,
        profilePicUrl: await contact.getProfilePicUrl().catch(() => null)
      };
    } catch (error) {
      console.error('Erro ao obter info do contato:', error);
      return null;
    }
  }

  // Limpar dados de autenticação
  async clearAuthData(sessionName) {
    try {
      const authPath = path.join(__dirname, '../.wwebjs_auth', `session-${sessionName}`);
      if (fs.existsSync(authPath)) {
        fs.rmSync(authPath, { recursive: true, force: true });
        console.log(`🗑️  Dados de autenticação da sessão ${sessionName} removidos`);
      }
    } catch (error) {
      console.error('Erro ao limpar dados de auth:', error);
    }
  }
}

// Instância singleton
const whatsappService = new WhatsAppService();

module.exports = whatsappService;