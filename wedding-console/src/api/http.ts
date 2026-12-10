import axios, { type AxiosError, type AxiosResponse } from 'axios'
import { ElMessage } from 'element-plus'
import { DOMAIN_KEY, TOKEN_KEY } from '@/constants'

export interface ApiResponse<T> {
  code: number
  message: string
  data?: T
}

const http = axios.create({
  baseURL: import.meta.env.VITE_API_BASE ?? '/api',
  timeout: 20000
})

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  const domainId = localStorage.getItem(DOMAIN_KEY)
  if (domainId) {
    config.headers['X-Domain-Id'] = domainId
  }
  return config
})

http.interceptors.response.use(
  (response) => response,
  (error: AxiosError<ApiResponse<unknown>>) => {
    if (axios.isCancel(error)) return Promise.reject(error)

    const status = error.response?.status
    const message =
      error.response?.data?.message ??
      (error.code === 'ECONNABORTED' ? '请求超时，请稍后重试' : '网络异常，请确认后端服务已启动')

    if (status === 401) {
      const isLoginRequest = Boolean(error.config?.url?.includes('/auth/login'))
      if (!isLoginRequest) {
        localStorage.removeItem(TOKEN_KEY)
        localStorage.removeItem(DOMAIN_KEY)
        window.dispatchEvent(new CustomEvent('auth:expired'))
      }
    } else if (
      (status === 403 || status === 404) &&
      typeof message === 'string' &&
      message.includes('域') &&
      localStorage.getItem(DOMAIN_KEY)
    ) {
      // 当前域被删除或取消授权：清掉本地域，让页面重新拉取会话
      localStorage.removeItem(DOMAIN_KEY)
      window.dispatchEvent(new CustomEvent('domain:invalid'))
    }
    if (error.config?.responseType !== 'blob') ElMessage.error(message)
    return Promise.reject(error)
  }
)

/** 取出后端统一返回体里的 data。 */
async function unwrap<T>(response: Promise<AxiosResponse<ApiResponse<T>>>): Promise<T> {
  const resolved = await response
  return resolved.data.data as T
}

/** 带类型的请求方法：返回已解包的 data。 */
export const api = {
  image: async (path: string, signal: AbortSignal) =>
    (await http.get<Blob>(path.replace(/^\/api\//, '/'), { responseType: 'blob', signal })).data,
  get: <T>(url: string, params?: Record<string, unknown>) =>
    unwrap(http.get<ApiResponse<T>>(url, { params })),
  post: <T>(url: string, data?: unknown) => unwrap(http.post<ApiResponse<T>>(url, data)),
  put: <T>(url: string, data?: unknown) => unwrap(http.put<ApiResponse<T>>(url, data)),
  delete: <T>(url: string) => unwrap(http.delete<ApiResponse<T>>(url))
}
