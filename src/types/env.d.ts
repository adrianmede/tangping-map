declare const CLOUD_ENV_ID: string
declare const MOCK_PAYMENT: string

declare namespace NodeJS {
  interface ProcessEnv {
    TARO_APP_CLOUD_ENV_ID?: string
  }
}

declare const wx: {
  cloud?: {
    init: (options: { env?: string; traceUser?: boolean }) => void
    callFunction: (options: { name: string; data?: Record<string, unknown> }) => Promise<{ result: unknown }>
    uploadFile: (options: { cloudPath: string; filePath: string }) => Promise<{ fileID: string }>
  }
  requestVirtualPayment?: (options: {
    signData: string
    paySig: string
    signature: string
    mode?: string
    zoneId?: string
    productId?: string
    goodsPrice?: number
    goodsCount?: number
    success: (result: Record<string, unknown>) => void
    fail: (error: { errMsg?: string; [key: string]: unknown }) => void
  }) => void
  compressImage?: (options: { src: string; quality?: number; compressedWidth?: number; compressedHeight?: number; success: (result: { tempFilePath: string }) => void; fail: (error: unknown) => void }) => void
}
