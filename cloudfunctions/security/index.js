const cloud = require('wx-server-sdk')
const crypto = require('crypto')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

// ============================================
// 配置模块 - 密钥与常量定义
// ============================================
const CONFIG = {
  ENCRYPTION: {
    KEY_VERSION: process.env.ENCRYPT_KEY_VERSION || 'v1',
    CURRENT_KEY: process.env.ENCRYPT_KEY || null,
    PREVIOUS_KEY: process.env.ENCRYPT_KEY_PREVIOUS || null,
    KEY_ROTATION_DAYS: parseInt(process.env.KEY_ROTATION_DAYS || '90'),
    ALGORITHM: 'aes-256-cbc',
    IV_LENGTH: 16
  },
  SIGNATURE: {
    SECRET: process.env.SIGNATURE_SECRET || null,
    ALGORITHM: 'sha256',
    TIMESTAMP_TOLERANCE_SECONDS: 300,
    NONCE_EXPIRY_SECONDS: 600,
    NONCE_COLLECTION: 'signature_nonces'
  },
  RATE_LIMIT: {
    MAX_REQUESTS: 100,
    WINDOW_SECONDS: 60,
    COLLECTION: 'rate_limits'
  },
  PAGINATION: {
    MAX_PAGE_SIZE: 100,
    DEFAULT_PAGE_SIZE: 20
  },
  ROLES: {
    ADMIN: 'admin',
    MERCHANT: 'merchant',
    DISTRIBUTOR: 'distributor',
    USER: 'user'
  },
  RESOURCES: {
    MERCHANT: 'merchant',
    DISTRIBUTOR: 'distributor',
    ADMIN: 'admin',
    ORDER: 'order',
    GOODS: 'goods',
    USER: 'user'
  }
}

// ============================================
// 安全工具模块 - 密钥管理与加密
// ============================================
const SecurityUtils = {
  getEncryptionKey: function(version = null) {
    if (!CONFIG.ENCRYPTION.CURRENT_KEY) {
      throw new Error('加密密钥未配置，请设置环境变量 ENCRYPT_KEY')
    }
    
    if (version === 'previous' && CONFIG.ENCRYPTION.PREVIOUS_KEY) {
      return CONFIG.ENCRYPTION.PREVIOUS_KEY
    }
    
    return CONFIG.ENCRYPTION.CURRENT_KEY
  },

  getSignatureSecret: function() {
    if (!CONFIG.SIGNATURE.SECRET) {
      throw new Error('签名密钥未配置，请设置环境变量 SIGNATURE_SECRET')
    }
    return CONFIG.SIGNATURE.SECRET
  },

  deriveKey: function(secret) {
    return crypto.createHash('sha256').update(secret).digest()
  },

  generateRandomBytes: function(length) {
    return crypto.randomBytes(length)
  },

  generateNonce: function() {
    return crypto.randomBytes(16).toString('hex')
  },

  getTimestamp: function() {
    return Math.floor(Date.now() / 1000)
  },

  generateHmac: function(data, secret, algorithm = 'sha256') {
    return crypto.createHmac(algorithm, secret).update(data).digest('hex')
  },

  generateHash: function(data, algorithm = 'sha256') {
    return crypto.createHash(algorithm).update(data).digest('hex')
  }
}

