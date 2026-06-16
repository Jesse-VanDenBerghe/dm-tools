export function useApi() {
  return {
    get: <T>(url: string) => $fetch<T>(url),
    post: <T>(url: string, body: unknown) => $fetch<T>(url, { method: 'POST', body }),
    put: <T>(url: string, body: unknown) => $fetch<T>(url, { method: 'PUT', body }),
    del: <T>(url: string, body?: unknown) => $fetch<T>(url, { method: 'DELETE', body }),
  }
}
