// Connection to the local Discord client over IPC. Updates are throttled (Discord allows about
// 5 per 20 s), deduplicated, and always end on the latest state. Reconnects if Discord restarts.

const { Client } = require('@xhayper/discord-rpc');

const MIN_UPDATE_INTERVAL_MS = 4000;
const RECONNECT_DELAY_MS = 15000;

class Presence {
  constructor(clientId, log = console.log) {
    this.clientId = clientId;
    this.log = log;
    this.client = null;
    this.desired = null;
    this.lastSentJson = null;
    this.lastSentAt = 0;
    this.flushTimer = null;
    this.reconnectTimer = null;
    this.stopped = false;
  }

  start() {
    this.connect();
  }

  async connect() {
    if (this.stopped) return;
    const client = new Client({ clientId: this.clientId });
    this.client = client;

    client.on('ready', () => {
      this.log(`[discord] connected as ${client.user?.username ?? 'unknown user'}`);
      this.lastSentJson = null;
      this.scheduleFlush();
    });

    client.on('disconnected', () => {
      if (this.client !== client) return;
      this.log('[discord] disconnected');
      this.client = null;
      this.scheduleReconnect();
    });

    try {
      await client.login();
    } catch (err) {
      // "Connection ended" means Discord rejected the handshake, usually a wrong Client ID.
      const hint = /ended|closed/i.test(err.message)
        ? 'Check that clientId is your Discord Application ID.'
        : 'Is the Discord desktop app running?';
      this.log(`[discord] could not connect: ${err.message}. ${hint} Retrying in ${RECONNECT_DELAY_MS / 1000}s.`);
      if (this.client === client) this.client = null;
      client.destroy().catch(() => {});
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.stopped || this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, RECONNECT_DELAY_MS);
  }

  set(activity) {
    this.desired = activity;
    this.scheduleFlush();
  }

  scheduleFlush() {
    if (this.flushTimer) return;
    const wait = Math.max(0, this.lastSentAt + MIN_UPDATE_INTERVAL_MS - Date.now());
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flush();
    }, wait);
  }

  async flush() {
    const client = this.client;
    if (!client || !client.isConnected || !client.user) return;

    const json = JSON.stringify(this.desired);
    if (json === this.lastSentJson) return;
    this.lastSentJson = json;
    this.lastSentAt = Date.now();

    try {
      if (this.desired) {
        await client.user.setActivity(this.desired);
        const { name, details, state } = this.desired;
        this.log(`[discord] ${[name, details, state].filter(Boolean).join(' | ')}`);
      } else {
        await client.user.clearActivity();
        this.log('[discord] cleared activity');
      }
    } catch (err) {
      this.log(`[discord] update failed: ${err.message}`);
      this.lastSentJson = null;
    }
  }

  async stop() {
    this.stopped = true;
    clearTimeout(this.flushTimer);
    clearTimeout(this.reconnectTimer);
    const client = this.client;
    this.client = null;
    if (!client) return;
    try {
      await client.user?.clearActivity();
    } catch {}
    await client.destroy().catch(() => {});
  }
}

module.exports = { Presence };
