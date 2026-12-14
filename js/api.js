/**
 * FORMA AI — Secure Backend & Google Sheets Sync Client
 * Never embed secret API keys or passwords here.
 * Authenticate via short-lived Bearer JWT tokens obtained from your private Django backend.
 */
const FormaAPI = (() => {
  const getConfig = () => {
    try {
      return JSON.parse(localStorage.getItem('forma_api_config') || '{}');
    } catch {
      return {};
    }
  };

  async function request(path, options = {}) {
    const { apiBaseUrl, authToken } = getConfig();
    if (!apiBaseUrl) {
      throw new Error('Backend API URL not configured. Data remains saved locally.');
    }
    const headers = Object.assign(
      { 'Content-Type': 'application/json' },
      authToken ? { Authorization: `Bearer ${authToken}` } : {},
      options.headers || {}
    );
    const res = await fetch(`${apiBaseUrl.replace(/\/$/, '')}${path}`, {
      ...options,
      headers
    });
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`API ${res.status}: ${errText}`);
    }
    return res.json();
  }

  async function syncRecord(recordType, payload) {
    try {
      return await request('/api/v1/sheets/sync/', {
        method: 'POST',
        body: JSON.stringify({ record_type: recordType, payload })
      });
    } catch (err) {
      if (typeof FormaDB !== 'undefined') {
        await FormaDB.put('sync_queue', {
          recordType,
          payload,
          createdAt: new Date().toISOString()
        });
      }
      throw err;
    }
  }

  async function retrySyncQueue() {
    if (typeof FormaDB === 'undefined') return { synced: 0, failed: 0 };
    const queued = await FormaDB.getAll('sync_queue');
    let synced = 0;
    let failed = 0;
    for (const item of queued) {
      try {
        await request('/api/v1/sheets/sync/', {
          method: 'POST',
          body: JSON.stringify({ record_type: item.recordType, payload: item.payload })
        });
        await FormaDB.remove('sync_queue', item.id);
        synced++;
      } catch {
        failed++;
      }
    }
    return { synced, failed };
  }

  return { request, syncRecord, retrySyncQueue };
})();
