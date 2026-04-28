const cloud = require('wx-server-sdk')

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command

// 云函数入口函数
exports.main = async (event, context) => {
  const wxContext = cloud.getWXContext()
  const { action, data } = event

  switch (action) {
    case 'apply':
      return applyDistributor(wxContext.OPENID, data)
    case 'getInfo':
      return getDistributorInfo(wxContext.OPENID)
    case 'getTeam':
      return getTeamList(wxContext.OPENID, data)
    case 'getCommissions':
      return getCommissionList(wxContext.OPENID, data)
    case 'getWithdrawList':
      return getWithdrawList(wxContext.OPENID, data)
    case 'applyWithdraw':
      return applyWithdraw(wxContext.OPENID, data)
    case 'getStats':
      return getDistributorStats(wxContext.OPENID)
    default:
      return {
        code: -1,
        message: '未知操作'
      }
  }
}

// 申请成为分销商
async function applyDistributor(openid, data) {
  const { name, phone, wechat, parentDistributorId } = data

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

    if (user.isDistributor) {
      return {
        code: -1,
        message: '您已经是分销商了'
      }
    }

    const distributorId = user._id

    await db.collection('users').doc(distributorId).update({
      data: {
        isDistributor: true,
        distributorLevel: 1,
        distributorId: distributorId,
        parentDistributorId: parentDistributorId || '',
        updateTime: db.serverDate()
      }
    })

    if (parentDistributorId) {
      await db.collection('teams').add({
        data: {
          distributorId: parentDistributorId,
          memberId: distributorId,
          level: 1,
          parentId: '',
          status: 1,
          createTime: db.serverDate()
        }
      })

      await db.collection('users').doc(parentDistributorId).update({
        data: {
          teamCount: _.inc(1),
          updateTime: db.serverDate()
        }
      })
    }

    return {
      code: 0,
      message: '申请成功'
    }

  } catch (err) {
    console.error('申请分销商失败:', err)
    return {
      code: -1,
      message: '申请失败',
      error: err.message
    }
  }
}

// 获取分销商信息
async function getDistributorInfo(openid) {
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

    return {
      code: 0,
      message: '获取成功',
      data: {
        isDistributor: user.isDistributor,
        distributorLevel: user.distributorLevel,
        totalCommission: user.totalCommission || 0,
        availableCommission: user.availableCommission || 0,
        teamCount: user.teamCount || 0,
        parentDistributorId: user.parentDistributorId
      }
    }

  } catch (err) {
    console.error('获取分销商信息失败:', err)
    return {
      code: -1,
      message: '获取失败',
      error: err.message
    }
  }
}

// 获取团队列表
async function getTeamList(openid, data) {
  const { page = 1, pageSize = 20, level } = data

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

    const distributorId = userResult.data[0]._id

    let query = db.collection('teams').where({
      distributorId
    })

    if (level) {
      query = query.where({ level })
    }

    const countResult = await query.count()
    const total = countResult.total

    const skip = (page - 1) * pageSize
    const listResult = await query
      .orderBy('createTime', 'desc')
      .skip(skip)
      .limit(pageSize)
      .get()

    const memberIds = listResult.data.map(item => item.memberId)
    let memberMap = {}

    if (memberIds.length > 0) {
      const membersResult = await db.collection('users')
        .where({
          _id: _.in(memberIds)
        })
        .get()

      membersResult.data.forEach(member => {
        memberMap[member._id] = member
      })
    }

    const teamList = listResult.data.map(item => ({
      ...item,
      member: memberMap[item.memberId] || null
    }))

    return {
      code: 0,
      message: '获取成功',
      data: {
        list: teamList,
        total,
        page,
        pageSize,
        hasMore: page * pageSize < total
      }
    }

  } catch (err) {
    console.error('获取团队列表失败:', err)
    return {
      code: -1,
      message: '获取失败',
      error: err.message
    }
  }
}

