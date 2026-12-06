/**
 * Safely convert FastAPI string / 422 Pydantic validation arrays / Axios timeout errors
 * into a human-readable string so React UI components never crash on object children.
 */
export function extractApiError(err, fallback = 'Something went wrong.') {
  const detail = err?.response?.data?.detail;
  if (Array.isArray(detail)) {
    const msgs = detail
      .map((item) => (item && typeof item === 'object' ? item.msg : String(item || '')))
      .filter(Boolean);
    if (msgs.length > 0) return msgs.join(', ');
  } else if (typeof detail === 'string' && detail.trim()) {
    return detail;
  } else if (detail && typeof detail === 'object') {
    return detail.message || JSON.stringify(detail);
  }
  if (err?.code === 'ECONNABORTED') {
    return 'Request timed out. Please check your connection and try again.';
  }
  if (typeof err?.message === 'string' && err.message.trim()) {
    return err.message;
  }
  return fallback;
}