// ============================================
// 输入验证模块 - 参数校验
// ============================================
const Validator = {
  rules: {
    required: function(value, fieldName) {
      if (value === undefined || value === null || value === '') {
        return { valid: false, message: `${fieldName} 为必填项` }
      }
      return { valid: true }
    },

    string: function(value, fieldName, options = {}) {
      if (value !== undefined && value !== null && typeof value !== 'string') {
        return { valid: false, message: `${fieldName} 必须是字符串` }
      }
      if (options.minLength !== undefined && value.length < options.minLength) {
        return { valid: false, message: `${fieldName} 长度不能小于 ${options.minLength}` }
      }
      if (options.maxLength !== undefined && value.length > options.maxLength) {
        return { valid: false, message: `${fieldName} 长度不能大于 ${options.maxLength}` }
      }
      if (options.pattern && !options.pattern.test(value)) {
        return { valid: false, message: options.patternMessage || `${fieldName} 格式不正确` }
      }
      return { valid: true }
    },

    number: function(value, fieldName, options = {}) {
      if (value === undefined || value === null) {
        if (options.required === false) return { valid: true }
        return { valid: false, message: `${fieldName} 为必填项` }
      }
      const numValue = Number(value)
      if (isNaN(numValue)) {
        return { valid: false, message: `${fieldName} 必须是数字` }
      }
      if (options.min !== undefined && numValue < options.min) {
        return { valid: false, message: `${fieldName} 不能小于 ${options.min}` }
      }
      if (options.max !== undefined && numValue > options.max) {
        return { valid: false, message: `${fieldName} 不能大于 ${options.max}` }
      }
      if (options.integer && !Number.isInteger(numValue)) {
        return { valid: false, message: `${fieldName} 必须是整数` }
      }
      return { valid: true }
    },

    boolean: function(value, fieldName) {
      if (typeof value !== 'boolean' && value !== 'true' && value !== 'false' && value !== 0 && value !== 1) {
        return { valid: false, message: `${fieldName} 必须是布尔值` }
      }
      return { valid: true }
    },

    object: function(value, fieldName) {
      if (value === null || typeof value !== 'object' || Array.isArray(value)) {
        return { valid: false, message: `${fieldName} 必须是对象` }
      }
      return { valid: true }
    },

    array: function(value, fieldName, options = {}) {
      if (!Array.isArray(value)) {
        return { valid: false, message: `${fieldName} 必须是数组` }
      }
      if (options.minLength !== undefined && value.length < options.minLength) {
        return { valid: false, message: `${fieldName} 长度不能小于 ${options.minLength}` }
      }
      if (options.maxLength !== undefined && value.length > options.maxLength) {
        return { valid: false, message: `${fieldName} 长度不能大于 ${options.maxLength}` }
      }
      return { valid: true }
    },

    dateString: function(value, fieldName) {
      if (value === undefined || value === null || value === '') {
        return { valid: true }
      }
      const timestamp = Date.parse(value)
      if (isNaN(timestamp)) {
        return { valid: false, message: `${fieldName} 不是有效的日期格式` }
      }
      return { valid: true }
    },

    oneOf: function(value, fieldName, allowedValues) {
      if (!allowedValues.includes(value)) {
        return { valid: false, message: `${fieldName} 必须是 ${allowedValues.join(' 或 ')}` }
      }
      return { valid: true }
    }
  },

  validate: function(data, schema) {
    const errors = []
    const validated = {}

    for (const [fieldName, rules] of Object.entries(schema)) {
      const value = data[fieldName]
      let currentValue = value
      let isValid = true

      for (const rule of rules) {
        const result = this.rules[rule.type](currentValue, fieldName, rule.options)
        
        if (!result.valid) {
          errors.push({
            field: fieldName,
            message: result.message
          })
          isValid = false
          break
        }

        if (rule.type === 'number' && currentValue !== undefined) {
          currentValue = Number(currentValue)
        }
      }

      if (isValid && currentValue !== undefined) {
        validated[fieldName] = currentValue
      }
    }

    return {
      valid: errors.length === 0,
      errors,
      data: validated
    }
  },

  schemas: {
    checkPermission: {
      resource: [
        { type: 'required' },
        { type: 'string', options: { minLength: 1, maxLength: 50 } }
      ]
    },

    encryptData: {
      content: [
        { type: 'required' },
        { type: 'string', options: { minLength: 1, maxLength: 10000 } }
      ]
    },

    decryptData: {
      encrypted: [
        { type: 'required' },
        { type: 'string', options: { minLength: 1 } }
      ],
      iv: [
        { type: 'required' },
        { type: 'string', options: { minLength: 32, maxLength: 32 } }
      ]
    },

    logOperation: {
      operation: [
        { type: 'required' },
        { type: 'string', options: { minLength: 1, maxLength: 50 } }
      ],
      resource: [
        { type: 'required' },
        { type: 'string', options: { minLength: 1, maxLength: 50 } }
      ],
      resourceId: [
        { type: 'string', options: { maxLength: 100, required: false } }
      ],
      description: [
        { type: 'string', options: { maxLength: 500, required: false } }
      ]
    },

    getOperationLogs: {
      page: [
        { type: 'number', options: { min: 1, integer: true, required: false } }
      ],
      pageSize: [
        { type: 'number', options: { min: 1, max: CONFIG.PAGINATION.MAX_PAGE_SIZE, integer: true, required: false } }
      ],
      operation: [
        { type: 'string', options: { maxLength: 50, required: false } }
      ],
      startTime: [
        { type: 'dateString' }
      ],
      endTime: [
        { type: 'dateString' }
      ]
    },

    verifySignature: {
      signature: [
        { type: 'required' },
        { type: 'string', options: { minLength: 64, maxLength: 64 } }
      ],
      timestamp: [
        { type: 'required' },
        { type: 'number', options: { integer: true, min: 0 } }
      ],
      nonce: [
        { type: 'required' },
        { type: 'string', options: { minLength: 16, maxLength: 64 } }
      ]
    }
  }
}

