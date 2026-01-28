const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";

export async function fetchTransactions(limit = 20) {
  const res = await fetch(`${API_BASE_URL}/api/transactions?limit=${limit}`);
  return res.json();
}

export async function fetchGasHistory(limit = 50) {
  const res = await fetch(`${API_BASE_URL}/api/gas-history?limit=${limit}`);
  return res.json();
}

export async function fetchStats() {
  const res = await fetch(`${API_BASE_URL}/api/stats`);
  return res.json();
}