// 获取佣金列表
async function getCommissionList(openid, data) {
  const { page = 1, pageSize = 20, status } = data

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

    const distributorId = userResult.data[0]._id

    let query = db.collection('commissions').where({
      distributorId
    })

    if (status) {
      query = query.where({ status })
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
      message: '获取成功',
      data: {
        list: listResult.data,
        total,
        page,
        pageSize,
        hasMore: page * pageSize < total
      }
    }

  } catch (err) {
    console.error('获取佣金列表失败:', err)
    return {
      code: -1,
      message: '获取失败',
      error: err.message
    }
  }
}

// 获取提现记录
async function getWithdrawList(openid, data) {
  const { page = 1, pageSize = 20, status } = data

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

    const distributorId = userResult.data[0]._id

    let query = db.collection('withdraws').where({
      distributorId
    })

    if (status) {
      query = query.where({ status })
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
      message: '获取成功',
      data: {
        list: listResult.data,
        total,
        page,
        pageSize,
        hasMore: page * pageSize < total
      }
    }

  } catch (err) {
    console.error('获取提现记录失败:', err)
    return {
      code: -1,
      message: '获取失败',
      error: err.message
    }
  }
}

// 申请提现
async function applyWithdraw(openid, data) {
  const { amount, bankName, bankAccount, accountName } = data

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
    const distributorId = user._id

    if (!user.isDistributor) {
      return {
        code: -1,
        message: '您不是分销商'
      }
    }

    const minWithdrawAmount = 100
    if (amount < minWithdrawAmount) {
      return {
        code: -1,
        message: `最低提现金额为${minWithdrawAmount}元`
      }
    }

    if (amount > user.availableCommission) {
      return {
        code: -1,
        message: '可用佣金不足'
      }
    }

    const feeRate = 0.006
    const fee = Math.floor(amount * feeRate * 100) / 100
    const realAmount = amount - fee

    await db.collection('withdraws').add({
      data: {
        distributorId,
        amount,
        fee,
        realAmount,
        status: 'pending',
        bankName,
        bankAccount,
        accountName,
        createTime: db.serverDate()
      }
    })

    await db.collection('users').doc(distributorId).update({
      data: {
        availableCommission: _.inc(-amount),
        updateTime: db.serverDate()
      }
    })

    return {
      code: 0,
      message: '提现申请已提交'
    }

  } catch (err) {
    console.error('申请提现失败:', err)
    return {
      code: -1,
      message: '申请失败',
      error: err.message
    }
  }
}

// 获取分销商统计
async function getDistributorStats(openid) {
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

    const distributorId = userResult.data[0]._id

    const todayStart = new Date()
    todayStart.setHours(0, 0, 0, 0)

    const monthStart = new Date()
    monthStart.setDate(1)
    monthStart.setHours(0, 0, 0, 0)

    const [
      todayCommissions,
      monthCommissions,
      totalCommissions,
      pendingCommissions,
      teamCount,
      todayOrders,
      totalOrders
    ] = await Promise.all([
      db.collection('commissions')
        .where({
          distributorId,
          createTime: _.gte(todayStart)
        })
        .count(),
      db.collection('commissions')
        .where({
          distributorId,
          createTime: _.gte(monthStart)
        })
        .count(),
      db.collection('commissions')
        .where({ distributorId })
        .count(),
      db.collection('commissions')
        .where({
          distributorId,
          status: 'pending'
        })
        .count(),
      db.collection('teams')
        .where({ distributorId })
        .count(),
      db.collection('orders')
        .where({
          distributorId,
          createTime: _.gte(todayStart)
        })
        .count(),
      db.collection('orders')
        .where({ distributorId })
        .count()
    ])

    return {
      code: 0,
      message: '获取成功',
      data: {
        todayCommissionCount: todayCommissions.total,
        monthCommissionCount: monthCommissions.total,
        totalCommissionCount: totalCommissions.total,
        pendingCommissionCount: pendingCommissions.total,
        teamCount: teamCount.total,
        todayOrderCount: todayOrders.total,
        totalOrderCount: totalOrders.total
      }
    }

  } catch (err) {
    console.error('获取分销商统计失败:', err)
    return {
      code: -1,
      message: '获取失败',
      error: err.message
    }
  }
}