// ============================================
// 错误处理模块 - 标准化响应
// ============================================
const ErrorHandler = {
  ERROR_CODES: {
    SUCCESS: 0,
    PARAM_ERROR: 40001,
    AUTH_ERROR: 40101,
    PERMISSION_DENIED: 40301,
    NOT_FOUND: 40401,
    RATE_LIMIT_EXCEEDED: 42901,
    INTERNAL_ERROR: 50001,
    CONFIG_ERROR: 50002,
    CRYPTO_ERROR: 50003,
    SIGNATURE_INVALID: 40102,
    SIGNATURE_EXPIRED: 40103,
    SIGNATURE_REPLAY: 40104
  },

  MESSAGES: {
    [40001]: '参数验证失败',
    [40101]: '认证失败',
    [40301]: '权限不足',
    [40401]: '资源不存在',
    [42901]: '请求过于频繁，请稍后再试',
    [50001]: '服务器内部错误',
    [50002]: '系统配置错误',
    [50003]: '加密/解密操作失败',
    [40102]: '签名无效',
    [40103]: '签名已过期',
    [40104]: '请求已被重放'
  },

  sanitizeError: function(error) {
    const sensitivePatterns = [
      /password/i,
      /secret/i,
      /token/i,
      /key/i,
      /credential/i,
      /authorization/i
    ]

    let message = error.message || String(error)
    
    for (const pattern of sensitivePatterns) {
      message = message.replace(pattern, '***')
    }

    const stack = error.stack || ''
    if (stack) {
      console.error('[Sanitized Stack]:', stack.substring(0, 200) + '...')
    }

    return message
  },

  createSuccessResponse: function(data = null, message = '操作成功') {
    return {
      code: this.ERROR_CODES.SUCCESS,
      message,
      data,
      timestamp: SecurityUtils.getTimestamp()
    }
  },

  createErrorResponse: function(errorCode, details = null, originalError = null) {
    const message = this.MESSAGES[errorCode] || '未知错误'
    
    let sanitizedDetails = details
    if (originalError) {
      const sanitizedError = this.sanitizeError(originalError)
      console.error('[Error Code]:', errorCode, '[Sanitized Error]:', sanitizedError)
    }

    return {
      code: errorCode,
      message,
      details: sanitizedDetails,
      timestamp: SecurityUtils.getTimestamp()
    }
  },

  createParamError: function(errors) {
    return this.createErrorResponse(
      this.ERROR_CODES.PARAM_ERROR,
      { errors },
      null
    )
  },

  wrapAsync: function(fn) {
    return async function(...args) {
      try {
        return await fn.apply(this, args)
      } catch (error) {
        console.error('[Uncaught Error]:', error)
        
        if (error.message && error.message.includes('密钥未配置')) {
          return ErrorHandler.createErrorResponse(
            ErrorHandler.ERROR_CODES.CONFIG_ERROR,
            null,
            error
          )
        }

        return ErrorHandler.createErrorResponse(
          ErrorHandler.ERROR_CODES.INTERNAL_ERROR,
          null,
          error
        )
      }
    }
  }
}

