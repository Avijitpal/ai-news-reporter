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

export async function fetchTodayBriefing() {
  const response = await fetch(`${API_BASE_URL}/api/briefing/today`);
  return parseJsonOrThrow(response);
}

export async function triggerIngestion() {
  const response = await fetch(`${API_BASE_URL}/api/news/ingest`, {
    method: 'POST',
  });
  return parseJsonOrThrow(response);
}
