const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000').replace(
  /\/$/,
  ''
);

async function parseJsonOrThrow(response) {
  let payload = {};
  try {
    payload = await response.json();
  } catch {
    payload = {};
  }

  if (!response.ok) {
    throw new Error(payload.error || `Request failed with status ${response.status}`);
  }
  return payload;
}

export async function fetchCategories() {
  const response = await fetch(`${API_BASE_URL}/api/categories`);
  return parseJsonOrThrow(response);
}

export async function fetchNews({ category = 'All', page = 1, limit = 12 } = {}) {
  const params = new URLSearchParams({
    page: String(page),
    limit: String(limit),
  });
  if (category && category !== 'All') {
    params.set('category', category);
  }
  const response = await fetch(`${API_BASE_URL}/api/news?${params.toString()}`);
  return parseJsonOrThrow(response);
}

export async function triggerIngestion() {
  const response = await fetch(`${API_BASE_URL}/api/news/ingest`, {
    method: 'POST',
  });
  return parseJsonOrThrow(response);
}

export async function fetchHealth() {
  const response = await fetch(`${API_BASE_URL}/health`);
  const data = await response.json().catch(() => ({}));
  return { ok: response.ok, status: response.status, data };
}