// ============================================
// 速率限制模块
// ============================================
const RateLimiter = {
  async checkLimit(openid, action) {
    const now = SecurityUtils.getTimestamp()
    const windowStart = now - CONFIG.RATE_LIMIT.WINDOW_SECONDS
    const key = `${openid}:${action}`

    try {
      await db.collection(CONFIG.RATE_LIMIT.COLLECTION).add({
        data: {
          key,
          openid,
          action,
          timestamp: now,
          createTime: db.serverDate()
        }
      })

      const countResult = await db.collection(CONFIG.RATE_LIMIT.COLLECTION)
        .where({
          key,
          timestamp: _.gte(windowStart)
        })
        .count()

      const isAllowed = countResult.total <= CONFIG.RATE_LIMIT.MAX_REQUESTS

      if (!isAllowed) {
        console.warn(`[Rate Limit Exceeded] openid: ${openid}, action: ${action}, count: ${countResult.total}`)
      }

      if (now % 100 === 0) {
        this.cleanupOldRecords(windowStart - 3600).catch(() => {})
      }

      return isAllowed

    } catch (error) {
      console.error('[Rate Limiter Error]:', error)
      return true
    }
  },

  async cleanupOldRecords(beforeTimestamp) {
    try {
      await db.collection(CONFIG.RATE_LIMIT.COLLECTION)
        .where({
          timestamp: _.lt(beforeTimestamp)
        })
        .remove()
    } catch (error) {
      console.error('[Rate Limiter Cleanup Error]:', error)
    }
  }
}

// ============================================
// 签名验证模块 - 防重放
// ============================================
const SignatureService = {
  async verify(params) {
    const validation = Validator.validate(params, Validator.schemas.verifySignature)
    if (!validation.valid) {
      return {
        valid: false,
        errorCode: ErrorHandler.ERROR_CODES.PARAM_ERROR,
        details: validation.errors
      }
    }

    const { signature, timestamp, nonce } = validation.data
    const now = SecurityUtils.getTimestamp()

    if (Math.abs(now - timestamp) > CONFIG.SIGNATURE.TIMESTAMP_TOLERANCE_SECONDS) {
      return {
        valid: false,
        errorCode: ErrorHandler.ERROR_CODES.SIGNATURE_EXPIRED
      }
    }

    try {
      const existingNonce = await db.collection(CONFIG.SIGNATURE.NONCE_COLLECTION)
        .where({ nonce })
        .get()

      if (existingNonce.data.length > 0) {
        return {
          valid: false,
          errorCode: ErrorHandler.ERROR_CODES.SIGNATURE_REPLAY
        }
      }
    } catch (error) {
      console.error('[Nonce Check Error]:', error)
    }

    const secret = SecurityUtils.getSignatureSecret()
    const paramsWithoutSignature = { ...params }
    delete paramsWithoutSignature.signature
    
    const sortedKeys = Object.keys(paramsWithoutSignature).sort()
    let signString = sortedKeys
      .filter(key => paramsWithoutSignature[key] !== undefined && paramsWithoutSignature[key] !== null && paramsWithoutSignature[key] !== '')
      .map(key => `${key}=${paramsWithoutSignature[key]}`)
      .join('&')

    const expectedSignature = SecurityUtils.generateHmac(signString, secret, CONFIG.SIGNATURE.ALGORITHM)

    if (signature !== expectedSignature) {
      return {
        valid: false,
        errorCode: ErrorHandler.ERROR_CODES.SIGNATURE_INVALID
      }
    }

    try {
      await db.collection(CONFIG.SIGNATURE.NONCE_COLLECTION).add({
        data: {
          nonce,
          timestamp,
          expireAt: db.serverDate({ offset: CONFIG.SIGNATURE.NONCE_EXPIRY_SECONDS * 1000 }),
          createTime: db.serverDate()
        }
      })
    } catch (error) {
      console.error('[Nonce Store Error]:', error)
    }

    return { valid: true }
  }
}

