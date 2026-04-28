const cloud = require('wx-server-sdk')
const crypto = require('crypto')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

// 云函数入口函数
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { action, data } = event

  switch (action) {
    case 'checkPermission':
      return checkPermission(wxContext.OPENID, data)
    case 'encryptData':
      return encryptData(data)
    case 'decryptData':
      return decryptData(data)
    case 'logOperation':
      return logOperation(wxContext.OPENID, data)
    case 'getOperationLogs':
      return getOperationLogs(wxContext.OPENID, data)
    default:
      return {
        code: -1,
        message: '未知操作'
      }
  }
}

// 检查用户权限
async function checkPermission(openid, data) {
  const { resource, action } = data

  try {
    const userResult = await db.collection('users').where({
      _openid: openid
    }).get()

    if (userResult.data.length === 0) {
      return {
        code: -1,
        message: '用户不存在',
        hasPermission: false
      }
    }

    const user = userResult.data[0]
    let hasPermission = false

    switch (resource) {
      case 'merchant':
        hasPermission = user.role === 'merchant'
        break
      case 'distributor':
        hasPermission = user.isDistributor === true
        break
      case 'admin':
        hasPermission = user.role === 'admin'
        break
      case 'order':
        hasPermission = true
        break
      default:
        hasPermission = true
    }

    return {
      code: 0,
      message: hasPermission ? '有权限' : '无权限',
      hasPermission,
      userRole: user.role,
      isDistributor: user.isDistributor
    }

  } catch (err) {
    console.error('检查权限失败:', err)
    return {
      code: -1,
      message: '检查权限失败',
      hasPermission: false,
      error: err.message
    }
  }
}

// 加密数据
function encryptData(data) {
  try {
    const { content, key } = data
    
    const secretKey = key || process.env.ENCRYPT_KEY || 'wechat-shop-default-key-2024'
    const iv = crypto.randomBytes(16)
    
    const cipher = crypto.createCipheriv('aes-256-cbc', 
      crypto.createHash('sha256').update(secretKey).digest(), 
      iv
    )
    
    let encrypted = cipher.update(content, 'utf8', 'hex')
    encrypted += cipher.final('hex')
    
    return {
      code: 0,
      message: '加密成功',
      data: {
        encrypted: encrypted,
        iv: iv.toString('hex')
      }
    }

  } catch (err) {
    console.error('加密数据失败:', err)
    return {
      code: -1,
      message: '加密失败',
      error: err.message
    }
  }
}

// 解密数据
function decryptData(data) {
  try {
    const { encrypted, iv, key } = data
    
    const secretKey = key || process.env.ENCRYPT_KEY || 'wechat-shop-default-key-2024'
    
    const decipher = crypto.createDecipheriv('aes-256-cbc',
      crypto.createHash('sha256').update(secretKey).digest(),
      Buffer.from(iv, 'hex')
    )
    
    let decrypted = decipher.update(encrypted, 'hex', 'utf8')
    decrypted += decipher.final('utf8')
    
    return {
      code: 0,
      message: '解密成功',
      data: decrypted
    }

  } catch (err) {
    console.error('解密数据失败:', err)
    return {
      code: -1,
      message: '解密失败',
      error: err.message
    }
  }
}

// 记录操作日志
async function logOperation(openid, data) {
  const { 
    operation, 
    resource, 
    resourceId, 
    description,
    ip,
    userAgent
  } = data

  try {
    const userResult = await db.collection('users').where({
      _openid: openid
    }).get()

    const userId = userResult.data.length > 0 ? userResult.data[0]._id : ''

    await db.collection('operation_logs').add({
      data: {
        userId,
        _openid: openid,
        operation,
        resource,
        resourceId: resourceId || '',
        description: description || '',
        ip: ip || '',
        userAgent: userAgent || '',
        createTime: db.serverDate()
      }
    })

    return {
      code: 0,
      message: '记录日志成功'
    }

  } catch (err) {
    console.error('记录操作日志失败:', err)
    return {
      code: -1,
      message: '记录日志失败',
      error: err.message
    }
  }
}

// 获取操作日志
async function getOperationLogs(openid, data) {
  const { 
    page = 1, 
    pageSize = 20,
    operation,
    startTime,
    endTime
  } = data

  try {
    const userResult = await db.collection('users').where({
      _openid: openid
    }).get()

    if (userResult.data.length === 0) {
      return {
        code: -1,
        message: '用户不存在'
      }
    }

    const user = userResult.data[0]
    
    if (user.role !== 'admin' && user.role !== 'merchant') {
      return {
        code: -1,
        message: '无权限查看日志'
      }
    }

    let query = db.collection('operation_logs')

    if (operation) {
      query = query.where({ operation })
    }

    if (startTime) {
      query = query.where({
        createTime: _.gte(new Date(startTime))
      })
    }

    if (endTime) {
      query = query.where({
        createTime: _.lte(new Date(endTime))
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

    return {
      code: 0,
      message: '获取日志成功',
      data: {
        list: listResult.data,
        total,
        page,
        pageSize,
        hasMore: page * pageSize < total
      }
    }

  } catch (err) {
    console.error('获取操作日志失败:', err)
    return {
      code: -1,
      message: '获取日志失败',
      error: err.message
    }
  }
}

// 验证签名
function verifySignature(data) {
  try {
    const { signature, timestamp, nonce, token } = data
    
    const sortArray = [token, timestamp, nonce].sort()
    const sortStr = sortArray.join('')
    
    const hash = crypto.createHash('sha1')
    hash.update(sortStr)
    const expectedSignature = hash.digest('hex')
    
    return {
      code: 0,
      message: expectedSignature === signature ? '签名验证通过' : '签名验证失败',
      isValid: expectedSignature === signature
    }

  } catch (err) {
    console.error('验证签名失败:', err)
    return {
      code: -1,
      message: '验证签名失败',
      error: err.message,
      isValid: false
    }
  }
}

// 生成API签名
function generateApiSignature(data) {
  try {
    const { params, secret } = data
    
    const sortedKeys = Object.keys(params).sort()
    let signStr = ''
    
    sortedKeys.forEach(key => {
      if (params[key] !== undefined && params[key] !== null && params[key] !== '') {
        signStr += `${key}=${params[key]}&`
      }
    })
    
    signStr += `secret=${secret}`
    
    const hash = crypto.createHash('md5')
    hash.update(signStr)
    const signature = hash.digest('hex').toUpperCase()
    
    return {
      code: 0,
      message: '生成签名成功',
      data: {
        signature,
        signStr
      }
    }

  } catch (err) {
    console.error('生成API签名失败:', err)
    return {
      code: -1,
      message: '生成签名失败',
      error: err.message
    }
  }
}