// ============================================
// ABAC权限控制模块
// ============================================
const AuthorizationService = {
  getResourceOwner: async function(resource, resourceId) {
    try {
      switch (resource) {
        case 'order':
          if (!resourceId) return null
          const orderResult = await db.collection('orders').doc(resourceId).get()
          return orderResult.data._openid
        
        case 'goods':
          if (!resourceId) return null
          const goodsResult = await db.collection('goods').doc(resourceId).get()
          return goodsResult.data.merchantId
        
        case 'operation_logs':
          return 'admin'
        
        default:
          return null
      }
    } catch (error) {
      console.error('[Get Resource Owner Error]:', error)
      return null
    }
  },

  checkAccess: function(user, resource, action, resourceOwnerId = null, openid = null) {
    const { role, _id: userId, isDistributor, merchantId } = user

    const policies = {
      admin: {
        '*': ['*']
      },
      merchant: {
        'merchant': ['read', 'write'],
        'goods': ['read', 'write', 'create', 'delete'],
        'order': ['read', 'write'],
        'operation_logs': ['read']
      },
      distributor: {
        'distributor': ['read', 'write'],
        'order': ['read'],
        'goods': ['read']
      },
      user: {
        'order': ['read', 'create'],
        'goods': ['read'],
        'user': ['read', 'write']
      }
    }

    if (role === 'admin') {
      return { allowed: true, reason: '管理员权限' }
    }

    const rolePolicies = policies[role] || policies['user']
    
    let hasPermission = false
    
    if (rolePolicies['*']) {
      hasPermission = rolePolicies['*'].includes('*') || rolePolicies['*'].includes(action)
    }
    
    if (!hasPermission && rolePolicies[resource]) {
      hasPermission = rolePolicies[resource].includes('*') || rolePolicies[resource].includes(action)
    }

    if (!hasPermission) {
      return { allowed: false, reason: '角色权限不足' }
    }

    if (resourceOwnerId && openid) {
      if (role === 'merchant' && merchantId) {
        if (resourceOwnerId !== merchantId) {
          return { allowed: false, reason: '不属于当前商家的数据' }
        }
      } else if (role === 'user') {
        if (resourceOwnerId !== openid && resourceOwnerId !== userId) {
          return { allowed: false, reason: '不属于当前用户的数据' }
        }
      }
    }

    return { allowed: true, reason: '权限验证通过' }
  }
}

// ============================================
// 加密服务模块
// ============================================
const CryptoService = {
  encrypt: function(content, keyVersion = 'current') {
    const secret = SecurityUtils.getEncryptionKey(keyVersion)
    const key = SecurityUtils.deriveKey(secret)
    const iv = SecurityUtils.generateRandomBytes(CONFIG.ENCRYPTION.IV_LENGTH)

    const cipher = crypto.createCipheriv(
      CONFIG.ENCRYPTION.ALGORITHM,
      key,
      iv
    )

    let encrypted = cipher.update(content, 'utf8', 'hex')
    encrypted += cipher.final('hex')

    return {
      encrypted,
      iv: iv.toString('hex'),
      keyVersion: CONFIG.ENCRYPTION.KEY_VERSION,
      algorithm: CONFIG.ENCRYPTION.ALGORITHM
    }
  },

  decrypt: function(encrypted, iv, keyVersion = null) {
    const secret = keyVersion === 'previous' 
      ? SecurityUtils.getEncryptionKey('previous') 
      : SecurityUtils.getEncryptionKey()
    
    const key = SecurityUtils.deriveKey(secret)
    const ivBuffer = Buffer.from(iv, 'hex')

    const decipher = crypto.createDecipheriv(
      CONFIG.ENCRYPTION.ALGORITHM,
      key,
      ivBuffer
    )

    let decrypted = decipher.update(encrypted, 'hex', 'utf8')
    decrypted += decipher.final('utf8')

    return decrypted
  },

  tryDecryptWithRotation: function(encrypted, iv, keyVersion) {
    try {
      return this.decrypt(encrypted, iv, keyVersion)
    } catch (error) {
      if (CONFIG.ENCRYPTION.PREVIOUS_KEY) {
        try {
          return this.decrypt(encrypted, iv, 'previous')
        } catch (e) {
          throw new Error('解密失败，请检查密钥版本')
        }
      }
      throw error
    }
  }
}

// ============================================
// 业务逻辑函数
// ============================================

async function checkPermission(openid, data) {
  const validation = Validator.validate(data, Validator.schemas.checkPermission)
  if (!validation.valid) {
    return ErrorHandler.createParamError(validation.errors)
  }

  const { resource } = validation.data

  const userResult = await db.collection('users').where({
    _openid: openid
  }).get()

  if (userResult.data.length === 0) {
    return ErrorHandler.createErrorResponse(
      ErrorHandler.ERROR_CODES.NOT_FOUND,
      { field: 'user' }
    )
  }

  const user = userResult.data[0]

  const accessResult = AuthorizationService.checkAccess(
    user,
    resource,
    data.action || 'read',
    data.resourceOwnerId,
    openid
  )

  return ErrorHandler.createSuccessResponse({
    hasPermission: accessResult.allowed,
    userRole: user.role,
    isDistributor: user.isDistributor === true,
    reason: accessResult.reason
  })
}

function encryptData(data) {
  const validation = Validator.validate(data, Validator.schemas.encryptData)
  if (!validation.valid) {
    return ErrorHandler.createParamError(validation.errors)
  }

  try {
    const result = CryptoService.encrypt(validation.data.content)
    return ErrorHandler.createSuccessResponse(result, '加密成功')
  } catch (error) {
    console.error('[Encrypt Error]:', error)
    return ErrorHandler.createErrorResponse(
      ErrorHandler.ERROR_CODES.CRYPTO_ERROR,
      null,
      error
    )
  }
}

function decryptData(data) {
  const validation = Validator.validate(data, Validator.schemas.decryptData)
  if (!validation.valid) {
    return ErrorHandler.createParamError(validation.errors)
  }

  try {
    const result = CryptoService.tryDecryptWithRotation(
      validation.data.encrypted,
      validation.data.iv,
      data.keyVersion
    )
    return ErrorHandler.createSuccessResponse(result, '解密成功')
  } catch (error) {
    console.error('[Decrypt Error]:', error)
    return ErrorHandler.createErrorResponse(
      ErrorHandler.ERROR_CODES.CRYPTO_ERROR,
      null,
      error
    )
  }
}

async function logOperation(openid, data) {
  const validation = Validator.validate(data, Validator.schemas.logOperation)
  if (!validation.valid) {
    return ErrorHandler.createParamError(validation.errors)
  }

  const { operation, resource, resourceId, description } = validation.data

  let userId = ''
  try {
    const userResult = await db.collection('users').where({
      _openid: openid
    }).get()
    userId = userResult.data.length > 0 ? userResult.data[0]._id : ''
  } catch (error) {
    console.error('[Get User Error]:', error)
  }

  await db.collection('operation_logs').add({
    data: {
      userId,
      _openid: openid,
      operation,
      resource,
      resourceId: resourceId || '',
      description: description || '',
      createTime: db.serverDate()
    }
  })

  return ErrorHandler.createSuccessResponse(null, '记录日志成功')
}

async function getOperationLogs(openid, data) {
  const validation = Validator.validate(data, Validator.schemas.getOperationLogs)
  if (!validation.valid) {
    return ErrorHandler.createParamError(validation.errors)
  }

  const params = validation.data
  const page = params.page || 1
  const pageSize = params.pageSize || CONFIG.PAGINATION.DEFAULT_PAGE_SIZE

  const userResult = await db.collection('users').where({
    _openid: openid
  }).get()

  if (userResult.data.length === 0) {
    return ErrorHandler.createErrorResponse(
      ErrorHandler.ERROR_CODES.NOT_FOUND,
      { field: 'user' }
    )
  }

  const user = userResult.data[0]

  const accessResult = AuthorizationService.checkAccess(
    user,
    'operation_logs',
    'read',
    null,
    openid
  )

  if (!accessResult.allowed) {
    return ErrorHandler.createErrorResponse(
      ErrorHandler.ERROR_CODES.PERMISSION_DENIED,
      { reason: accessResult.reason }
    )
  }

  let query = db.collection('operation_logs')

  if (user.role !== 'admin' && user.merchantId) {
    query = query.where({
      userId: user._id
    })
  }

  if (params.operation) {
    query = query.where({ operation: params.operation })
  }

  if (params.startTime) {
    const startDate = new Date(params.startTime)
    query = query.where({
      createTime: _.gte(startDate)
    })
  }

  if (params.endTime) {
    const endDate = new Date(params.endTime)
    endDate.setHours(23, 59, 59, 999)
    query = query.where({
      createTime: _.lte(endDate)
    })
  }

  const countResult = await query.count()
  const total = countResult.total

  const skip = (page - 1) * pageSize
  const listResult = await query
    .orderBy('createTime', 'desc')
    .skip(skip)
    .limit(pageSize)
    .get()

  return ErrorHandler.createSuccessResponse({
    list: listResult.data,
    total,
    page,
    pageSize,
    hasMore: page * pageSize < total
  }, '获取日志成功')
}

// ============================================
// 云函数入口
// ============================================
exports.main = ErrorHandler.wrapAsync(async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { action, data, signature, verifySignature = false } = event

  if (!wxContext.OPENID) {
    return ErrorHandler.createErrorResponse(
      ErrorHandler.ERROR_CODES.AUTH_ERROR,
      { reason: '无法获取用户身份' }
    )
  }

  if (verifySignature && signature) {
    const signatureResult = await SignatureService.verify({
      ...data,
      signature,
      timestamp: event.timestamp,
      nonce: event.nonce
    })

    if (!signatureResult.valid) {
      return ErrorHandler.createErrorResponse(
        signatureResult.errorCode,
        signatureResult.details
      )
    }
  }

  const rateLimitResult = await RateLimiter.checkLimit(
    wxContext.OPENID,
    action || 'unknown'
  )

  if (!rateLimitResult) {
    return ErrorHandler.createErrorResponse(
      ErrorHandler.ERROR_CODES.RATE_LIMIT_EXCEEDED,
      {
        maxRequests: CONFIG.RATE_LIMIT.MAX_REQUESTS,
        windowSeconds: CONFIG.RATE_LIMIT.WINDOW_SECONDS
      }
    )
  }

  switch (action) {
    case 'checkPermission':
      return checkPermission(wxContext.OPENID, data || {})
    
    case 'encryptData':
      return encryptData(data || {})
    
    case 'decryptData':
      return decryptData(data || {})
    
    case 'logOperation':
      return logOperation(wxContext.OPENID, data || {})
    
    case 'getOperationLogs':
      return getOperationLogs(wxContext.OPENID, data || {})
    
    default:
      return ErrorHandler.createErrorResponse(
        ErrorHandler.ERROR_CODES.PARAM_ERROR,
        { field: 'action', allowedValues: ['checkPermission', 'encryptData', 'decryptData', 'logOperation', 'getOperationLogs'] }
      )
  }
})
